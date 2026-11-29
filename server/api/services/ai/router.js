// api/services/ai/router.js
//
// Tries each configured model in order until one produces a usable answer. A model
// that is rate limited, overloaded or unpaid is benched for a while so the next
// request does not waste time rediscovering that.
const { buildProviders } = require("./providers");

const COMPLETE_TIMEOUT_MS = 60000;
const FIRST_TOKEN_TIMEOUT_MS = 30000;
const IDLE_TIMEOUT_MS = 60000;
const MAX_COOLDOWN_WAIT_MS = 65000;

class AiUnavailableError extends Error {
  constructor(attempts) {
    super(
      attempts.length
        ? `No AI provider could complete the request. ${attempts.slice(-3).join(" | ")}`
        : "No AI provider is configured. Add at least one AI API key to server/.env."
    );
    this.name = "AiUnavailableError";
    this.statusCode = 503;
    this.attempts = attempts;
  }
}

function cooldownFor(error) {
  const { status, retryAfterMs } = error;
  if (status === 429) return Math.min(retryAfterMs || 45000, 10 * 60000);
  // Bad key, no credit or retired model: not going to fix itself in this run.
  if ([401, 402, 403, 404].includes(status)) return 60 * 60000;
  if (status === 400 || status === 413) return 0;
  // Overload and timeouts are usually short-lived.
  if (!status || status >= 500) return 90000;
  return 15000;
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function createRouter({ providers, now = Date.now, wait = sleep } = {}) {
  const benched = new Map();
  let cached = providers;
  // Built lazily so dotenv has populated process.env before keys are read.
  const all = () => cached || (cached = buildProviders());

  const key = (p, model) => `${p.id}:${model}`;

  function candidates() {
    return all().flatMap(provider => provider.models.map(model => ({ provider, model })));
  }

  const isBenched = c => (benched.get(key(c.provider, c.model)) || 0) > now();

  function bench(c, error) {
    const ms = cooldownFor(error);
    if (ms) benched.set(key(c.provider, c.model), now() + ms);
  }

  function describe(c, error) {
    const reason = error.name === "AbortError" || error.name === "TimeoutError" ? "timed out" : error.message;
    return `${c.provider.label} ${c.model}: ${String(reason).slice(0, 160)}`;
  }

  /**
   * @param build  (maxInputChars) => ({ system, messages }) | null. Return null when
   *               the prompt cannot fit that provider; it is then skipped.
   * @param parse  optional (text) => value. Throwing moves on to the next model.
   */
  async function complete({ build, parse, json = false, maxTokens = 4000, temperature = 0.2, signal, preferred = 0 }) {
    const attempts = [];

    for (let round = 0; round < 2; round++) {
      let list = candidates();
      // `preferred` spreads parallel work across providers instead of hammering one.
      if (preferred) {
        const ids = [...new Set(list.map(c => c.provider.id))].slice(0, 2);
        const first = ids[preferred % ids.length];
        list = [...list.filter(c => c.provider.id === first), ...list.filter(c => c.provider.id !== first)];
      }

      const usable = [];
      for (const c of list) {
        const prompt = build(c.provider.maxInputChars);
        if (prompt) usable.push({ ...c, prompt });
      }

      for (const c of usable) {
        if (isBenched(c)) continue;
        if (signal?.aborted) throw signal.reason;

        const timeout = AbortSignal.timeout(COMPLETE_TIMEOUT_MS);
        try {
          const text = await c.provider.complete(c.model, {
            ...c.prompt,
            json,
            temperature,
            maxTokens: Math.min(maxTokens, c.provider.maxOutputTokens),
            signal: signal ? AbortSignal.any([signal, timeout]) : timeout
          });
          const cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
          const value = parse ? parse(cleaned) : cleaned;
          return { value, provider: c.provider.id, model: c.model };
        } catch (error) {
          if (signal?.aborted) throw signal.reason;
          attempts.push(describe(c, error));
          // A parse failure says nothing about availability, so it is not benched.
          if (error.name !== "SyntaxError") bench(c, error);
        }
      }

      if (round === 0 && usable.length) {
        const soonest = Math.min(...usable.map(c => (benched.get(key(c.provider, c.model)) || now()) - now()));
        if (soonest > MAX_COOLDOWN_WAIT_MS) break;
        await wait(Math.max(soonest, 1000));
      }
    }

    throw new AiUnavailableError(attempts);
  }

  /**
   * Streams tokens to onToken. Falls back to another model only while nothing has
   * been emitted; after that, switching would splice two different answers.
   */
  async function stream({ build, onToken, maxTokens = 6000, temperature = 0.3, signal }) {
    const attempts = [];
    const list = candidates();
    // If everything is benched, try anyway rather than failing a waiting user.
    const open = list.filter(c => !isBenched(c));

    for (const c of open.length ? open : list) {
      if (signal?.aborted) throw signal.reason;
      const prompt = build(c.provider.maxInputChars);
      if (!prompt) continue;

      const controller = new AbortController();
      let timer;
      const arm = ms => {
        clearTimeout(timer);
        timer = setTimeout(() => controller.abort(new DOMException("timed out", "TimeoutError")), ms);
      };

      let text = "";
      try {
        arm(FIRST_TOKEN_TIMEOUT_MS);
        const iterator = c.provider.stream(c.model, {
          ...prompt,
          json: false,
          temperature,
          maxTokens: Math.min(maxTokens, c.provider.maxOutputTokens),
          signal: signal ? AbortSignal.any([signal, controller.signal]) : controller.signal
        });
        for await (const token of iterator) {
          arm(IDLE_TIMEOUT_MS);
          text += token;
          onToken(token, { provider: c.provider.id, model: c.model });
        }
        if (!text) throw new Error("Empty response");
        return { text, provider: c.provider.id, model: c.model, complete: true };
      } catch (error) {
        if (signal?.aborted) {
          return { text, provider: c.provider.id, model: c.model, complete: false };
        }
        attempts.push(describe(c, error));
        bench(c, error);
        if (text) return { text, provider: c.provider.id, model: c.model, complete: false };
      } finally {
        clearTimeout(timer);
      }
    }

    throw new AiUnavailableError(attempts);
  }

  return {
    complete,
    stream,
    status: () => all().map(p => ({ id: p.id, label: p.label, models: p.models }))
  };
}

const defaultRouter = createRouter();

module.exports = { createRouter, AiUnavailableError, cooldownFor, router: defaultRouter };

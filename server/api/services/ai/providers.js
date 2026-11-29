// api/services/ai/providers.js
//
// Thin adapters over each AI vendor. Every provider exposes the same two calls —
// complete() and stream() — so the router can fall back between them without
// knowing which wire format it is talking to.

class AiError extends Error {
  constructor(message, { status, retryAfterMs } = {}) {
    super(message);
    this.name = "AiError";
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

const list = value =>
  String(value || "")
    .split(",")
    .map(s => s.trim())
    .filter(Boolean);

function parseRetryAfter(header) {
  const seconds = Number(header);
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : undefined;
}

async function postJson(url, { headers, body, signal }) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal
  });

  if (!res.ok) {
    const raw = await res.text().catch(() => "");
    let detail = raw.slice(0, 300);
    try {
      const parsed = JSON.parse(raw);
      detail = parsed.error?.message || parsed.message || detail;
    } catch {
      // Non-JSON error body: keep the raw excerpt.
    }
    throw new AiError(`HTTP ${res.status}: ${detail}`, {
      status: res.status,
      retryAfterMs: parseRetryAfter(res.headers.get("retry-after"))
    });
  }

  return res;
}

/** Yields the payload of every `data:` line of a server-sent-events body. */
async function* sseData(body) {
  const decoder = new TextDecoder();
  let buffer = "";

  for await (const chunk of body) {
    buffer += decoder.decode(chunk, { stream: true });
    let newline;
    while ((newline = buffer.indexOf("\n")) !== -1) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (line.startsWith("data:")) yield line.slice(5).trim();
    }
  }

  const tail = buffer.trim();
  if (tail.startsWith("data:")) yield tail.slice(5).trim();
}

// ─── Google Gemini (native API) ─────────────────────────────────────────────

function geminiBody({ system, messages, json, maxTokens, temperature }) {
  return {
    ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
    contents: messages.map(m => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }]
    })),
    generationConfig: {
      temperature,
      // Gemini 3 spends part of this budget on hidden reasoning, so leave headroom
      // or a long answer is cut off mid-JSON.
      maxOutputTokens: Math.min(maxTokens * 2, 32000),
      ...(json ? { responseMimeType: "application/json" } : {})
    }
  };
}

// "thought" parts are the model's private reasoning, not the answer.
const geminiText = data =>
  (data?.candidates?.[0]?.content?.parts || [])
    .filter(p => !p.thought && typeof p.text === "string")
    .map(p => p.text)
    .join("");

function geminiProvider(env) {
  const base = "https://generativelanguage.googleapis.com/v1beta/models";
  const headers = { "x-goog-api-key": env.GEMINI_API_KEY };

  return {
    id: "gemini",
    label: "Google Gemini",
    configured: !!env.GEMINI_API_KEY,
    models: [
      ...new Set([
        env.GEMINI_MODEL || "gemini-3.5-flash",
        ...list(env.GEMINI_FALLBACK_MODELS || "gemini-3-flash-preview,gemini-3.1-flash-lite")
      ])
    ],
    maxInputChars: 240000,
    maxOutputTokens: 32000,

    async complete(model, request) {
      const res = await postJson(`${base}/${model}:generateContent`, {
        headers,
        body: geminiBody(request),
        signal: request.signal
      });
      const data = await res.json();
      const text = geminiText(data);
      if (!text) {
        const reason = data?.candidates?.[0]?.finishReason || data?.promptFeedback?.blockReason || "unknown";
        throw new AiError(`Empty response (${reason})`);
      }
      return text;
    },

    async *stream(model, request) {
      const res = await postJson(`${base}/${model}:streamGenerateContent?alt=sse`, {
        headers,
        body: geminiBody(request),
        signal: request.signal
      });
      for await (const payload of sseData(res.body)) {
        let data;
        try {
          data = JSON.parse(payload);
        } catch {
          continue;
        }
        if (data.error) throw new AiError(data.error.message, { status: data.error.code });
        const text = geminiText(data);
        if (text) yield text;
      }
    }
  };
}

// ─── OpenAI-compatible vendors ──────────────────────────────────────────────

function openAiCompatible({ id, label, url, apiKey, models, maxInputChars, maxOutputTokens, extra }) {
  const headers = { Authorization: `Bearer ${apiKey}` };

  const body = (model, { system, messages, json, maxTokens, temperature }, stream) => ({
    model,
    messages: [...(system ? [{ role: "system", content: system }] : []), ...messages],
    temperature,
    max_tokens: Math.min(maxTokens, maxOutputTokens),
    stream,
    ...(extra ? extra(model, { json }) : {})
  });

  return {
    id,
    label,
    configured: !!apiKey,
    models,
    maxInputChars,
    maxOutputTokens,

    async complete(model, request) {
      const res = await postJson(url, { headers, body: body(model, request, false), signal: request.signal });
      const data = await res.json();
      if (data.error) throw new AiError(data.error.message || "Provider error", { status: data.error.code });
      const text = data.choices?.[0]?.message?.content;
      if (!text || typeof text !== "string") {
        throw new AiError(`Empty response (${data.choices?.[0]?.finish_reason || "unknown"})`);
      }
      return text;
    },

    async *stream(model, request) {
      const res = await postJson(url, { headers, body: body(model, request, true), signal: request.signal });
      for await (const payload of sseData(res.body)) {
        if (payload === "[DONE]") return;
        let data;
        try {
          data = JSON.parse(payload);
        } catch {
          continue;
        }
        if (data.error) throw new AiError(data.error.message || "Provider error", { status: data.error.code });
        const text = data.choices?.[0]?.delta?.content;
        if (typeof text === "string" && text) yield text;
      }
    }
  };
}

function buildProviders(env = process.env) {
  const providers = [
    geminiProvider(env),
    openAiCompatible({
      id: "cohere",
      label: "Cohere",
      url: "https://api.cohere.ai/compatibility/v1/chat/completions",
      apiKey: env.COHERE_API_KEY,
      models: list(env.COHERE_MODELS || "command-a-plus-05-2026,command-a-03-2025"),
      maxInputChars: 200000,
      maxOutputTokens: 8000,
      extra: (_model, { json }) => (json ? { response_format: { type: "json_object" } } : {})
    }),
    openAiCompatible({
      id: "openrouter",
      label: "OpenRouter",
      url: "https://openrouter.ai/api/v1/chat/completions",
      apiKey: env.OPENROUTER_API_KEY,
      models: list(
        env.OPENROUTER_MODELS ||
          "nvidia/nemotron-3-ultra-550b-a55b:free,nvidia/nemotron-3.5-lightning:free,google/gemma-4-31b-it:free"
      ),
      maxInputChars: 200000,
      maxOutputTokens: 16000
    }),
    openAiCompatible({
      id: "groq",
      label: "Groq",
      url: "https://api.groq.com/openai/v1/chat/completions",
      apiKey: env.GROQ_API_KEY,
      models: list(env.GROQ_MODELS || "openai/gpt-oss-120b,openai/gpt-oss-20b"),
      // The free tier allows 8k tokens per minute, input and output combined.
      maxInputChars: 13000,
      maxOutputTokens: 3000,
      extra: (model, { json }) => ({
        ...(model.includes("gpt-oss") ? { reasoning_effort: "low" } : {}),
        ...(json ? { response_format: { type: "json_object" } } : {})
      })
    }),
    openAiCompatible({
      id: "sambanova",
      label: "SambaNova",
      url: "https://api.sambanova.ai/v1/chat/completions",
      apiKey: env.SAMBANOVA_API_KEY,
      models: list(env.SAMBANOVA_MODELS || "gpt-oss-120b,GLM-5.3"),
      maxInputChars: 100000,
      maxOutputTokens: 8000
    })
  ];

  const order = list(env.AI_PROVIDER_ORDER);
  if (order.length) {
    const rank = id => (order.includes(id) ? order.indexOf(id) : order.length);
    providers.sort((a, b) => rank(a.id) - rank(b.id));
  }

  return providers.filter(p => p.configured && p.models.length);
}

module.exports = { AiError, buildProviders, sseData };

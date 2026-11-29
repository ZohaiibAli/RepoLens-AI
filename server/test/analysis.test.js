const test = require("node:test");
const assert = require("node:assert/strict");

const { redactSecrets, redactEnvFile, MASK } = require("../api/services/analysis/secrets");
const { parseObject, parseArrayField } = require("../api/services/ai/json");
const { fromModel, dedupe, computeScores, locateEvidence } = require("../api/services/analysis/findings");
const { runLineRules, findAwaitInLoop, findCycles, buildImportGraph } = require("../api/services/analysis/staticRules");
const { baseVersion, compareVersions, collectDependencies } = require("../api/services/analysis/dependencyAudit");
const { createRouter, cooldownFor } = require("../api/services/ai/router");
const { AiError } = require("../api/services/ai/providers");
const { planBatches } = require("../api/services/analysis/aiReview");
const { mergeSameRole } = require("../api/services/chat/context");
const { ruleBasedRoadmap, ensureCoverage } = require("../api/services/analysis/roadmap");

const file = (path, content) => ({ path, content, size: content.length });

// ─── secrets ────────────────────────────────────────────────────────────────

test("masks real credentials and keeps line numbers", () => {
  const src = 'const a = 1;\nconst key = "AKIAIOSFODNN7EXAMPLE";\nconst db = "mongodb+srv://admin:hunter22pass@cluster.mongodb.net/x";\n';
  const { content, hits } = redactSecrets(src);
  assert.ok(!content.includes("AKIAIOSFODNN7EXAMPLE"));
  assert.ok(!content.includes("hunter22pass"));
  assert.equal(content.split("\n").length, src.split("\n").length);
  assert.deepEqual(hits.map(h => h.line).sort(), [2, 3]);
});

test("does not flag environment lookups or placeholders", () => {
  const src = 'const secret = process.env.JWT_SECRET;\nconst password = "your-password-here";\nconst apiKey = "API_KEY";\nconst token = config.auth.token;\n';
  assert.equal(redactSecrets(src).hits.length, 0);
});

test("flags a quoted password literal", () => {
  const { hits } = redactSecrets('const password = "s3cr3tP@ssw0rd!";');
  assert.equal(hits.length, 1);
});

test("env files keep names but lose values", () => {
  const out = redactEnvFile("PORT=5000\nexport API_KEY=abc123\n# comment\n");
  assert.ok(out.includes(`PORT=${MASK}`) && out.includes(`API_KEY=${MASK}`));
  assert.ok(!out.includes("abc123") && out.includes("# comment"));
});

// ─── json recovery ──────────────────────────────────────────────────────────

test("parseObject handles fences and surrounding prose", () => {
  assert.deepEqual(parseObject('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(parseObject('Sure! Here you go: {"a":{"b":"}"}} hope that helps'), { a: { b: "}" } });
});

test("parseObject refuses a truncated object rather than returning a fragment", () => {
  assert.throws(() => parseObject('{"phases":[{"title":"x","items":[{"title":"y"}'), SyntaxError);
});

test("parseArrayField salvages complete entries from a truncated reply", () => {
  const text = '{"findings":[{"title":"one","n":1},{"title":"two, with } brace","n":2},{"title":"cut off","n":';
  const items = parseArrayField(text, "findings");
  assert.deepEqual(items.map(i => i.title), ["one", "two, with } brace"]);
});

test("parseArrayField throws when nothing complete exists", () => {
  assert.throws(() => parseArrayField('{"findings":[{"title":"cut', "findings"), SyntaxError);
});

// ─── findings ───────────────────────────────────────────────────────────────

const sample = 'function a() {\n  const q = "SELECT * FROM t WHERE id=" + req.query.id;\n  return db.run(q);\n}\n';

test("locates evidence and corrects the claimed line", () => {
  assert.equal(locateEvidence(sample, 'return db.run(q);', 99), 3);
  assert.equal(locateEvidence(sample, "code that is not there", 1), null);
});

test("rejects model findings that quote code not in the file or name unknown files", () => {
  const files = new Map([["a.js", sample]]);
  const base = { category: "security", severity: "high", title: "SQLi", file: "a.js", why: "w", recommendation: "r", evidence: "return db.run(q);", line: 1 };
  const ok = fromModel(base, files);
  assert.equal(ok.line, 3);
  assert.equal(ok.evidence.trim(), "return db.run(q);");
  assert.equal(fromModel({ ...base, evidence: "invented();" }, files), null);
  assert.equal(fromModel({ ...base, file: "missing.js" }, files), null);
  assert.equal(fromModel({ ...base, category: "nonsense" }, files), null);
});

test("dedupe merges findings on the same lines, keeping the higher severity", () => {
  const a = { source: "ai", ruleId: "ai-review", category: "security", severity: "medium", title: "Injection", file: "a.js", line: 10, evidence: "x" };
  const b = { source: "static", ruleId: "sql-injection", category: "security", severity: "critical", title: "SQL", file: "a.js", line: 11, evidence: "x" };
  const out = dedupe([a, b]);
  assert.equal(out.length, 1);
  assert.equal(out[0].severity, "critical");
});

test("scores fall with severity, ignore closed findings, and stay in range", () => {
  const open = [{ category: "security", severity: "critical" }, { category: "security", severity: "critical" }];
  const closed = open.map(f => ({ ...f, status: "resolved" }));
  assert.equal(computeScores([]).overall, 100);
  assert.ok(computeScores(open).security < 80);
  assert.equal(computeScores(closed).security, 100);
  const s = computeScores(Array.from({ length: 200 }, () => ({ category: "bug", severity: "critical" })));
  assert.ok(s.bug >= 0 && s.overall >= 0 && s.overall <= 100);
});

// ─── static rules ───────────────────────────────────────────────────────────

const rules = (path, content) => runLineRules(file(path, content)).map(f => f.ruleId);

test("static rules fire on real problems", () => {
  assert.ok(rules("a.js", "const out = eval(userInput);").includes("dynamic-eval"));
  assert.ok(rules("a.js", 'db.query(`SELECT * FROM u WHERE id = ${id}`);').includes("sql-injection"));
  assert.ok(rules("a.js", "items.forEach(async i => await save(i));").includes("async-foreach"));
  assert.ok(rules("a.py", "yaml.load(stream)").includes("py-eval") === false);
  assert.ok(rules("a.py", "data = yaml.load(stream)").includes("unsafe-deserialize"));
});

test("static rules ignore comments, safe forms and test files", () => {
  assert.deepEqual(rules("a.js", "// eval(x) is dangerous"), []);
  assert.deepEqual(rules("a.js", 'db.query("SELECT id FROM u WHERE id = $1", [id]);'), []);
  assert.deepEqual(rules("a.test.js", "eval(x);"), []);
  assert.deepEqual(rules("a.py", "data = yaml.load(stream, Loader=yaml.SafeLoader)"), []);
});

test("detects awaited calls inside loops but not concurrent map", () => {
  const bad = "async function f(ids) {\n  for (const id of ids) {\n    const u = await User.findById(id);\n  }\n}\n";
  const good = "await Promise.all(ids.map(async id => {\n  return User.findById(id);\n}));\n";
  assert.equal(findAwaitInLoop(file("a.js", bad)).length, 1);
  assert.equal(findAwaitInLoop(file("a.js", good)).length, 0);
});

test("finds circular imports with an iterative search", () => {
  const files = [
    file("src/a.js", 'const b = require("./b");'),
    file("src/b.js", 'import c from "./c";'),
    file("src/c.js", 'const a = require("./a");'),
    file("src/d.js", 'const a = require("./a");')
  ];
  const cycles = findCycles(buildImportGraph(files));
  assert.equal(cycles.length, 1);
  assert.deepEqual(cycles[0], ["src/a.js", "src/b.js", "src/c.js"]);
});

// ─── dependencies ───────────────────────────────────────────────────────────

test("version helpers", () => {
  assert.equal(baseVersion("^4.17.1"), "4.17.1");
  assert.equal(baseVersion("~2"), "2.0.0");
  assert.equal(baseVersion("file:../x"), null);
  assert.ok(compareVersions("1.10.0", "1.9.9") > 0);
});

test("lockfile versions win over manifest ranges", () => {
  const pkg = file("package.json", JSON.stringify({ dependencies: { express: "^4.0.0" }, devDependencies: { jest: "^29.0.0" } }));
  const lock = file("package-lock.json", JSON.stringify({ packages: { "node_modules/express": { version: "4.19.2" } } }));
  const deps = collectDependencies([pkg, lock]);
  assert.equal(deps.find(d => d.name === "express").version, "4.19.2");
  assert.equal(deps.find(d => d.name === "jest").dev, true);
  assert.equal(deps[0].name, "express");
});

// ─── AI router ──────────────────────────────────────────────────────────────

const fakeProvider = (id, behaviour, models = ["m"]) => ({
  id, label: id, models, maxInputChars: 1000, maxOutputTokens: 100,
  complete: async (model, req) => behaviour(model, req),
  async *stream(model, req) { yield* behaviour(model, req); }
});
const prompt = () => ({ system: "s", messages: [{ role: "user", content: "hi" }] });

test("router falls back past a failing provider and benches it", async () => {
  let calls = 0;
  const router = createRouter({
    providers: [
      fakeProvider("down", async () => { calls++; throw new AiError("busy", { status: 503 }); }),
      fakeProvider("up", async () => '{"ok":true}')
    ],
    wait: async () => {}
  });
  const first = await router.complete({ build: prompt, parse: parseObject, json: true });
  assert.equal(first.provider, "up");
  await router.complete({ build: prompt, parse: parseObject, json: true });
  assert.equal(calls, 1, "a benched model is not retried immediately");
});

test("router moves on when a reply cannot be parsed, without benching", async () => {
  let bad = 0;
  const router = createRouter({
    providers: [
      fakeProvider("rambler", async () => { bad++; return "not json"; }),
      fakeProvider("good", async () => '{"v":1}')
    ],
    wait: async () => {}
  });
  await router.complete({ build: prompt, parse: parseObject });
  await router.complete({ build: prompt, parse: parseObject });
  assert.equal(bad, 2);
});

test("router skips providers whose context window the prompt does not fit", async () => {
  const small = fakeProvider("small", async () => "x");
  small.maxInputChars = 10;
  const router = createRouter({ providers: [small, fakeProvider("big", async () => "ok")] });
  const out = await router.complete({ build: limit => (limit >= 500 ? prompt() : null) });
  assert.equal(out.provider, "big");
});

test("router reports every failure when nothing works", async () => {
  const router = createRouter({
    providers: [fakeProvider("a", async () => { throw new AiError("nope", { status: 401 }); })],
    wait: async () => {}
  });
  await assert.rejects(router.complete({ build: prompt }), err => err.name === "AiUnavailableError" && /nope/.test(err.message));
});

test("router streams tokens and falls back only before the first token", async () => {
  const tokens = [];
  const router = createRouter({
    providers: [
      fakeProvider("flaky", async function* () { throw new AiError("down", { status: 500 }); }),
      fakeProvider("ok", async function* () { yield "he"; yield "llo"; })
    ]
  });
  const out = await router.stream({ build: prompt, onToken: t => tokens.push(t) });
  assert.equal(out.text, "hello");
  assert.deepEqual(tokens, ["he", "llo"]);
});

test("cooldowns reflect the failure type", () => {
  assert.ok(cooldownFor({ status: 429, retryAfterMs: 5000 }) === 5000);
  assert.ok(cooldownFor({ status: 402 }) >= 3600000);
  assert.equal(cooldownFor({ status: 400 }), 0);
});

// ─── batching, chat, roadmap ────────────────────────────────────────────────

test("batches put important files first and respect the budget", () => {
  const big = "const x = 1;\n".repeat(400);
  const files = [
    file("src/utils/helpers.js", big),
    file("src/controllers/auth.controller.js", big),
    file("test/auth.test.js", big),
    file("README.md", "# readme\n".repeat(50))
  ];
  const { batches } = planBatches(files, 1, 9000);
  assert.equal(batches.length, 1);
  assert.equal(batches[0].paths[0], "src/controllers/auth.controller.js");
  assert.ok(!batches[0].paths.includes("README.md"));
});

test("chat history never sends two consecutive messages from one role", () => {
  const merged = mergeSameRole([
    { role: "user", content: "a" }, { role: "user", content: "b" }, { role: "assistant", content: "c" }, { role: "user", content: "d" }
  ]);
  assert.deepEqual(merged.map(m => m.role), ["user", "assistant"]);
});

test("roadmap puts security first and never drops a critical finding", () => {
  const f = (severity, category, n) => ({ severity, category, title: `t${n}`, fingerprint: `fp${n}`, recommendation: "r", effort: "small" });
  const findings = [f("critical", "security", 1), f("medium", "performance", 2), f("high", "bug", 3)];
  const phases = ruleBasedRoadmap(findings, null);
  assert.equal(phases[0].items[0].findingKeys[0], "fp1");

  const plan = [{ title: "P", items: [{ title: "only perf", findingKeys: ["fp2"], impact: "low", effort: "small" }] }];
  const covered = ensureCoverage(plan, findings).flatMap(p => p.items.flatMap(i => i.findingKeys));
  assert.ok(covered.includes("fp1") && covered.includes("fp3"));
});

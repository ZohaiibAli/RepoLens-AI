// api/services/analysis/staticRules.js
//
// Deterministic checks that run on every scan, with or without AI. Each rule only
// fires on something present in the code, and carries its own explanation, better
// approach and example so the finding is actionable by itself.
const selector = require("./fileSelector");

const JS = ["javascript", "jsx", "typescript", "tsx", "markup"];
const PY = ["python"];

const COMMENT_LINE = /^\s*(\/\/|\/\*|\*(?!\w)|#|<!--)/;
// Rule definitions, linters and docs mention dangerous patterns without running them.
const NON_RUNTIME = /(^|\/)(docs?|examples?|samples?)\//i;

const LINE_RULES = [
  // ─── Security ─────────────────────────────────────────────────────────────
  {
    id: "dynamic-eval", category: "security", severity: "high", languages: JS,
    title: "Dynamic code execution with eval",
    regex: /(^|[^\w.$])eval\s*\(|new Function\s*\(/,
    why: "eval and new Function run strings as code. If any part of that string comes from a user, a URL or a database, an attacker can execute arbitrary code.",
    recommendation: "Parse the data with a purpose-built parser (JSON.parse for data) or map allowed operations to real functions.",
    example: "const OPERATIONS = { sum: (a, b) => a + b };\nconst run = OPERATIONS[name];\nif (!run) throw new Error(\"Unsupported operation\");\nrun(x, y);"
  },
  {
    id: "py-eval", category: "security", severity: "high", languages: PY,
    title: "Dynamic code execution with eval/exec",
    regex: /(^|[^\w.])(eval|exec)\s*\(\s*(?!["'])/,
    why: "eval and exec run arbitrary Python. Any user-influenced input becomes remote code execution.",
    recommendation: "Use ast.literal_eval for literal data, or dispatch through an explicit dictionary of allowed functions.",
    example: "import ast\nvalue = ast.literal_eval(raw)"
  },
  {
    id: "xss-html-sink", category: "security", severity: "high", languages: JS,
    title: "Unescaped HTML injected into the page",
    regex: /\.(innerHTML|outerHTML)\s*\+?=(?!\s*["'`][^"'`$]*["'`]\s*;?\s*$)|dangerouslySetInnerHTML|insertAdjacentHTML\s*\(|v-html\s*=|document\.write\s*\(/,
    why: "Writing raw HTML lets any markup in the value execute, which is the classic cross-site scripting (XSS) hole.",
    recommendation: "Render as text (textContent or normal JSX interpolation). If HTML is truly required, sanitize it first.",
    example: "import DOMPurify from \"dompurify\";\nelement.innerHTML = DOMPurify.sanitize(untrustedHtml);"
  },
  {
    id: "sql-injection", category: "security", severity: "critical", languages: [...JS, ...PY, "php", "java", "go", "ruby", "csharp"],
    title: "SQL query built by string interpolation",
    regex: /(["'`])\s*(SELECT\s[^"'`]*\sFROM|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM)\b[^"'`]*(\$\{|["'`]\s*\+\s*\w|\{\w+[^}]*\})|(["'`])\s*(SELECT\s.*\sFROM|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM)\b.*["'`]\s*(\+\s*\w|%\s*\(?\w|\.format\()/i,
    why: "Concatenating values into SQL allows an attacker to change the query itself: read other users' data, drop tables or bypass login.",
    recommendation: "Use parameterized queries or your ORM's query builder so values are never parsed as SQL.",
    example: "const { rows } = await db.query(\"SELECT * FROM users WHERE email = $1\", [email]);"
  },
  {
    id: "command-injection", category: "security", severity: "critical", languages: JS,
    title: "Shell command built from variables",
    regex: /\bexec(Sync)?\s*\(\s*(`[^`]*\$\{|["'][^"']*["']\s*\+)/,
    why: "exec runs through a shell, so characters such as ; or && inside the variable start additional commands on your server.",
    recommendation: "Use execFile or spawn with an argument array, which never invokes a shell, and validate the values.",
    example: "const { execFile } = require(\"child_process\");\nexecFile(\"git\", [\"log\", \"--\", filePath], callback);"
  },
  {
    id: "py-shell", category: "security", severity: "high", languages: PY,
    title: "Shell command execution that can be injected",
    regex: /os\.(system|popen)\s*\(\s*(f["']|[^"')]|["'][^"']*["']\s*[+%])|subprocess\.\w+\([^)]*shell\s*=\s*True/,
    why: "Running commands through a shell lets crafted input execute additional commands.",
    recommendation: "Call subprocess.run with a list of arguments and without shell=True.",
    example: "subprocess.run([\"git\", \"log\", \"--\", path], check=True)"
  },
  {
    id: "weak-hash", category: "security", severity: "medium", languages: [...JS, ...PY],
    title: "Weak hashing algorithm (MD5/SHA-1)",
    regex: /createHash\s*\(\s*["'](md5|sha1)["']|hashlib\.(md5|sha1)\s*\(/i,
    why: "MD5 and SHA-1 are broken for security purposes: collisions are practical and passwords hashed with them are cracked quickly.",
    recommendation: "Use SHA-256 or better for integrity, and bcrypt, scrypt or argon2 for passwords.",
    example: "const digest = crypto.createHash(\"sha256\").update(data).digest(\"hex\");\nconst passwordHash = await bcrypt.hash(password, 12);"
  },
  {
    id: "tls-disabled", category: "security", severity: "high", languages: [...JS, ...PY, "yaml", "docker"],
    title: "TLS certificate verification disabled",
    regex: /rejectUnauthorized\s*:\s*false|NODE_TLS_REJECT_UNAUTHORIZED\s*[=:]\s*["']?0|\bverify\s*=\s*False\b|InsecureSkipVerify\s*:\s*true/,
    why: "Without certificate verification any network attacker can impersonate the server and read or alter the traffic.",
    recommendation: "Keep verification on. For private certificate authorities, supply the CA certificate instead.",
    example: "new https.Agent({ ca: fs.readFileSync(\"internal-ca.pem\") });"
  },
  {
    id: "cors-open", category: "security", severity: "medium", languages: JS,
    title: "CORS allows every origin",
    regex: /\bcors\(\s*\)|origin\s*:\s*["']\*["']|Access-Control-Allow-Origin["']?\s*[,:]\s*["']\*["']/,
    why: "Any website can call this API from a visitor's browser, widening the impact of token leaks and exposing internal endpoints.",
    recommendation: "Allow only the origins you actually serve, read from configuration.",
    example: "app.use(cors({ origin: process.env.CLIENT_ORIGINS.split(\",\") }));"
  },
  {
    id: "insecure-random", category: "security", severity: "high", languages: JS,
    title: "Math.random used for a security value",
    regex: /(token|secret|password|otp|session|nonce|reset|api_?key)\w*\s*[=:][^;\n]*Math\.random\s*\(/i,
    why: "Math.random is predictable. Tokens or one-time codes generated with it can be guessed.",
    recommendation: "Use the cryptographically secure generator from the crypto module.",
    example: "const token = crypto.randomBytes(32).toString(\"hex\");\nconst otp = crypto.randomInt(100000, 1000000);"
  },
  {
    id: "nosql-injection", category: "security", severity: "high", languages: JS,
    title: "Request data passed straight into a database query",
    regex: /\.(find|findOne|findOneAndUpdate|updateOne|updateMany|deleteOne|deleteMany|countDocuments)\s*\(\s*req\.(body|query|params)\b(?!\.\w)|\.(find|findOne)\s*\(\s*\{[^}]*:\s*req\.(body|query)\.\w+\s*[,}]|\$where\s*:/,
    why: "A client can send an object such as { \"$ne\": null } instead of a string and match records they should never see.",
    recommendation: "Validate the request against a schema and cast every value to the type you expect before querying.",
    example: "const email = String(req.body.email ?? \"\");\nconst user = await User.findOne({ email });"
  },
  {
    id: "path-traversal", category: "security", severity: "high", languages: JS,
    title: "File path taken from the request",
    regex: /\b(readFile|readFileSync|createReadStream|sendFile|download|unlink|unlinkSync|writeFile|writeFileSync)\s*\([^;\n]*req\.(params|query|body)/,
    why: "A value like ../../etc/passwd escapes the intended directory and exposes or overwrites arbitrary files.",
    recommendation: "Resolve the path against a fixed base directory and reject anything that lands outside it.",
    example: "const base = path.resolve(\"uploads\");\nconst target = path.resolve(base, req.params.name);\nif (!target.startsWith(base + path.sep)) return res.sendStatus(400);"
  },
  {
    id: "open-redirect", category: "security", severity: "medium", languages: JS,
    title: "Open redirect",
    regex: /\.redirect\s*\(\s*(\d+\s*,\s*)?req\.(query|body|params)/,
    why: "Attackers can craft a link on your domain that sends users to a phishing site.",
    recommendation: "Redirect only to relative paths or an allow-list of destinations.",
    example: "const next = String(req.query.next || \"/\");\nres.redirect(next.startsWith(\"/\") && !next.startsWith(\"//\") ? next : \"/\");"
  },
  {
    id: "unsafe-deserialize", category: "security", severity: "high", languages: PY,
    title: "Unsafe deserialization",
    regex: /\bpickle\.loads?\s*\(|\byaml\.load\s*\((?![^)]*Loader\s*=\s*(yaml\.)?(C?SafeLoader))/,
    why: "Loading untrusted pickle or YAML data can execute arbitrary code.",
    recommendation: "Use yaml.safe_load, and JSON instead of pickle for data that crosses a trust boundary.",
    example: "config = yaml.safe_load(stream)"
  },
  {
    id: "debug-enabled", category: "security", severity: "medium", languages: PY,
    title: "Debug mode enabled",
    regex: /\.run\([^)]*debug\s*=\s*True|^\s*DEBUG\s*=\s*True\s*$/,
    why: "Debug mode leaks stack traces and settings; in Flask it exposes an interactive console that runs code.",
    recommendation: "Read the flag from the environment and default it to off.",
    example: "DEBUG = os.environ.get(\"DEBUG\") == \"1\""
  },
  {
    id: "token-localstorage", category: "security", severity: "low", languages: JS,
    title: "Auth token stored in localStorage",
    regex: /localStorage\.setItem\s*\(\s*[^,]*(token|jwt|auth)/i,
    why: "Any script running on the page, including injected ones, can read localStorage and steal the session.",
    recommendation: "Prefer an HttpOnly, Secure, SameSite cookie set by the server, with CSRF protection.",
    example: "res.cookie(\"session\", token, { httpOnly: true, secure: true, sameSite: \"lax\" });"
  },

  // ─── Bugs / reliability ───────────────────────────────────────────────────
  {
    id: "async-foreach", category: "bug", severity: "high", languages: JS,
    title: "async callback inside forEach is never awaited",
    regex: /\.forEach\s*\(\s*async\b/,
    why: "forEach ignores returned promises: the code continues before the work finishes and rejected promises go unhandled.",
    recommendation: "Use for...of to run in order, or Promise.all with map to run concurrently.",
    example: "await Promise.all(items.map(async item => save(item)));"
  },
  {
    id: "empty-catch", category: "bug", severity: "medium", languages: [...JS, "java", "csharp", "php"],
    title: "Error silently swallowed",
    regex: /catch\s*(\(\s*[\w$]*\s*(:\s*\w+)?\s*\))?\s*\{\s*\}|\.catch\s*\(\s*(\(\s*[\w$]*\s*\)|[\w$]+)\s*=>\s*\{\s*\}\s*\)/,
    why: "An empty catch hides failures. The system keeps running in a wrong state and nobody can debug why.",
    recommendation: "Handle the error, or at minimum log it with context and rethrow when the caller must know.",
    example: "try {\n  await sync();\n} catch (error) {\n  logger.error({ error }, \"sync failed\");\n  throw error;\n}"
  },
  {
    id: "bare-except", category: "bug", severity: "medium", languages: PY,
    title: "Bare except clause",
    regex: /^\s*except\s*:\s*(#.*)?$/,
    why: "A bare except also catches KeyboardInterrupt and SystemExit and hides programming errors.",
    recommendation: "Catch the specific exceptions you can handle.",
    example: "try:\n    value = int(raw)\nexcept ValueError:\n    logger.warning(\"invalid number: %r\", raw)"
  },
  {
    id: "mutable-default", category: "bug", severity: "medium", languages: PY,
    title: "Mutable default argument",
    regex: /^\s*(async\s+)?def\s+\w+\s*\([^)]*=\s*(\[\s*\]|\{\s*\})/,
    why: "The default list or dict is created once and shared between calls, so data leaks from one call to the next.",
    recommendation: "Default to None and create the object inside the function.",
    example: "def add(item, items=None):\n    items = [] if items is None else items\n    items.append(item)\n    return items"
  },

  // ─── Performance ──────────────────────────────────────────────────────────
  {
    id: "sync-io-handler", category: "performance", severity: "medium", languages: JS, serverOnly: true,
    title: "Blocking synchronous I/O in server code",
    regex: /\b(readFileSync|writeFileSync|readdirSync|execSync|pbkdf2Sync|scryptSync|hashSync|compareSync)\s*\(/,
    why: "Synchronous calls block Node's single event loop, so every other request waits until this one finishes.",
    recommendation: "Use the promise-based API, or do the work once at startup instead of per request.",
    example: "const data = await fs.promises.readFile(file, \"utf-8\");"
  },
  {
    id: "select-star", category: "performance", severity: "low", languages: [...JS, ...PY, "php", "java", "go", "ruby", "sql"],
    title: "SELECT * fetches every column",
    regex: /["'`]\s*SELECT\s+\*\s+FROM\s/i,
    why: "Fetching unused columns wastes bandwidth and memory, prevents index-only scans and can leak sensitive fields.",
    recommendation: "List the columns the caller actually needs and paginate large results.",
    example: "SELECT id, name, created_at FROM orders WHERE user_id = $1 LIMIT 50"
  },
  {
    id: "full-lodash", category: "performance", severity: "low", languages: JS,
    title: "Whole utility library imported",
    regex: /^\s*import\s+(_|\*\s+as\s+_)\s+from\s+["']lodash["']|^\s*import\s+moment\s+from\s+["']moment["']/,
    why: "Importing the whole package inflates the client bundle and slows page loads.",
    recommendation: "Import single functions, and replace moment with a lighter date library.",
    example: "import debounce from \"lodash/debounce\";\nimport { format } from \"date-fns\";"
  }
];

const MAX_REPORTED_LINES = 8;

function snippetAt(lines, index) {
  return lines
    .slice(Math.max(0, index - 1), index + 2)
    .join("\n")
    .slice(0, 600);
}

function finding(rule, file, line, evidence, extra = {}) {
  return {
    ruleId: rule.id,
    category: rule.category,
    severity: rule.severity,
    title: rule.title,
    file,
    line,
    evidence,
    description: rule.why,
    recommendation: rule.recommendation,
    suggestedCode: rule.example || "",
    effort: rule.effort || "small",
    source: "static",
    confidence: "verified",
    ...extra
  };
}

const isServerFile = (path, content) =>
  !/\.(config|setup)\.\w+$|(^|\/)(scripts?|bin|build|tools|migrations?|seeds?)\//i.test(path) &&
  /(controller|route|handler|service|middleware|server|api)/i.test(path) &&
  !/from\s+["']react["']/.test(content);

function runLineRules(file) {
  const language = selector.languageOf(file.path);
  if (!selector.CODE_LANGUAGES.has(language) && language !== "yaml" && language !== "docker") return [];
  if (NON_RUNTIME.test(file.path) || selector.isTestFile(file.path)) return [];

  const lines = file.content.split("\n");
  const server = isServerFile(file.path, file.content);
  const results = [];

  for (const rule of LINE_RULES) {
    if (!rule.languages.includes(language) || (rule.serverOnly && !server)) continue;
    const hits = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      // Minified lines produce meaningless matches.
      if (line.length > 600 || COMMENT_LINE.test(line)) continue;
      if (rule.regex.test(line)) hits.push(i);
    }
    if (!hits.length) continue;

    const others = hits.slice(1, MAX_REPORTED_LINES).map(i => i + 1);
    const note = others.length ? ` Also on line${others.length > 1 ? "s" : ""} ${others.join(", ")}${hits.length > MAX_REPORTED_LINES ? " and more" : ""}.` : "";
    results.push(finding(rule, file.path, hits[0] + 1, snippetAt(lines, hits[0]), { description: rule.why + note }));
  }

  return results;
}

// ─── Multi-line and whole-file checks ───────────────────────────────────────

const AWAIT_IN_LOOP = {
  id: "query-in-loop", category: "performance", severity: "medium",
  title: "Database or network call inside a loop (N+1)",
  why: "Each iteration waits for its own round trip, so latency grows linearly with the amount of data and the database is flooded with small queries.",
  recommendation: "Fetch everything in one query, or run independent calls concurrently with a sensible limit.",
  example: "const users = await User.find({ _id: { $in: ids } });\nconst byId = new Map(users.map(u => [String(u._id), u]));",
  effort: "medium"
};

const REMOTE_CALL = /await\s+[\w.$]*\.(find|findOne|findById|findUnique|findMany|findAll|query|execute|aggregate|save|create|update|updateOne|insertOne|delete|deleteOne|get|post|put)\s*\(|await\s+(fetch|axios)\b/;
const LOOP_START = /^\s*(for\s*(await\s*)?\(|while\s*\()|\.(map|forEach)\s*\(\s*async\b/;

function findAwaitInLoop(file) {
  const language = selector.languageOf(file.path);
  if (!["javascript", "jsx", "typescript", "tsx"].includes(language) || selector.isTestFile(file.path)) return [];
  const lines = file.content.split("\n");

  for (let i = 0; i < lines.length; i++) {
    if (!LOOP_START.test(lines[i]) || COMMENT_LINE.test(lines[i])) continue;
    // `.map(async` run under Promise.all is the recommended concurrent form.
    if (/\.map\s*\(\s*async\b/.test(lines[i])) continue;
    // Pagination loops fetch one page at a time by design.
    if (/\bpage\b|cursor|offset|retry|attempt/i.test(lines[i])) continue;

    let depth = 0;
    let opened = false;
    for (let j = i; j < Math.min(lines.length, i + 60); j++) {
      if (REMOTE_CALL.test(lines[j]) && (opened || j === i)) {
        return [finding(AWAIT_IN_LOOP, file.path, j + 1, snippetAt(lines, j))];
      }
      for (const ch of lines[j]) {
        if (ch === "{") { depth++; opened = true; }
        else if (ch === "}") depth--;
      }
      if (opened && depth <= 0) break;
    }
  }
  return [];
}

function fileSizeFinding(file) {
  const language = selector.languageOf(file.path);
  if (!selector.CODE_LANGUAGES.has(language) || selector.isTestFile(file.path) || ["sql", "markup"].includes(language)) return [];
  const count = file.content.split("\n").length;
  if (count < 500) return [];

  return [finding({
    id: "large-file", category: "quality", severity: count >= 900 ? "medium" : "low",
    title: "Oversized file",
    why: `This file has ${count} lines. Large files mix responsibilities, are hard to review and cause frequent merge conflicts.`,
    recommendation: "Split it by responsibility: move types, helpers, data access and UI sub-parts into focused modules.",
    effort: count >= 900 ? "large" : "medium"
  }, file.path, 1, "")];
}

const AGGREGATE_RULES = [
  {
    id: "debug-logging", category: "quality", severity: "low", languages: JS,
    regex: /\bconsole\.(log|debug)\s*\(/, minimum: 8,
    title: "Debug logging left in application code",
    why: "Scattered console.log calls add noise, can leak sensitive data and give no log levels or structure in production.",
    recommendation: "Adopt a structured logger with levels and remove temporary debugging output.",
    example: "const logger = require(\"pino\")({ level: process.env.LOG_LEVEL || \"info\" });\nlogger.info({ userId }, \"user signed in\");"
  },
  {
    id: "todo-debt", category: "quality", severity: "low", languages: null,
    regex: /(\/\/|#|\/\*|\*)\s*(TODO|FIXME|HACK|XXX)\b/, minimum: 5,
    title: "Unresolved TODO/FIXME markers",
    why: "Many open markers indicate known gaps that are not tracked or scheduled.",
    recommendation: "Turn each marker into a tracked issue with an owner, then fix or delete it."
  },
  {
    id: "any-type", category: "quality", severity: "low", languages: ["typescript", "tsx"],
    regex: /(:\s*any\b|\bas\s+any\b)/, minimum: 8,
    title: "Frequent use of the any type",
    why: "any switches off type checking, so mistakes the compiler would catch reach production.",
    recommendation: "Declare real interfaces, or use unknown and narrow it before use. Enable strict mode.",
    example: "function parse(input: unknown): User {\n  return userSchema.parse(input);\n}"
  }
];

function runAggregateRules(files) {
  return AGGREGATE_RULES.flatMap(rule => {
    const hits = [];
    for (const file of files) {
      const language = selector.languageOf(file.path);
      if (rule.languages && !rule.languages.includes(language)) continue;
      if (!selector.CODE_LANGUAGES.has(language) || selector.isTestFile(file.path)) continue;
      if (/(^|\/)(scripts?|bin|tools|seeds?)\//i.test(file.path)) continue;
      file.content.split("\n").forEach((line, i) => {
        if (rule.regex.test(line)) hits.push({ file: file.path, line: i + 1, text: line.trim() });
      });
    }
    if (hits.length < rule.minimum) return [];

    const perFile = hits.reduce((m, h) => m.set(h.file, (m.get(h.file) || 0) + 1), new Map());
    const top = [...perFile].sort((a, b) => b[1] - a[1]).slice(0, 5);
    const worst = hits.find(h => h.file === top[0][0]);
    return [finding(rule, worst.file, worst.line, worst.text.slice(0, 200), {
      description: `${rule.why} Found ${hits.length} occurrences across ${perFile.size} file(s), most in ${top.map(([f, n]) => `${f} (${n})`).join(", ")}.`,
      effort: "medium"
    })];
  });
}

function secretFindings(file, hits) {
  const test = selector.isTestFile(file.path) || NON_RUNTIME.test(file.path);
  const types = [...new Set(hits.map(h => h.type))];
  return [finding({
    id: "hardcoded-secret", category: "security", severity: test ? "low" : "critical",
    title: `Hardcoded secret committed to the repository (${types.join(", ")})`,
    why: `${hits.length} credential value(s) are written directly in the source (line${hits.length > 1 ? "s" : ""} ${hits.slice(0, MAX_REPORTED_LINES).map(h => h.line).join(", ")}). Anyone who can read the repository, including its history, can use them. The values are masked here and were not sent to any AI provider.`,
    recommendation: "Revoke and rotate the credential now, load it from an environment variable or secret manager, and purge it from git history.",
    example: "const apiKey = process.env.SERVICE_API_KEY;\nif (!apiKey) throw new Error(\"SERVICE_API_KEY is not set\");"
  }, file.path, hits[0].line, file.content.split("\n")[hits[0].line - 1]?.trim().slice(0, 300) || "")];
}

// ─── Project-level checks ───────────────────────────────────────────────────

const project = (rule, file = "", extra) => finding(rule, file, null, "", extra);

function runProjectChecks({ allPaths, files, truncated }) {
  const paths = allPaths.map(p => p.path);
  const has = regex => paths.some(p => regex.test(p));
  const results = [];
  const codeFiles = paths.filter(p => selector.CODE_LANGUAGES.has(selector.languageOf(p)) && !/(^|\/)(node_modules|vendor|dist|build)\//.test(p));

  for (const path of paths.filter(p => selector.isEnvFile(p) && !/node_modules/.test(p)).slice(0, 5)) {
    results.push(project({
      id: "env-committed", category: "security", severity: "critical",
      title: "Environment file committed to the repository",
      why: `${path} is tracked in git. Environment files usually hold database passwords and API keys that become public with the repository.`,
      recommendation: "Remove the file from git, add it to .gitignore, rotate every value it contained and commit a .env.example with empty values.",
      example: "git rm --cached .env\necho \".env\" >> .gitignore"
    }, path));
  }

  if (!has(/(^|\/)\.gitignore$/i)) {
    results.push(project({
      id: "no-gitignore", category: "quality", severity: "medium", title: "No .gitignore file",
      why: "Without it, dependencies, build output and secret files are easily committed by accident.",
      recommendation: "Add a .gitignore for your stack.", example: "node_modules/\ndist/\n.env\n*.log"
    }));
  }

  if (codeFiles.length >= 5 && !truncated && !paths.some(selector.isTestFile)) {
    results.push(project({
      id: "no-tests", category: "quality", severity: "medium", title: "No automated tests",
      why: "With no tests, every change risks silently breaking existing behaviour and refactoring becomes unsafe.",
      recommendation: "Start with tests for authentication, money or data-changing paths, then run them in CI.",
      example: "const { test } = require(\"node:test\");\nconst assert = require(\"node:assert\");\n\ntest(\"rejects an empty email\", () => {\n  assert.throws(() => validateEmail(\"\"));\n});",
      effort: "large"
    }));
  }

  if (codeFiles.length >= 5 && !has(/^\.github\/workflows\/.+\.ya?ml$|^\.gitlab-ci\.yml$|^\.circleci\/|(^|\/)Jenkinsfile$|^azure-pipelines\.yml$|^\.travis\.yml$/)) {
    results.push(project({
      id: "no-ci", category: "quality", severity: "low", title: "No continuous integration pipeline",
      why: "Nothing automatically builds and tests changes before they are merged.",
      recommendation: "Add a workflow that installs, lints, tests and builds on every pull request.",
      example: "# .github/workflows/ci.yml\non: [pull_request]\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: actions/setup-node@v4\n        with: { node-version: 22 }\n      - run: npm ci && npm test && npm run build"
    }));
  }

  if (!has(/^readme(\.\w+)?$/i)) {
    results.push(project({
      id: "no-readme", category: "quality", severity: "low", title: "No README",
      why: "New contributors cannot tell what the project does or how to run it.",
      recommendation: "Document purpose, setup, environment variables, scripts and architecture."
    }));
  }

  if (!has(/^(license|licence|copying)(\.\w+)?$/i)) {
    results.push(project({
      id: "no-license", category: "quality", severity: "low", title: "No license file",
      why: "Without a license others have no legal permission to use or contribute to the code.",
      recommendation: "Add a LICENSE file, or state clearly that the project is proprietary."
    }));
  }

  const manifests = files.filter(f => /(^|\/)package\.json$/.test(f.path) && !/node_modules/.test(f.path));
  if (manifests.length && !has(/(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|npm-shrinkwrap\.json)$/)) {
    results.push(project({
      id: "no-lockfile", category: "architecture", severity: "medium", title: "No dependency lockfile",
      why: "Installs resolve different versions on each machine, so builds are not reproducible and a bad release can slip in unnoticed.",
      recommendation: "Commit the lockfile and install with npm ci (or the equivalent) in CI and production.",
      example: "npm install\ngit add package-lock.json"
    }, manifests[0].path));
  }

  for (const manifest of manifests) {
    let pkg;
    try { pkg = JSON.parse(manifest.content); } catch { continue; }
    const deps = { ...pkg.dependencies, ...pkg.devDependencies };
    if (!deps.express) continue;
    const missing = [
      !deps.helmet && "security headers (helmet)",
      !Object.keys(deps).some(d => /rate-?limit/i.test(d)) && "rate limiting (express-rate-limit)"
    ].filter(Boolean);
    if (missing.length) {
      results.push(project({
        id: "express-hardening", category: "security", severity: "medium",
        title: "Express app is missing baseline hardening",
        why: `The manifest has no dependency providing ${missing.join(" or ")}. That leaves login endpoints open to brute force and responses without protective headers.`,
        recommendation: "Add both near the top of the middleware chain, with a stricter limit on authentication routes.",
        example: "app.use(helmet());\napp.use(\"/api/auth\", rateLimit({ windowMs: 15 * 60_000, limit: 30 }));"
      }, manifest.path));
    }
  }

  for (const file of files.filter(f => selector.languageOf(f.path) === "docker").slice(0, 5)) {
    const lines = file.content.split("\n");
    const from = lines.findIndex(l => /^\s*FROM\s+\S+(:latest\b|(?![^\s]*[:@])(?=\s|$))/i.test(l) && !/^\s*FROM\s+scratch/i.test(l));
    if (from !== -1 && !/\bAS\s+\w+/i.test(lines[from].replace(/^\s*FROM\s+/i, "").split(/\s+/)[0])) {
      results.push(finding({
        id: "docker-latest", category: "architecture", severity: "low", title: "Docker base image is not pinned",
        why: "An untagged or :latest image changes underneath you, breaking builds or introducing vulnerabilities without any code change.",
        recommendation: "Pin a specific version, ideally a slim variant.", example: "FROM node:22.12-alpine"
      }, file.path, from + 1, lines[from]));
    }
    if (!lines.some(l => /^\s*USER\s+(?!root\b|0\b)\S+/i.test(l))) {
      results.push(project({
        id: "docker-root", category: "security", severity: "medium", title: "Container runs as root",
        why: "If the application is compromised, the attacker gets root inside the container, which makes escaping it far easier.",
        recommendation: "Switch to an unprivileged user before the start command.", example: "USER node\nCMD [\"node\", \"server.js\"]"
      }, file.path));
    }
  }

  return results;
}

// ─── Import graph: circular dependencies ────────────────────────────────────

const IMPORT_RE = /(?:^\s*(?:import|export)\s+(?!type\s)(?:[\w*{}\s,$]+\s+from\s+)?|require\s*\(\s*)["'](\.{1,2}\/[^"']+|@\/[^"']+)["']/gm;
const RESOLVE_SUFFIXES = ["", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", "/index.ts", "/index.tsx", "/index.js", "/index.jsx"];

function normalize(parts) {
  const out = [];
  for (const part of parts) {
    if (part === "..") out.pop();
    else if (part !== "." && part !== "") out.push(part);
  }
  return out.join("/");
}

function buildImportGraph(files) {
  const known = new Set(files.map(f => f.path));
  const graph = new Map();

  for (const file of files) {
    if (!["javascript", "jsx", "typescript", "tsx"].includes(selector.languageOf(file.path))) continue;
    const dir = file.path.split("/").slice(0, -1);
    const targets = new Set();

    for (const [, spec] of file.content.matchAll(IMPORT_RE)) {
      let base;
      if (spec.startsWith("@/")) {
        // The common alias for the nearest src/ directory.
        const srcIndex = dir.lastIndexOf("src");
        if (srcIndex === -1) continue;
        base = normalize([...dir.slice(0, srcIndex + 1), ...spec.slice(2).split("/")]);
      } else {
        base = normalize([...dir, ...spec.split("/")]);
      }
      const bare = base.replace(/\.(js|jsx|mjs|cjs)$/, "");
      const hit = [...RESOLVE_SUFFIXES.map(s => base + s), ...RESOLVE_SUFFIXES.map(s => bare + s)].find(c => known.has(c));
      if (hit && hit !== file.path) targets.add(hit);
    }
    graph.set(file.path, [...targets]);
  }

  return graph;
}

/** Tarjan's strongly connected components; any component larger than one is a cycle. */
function findCycles(graph) {
  const index = new Map();
  const low = new Map();
  const stack = [];
  const onStack = new Set();
  const cycles = [];
  let counter = 0;

  const visit = root => {
    // Iterative so a long import chain cannot overflow the call stack.
    const work = [{ node: root, next: 0 }];
    while (work.length) {
      const frame = work[work.length - 1];
      const { node } = frame;
      if (frame.next === 0) {
        index.set(node, counter);
        low.set(node, counter++);
        stack.push(node);
        onStack.add(node);
      }
      const edges = graph.get(node) || [];
      if (frame.next < edges.length) {
        const target = edges[frame.next++];
        if (!index.has(target)) work.push({ node: target, next: 0 });
        else if (onStack.has(target)) low.set(node, Math.min(low.get(node), index.get(target)));
        continue;
      }
      work.pop();
      const parent = work[work.length - 1]?.node;
      if (parent) low.set(parent, Math.min(low.get(parent), low.get(node)));
      if (low.get(node) === index.get(node)) {
        const component = [];
        let member;
        do {
          member = stack.pop();
          onStack.delete(member);
          component.push(member);
        } while (member !== node);
        if (component.length > 1) cycles.push(component.sort());
      }
    }
  };

  for (const node of graph.keys()) if (!index.has(node)) visit(node);
  return cycles;
}

function cycleFindings(files) {
  return findCycles(buildImportGraph(files))
    .sort((a, b) => b.length - a.length)
    .slice(0, 5)
    .map(members => finding({
      id: "circular-dependency", category: "architecture", severity: members.length > 3 ? "high" : "medium",
      title: `Circular dependency between ${members.length} modules`,
      why: `These modules import each other: ${members.slice(0, 8).join(" → ")}${members.length > 8 ? " …" : ""}. Cycles cause undefined values at load time and make modules impossible to test or reuse separately.`,
      recommendation: "Move the shared pieces into a new module both sides can import, or pass the dependency in as a parameter.",
      example: "// shared/types.ts holds what both need\n// a.ts -> shared, b.ts -> shared (no a <-> b)",
      effort: "medium"
    }, members[0], null, ""));
}

/**
 * @param files     readable files, already redacted
 * @param secrets   Map<path, hits[]> from redaction
 */
function runStaticAnalysis({ files, allPaths, secrets = new Map(), truncated = false }) {
  const source = files.filter(f => !selector.isEnvFile(f.path) && !selector.isLockfile(f.path));
  const byPath = new Map(files.map(f => [f.path, f]));

  return [
    ...[...secrets]
      .filter(([path]) => !selector.isEnvFile(path) && byPath.has(path))
      .flatMap(([path, hits]) => secretFindings(byPath.get(path), hits)),
    ...runProjectChecks({ allPaths, files, truncated }),
    ...source.flatMap(runLineRules),
    ...source.flatMap(findAwaitInLoop),
    ...source.flatMap(fileSizeFinding),
    ...runAggregateRules(source),
    ...cycleFindings(source)
  ];
}

module.exports = { runStaticAnalysis, runLineRules, findAwaitInLoop, buildImportGraph, findCycles };

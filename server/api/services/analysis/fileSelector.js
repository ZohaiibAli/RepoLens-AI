// api/services/analysis/fileSelector.js
//
// Decides which repository files are worth reading, and which of those matter most
// when the AI review budget cannot cover everything.

const LANGUAGES = {
  js: "javascript", jsx: "jsx", mjs: "javascript", cjs: "javascript",
  ts: "typescript", tsx: "tsx", py: "python", go: "go", java: "java",
  kt: "kotlin", rb: "ruby", php: "php", cs: "csharp", rs: "rust", swift: "swift",
  c: "c", h: "c", cpp: "cpp", cc: "cpp", hpp: "cpp", scala: "scala", dart: "dart",
  ex: "elixir", exs: "elixir", sh: "bash", sql: "sql", vue: "markup", svelte: "markup",
  html: "markup", ejs: "markup", css: "css", scss: "css", yml: "yaml", yaml: "yaml",
  json: "json", toml: "toml", xml: "markup", gradle: "groovy", prisma: "prisma",
  graphql: "graphql", tf: "hcl", md: "markdown", txt: "text"
};

const CODE_LANGUAGES = new Set([
  "javascript", "jsx", "typescript", "tsx", "python", "go", "java", "kotlin", "ruby",
  "php", "csharp", "rust", "swift", "c", "cpp", "scala", "dart", "elixir", "bash",
  "sql", "prisma", "graphql", "hcl", "markup"
]);

const SKIP_DIRS = /(^|\/)(node_modules|\.git|dist|build|out|vendor|coverage|\.next|\.nuxt|target|bin|obj|__pycache__|\.venv|venv|env|Pods|\.idea|\.vscode|\.cache|public\/assets|static\/vendor|third_party)\//i;
const SKIP_FILES = /(\.min\.(js|css)|\.bundle\.js|\.map|\.lock|package-lock\.json|pnpm-lock\.yaml|composer\.lock|\.snap|\.d\.ts)$/i;
const ENV_FILE = /(^|\/)\.env(\.(?!example|sample|template|dist|defaults)[\w.-]+)?$/i;
const TEST_FILE = /(^|\/)(tests?|__tests__|spec|e2e|cypress|fixtures|__mocks__)\/|\.(test|spec)\.\w+$|_test\.(go|py)$|(^|\/)test_\w+\.py$/i;

const MAX_FILE_BYTES = 200 * 1024;
const LOCKFILE_MAX_BYTES = 8 * 1024 * 1024;

const basename = path => path.slice(path.lastIndexOf("/") + 1);

function languageOf(path) {
  const name = basename(path).toLowerCase();
  if (name === "dockerfile" || name.startsWith("dockerfile.")) return "docker";
  if (name === "makefile") return "makefile";
  if (name === "gemfile") return "ruby";
  const dot = name.lastIndexOf(".");
  return dot === -1 ? null : LANGUAGES[name.slice(dot + 1)] || null;
}

const isEnvFile = path => ENV_FILE.test(path);
const isTestFile = path => TEST_FILE.test(path);
const isLockfile = path => basename(path) === "package-lock.json";

/** Whether the file's content should be read at all. */
function isReadable(path, size) {
  if (SKIP_DIRS.test(`${path}`)) return false;
  // The lockfile is not reviewed, but gives exact versions for the dependency audit.
  if (isLockfile(path)) return size <= LOCKFILE_MAX_BYTES;
  if (size > MAX_FILE_BYTES) return false;
  if (isEnvFile(path)) return true;
  if (SKIP_FILES.test(path)) return false;
  return languageOf(path) !== null || /(^|\/)(\.gitignore|requirements[\w-]*\.txt)$/i.test(path);
}

const HOT_PATHS = [
  [/auth|login|session|token|jwt|password|crypt|security|permission|acl/i, 40],
  [/payment|billing|checkout|upload/i, 30],
  [/controller|route|router|api|handler|endpoint|resolver|webhook/i, 28],
  [/middleware|guard|interceptor/i, 24],
  [/service|usecase|domain|worker|job|queue/i, 20],
  [/model|schema|entity|repository|dao|migration|database|(^|\/)db/i, 20],
  [/(^|\/)(index|main|app|server)\.\w+$/i, 18],
  [/config|setting/i, 12],
  [/hook|context|store|reducer|util|helper|lib/i, 10],
  [/component|page|view|screen/i, 8]
];

/** Higher means "review this first". */
function priorityOf(path, size) {
  const language = languageOf(path);
  let score = CODE_LANGUAGES.has(language) ? 50 : language === "docker" ? 35 : 5;
  if (["css", "markdown", "text", "json"].includes(language)) score = 2;
  for (const [pattern, weight] of HOT_PATHS) {
    if (pattern.test(path)) score += weight;
  }
  // Mid-sized files carry the most logic; tiny re-export stubs carry none.
  score += Math.min(15, Math.floor(size / 1500));
  if (size < 150) score -= 20;
  if (isTestFile(path)) score -= 45;
  if (/(^|\/)(examples?|docs?|demo|samples?|scripts?|seeds?)\//i.test(path)) score -= 25;
  return score;
}

/** Source worth handing to the model; data and prose files are context at most. */
function isReviewable(path) {
  const language = languageOf(path);
  return CODE_LANGUAGES.has(language) || language === "docker" || (language === "yaml" && /compose|workflow|\.github|k8s|deploy/i.test(path));
}

module.exports = {
  CODE_LANGUAGES,
  MAX_FILE_BYTES,
  languageOf,
  isReadable,
  isReviewable,
  isEnvFile,
  isTestFile,
  isLockfile,
  priorityOf,
  basename
};

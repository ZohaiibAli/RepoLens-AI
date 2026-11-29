// api/services/analysis/secrets.js
//
// Finds hardcoded credentials and masks them. Masking happens before source is
// stored or sent to any AI provider, so a leaked key is reported without being
// copied anywhere new.

const MASK = "[REDACTED_SECRET]";

const PATTERNS = [
  { type: "AWS access key", regex: /\b(AKIA|ASIA)[0-9A-Z]{16}\b/g },
  { type: "GitHub token", regex: /\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{50,})\b/g },
  { type: "Google API key", regex: /\bAIza[0-9A-Za-z_-]{35}/g },
  { type: "Slack token", regex: /\bxox[abprs]-[A-Za-z0-9-]{10,}/g },
  { type: "Stripe live key", regex: /\b[sr]k_live_[0-9A-Za-z]{16,}/g },
  { type: "AI provider API key", regex: /\b(sk-(proj-|ant-|or-v1-)?[A-Za-z0-9_-]{24,}|gsk_[A-Za-z0-9]{30,})/g },
  { type: "SendGrid API key", regex: /\bSG\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{30,}/g },
  { type: "JSON Web Token", regex: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g },
  // Only the password portion of a connection string is the secret.
  { type: "database connection password", regex: /(?<=\b(?:mongodb(?:\+srv)?|postgres(?:ql)?|mysql|redis|rediss|amqps?):\/\/[^\s:@/'"`]*:)(?!\$\{|<)[^\s@'"`]{3,}(?=@)/g }
];

// name = "value" style assignments, in code, YAML or env files.
const ASSIGNMENT = /\b[\w.-]*(?:api[_-]?key|apikey|secret|client[_-]?secret|access[_-]?token|auth[_-]?token|private[_-]?key|passwd|password|pwd)[\w.-]*["']?\s*(?::|=|=>)\s*(["'`])((?:(?!\1)[^\\\n]){8,})\1/gi;

// Values that look like a credential assignment but are obviously not a credential.
const PLACEHOLDER = /^(\$\{|<|\{\{|%|\^|process\.env|os\.environ|env\()|your[_-]|change[_-]?me|example|sample|dummy|placeholder|xxxx|\*{4,}|^(password|secret|token)([-_]\w+|\w{0,6})$|\s|^https?:\/\/|^\.{0,2}\/|^\[REDACTED/i;
// Case matters here: env variable names (JWT_SECRET) and dotted lookup keys (auth.secret).
const IDENTIFIER = /^([A-Z]+(_[A-Z0-9]+)+|[a-zA-Z]+(\.[a-zA-Z]+)+)$/;

const PRIVATE_KEY = /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g;

const lineAt = (content, index) => {
  let line = 1;
  for (let i = content.indexOf("\n"); i !== -1 && i < index; i = content.indexOf("\n", i + 1)) line++;
  return line;
};

/** Returns `{ content, hits }` with line numbering preserved. */
function redactSecrets(original) {
  const hits = [];
  let content = original;

  content = content.replace(PRIVATE_KEY, (match, _end, offset) => {
    // A bare header inside a string comparison or doc is not a key.
    if (match.split("\n").length < 3 && match.length < 120) return match;
    hits.push({ type: "private key", line: lineAt(content, offset) });
    return MASK + "\n".repeat(match.split("\n").length - 1);
  });

  for (const { type, regex } of PATTERNS) {
    const source = content;
    content = source.replace(regex, (...args) => {
      const offset = args[args.length - 2];
      hits.push({ type, line: lineAt(source, offset) });
      return MASK;
    });
  }

  const source = content;
  content = source.replace(ASSIGNMENT, (match, quote, value, offset) => {
    if (value.includes(MASK) || PLACEHOLDER.test(value) || IDENTIFIER.test(value)) return match;
    if (quote === "`" && value.includes("${")) return match;
    hits.push({ type: "hardcoded credential", line: lineAt(source, offset) });
    return match.replace(value, MASK);
  });

  return { content, hits };
}

/** An env file is nothing but secrets: keep the variable names, drop every value. */
function redactEnvFile(content) {
  return content
    .split("\n")
    .map(line => line.replace(/^(\s*(?:export\s+)?[\w.-]+\s*=)\s*\S.*$/, `$1${MASK}`))
    .join("\n");
}

module.exports = { redactSecrets, redactEnvFile, MASK };

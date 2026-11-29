// api/services/analysis/findings.js
//
// Normalizes, verifies, de-duplicates, ranks and scores findings from all sources.
const crypto = require("crypto");

const CATEGORIES = ["bug", "security", "performance", "quality", "architecture"];
const SEVERITIES = ["critical", "high", "medium", "low"];
const EFFORTS = ["small", "medium", "large"];
const SEVERITY_WEIGHT = { critical: 25, high: 12, medium: 5, low: 1.5 };
// How much one category's score contributes to the overall number.
const SCORE_WEIGHT = { security: 0.3, bug: 0.25, performance: 0.15, quality: 0.15, architecture: 0.15 };

const CATEGORY_ALIASES = {
  bugs: "bug", reliability: "bug", correctness: "bug",
  vulnerability: "security", perf: "performance",
  "code quality": "quality", "code-quality": "quality", maintainability: "quality",
  design: "architecture", scalability: "architecture"
};

const clip = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const squash = line => line.replace(/^\s*\d+\s*\|\s?/, "").replace(/\s+/g, " ").trim();

/**
 * Confirms that the code a model quoted really exists in the file it named, and
 * corrects the line number from the quote. Returns null when it cannot be found.
 */
function locateEvidence(content, evidence, claimedLine) {
  const quoted = String(evidence || "").split("\n").map(squash).filter(l => l.length >= 6);
  if (!quoted.length) return null;

  const lines = content.split("\n").map(squash);
  // Try the longest quoted line first: it is the most specific anchor.
  for (const needle of [...quoted].sort((a, b) => b.length - a.length)) {
    const matches = [];
    lines.forEach((line, i) => {
      if (line.includes(needle)) matches.push(i + 1);
    });
    if (matches.length) {
      const target = Number(claimedLine) || 1;
      return matches.reduce((best, n) => (Math.abs(n - target) < Math.abs(best - target) ? n : best));
    }
  }
  return null;
}

/** Turns one raw model entry into a finding, or null if it cannot be trusted. */
function fromModel(raw, filesByPath) {
  if (!raw || typeof raw !== "object") return null;
  const category = String(raw.category || "").toLowerCase().trim();
  const resolved = CATEGORIES.includes(category) ? category : CATEGORY_ALIASES[category];
  const severity = String(raw.severity || "").toLowerCase().trim();
  const title = clip(raw.title, 160);
  const description = clip(raw.why || raw.description || raw.explanation, 2500);
  const recommendation = clip(raw.recommendation || raw.fix || raw.suggestion, 2500);
  const path = clip(raw.file, 400).replace(/^\.?\//, "");
  const content = filesByPath.get(path);
  if (!resolved || !title || !description || !recommendation || content === undefined) return null;

  const line = locateEvidence(content, raw.evidence, raw.line);
  if (!line) return null;

  const lines = content.split("\n");
  const span = Math.max(1, Math.min(8, String(raw.evidence).split("\n").length));
  return {
    ruleId: "ai-review",
    category: resolved,
    severity: SEVERITIES.includes(severity) ? severity : severity === "moderate" ? "medium" : "low",
    title,
    file: path,
    line,
    // Quote the file itself rather than the model's retyping of it.
    evidence: lines.slice(line - 1, line - 1 + span).join("\n").slice(0, 900),
    description,
    recommendation,
    suggestedCode: clip(raw.suggestedCode || raw.suggested_code || raw.example, 4000),
    effort: EFFORTS.includes(raw.effort) ? raw.effort : "medium",
    source: "ai",
    confidence: "verified"
  };
}

function fingerprint(f) {
  // A model words the same problem differently on every run, so AI findings are
  // identified by the code they point at; rule findings by the rule that fired.
  let subject;
  if (f.source === "ai") subject = squash(String(f.evidence || f.title).split("\n")[0]);
  else if (["vulnerable-dependency", "abandoned-dependency"].includes(f.ruleId)) subject = `${f.ruleId}:${f.title}`;
  else subject = f.ruleId;
  return crypto.createHash("sha1").update(`${f.category}|${f.file}|${subject}`).digest("hex").slice(0, 20);
}

const rank = f => SEVERITIES.indexOf(f.severity);

/** Drops repeats, preferring the AI write-up when it describes the same spot as a rule. */
function dedupe(findings) {
  const ordered = [...findings].sort((a, b) => (a.source === "ai" ? 0 : 1) - (b.source === "ai" ? 0 : 1) || rank(a) - rank(b));
  const kept = [];
  const prints = new Set();

  for (const f of ordered) {
    const print = fingerprint(f);
    if (prints.has(print)) continue;
    const overlap = f.line && kept.find(k => k.file === f.file && k.category === f.category && k.line && Math.abs(k.line - f.line) <= 2);
    if (overlap) {
      // Two rules or write-ups on the same lines: keep one, at the higher severity.
      if (rank(f) < rank(overlap)) overlap.severity = f.severity;
      continue;
    }
    prints.add(print);
    kept.push({ ...f, fingerprint: print });
  }

  return kept.sort((a, b) => rank(a) - rank(b) || CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category));
}

/** 100 with nothing open, falling with diminishing effect as problems accumulate. */
function categoryScore(findings) {
  const penalty = findings.reduce((sum, f) => sum + (SEVERITY_WEIGHT[f.severity] || 0), 0);
  return Math.round(100 * Math.exp(-penalty / 90));
}

/**
 * @param findings        all findings; only open ones count
 * @param architectureAi  0-100 average from the AI architecture review, if any
 */
function computeScores(findings, architectureAi) {
  const open = findings.filter(f => (f.status || "open") === "open");
  const scores = {};
  for (const category of CATEGORIES) {
    scores[category] = categoryScore(open.filter(f => f.category === category));
  }
  if (Number.isFinite(architectureAi)) {
    scores.architecture = Math.round((scores.architecture + architectureAi) / 2);
  }
  scores.overall = Math.round(CATEGORIES.reduce((sum, c) => sum + scores[c] * SCORE_WEIGHT[c], 0));
  return scores;
}

function countFindings(findings) {
  const open = findings.filter(f => (f.status || "open") === "open");
  const tally = (key, values) => Object.fromEntries(values.map(v => [v, open.filter(f => f[key] === v).length]));
  return { total: open.length, bySeverity: tally("severity", SEVERITIES), byCategory: tally("category", CATEGORIES) };
}

module.exports = {
  CATEGORIES, SEVERITIES, EFFORTS,
  locateEvidence, fromModel, fingerprint, dedupe, computeScores, countFindings
};

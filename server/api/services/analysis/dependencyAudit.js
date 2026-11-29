// api/services/analysis/dependencyAudit.js
//
// Reads dependency manifests and checks the declared versions against the public
// OSV.dev vulnerability database. Only package names and versions are sent.
const axios = require("axios");
const { basename } = require("./fileSelector");

const OSV = "https://api.osv.dev/v1";
const MAX_PACKAGES = 600;
const MAX_ADVISORIES = 80;
const DETAIL_CONCURRENCY = 8;
const SEVERITY_RANK = { critical: 4, high: 3, medium: 2, low: 1 };

/** First concrete version inside a range such as "^4.17.1" or ">=2.0 <3". */
function baseVersion(range) {
  if (typeof range !== "string" || /^(file|link|workspace|git|https?|npm):/i.test(range)) return null;
  const match = range.match(/(\d+)(\.\d+)?(\.\d+)?(-[\w.]+)?/);
  if (!match) return null;
  return `${match[1]}${match[2] || ".0"}${match[3] || ".0"}${match[4] || ""}`;
}

function lockedVersions(lockContent) {
  const versions = new Map();
  try {
    const lock = JSON.parse(lockContent);
    for (const [key, value] of Object.entries(lock.packages || {})) {
      const name = key.startsWith("node_modules/") ? key.slice("node_modules/".length) : null;
      if (name && !name.includes("node_modules/") && value.version) versions.set(name, value.version);
    }
    for (const [name, value] of Object.entries(lock.dependencies || {})) {
      if (!versions.has(name) && value.version) versions.set(name, value.version);
    }
  } catch {
    // An unreadable lockfile just means falling back to manifest ranges.
  }
  return versions;
}

function parsePackageJson(file, lock) {
  let pkg;
  try { pkg = JSON.parse(file.content); } catch { return []; }
  const locked = lock ? lockedVersions(lock.content) : new Map();

  return [["dependencies", false], ["devDependencies", true]].flatMap(([key, dev]) =>
    Object.entries(pkg[key] || {}).map(([name, range]) => ({
      name,
      declared: String(range),
      version: locked.get(name) || baseVersion(range),
      exact: locked.has(name),
      ecosystem: "npm",
      dev,
      manifest: file.path
    }))
  );
}

function parseRequirements(file) {
  return file.content.split("\n").flatMap(raw => {
    const line = raw.split("#")[0].trim();
    const match = line.match(/^([A-Za-z0-9_.-]+)(\[[^\]]*\])?\s*(.*)$/);
    if (!match || line.startsWith("-")) return [];
    const spec = match[3].split(";")[0].trim();
    const pinned = spec.match(/^===?\s*([\w.+-]+)/);
    return [{
      name: match[1].toLowerCase(),
      declared: spec || "*",
      version: pinned ? pinned[1] : baseVersion(spec),
      exact: !!pinned,
      ecosystem: "PyPI",
      dev: /dev|test/i.test(basename(file.path)),
      manifest: file.path
    }];
  });
}

function parseGoMod(file) {
  return [...file.content.matchAll(/^\s*(?:require\s+)?([\w.-]+\.[a-z]{2,}\/[^\s]+)\s+v([\w.+-]+)(\s*\/\/\s*indirect)?/gm)]
    .map(([, name, version, indirect]) => ({
      name, declared: `v${version}`, version, exact: true, ecosystem: "Go", dev: !!indirect, manifest: file.path
    }));
}

function collectDependencies(files) {
  const byPath = new Map(files.map(f => [f.path, f]));
  const found = files.flatMap(file => {
    if (/(^|\/)node_modules\//.test(file.path)) return [];
    const name = basename(file.path).toLowerCase();
    const dir = file.path.slice(0, file.path.length - name.length);
    if (name === "package.json") return parsePackageJson(file, byPath.get(`${dir}package-lock.json`));
    if (/^requirements[\w-]*\.txt$/.test(name)) return parseRequirements(file);
    if (name === "go.mod") return parseGoMod(file);
    return [];
  });

  const unique = new Map();
  for (const dep of found) {
    const key = `${dep.ecosystem}:${dep.name}@${dep.version}`;
    if (!unique.has(key)) unique.set(key, dep);
  }
  // Runtime dependencies first, so the cap never drops what ships to production.
  return [...unique.values()].sort((a, b) => a.dev - b.dev).slice(0, MAX_PACKAGES);
}

function severityOf(advisory) {
  const label = String(advisory.database_specific?.severity || "").toLowerCase();
  if (label === "critical") return "critical";
  if (label === "high") return "high";
  if (label === "moderate" || label === "medium") return "medium";
  if (label === "low") return "low";
  return "medium";
}

const versionParts = v => String(v).split(/[.+-]/).map(n => parseInt(n, 10) || 0);
function compareVersions(a, b) {
  const x = versionParts(a);
  const y = versionParts(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  }
  return 0;
}

/** Smallest published fix above the installed version, for this package. */
function fixedVersion(advisory, dep) {
  const fixes = (advisory.affected || [])
    .filter(a => a.package?.name?.toLowerCase() === dep.name.toLowerCase())
    .flatMap(a => a.ranges || [])
    .filter(r => r.type !== "GIT")
    .flatMap(r => r.events || [])
    .map(e => e.fixed)
    .filter(v => v && compareVersions(v, dep.version) > 0)
    .sort(compareVersions);
  return fixes[0] || null;
}

async function queryVulnerabilities(dependencies, http = axios) {
  const targets = dependencies.filter(d => d.version);
  if (!targets.length) return new Map();

  const { data } = await http.post(`${OSV}/querybatch`, {
    queries: targets.map(d => ({ package: { name: d.name, ecosystem: d.ecosystem }, version: d.version }))
  }, { timeout: 45000 });

  const hits = new Map();
  (data.results || []).forEach((result, i) => {
    if (result.vulns?.length) hits.set(targets[i], result.vulns.map(v => v.id));
  });

  // Runtime dependencies claim the detail budget first.
  const ids = [...new Set([...hits].sort((a, b) => a[0].dev - b[0].dev).flatMap(([, v]) => v))].slice(0, MAX_ADVISORIES);
  const details = new Map();
  for (let i = 0; i < ids.length; i += DETAIL_CONCURRENCY) {
    await Promise.all(ids.slice(i, i + DETAIL_CONCURRENCY).map(async id => {
      try {
        const res = await http.get(`${OSV}/vulns/${encodeURIComponent(id)}`, { timeout: 20000 });
        details.set(id, res.data);
      } catch {
        // The advisory is still listed by id, just without a description.
      }
    }));
  }

  const result = new Map();
  for (const [dep, depIds] of hits) {
    result.set(dep, depIds.map(id => {
      const advisory = details.get(id);
      return {
        id,
        severity: advisory ? severityOf(advisory) : "medium",
        summary: (advisory?.summary || advisory?.details || "See the advisory for details.").slice(0, 300),
        fixedIn: advisory ? fixedVersion(advisory, dep) : null,
        url: `https://osv.dev/vulnerability/${id}`
      };
    }));
  }
  return result;
}

function upgradeCommand(dep, version) {
  if (dep.ecosystem === "npm") return `npm install ${dep.name}@${version}${dep.dev ? " --save-dev" : ""}`;
  if (dep.ecosystem === "PyPI") return `pip install "${dep.name}>=${version}"   # then update ${dep.manifest}`;
  return `go get ${dep.name}@v${version}`;
}

function vulnerabilityFinding(dep, vulns) {
  const sorted = [...vulns].sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]);
  const worst = sorted[0].severity;
  const fix = sorted.map(v => v.fixedIn).filter(Boolean).sort(compareVersions).pop();
  // A build-only dependency never runs in production, so it ranks one step lower.
  const severity = dep.dev ? ({ critical: "high", high: "medium", medium: "low", low: "low" })[worst] : worst;

  return {
    ruleId: "vulnerable-dependency",
    category: "security",
    severity,
    title: `Vulnerable ${dep.dev ? "development " : ""}dependency: ${dep.name}@${dep.version}`,
    file: dep.manifest,
    line: null,
    evidence: `"${dep.name}": "${dep.declared}"`,
    description: `${vulns.length} known advisor${vulns.length === 1 ? "y" : "ies"}: ${sorted.slice(0, 4).map(v => `${v.id} (${v.severity}): ${v.summary}`).join(" · ")}${dep.exact ? "" : " Version inferred from the declared range; confirm against your installed version."}`,
    recommendation: fix
      ? `Upgrade to ${dep.name} ${fix} or later, then run your tests.`
      : "No fixed version is published. Consider replacing the package or isolating its use.",
    suggestedCode: fix ? upgradeCommand(dep, fix) : "",
    effort: fix && versionParts(fix)[0] !== versionParts(dep.version)[0] ? "medium" : "small",
    source: "dependency",
    confidence: "verified"
  };
}

const ABANDONED = {
  request: "deprecated since 2020; use fetch or axios",
  moment: "in maintenance mode; use date-fns or Luxon",
  "node-sass": "deprecated; use sass",
  tslint: "deprecated; use ESLint",
  "body-parser": "built into Express 4.16+",
  "crypto-js": "no longer maintained; use the built-in crypto module"
};

function hygieneFindings(dependencies) {
  const results = [];
  const loose = dependencies.filter(d => d.ecosystem !== "Go" && /^(\*|latest|x|)$/i.test(d.declared.trim()));
  if (loose.length) {
    results.push({
      ruleId: "unpinned-dependency", category: "architecture", severity: "medium",
      title: "Dependencies without a version constraint",
      file: loose[0].manifest, line: null, evidence: "",
      description: `${loose.slice(0, 12).map(d => d.name).join(", ")} accept any version, so a breaking or malicious release is installed automatically.`,
      recommendation: "Pin a version range for every dependency and commit the lockfile.",
      suggestedCode: "", effort: "small", source: "dependency", confidence: "verified"
    });
  }
  for (const dep of dependencies.filter(d => d.ecosystem === "npm" && ABANDONED[d.name])) {
    results.push({
      ruleId: "abandoned-dependency", category: "quality", severity: "low",
      title: `Outdated dependency: ${dep.name}`,
      file: dep.manifest, line: null, evidence: `"${dep.name}": "${dep.declared}"`,
      description: `${dep.name} is ${ABANDONED[dep.name]}.`,
      recommendation: "Plan a migration to the maintained alternative.",
      suggestedCode: "", effort: "medium", source: "dependency", confidence: "verified"
    });
  }
  return results;
}

async function auditDependencies(files, { http } = {}) {
  const dependencies = collectDependencies(files);
  const warnings = [];
  let vulnerable = new Map();

  try {
    vulnerable = await queryVulnerabilities(dependencies, http);
  } catch {
    warnings.push("The OSV vulnerability database could not be reached, so dependencies were not checked for known vulnerabilities.");
  }

  const list = dependencies.map(d => ({ ...d, vulnerabilities: vulnerable.get(d) || [] }));
  const findings = [
    ...[...vulnerable].map(([dep, vulns]) => vulnerabilityFinding(dep, vulns)),
    ...hygieneFindings(dependencies)
  ];

  return { dependencies: list, findings, warnings, checked: !warnings.length };
}

module.exports = { auditDependencies, collectDependencies, baseVersion, compareVersions };

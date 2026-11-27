// api/utils/repoAnalyzer.js
//
// Structural-heuristic repo analysis: builds an architecture graph (nodes/edges) and
// summary metrics from a repo's file/folder tree + package manifest + optional
// docker-compose.yml. Deliberately does NOT fetch/parse every source file's imports —
// see the plan doc for why (rate limits, scope, honesty about precision).
const YAML = require("yaml");

const FOLDER_ROOTS = ["src", "server", "backend", "app", "lib"];
const CONTAINER_ROOTS = ["apps", "packages", "services", "microservices"];
const IGNORED_TOP_LEVEL = new Set([
  "node_modules", ".git", "dist", "build", ".github", "vendor", "coverage", ".vscode", ".idea"
]);

const LAYER_KEYWORDS = [
  { layer: "API", words: ["gateway", "api", "route", "routes", "controller", "controllers"] },
  { layer: "Database", words: ["model", "models", "schema", "schemas", "db", "database", "repository", "repositories", "dao"] },
  { layer: "Queue", words: ["queue", "kafka", "bus", "event", "events", "worker", "workers", "job", "jobs"] },
  { layer: "Cache", words: ["cache", "redis"] },
  { layer: "UI", words: ["component", "components", "page", "pages", "view", "views", "ui", "client", "frontend", "web"] },
  { layer: "Service", words: ["service", "services", "domain", "core", "business", "handler", "handlers"] }
];

const DEP_INFRA_HINTS = [
  { layer: "Database", label: "Database", names: ["mongoose", "pg", "mysql", "mysql2", "sequelize", "typeorm", "prisma", "sqlite3", "psycopg2", "sqlalchemy"] },
  { layer: "Cache", label: "Cache", names: ["redis", "ioredis", "memcached"] },
  { layer: "Queue", label: "Message Queue", names: ["kafkajs", "amqplib", "bullmq", "bull", "rabbitmq", "celery"] }
];

const RISK_THRESHOLDS = [
  { min: 80, risk: "Low", health: "Healthy" },
  { min: 60, risk: "Medium", health: "Healthy" },
  { min: 40, risk: "High", health: "Warning" },
  { min: 0, risk: "Critical", health: "Critical" }
];

function riskTierFor(score) {
  return RISK_THRESHOLDS.find(t => score >= t.min);
}

function humanize(segment) {
  return segment
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, c => c.toUpperCase());
}

function classifyLayer(folderName) {
  const lower = folderName.toLowerCase();
  for (const { layer, words } of LAYER_KEYWORDS) {
    if (words.some(w => lower === w || lower.includes(w))) return layer;
  }
  return "Service";
}

function buildCodeNodes(tree) {
  const folders = tree.filter(i => i.type === "tree");
  const blobs = tree.filter(i => i.type === "blob");
  const topLevelNames = new Set(folders.filter(f => !f.path.includes("/")).map(f => f.path));

  const matchedRoots = [...FOLDER_ROOTS, ...CONTAINER_ROOTS].filter(r => topLevelNames.has(r));

  let candidateFolders = [];
  for (const root of matchedRoots) {
    const children = folders
      .filter(f => {
        const parts = f.path.split("/");
        return parts.length === 2 && parts[0] === root;
      })
      .map(f => f.path);
    candidateFolders.push(...children);
  }

  if (candidateFolders.length === 0) {
    candidateFolders = [...topLevelNames].filter(n => !IGNORED_TOP_LEVEL.has(n));
  }

  const withCounts = candidateFolders
    .map(folderPath => {
      const prefix = `${folderPath}/`;
      const filesUnder = blobs.filter(b => b.path.startsWith(prefix));
      const testFiles = filesUnder.filter(b => /\.(test|spec)\.|(^|\/)__tests__\//.test(b.path));
      return { folderPath, fileCount: filesUnder.length, testFileCount: testFiles.length };
    })
    .filter(f => f.fileCount > 0)
    .sort((a, b) => b.fileCount - a.fileCount)
    .slice(0, 20);

  return withCounts.map((f, idx) => {
    const segment = f.folderPath.split("/").pop();
    return {
      id: `node_${idx + 1}`,
      name: humanize(segment),
      folderPath: f.folderPath,
      layer: classifyLayer(segment),
      fileCount: f.fileCount,
      testFileCount: f.testFileCount,
      description: `${f.fileCount} file${f.fileCount === 1 ? "" : "s"} under ${f.folderPath}/`,
      kind: "code"
    };
  });
}

function detectManifestDependencies(manifest) {
  if (!manifest) return { deps: [], infraHints: [] };
  const { type, content } = manifest;
  let names = [];

  try {
    if (type === "node") {
      const pkg = JSON.parse(content);
      names = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
    } else if (type === "python") {
      names = content
        .split("\n")
        .map(l => l.trim())
        .filter(l => l && !l.startsWith("#"))
        .map(l => l.split(/[=<>~!\s[]/)[0].trim().toLowerCase())
        .filter(Boolean);
    } else if (type === "go") {
      names = [...content.matchAll(/^\s*([\w.\/-]+)\s+v[\d.]/gm)].map(m => m[1]);
    }
  } catch {
    names = [];
  }

  const infraHints = [];
  for (const hint of DEP_INFRA_HINTS) {
    const matchedDep = names.find(n => hint.names.some(h => n.toLowerCase().includes(h)));
    if (matchedDep) infraHints.push({ layer: hint.layer, name: hint.label, matchedDep });
  }

  return { deps: names, infraHints };
}

function parseComposeServices(yamlContent) {
  try {
    const doc = YAML.parse(yamlContent);
    const services = doc?.services || {};
    const names = Object.keys(services);
    if (names.length === 0) return { nodes: [], edges: [] };

    const nodes = names.map((name, idx) => ({
      id: `infra_compose_${idx + 1}`,
      name: humanize(name),
      layer: classifyLayer(name),
      kind: "infra",
      description: "Declared service in docker-compose.yml"
    }));

    const edges = [];
    let counter = 1;
    names.forEach((name, idx) => {
      const deps = services[name]?.depends_on;
      const depNames = Array.isArray(deps) ? deps : deps && typeof deps === "object" ? Object.keys(deps) : [];
      depNames.forEach(dep => {
        const toIdx = names.indexOf(dep);
        if (toIdx === -1) return;
        edges.push({
          id: `edge_compose_${counter++}`,
          from: nodes[idx].id,
          to: nodes[toIdx].id,
          type: "sync",
          derivation: "compose"
        });
      });
    });

    return { nodes, edges };
  } catch {
    return { nodes: [], edges: [] };
  }
}

function buildConventionEdges(allNodes) {
  const byLayer = {};
  allNodes.forEach(n => {
    byLayer[n.layer] = byLayer[n.layer] || [];
    byLayer[n.layer].push(n);
  });

  const edges = [];
  let counter = 1;
  const connect = (fromNodes, toNodes, type) => {
    (fromNodes || []).forEach(f => {
      (toNodes || []).forEach(t => {
        edges.push({ id: `edge_conv_${counter++}`, from: f.id, to: t.id, type, derivation: "convention" });
      });
    });
  };

  connect(byLayer.UI, byLayer.API, "sync");
  connect(byLayer.API, byLayer.Service, "sync");
  connect(byLayer.Service, byLayer.Database, "data");
  connect(byLayer.Service, byLayer.Queue, "event");
  connect(byLayer.Service, byLayer.Cache, "data");

  return edges;
}

function computeNodeHealth(node, degree) {
  const testRatio = node.fileCount > 0 ? node.testFileCount / node.fileCount : 0;
  const sizePenalty = Math.min(30, Math.floor(node.fileCount / 5) * 3);
  const degreePenalty = Math.min(25, degree * 4);
  const testBonus = Math.round(testRatio * 20);

  const healthScore = Math.max(5, Math.min(100, 100 - sizePenalty - degreePenalty + testBonus));
  const tier = riskTierFor(healthScore);

  return { healthScore, risk: tier.risk, health: tier.health };
}

function riskLevelFromNodes(nodes) {
  if (nodes.some(n => n.risk === "Critical")) return "Critical";
  if (nodes.some(n => n.risk === "High")) return "High";
  if (nodes.some(n => n.risk === "Medium")) return "Medium";
  return "Low";
}

function computeSummaryAnalysis(nodes, edges, tree, truncated) {
  const totalFiles = tree.filter(i => i.type === "blob").length;
  const totalFolders = tree.filter(i => i.type === "tree").length;
  const codeNodes = nodes.filter(n => n.kind === "code");
  const services = codeNodes.filter(n => n.layer === "Service").length;
  const distinctLayers = new Set(nodes.map(n => n.layer)).size;

  const avgHealth = nodes.length
    ? Math.round(nodes.reduce((s, n) => s + n.healthScore, 0) / nodes.length)
    : 60;

  const complexityScore = Math.max(0, Math.min(100, Math.round(
    Math.min(60, totalFiles / 8) + Math.min(25, edges.length * 1.5) + Math.min(15, nodes.length)
  )));

  const architectureType =
    services > 3 && distinctLayers >= 3
      ? "Microservices Inspired"
      : distinctLayers >= 2
        ? "Layered / Modular"
        : "Monolithic";

  const healthLevel = avgHealth >= 80 ? "Excellent" : avgHealth >= 60 ? "Good" : "Needs Improvement";

  return {
    totalFiles,
    totalFolders,
    components: codeNodes.length,
    services,
    totalDependencies: edges.length,
    complexityScore,
    architectureType,
    healthLevel,
    healthScore: avgHealth,
    riskLevel: riskLevelFromNodes(nodes),
    criticalCount: nodes.filter(n => n.risk === "Critical").length,
    truncated: !!truncated
  };
}

// Real, derived observations — no fabricated per-project prose. Critical/High risk
// nodes surface first, then structural caveats about how the graph was derived.
function buildInsights(nodes, meta) {
  const insights = [];

  if (meta.truncated) {
    insights.push({
      kind: "warning",
      title: "Repository tree truncated",
      detail: "This repository exceeds GitHub's tree API size limit — analysis is based on a partial file listing."
    });
  }

  nodes
    .filter(n => n.risk === "Critical")
    .forEach(n => insights.push({
      kind: "error",
      title: `Critical risk detected in ${n.name}`,
      detail: `${n.name} has a health score of ${n.healthScore}% with ${n.dependencies} connection${n.dependencies === 1 ? "" : "s"} in the dependency graph. Review this component before making changes.`,
      location: n.description
    }));

  nodes
    .filter(n => n.risk === "High")
    .forEach(n => insights.push({
      kind: "warning",
      title: `High risk in ${n.name}`,
      detail: `${n.name} is flagged high-risk (health score ${n.healthScore}%). Consider adding tests or reducing its dependency fan-out.`,
      location: n.description
    }));

  if (!meta.manifestFound && !meta.composeFound) {
    insights.push({
      kind: "info",
      title: "No dependency manifest detected",
      detail: "Graph edges are based on layer-naming conventions only — no package.json, requirements.txt, go.mod, or docker-compose.yml was found to confirm real dependencies."
    });
  }

  return insights.slice(0, 8).map((insight, idx) => ({ id: `insight_${idx + 1}`, ...insight }));
}

// Ties every step above together into the one graph + analysis a scan needs.
function buildArchitectureGraph({ tree, manifest, composeFile, truncated }) {
  const codeNodes = buildCodeNodes(tree);

  let infraNodes = [];
  let edges = [];
  let composeFound = false;
  const manifestFound = !!manifest;

  if (composeFile) {
    const composeResult = parseComposeServices(composeFile.content);
    if (composeResult.nodes.length > 0) {
      infraNodes = composeResult.nodes;
      edges = composeResult.edges;
      composeFound = true;
    }
  }

  if (infraNodes.length === 0) {
    const { infraHints } = detectManifestDependencies(manifest);
    infraNodes = infraHints.map((hint, idx) => ({
      id: `infra_manifest_${idx + 1}`,
      name: hint.name,
      layer: hint.layer,
      kind: "infra",
      description: `Detected via "${hint.matchedDep}" in the project manifest`
    }));
  }

  const allStructuralNodes = [...codeNodes, ...infraNodes];
  if (edges.length === 0) {
    edges = buildConventionEdges(allStructuralNodes);
  }

  const degree = {};
  edges.forEach(e => {
    degree[e.from] = (degree[e.from] || 0) + 1;
    degree[e.to] = (degree[e.to] || 0) + 1;
  });

  const nodes = allStructuralNodes.map(n => {
    const deg = degree[n.id] || 0;

    if (n.kind === "infra") {
      const healthScore = Math.max(40, 95 - deg * 5);
      const tier = riskTierFor(healthScore);
      return {
        id: n.id, name: n.name, layer: n.layer, kind: "infra",
        description: n.description, dependencies: deg,
        healthScore, risk: tier.risk, health: tier.health
      };
    }

    const { healthScore, risk, health } = computeNodeHealth(n, deg);
    return {
      id: n.id, name: n.name, layer: n.layer, kind: "code",
      description: n.description, dependencies: deg,
      healthScore, risk, health
    };
  });

  const analysis = computeSummaryAnalysis(nodes, edges, tree, truncated);

  return {
    nodes,
    edges,
    meta: {
      truncated: !!truncated,
      manifestFound,
      composeFound,
      manifestType: manifest?.type || null
    },
    analysis
  };
}

module.exports = {
  classifyLayer,
  buildCodeNodes,
  detectManifestDependencies,
  parseComposeServices,
  buildConventionEdges,
  computeNodeHealth,
  computeSummaryAnalysis,
  buildInsights,
  buildArchitectureGraph
};

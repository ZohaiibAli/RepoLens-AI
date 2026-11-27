// api/utils/graphSimulator.js
//
// Real blast-radius impact simulation: BFS over the project's stored (heuristically
// derived) ArchitectureGraph — not a hardcoded lookup table. Ring = undirected hop
// distance from the source, since the graph's edge directions aren't causally
// consistent enough to assume a single "who depends on whom" direction (a failing
// API gateway impacts what it routes TO; a failing database impacts what depends ON
// it) — see plan doc for the reasoning.
const { AppError } = require("./errors");

const MAX_RING = 3;
const DECAY = 0.6;

const EDGE_WEIGHTS = {
  failure: { sync: 1.0, data: 0.85, event: 0.55, async: 0.5 },
  latency: { sync: 1.0, data: 0.7 }
};

// Latency doesn't propagate across async/queue boundaries the way a hard failure does.
const EXCLUDED_EDGE_TYPES = {
  latency: new Set(["async", "event"])
};

const RISK_WEIGHT = { Critical: 1.0, High: 0.8, Medium: 0.55, Low: 0.3 };

const SCENARIO_LABEL = {
  failure: "complete failure",
  latency: "latency spike",
  removal: "service removal"
};

const ESTIMATED_IMPACT = {
  failure: {
    Critical: "Full outage likely",
    High: "Major service disruption",
    Medium: "Partial degradation",
    Low: "Minimal impact expected"
  },
  latency: {
    Critical: "Severe latency across dependent paths",
    High: "Noticeable latency spike",
    Medium: "Mild latency increase",
    Low: "Negligible latency impact"
  },
  removal: {
    Critical: "Permanent loss of critical functionality",
    High: "Significant functionality loss",
    Medium: "Partial functionality loss",
    Low: "Minor functionality loss"
  }
};

const BASE_MITIGATIONS = {
  failure: ["Activate circuit breakers on dependent services", "Page on-call for immediate triage"],
  latency: ["Scale horizontal replicas of the affected component", "Enable caching to absorb latency spikes"],
  removal: ["Provision a replacement before decommissioning", "Migrate dependent configs to the new endpoint"]
};

const LAYER_MITIGATIONS = {
  Database: "Ensure a read replica or backup is available for affected data stores",
  Queue: "Verify consumer groups can tolerate backlog growth during disruption",
  Cache: "Confirm cache-miss fallback paths are load-tested",
  API: "Enable failover routing at the API gateway layer",
  Service: "Add a fallback response path for dependent services",
  UI: "Display a graceful degraded-state message to end users"
};

function severityLabel(score) {
  if (score >= 85) return "Critical";
  if (score >= 60) return "High";
  if (score >= 30) return "Medium";
  return "Low";
}

function buildAdjacency(edges, scenario) {
  const excluded = EXCLUDED_EDGE_TYPES[scenario] || new Set();
  const adjacency = {};

  edges.forEach(e => {
    if (excluded.has(e.type)) return;
    adjacency[e.from] = adjacency[e.from] || [];
    adjacency[e.to] = adjacency[e.to] || [];
    adjacency[e.from].push({ to: e.to, type: e.type });
    adjacency[e.to].push({ to: e.from, type: e.type });
  });

  return adjacency;
}

// Undirected BFS from sourceId. Returns Map<nodeId, {ring, edgeType}> for the
// shortest-hop path found (the first time a node is reached).
function bfsRings(adjacency, sourceId, maxRing = MAX_RING) {
  const visited = new Map([[sourceId, { ring: 0, edgeType: null }]]);
  let frontier = [sourceId];
  let ring = 0;

  while (frontier.length > 0 && ring < maxRing) {
    ring++;
    const next = [];
    for (const nodeId of frontier) {
      for (const { to, type } of adjacency[nodeId] || []) {
        if (visited.has(to)) continue;
        visited.set(to, { ring, edgeType: type });
        next.push(to);
      }
    }
    frontier = next;
  }

  visited.delete(sourceId);
  return visited;
}

function computeDegradation(ring, edgeType, targetNode, scenario) {
  const weights = EDGE_WEIGHTS[scenario];
  const pathWeight = scenario === "removal" ? 1 : (weights?.[edgeType] ?? 0.6);
  const decayFactor = Math.pow(DECAY, ring - 1);
  const riskFactor =
    (RISK_WEIGHT[targetNode.risk] ?? 0.5) * 0.6 + ((100 - targetNode.healthScore) / 100) * 0.4;

  const raw = 100 * pathWeight * decayFactor * riskFactor;
  return Math.max(5, Math.min(100, Math.round(raw)));
}

function buildReason(targetName, sourceName, ring, edgeType, scenario, severity) {
  return `${targetName} is ${ring} hop${ring === 1 ? "" : "s"} from ${sourceName} via a ${edgeType} relationship — under a ${SCENARIO_LABEL[scenario]} scenario this is projected to cause ${severity.toLowerCase()} disruption.`;
}

function buildMitigations(scenario, affectedLayers, overallSeverity) {
  const list = [...(BASE_MITIGATIONS[scenario] || [])];
  affectedLayers.forEach(layer => {
    if (LAYER_MITIGATIONS[layer]) list.push(LAYER_MITIGATIONS[layer]);
  });
  if (overallSeverity === "Critical") {
    list.unshift("Declare a P0/P1 incident and notify stakeholders immediately");
  }
  return list.slice(0, 6);
}

function buildSimulationResult(graph, sourceNodeId, scenario) {
  const nodeById = {};
  graph.nodes.forEach(n => { nodeById[n.id] = n; });

  const sourceNode = nodeById[sourceNodeId];
  if (!sourceNode) {
    throw new AppError(404, "Selected component was not found in this project's graph.");
  }

  const adjacency = buildAdjacency(graph.edges, scenario);
  const rings = bfsRings(adjacency, sourceNodeId);

  const impacted = [];
  for (const [nodeId, { ring, edgeType }] of rings.entries()) {
    const target = nodeById[nodeId];
    if (!target) continue;

    const degradation = computeDegradation(ring, edgeType, target, scenario);
    const severity = severityLabel(degradation);

    impacted.push({
      id: target.id,
      name: target.name,
      layer: target.layer,
      severity,
      reason: buildReason(target.name, sourceNode.name, ring, edgeType, scenario, severity),
      degradation,
      ring: Math.min(ring, MAX_RING)
    });
  }

  impacted.sort((a, b) => b.degradation - a.degradation);

  const severityOrder = ["Critical", "High", "Medium", "Low"];
  const overallSeverity = impacted.length
    ? severityOrder.find(s => impacted.some(i => i.severity === s))
    : "Low";

  const avgDegradation = impacted.length
    ? Math.round(impacted.reduce((sum, i) => sum + i.degradation, 0) / impacted.length)
    : 0;

  const affectedLayers = new Set(impacted.map(i => i.layer));

  return {
    scenario,
    sourceId: sourceNodeId,
    impacted,
    overallSeverity,
    affectedCount: impacted.length,
    estimatedImpact: ESTIMATED_IMPACT[scenario][overallSeverity],
    avgDegradation,
    mitigations: buildMitigations(scenario, affectedLayers, overallSeverity)
  };
}

module.exports = {
  buildAdjacency,
  bfsRings,
  computeDegradation,
  buildSimulationResult
};

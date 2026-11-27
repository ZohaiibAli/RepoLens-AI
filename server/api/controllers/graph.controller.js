// api/controllers/graph.controller.js
const ArchitectureGraph = require("../models/ArchitectureGraph");
const { getOwnedProject } = require("./project.controller");
const { buildSimulationResult } = require("../utils/graphSimulator");
const { AppError } = require("../utils/errors");

exports.getGraph = async (req, res) => {
  const project = await getOwnedProject(req);
  const graph = await ArchitectureGraph.findOne({ project: project._id });

  if (!graph) throw new AppError(404, "No architecture graph yet — run a scan first.");

  res.json({ nodes: graph.nodes, edges: graph.edges, meta: graph.meta });
};

exports.simulateImpact = async (req, res) => {
  const project = await getOwnedProject(req);
  const { sourceNodeId, scenario } = req.body;

  if (!sourceNodeId) throw new AppError(400, "sourceNodeId is required");
  if (!["failure", "latency", "removal"].includes(scenario)) {
    throw new AppError(400, "scenario must be one of: failure, latency, removal");
  }

  const graph = await ArchitectureGraph.findOne({ project: project._id });
  if (!graph) throw new AppError(404, "No architecture graph yet — run a scan first.");

  const result = buildSimulationResult(graph, sourceNodeId, scenario);
  res.json(result);
};

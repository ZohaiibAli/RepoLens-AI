// api/controllers/project.controller.js
const Project = require("../models/Project");
const ArchitectureGraph = require("../models/ArchitectureGraph");
const Analysis = require("../models/Analysis");
const Finding = require("../models/Finding");
const SourceFile = require("../models/SourceFile");
const ChatMessage = require("../models/ChatMessage");
const Scan = require("../models/Scan");
const TimelineEvent = require("../models/TimelineEvent");
const { extractRepoInfo } = require("../utils/githubService");
const { buildInsights } = require("../utils/repoAnalyzer");
const { AppError } = require("../utils/errors");

// Shared by every :id-scoped project route (graph/timeline/documentation/overview
// controllers all reuse this instead of duplicating the ownership check).
async function getOwnedProject(req) {
  const project = await Project.findById(req.params.id);
  if (!project) throw new AppError(404, "Project not found");
  if (String(project.user) !== String(req.user._id)) {
    throw new AppError(403, "You do not have access to this project");
  }
  return project;
}

exports.getOwnedProject = getOwnedProject;

exports.createProject = async (req, res) => {
  const { name, repoUrl, branch, repoSource, description, techStack } = req.body;

  if (!name || !name.trim()) throw new AppError(400, "Project name is required");
  if ((repoSource || "github") !== "github") {
    throw new AppError(400, "Only public GitHub repositories are supported currently");
  }

  // Validates the URL shape early with a clear message instead of failing deep in a scan.
  extractRepoInfo(repoUrl);

  const project = await Project.create({
    user: req.user._id,
    name: name.trim(),
    repoUrl,
    branch: branch?.trim() || "main",
    repoSource: "github",
    description: description || "",
    techStack: Array.isArray(techStack) ? techStack : []
  });

  res.status(201).json(project);
};

exports.getProject = async (req, res) => {
  const project = await getOwnedProject(req);
  res.json(project);
};

exports.getUserProjects = async (req, res) => {
  const projects = await Project.find({ user: req.user._id }).sort({ createdAt: -1 });
  res.json(projects);
};

exports.getProjectOverview = async (req, res) => {
  const project = await getOwnedProject(req);
  const graph = await ArchitectureGraph.findOne({ project: project._id });

  const insights = graph ? buildInsights(graph.nodes, graph.meta) : [];

  res.json({
    project: {
      id: project._id,
      name: project.name,
      description: project.description || project.repoMeta?.description || "",
      repoUrl: project.repoUrl,
      repoSource: project.repoSource,
      branch: project.branch,
      status: project.status,
      error: project.error,
      lastScanAt: project.updatedAt
    },
    analysis: project.analysis || null,
    quality: project.quality || null,
    previousAnalysis: project.previousAnalysis || null,
    insights: insights.map(i => ({ ...i, timestamp: project.updatedAt }))
  });
};

/** Removes a project and everything derived from it, including stored source. */
exports.deleteProject = async (req, res) => {
  const project = await getOwnedProject(req);
  if (project.status === "scanning") {
    throw new AppError(409, "Wait for the current scan to finish before deleting");
  }

  await Promise.all(
    [Analysis, Finding, SourceFile, ChatMessage, Scan, TimelineEvent, ArchitectureGraph].map(Model =>
      Model.deleteMany({ project: project._id })
    )
  );
  await project.deleteOne();
  res.json({ deleted: true });
};

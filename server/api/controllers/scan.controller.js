// api/controllers/scan.controller.js
const Scan = require("../models/Scan");
const Project = require("../models/Project");
const { extractRepoInfo } = require("../utils/githubService");
const { runScanPipeline } = require("../services/scanRunner");
const { AppError } = require("../utils/errors");

exports.startScan = async (req, res) => {
  const project = await Project.findById(req.params.projectId);

  if (!project) throw new AppError(404, "Project not found");
  if (String(project.user) !== String(req.user._id)) {
    throw new AppError(403, "You do not have access to this project");
  }
  if (project.repoSource !== "github") {
    throw new AppError(400, "Only public GitHub repositories are supported currently");
  }
  if (project.status === "scanning") {
    throw new AppError(409, "A scan is already running for this project");
  }

  // Validate the URL shape up front rather than letting the background job fail later.
  extractRepoInfo(project.repoUrl);

  // Claim the project atomically so two quick requests cannot start two scans.
  const claimed = await Project.findOneAndUpdate(
    { _id: project._id, status: { $ne: "scanning" } },
    { status: "scanning", $unset: { error: 1 } },
    { returnDocument: "after" }
  );
  if (!claimed) throw new AppError(409, "A scan is already running for this project");

  const scan = await Scan.create({ project: project._id, status: "queued", progress: 0 });
  await Project.updateOne({ _id: project._id }, { latestScan: scan._id });

  res.status(202).json({ scanId: scan._id, projectId: project._id, status: scan.status });

  // Fire-and-forget: the pipeline updates the Scan/Project docs directly as it runs;
  // there is no request left to respond to once this returns.
  runScanPipeline(scan._id).catch(err => {
    console.error(`Scan ${scan._id} crashed outside its own error handling:`, err);
  });
};

exports.getScan = async (req, res) => {
  const scan = await Scan.findById(req.params.scanId);
  if (!scan) throw new AppError(404, "Scan not found");

  const project = await Project.findById(scan.project).select("user");
  if (!project || String(project.user) !== String(req.user._id)) {
    throw new AppError(403, "You do not have access to this scan");
  }

  res.json(scan);
};

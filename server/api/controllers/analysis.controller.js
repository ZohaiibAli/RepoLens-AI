// api/controllers/analysis.controller.js
const mongoose = require("mongoose");
const Analysis = require("../models/Analysis");
const Finding = require("../models/Finding");
const SourceFile = require("../models/SourceFile");
const { getOwnedProject } = require("./project.controller");
const { refreshScores } = require("../services/analysis/store");
const { generateFix } = require("../services/analysis/codeFix");
const { CATEGORIES, SEVERITIES } = require("../services/analysis/findings");
const { router } = require("../services/ai/router");
const { AppError } = require("../utils/errors");

const STATUSES = ["open", "resolved", "ignored"];

async function getOwnedFinding(project, findingId) {
  if (!mongoose.isValidObjectId(findingId)) throw new AppError(400, "Invalid finding id");
  const finding = await Finding.findOne({ _id: findingId, project: project._id });
  if (!finding) throw new AppError(404, "Finding not found");
  return finding;
}

exports.getOwnedFinding = getOwnedFinding;

/** The whole report: scores, architecture review, dependencies and roadmap. */
exports.getAnalysis = async (req, res) => {
  const project = await getOwnedProject(req);
  const analysis = await Analysis.findOne({ project: project._id }).lean();

  res.json({
    project: {
      id: project._id,
      name: project.name,
      repoUrl: project.repoUrl,
      branch: project.branch,
      status: project.status,
      error: project.error
    },
    analysis,
    aiProviders: router.status().map(p => p.label)
  });
};

exports.getFindings = async (req, res) => {
  const project = await getOwnedProject(req);
  const query = { project: project._id };
  const { category, severity, status } = req.query;
  if (CATEGORIES.includes(category)) query.category = category;
  if (SEVERITIES.includes(severity)) query.severity = severity;
  if (STATUSES.includes(status)) query.status = status;

  const findings = await Finding.find(query).sort({ rank: 1, category: 1, file: 1 }).lean();
  res.json({ findings });
};

exports.updateFinding = async (req, res) => {
  const project = await getOwnedProject(req);
  const status = req.body?.status;
  if (!STATUSES.includes(status)) throw new AppError(400, `status must be one of: ${STATUSES.join(", ")}`);
  if (project.status === "scanning") throw new AppError(409, "Wait for the current scan to finish");

  const finding = await getOwnedFinding(project, req.params.findingId);
  finding.status = status;
  await finding.save();

  const totals = await refreshScores(project);
  res.json({ finding, ...totals });
};

exports.createFix = async (req, res) => {
  const project = await getOwnedProject(req);
  const finding = await getOwnedFinding(project, req.params.findingId);

  if (finding.fix?.code && !req.body?.regenerate) return res.json({ fix: finding.fix, cached: true });

  const file = finding.file
    ? await SourceFile.findOne({ project: project._id, path: finding.file }).lean()
    : null;

  finding.fix = await generateFix({ router, finding, file });
  await finding.save();
  res.json({ fix: finding.fix, cached: false });
};

exports.getSourceFile = async (req, res) => {
  const project = await getOwnedProject(req);
  const path = String(req.query.path || "");
  if (!path) throw new AppError(400, "path is required");

  const file = await SourceFile.findOne({ project: project._id, path }).lean();
  if (!file) throw new AppError(404, "That file's source was not stored during the last scan");
  res.json({ path: file.path, language: file.language, content: file.content });
};

/** Ticks a roadmap item off (or back on). */
exports.updateRoadmapItem = async (req, res) => {
  const project = await getOwnedProject(req);
  const phase = Number(req.body?.phase);
  const item = Number(req.body?.item);
  const done = !!req.body?.done;

  const analysis = await Analysis.findOne({ project: project._id });
  if (!Number.isInteger(phase) || !Number.isInteger(item) || !analysis?.roadmap?.phases?.[phase]?.items?.[item]) {
    throw new AppError(404, "Roadmap item not found");
  }

  analysis.roadmap.phases[phase].items[item].done = done;
  analysis.markModified("roadmap");
  // A tick is not a scan; keep the report's timestamp.
  await analysis.save({ timestamps: false });
  res.json({ roadmap: analysis.roadmap });
};

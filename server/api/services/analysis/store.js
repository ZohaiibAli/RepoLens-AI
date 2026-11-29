// api/services/analysis/store.js
//
// Replaces a project's stored report with a new one. Everything is computed before
// this runs, so a failed scan leaves the previous results intact.
const Analysis = require("../../models/Analysis");
const Finding = require("../../models/Finding");
const SourceFile = require("../../models/SourceFile");
const { SEVERITIES, computeScores, countFindings } = require("./findings");

/** The compact scores shown on the dashboard and project overview. */
const projectQuality = (scores, counts, aiStatus) => ({ scores, counts, aiStatus, analyzedAt: new Date() });

async function saveAnalysis(project, scanId, result) {
  // A finding the user chose to ignore stays ignored when it is detected again.
  const ignored = new Set(
    (await Finding.find({ project: project._id, status: "ignored" }).select("fingerprint").lean()).map(f => f.fingerprint)
  );
  const documents = result.findings.map(f => ({
    ...f,
    project: project._id,
    rank: SEVERITIES.indexOf(f.severity),
    status: ignored.has(f.fingerprint) ? "ignored" : "open"
  }));

  const scores = computeScores(documents, result.analysis.architectureAiScore ?? undefined);
  const counts = countFindings(documents);

  await Finding.deleteMany({ project: project._id });
  await Finding.insertMany(documents);

  await SourceFile.deleteMany({ project: project._id });
  await SourceFile.insertMany(result.files.map(f => ({ ...f, project: project._id })));

  await Analysis.findOneAndReplace(
    { project: project._id },
    { ...result.analysis, scores, counts, project: project._id, scan: scanId },
    { upsert: true }
  );

  project.quality = projectQuality(scores, counts, result.analysis.aiStatus);
}

/** Recomputes scores after the user resolves, ignores or reopens a finding. */
async function refreshScores(project) {
  const [analysis, findings] = await Promise.all([
    Analysis.findOne({ project: project._id }),
    Finding.find({ project: project._id }).select("category severity status").lean()
  ]);
  if (!analysis) return null;

  const scores = computeScores(findings, analysis.architectureAiScore ?? undefined);
  const counts = countFindings(findings);
  await Analysis.updateOne({ _id: analysis._id }, { scores, counts });
  project.quality = projectQuality(scores, counts, analysis.aiStatus);
  // Triage is not a scan: leave updatedAt, which the UI shows as the scan time.
  await project.save({ timestamps: false });

  return { scores, counts };
}

module.exports = { saveAnalysis, refreshScores };

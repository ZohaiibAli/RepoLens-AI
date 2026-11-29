// api/services/scanRunner.js
//
// The background pipeline: runs detached from the HTTP request that started it
// (startScan responds 202 immediately). Advances Scan.currentStepIndex/progress
// through the same stages the frontend's ScanProgress page visualizes: first the
// architecture map, then the deep code analysis.
// Any error anywhere is caught here and persisted onto the Scan/Project docs —
// nothing else can report it once the response has been sent.
const Scan = require("../models/Scan");
const Project = require("../models/Project");
const ArchitectureGraph = require("../models/ArchitectureGraph");
const TimelineEvent = require("../models/TimelineEvent");
const githubService = require("../utils/githubService");
const { buildArchitectureGraph } = require("../utils/repoAnalyzer");
const { buildTimelineEvents } = require("../utils/timelineBuilder");
const { analyzeRepository, STAGES } = require("./analysis/pipeline");
const { saveAnalysis } = require("./analysis/store");
const { AppError } = require("../utils/errors");

const STEP = {
  CLONING: 0, PARSING: 1, DETECTING_DEPS: 2, BUILDING_GRAPH: 3,
  SOURCE: 4, STATIC: 5, REVIEW: 6, ARCHITECTURE: 7, ROADMAP: 8, FINALIZING: 9
};
// Progress range covered by each deep-analysis stage.
const STAGE_PROGRESS = {
  [STAGES.SOURCE]: { step: STEP.SOURCE, from: 30, to: 36 },
  [STAGES.STATIC]: { step: STEP.STATIC, from: 36, to: 44 },
  [STAGES.REVIEW]: { step: STEP.REVIEW, from: 44, to: 78 },
  [STAGES.ARCHITECTURE]: { step: STEP.ARCHITECTURE, from: 78, to: 86 },
  [STAGES.ROADMAP]: { step: STEP.ROADMAP, from: 86, to: 92 }
};
const README_MAX_LENGTH = 50000;

async function updateScan(scanId, fields) {
  await Scan.findByIdAndUpdate(scanId, fields);
}

async function runScanPipeline(scanId) {
  const scan = await Scan.findById(scanId);
  if (!scan) return;

  const project = await Project.findById(scan.project);
  if (!project) return;

  try {
    await updateScan(scanId, {
      status: "running",
      currentStepIndex: STEP.CLONING,
      progress: 3,
      message: "Fetching repository metadata",
      startedAt: new Date()
    });

    const { owner, repo } = githubService.extractRepoInfo(project.repoUrl);
    const meta = await githubService.getRepoMeta(owner, repo);
    // The server's GitHub token may see private repositories; users must not.
    if (meta.private) {
      throw new AppError(403, "Only public GitHub repositories can be analyzed.");
    }
    const branch = project.branch && project.branch !== "main" ? project.branch : meta.defaultBranch;

    await updateScan(scanId, { progress: 8 });

    await updateScan(scanId, { currentStepIndex: STEP.PARSING, progress: 12, message: "Walking the file tree" });
    const { tree, truncated } = await githubService.getRepoTree(owner, repo, branch);

    await updateScan(scanId, { currentStepIndex: STEP.DETECTING_DEPS, progress: 18, message: "Reading manifests" });
    const [manifest, composeFile] = await Promise.all([
      githubService.getManifestContent(owner, repo, tree).catch(() => null),
      githubService.getComposeFile(owner, repo, tree).catch(() => null)
    ]);

    await updateScan(scanId, { currentStepIndex: STEP.BUILDING_GRAPH, progress: 24, message: "Mapping components" });
    const { nodes, edges, meta: graphMeta, analysis } = buildArchitectureGraph({
      tree,
      manifest,
      composeFile,
      truncated
    });

    await ArchitectureGraph.findOneAndUpdate(
      { project: project._id },
      { project: project._id, scan: scan._id, nodes, edges, meta: graphMeta },
      { upsert: true, setDefaultsOnInsert: true }
    );

    const deep = await analyzeRepository({
      owner,
      repo,
      branch,
      metrics: analysis,
      context: {
        name: project.name,
        summary: [
          meta.description && `Description: ${meta.description}`,
          meta.language && `Main language: ${meta.language}`,
          `Architecture style detected: ${analysis.architectureType}`,
          project.techStack?.length && `Declared stack: ${project.techStack.join(", ")}`
        ].filter(Boolean).join("\n")
      },
      report: (stage, fraction, message) => {
        const range = STAGE_PROGRESS[stage];
        return updateScan(scanId, {
          currentStepIndex: range.step,
          progress: Math.round(range.from + (range.to - range.from) * fraction),
          message
        });
      }
    });

    await updateScan(scanId, {
      currentStepIndex: STEP.FINALIZING, progress: 93, message: "Saving results and fetching history"
    });

    const [commits, tags, readme] = await Promise.all([
      githubService.getCommits(owner, repo, branch).catch(() => []),
      githubService.getTags(owner, repo).catch(() => []),
      githubService.getReadme(owner, repo).catch(() => null)
    ]);

    const timelineEvents = buildTimelineEvents(commits, tags);
    await Promise.all(
      timelineEvents.map(evt =>
        TimelineEvent.findOneAndUpdate(
          { project: project._id, sha: evt.sha },
          { project: project._id, ...evt },
          { upsert: true, setDefaultsOnInsert: true }
        )
      )
    );

    await saveAnalysis(project, scan._id, deep);

    project.branch = branch;
    project.previousAnalysis = project.analysis || undefined;
    project.analysis = analysis;
    project.repoMeta = {
      language: meta.language,
      license: meta.license,
      description: meta.description,
      stars: meta.stars
    };
    project.readme = readme ? readme.slice(0, README_MAX_LENGTH) : null;
    project.status = "completed";
    project.error = undefined;
    await project.save();

    await updateScan(scanId, {
      status: "completed",
      progress: 100,
      currentStepIndex: STEP.FINALIZING,
      message: "Analysis complete",
      error: undefined,
      completedAt: new Date()
    });
  } catch (error) {
    const message = error.message || "Scan failed unexpectedly.";

    await updateScan(scanId, { status: "failed", error: message, completedAt: new Date() });
    await Project.findByIdAndUpdate(project._id, { status: "failed", error: message });
  }
}

// On process startup, any scan/project left mid-flight from a previous run can
// never resume (no queue/worker survives a restart) — fail them explicitly instead
// of leaving the frontend's progress bar stuck forever.
async function recoverInterruptedScans() {
  const message = "Interrupted by server restart";

  await Scan.updateMany(
    { status: { $in: ["queued", "running"] } },
    { status: "failed", error: message, completedAt: new Date() }
  );
  await Project.updateMany(
    { status: "scanning" },
    { status: "failed", error: message }
  );
}

module.exports = { runScanPipeline, recoverInterruptedScans };

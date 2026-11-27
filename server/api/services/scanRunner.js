// api/services/scanRunner.js
//
// The background pipeline: runs detached from the HTTP request that started it
// (startScan responds 202 immediately). Advances Scan.currentStepIndex/progress
// through the same 5 stages the frontend's ScanProgress page already visualizes.
// Any error anywhere is caught here and persisted onto the Scan/Project docs —
// nothing else can report it once the response has been sent.
const Scan = require("../models/Scan");
const Project = require("../models/Project");
const ArchitectureGraph = require("../models/ArchitectureGraph");
const TimelineEvent = require("../models/TimelineEvent");
const githubService = require("../utils/githubService");
const { buildArchitectureGraph } = require("../utils/repoAnalyzer");
const { buildTimelineEvents } = require("../utils/timelineBuilder");

const STEP = { CLONING: 0, PARSING: 1, DETECTING_DEPS: 2, BUILDING_GRAPH: 3, FINALIZING: 4 };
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
      progress: 5,
      startedAt: new Date()
    });

    const { owner, repo } = githubService.extractRepoInfo(project.repoUrl);
    const meta = await githubService.getRepoMeta(owner, repo);
    const branch = project.branch && project.branch !== "main" ? project.branch : meta.defaultBranch;

    await updateScan(scanId, { progress: 15 });

    await updateScan(scanId, { currentStepIndex: STEP.PARSING, progress: 30 });
    const { tree, truncated } = await githubService.getRepoTree(owner, repo, branch);

    await updateScan(scanId, { currentStepIndex: STEP.DETECTING_DEPS, progress: 55 });
    const [manifest, composeFile] = await Promise.all([
      githubService.getManifestContent(owner, repo, tree).catch(() => null),
      githubService.getComposeFile(owner, repo, tree).catch(() => null)
    ]);

    await updateScan(scanId, { currentStepIndex: STEP.BUILDING_GRAPH, progress: 75 });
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

    await updateScan(scanId, { currentStepIndex: STEP.FINALIZING, progress: 90 });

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

// api/services/analysis/pipeline.js
//
// Orchestrates the deep analysis: source → static checks → dependency audit → AI
// code review → architecture evaluation → roadmap. Pure with respect to the
// database; persistence lives in store.js.
const { router: defaultRouter } = require("../ai/router");
const { fetchRepositorySource } = require("./sourceFetcher");
const { redactSecrets, redactEnvFile } = require("./secrets");
const { runStaticAnalysis } = require("./staticRules");
const { auditDependencies } = require("./dependencyAudit");
const { reviewCode } = require("./aiReview");
const { reviewArchitecture, AREAS } = require("./architectureReview");
const { buildRoadmap } = require("./roadmap");
const { dedupe, computeScores, countFindings } = require("./findings");
const selector = require("./fileSelector");

const MAX_STORED_FILES = 600;
const MAX_STORED_CHARS = 5 * 1024 * 1024;
const MAX_FINDINGS = 300;

const STAGES = { SOURCE: "source", STATIC: "static", REVIEW: "review", ARCHITECTURE: "architecture", ROADMAP: "roadmap" };

/** Masks every secret before the content goes anywhere else. */
function sanitize(files) {
  const secrets = new Map();
  const clean = files.map(file => {
    if (selector.isEnvFile(file.path)) return { ...file, content: redactEnvFile(file.content) };
    if (selector.isLockfile(file.path)) return file;
    const { content, hits } = redactSecrets(file.content);
    if (hits.length) secrets.set(file.path, hits);
    return { ...file, content };
  });
  return { files: clean, secrets };
}

function selectForStorage(files) {
  let chars = 0;
  return files
    .filter(f => !selector.isLockfile(f.path) && !selector.isEnvFile(f.path))
    .sort((a, b) => selector.priorityOf(b.path, b.size) - selector.priorityOf(a.path, a.size))
    .filter((f, i) => i < MAX_STORED_FILES && (chars += f.content.length) <= MAX_STORED_CHARS)
    .map(f => ({
      path: f.path,
      language: selector.languageOf(f.path) || "text",
      content: f.content,
      lines: f.content.split("\n").length,
      size: f.size
    }));
}

async function analyzeRepository({
  owner, repo, branch, context, metrics,
  router = defaultRouter,
  fetchSource = fetchRepositorySource,
  audit = auditDependencies,
  report = async () => {}
}) {
  await report(STAGES.SOURCE, 0, "Downloading repository source");
  const source = await fetchSource(owner, repo, branch);
  const { files, secrets } = sanitize(source.files);
  const warnings = [];
  if (source.truncated) warnings.push("The repository is larger than the analysis limit, so some files were not read.");

  await report(STAGES.STATIC, 0, `Running static checks on ${files.length} files`);
  const staticFindings = runStaticAnalysis({ files, allPaths: source.allPaths, secrets, truncated: source.truncated });

  await report(STAGES.STATIC, 0.5, "Auditing dependencies for known vulnerabilities");
  const dependencyReport = await audit(files);
  warnings.push(...dependencyReport.warnings);
  const known = [...staticFindings, ...dependencyReport.findings];

  await report(STAGES.REVIEW, 0, "Starting AI code review");
  const review = await reviewCode({
    router,
    files,
    staticFindings: known,
    context,
    onProgress: (done, total) => report(STAGES.REVIEW, done / total, `AI reviewed batch ${done} of ${total}`)
  });
  if (review.coverage.failedBatches) {
    warnings.push(`${review.coverage.failedBatches} of ${review.coverage.batches} AI review batches failed, so those files only received static checks.`);
  }

  let findings = dedupe([...review.findings, ...known]);
  if (findings.length > MAX_FINDINGS) {
    warnings.push(`Only the ${MAX_FINDINGS} most severe of ${findings.length} findings are kept.`);
    findings = findings.slice(0, MAX_FINDINGS);
  }

  await report(STAGES.ARCHITECTURE, 0, "Evaluating architecture, structure and scalability");
  const architecture = await reviewArchitecture({
    router,
    context,
    metrics,
    findings,
    files,
    paths: source.allPaths.map(p => p.path),
    dependencies: dependencyReport.dependencies
  });
  if (architecture.error) warnings.push("The AI architecture evaluation failed; only measured facts are shown for it.");

  await report(STAGES.ROADMAP, 0, "Building the prioritized roadmap");
  const roadmap = await buildRoadmap({ router, findings, review: architecture.review });
  if (roadmap.error) warnings.push("The AI roadmap could not be generated, so a rule-based roadmap is shown.");

  const aiScores = AREAS.map(a => architecture.review[a]?.score).filter(Number.isFinite);
  const architectureAiScore = aiScores.length ? aiScores.reduce((s, n) => s + n, 0) / aiScores.length : null;

  return {
    findings,
    files: selectForStorage(files),
    analysis: {
      summary: architecture.review.summary,
      scores: computeScores(findings, architectureAiScore ?? undefined),
      counts: countFindings(findings),
      architectureAiScore,
      review: architecture.review,
      roadmap: { source: roadmap.source, phases: roadmap.phases },
      dependencies: dependencyReport.dependencies,
      dependenciesChecked: dependencyReport.checked,
      coverage: {
        filesTotal: source.allPaths.length,
        filesRead: files.length,
        ...review.coverage
      },
      reviewedPaths: review.reviewedPaths,
      providers: [...new Set([...review.providers, architecture.provider, roadmap.provider].filter(Boolean))],
      aiStatus: review.coverage.batches === 0 ? "skipped" : review.coverage.failedBatches === 0 ? "complete" : review.coverage.failedBatches < review.coverage.batches ? "partial" : "unavailable",
      warnings
    }
  };
}

module.exports = { analyzeRepository, sanitize, selectForStorage, STAGES };

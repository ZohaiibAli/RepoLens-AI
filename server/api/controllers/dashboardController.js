// api/controllers/dashboardController.js
const Project = require("../models/Project");

exports.getOverview = async (req, res) => {
  const projects = await Project.find({ user: req.user._id }).sort({ createdAt: -1 });

  const totalProjects = projects.length;
  // Scoped directly off the user's own projects — Scan has no direct `user` field,
  // so querying Scan for this would leak other users' running scans into the count.
  const activeScans = projects.filter(p => p.status === "scanning").length;
  const scanned = projects.filter(p => p.analysis);

  const totalComponents = scanned.reduce((sum, p) => sum + (p.analysis.components || 0), 0);
  const avgHealth = scanned.length
    ? Math.round(scanned.reduce((sum, p) => sum + (p.analysis.healthScore || 0), 0) / scanned.length)
    : 0;
  const highRiskCount = scanned.filter(p =>
    ["High", "Critical"].includes(p.analysis.riskLevel)
  ).length;

  const analyzed = projects.filter(p => p.quality?.scores);
  const avgQuality = analyzed.length
    ? Math.round(analyzed.reduce((sum, p) => sum + p.quality.scores.overall, 0) / analyzed.length)
    : null;
  const openFindings = analyzed.reduce((sum, p) => sum + (p.quality.counts?.total || 0), 0);
  const criticalFindings = analyzed.reduce((sum, p) => sum + (p.quality.counts?.bySeverity?.critical || 0), 0);

  res.json({
    stats: {
      totalProjects, activeScans, totalComponents, avgHealth, highRiskCount,
      avgQuality, openFindings, criticalFindings
    },
    projects: projects.map(p => ({
      id: p._id,
      name: p.name,
      status: p.status,
      repoSource: p.repoSource,
      repoUrl: p.repoUrl,
      language: p.repoMeta?.language || null,
      totalComponents: p.analysis?.components || 0,
      totalDependencies: p.analysis?.totalDependencies || 0,
      healthScore: p.analysis?.healthScore ?? null,
      riskLevel: p.analysis?.riskLevel || null,
      qualityScore: p.quality?.scores?.overall ?? null,
      openFindings: p.quality?.counts?.total ?? null,
      criticalFindings: p.quality?.counts?.bySeverity?.critical ?? null,
      lastScan: p.updatedAt
    }))
  });
};

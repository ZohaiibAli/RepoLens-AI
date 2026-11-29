// api/routes/projectRoutes.js
const express = require("express");
const router = express.Router();

const { protect } = require("../middleware/auth.middleware");

const {
  createProject,
  getProject,
  getUserProjects,
  getProjectOverview,
  deleteProject
} = require("../controllers/project.controller");
const { getGraph, simulateImpact } = require("../controllers/graph.controller");
const { getTimeline } = require("../controllers/timeline.controller");
const { getDocumentation } = require("../controllers/documentation.controller");
const analysis = require("../controllers/analysis.controller");
const chat = require("../controllers/chat.controller");
const { aiLimiter } = require("../middleware/rateLimit");

// ─── Routes ────────────────────────────────────────────

router.post("/", protect, createProject);
router.get("/", protect, getUserProjects);
router.get("/:id", protect, getProject);
router.get("/:id/overview", protect, getProjectOverview);
router.get("/:id/graph", protect, getGraph);
router.post("/:id/simulate", protect, simulateImpact);
router.get("/:id/timeline", protect, getTimeline);
router.get("/:id/documentation", protect, getDocumentation);
router.delete("/:id", protect, deleteProject);

// Deep analysis report
router.get("/:id/analysis", protect, analysis.getAnalysis);
router.get("/:id/findings", protect, analysis.getFindings);
router.patch("/:id/findings/:findingId", protect, analysis.updateFinding);
router.post("/:id/findings/:findingId/fix", protect, aiLimiter, analysis.createFix);
router.get("/:id/source", protect, analysis.getSourceFile);
router.patch("/:id/roadmap", protect, analysis.updateRoadmapItem);

// AI assistant
router.get("/:id/chat", protect, chat.getMessages);
router.post("/:id/chat", protect, aiLimiter, chat.sendMessage);
router.delete("/:id/chat", protect, chat.clearMessages);

module.exports = router;

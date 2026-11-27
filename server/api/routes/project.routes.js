// api/routes/projectRoutes.js
const express = require("express");
const router = express.Router();

const { protect } = require("../middleware/auth.middleware");

const {
  createProject,
  getProject,
  getUserProjects,
  getProjectOverview
} = require("../controllers/project.controller");
const { getGraph, simulateImpact } = require("../controllers/graph.controller");
const { getTimeline } = require("../controllers/timeline.controller");
const { getDocumentation } = require("../controllers/documentation.controller");

// ─── Routes ────────────────────────────────────────────

router.post("/", protect, createProject);
router.get("/", protect, getUserProjects);
router.get("/:id", protect, getProject);
router.get("/:id/overview", protect, getProjectOverview);
router.get("/:id/graph", protect, getGraph);
router.post("/:id/simulate", protect, simulateImpact);
router.get("/:id/timeline", protect, getTimeline);
router.get("/:id/documentation", protect, getDocumentation);

module.exports = router;

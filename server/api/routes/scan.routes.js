const express = require("express");
const router = express.Router();

const { protect } = require("../middleware/auth.middleware");
const { startScan, getScan } = require("../controllers/scan.controller");
const { scanLimiter } = require("../middleware/rateLimit");

router.post("/start/:projectId", protect, scanLimiter, startScan);
router.get("/:scanId", protect, getScan);

module.exports = router;
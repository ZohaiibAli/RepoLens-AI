const express = require("express");
const router = express.Router();

const { protect } = require("../middleware/auth.middleware");
const { startScan, getScan } = require("../controllers/scan.controller");

router.post("/start/:projectId", protect, startScan);
router.get("/:scanId", protect, getScan);

module.exports = router;
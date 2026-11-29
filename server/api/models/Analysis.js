// api/models/Analysis.js — the latest deep-analysis report for a project.
const mongoose = require("mongoose");

const analysisReportSchema = new mongoose.Schema(
  {
    project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true, unique: true },
    scan: { type: mongoose.Schema.Types.ObjectId, ref: "Scan" },
    summary: String,
    // These are produced and sanitized by services/analysis; stored as documents.
    scores: mongoose.Schema.Types.Mixed,
    counts: mongoose.Schema.Types.Mixed,
    architectureAiScore: Number,
    review: mongoose.Schema.Types.Mixed,
    roadmap: mongoose.Schema.Types.Mixed,
    dependencies: [mongoose.Schema.Types.Mixed],
    dependenciesChecked: Boolean,
    coverage: mongoose.Schema.Types.Mixed,
    reviewedPaths: [String],
    providers: [String],
    aiStatus: { type: String, enum: ["complete", "partial", "unavailable", "skipped"] },
    warnings: [String]
  },
  { timestamps: true, minimize: false }
);

module.exports = mongoose.model("Analysis", analysisReportSchema);

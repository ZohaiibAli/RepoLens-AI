// api/models/Finding.js — one problem found in a project's code.
const mongoose = require("mongoose");
const { CATEGORIES, SEVERITIES, EFFORTS } = require("../services/analysis/findings");

const findingSchema = new mongoose.Schema(
  {
    project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true },
    fingerprint: { type: String, required: true },
    ruleId: String,
    category: { type: String, enum: CATEGORIES, required: true },
    severity: { type: String, enum: SEVERITIES, required: true },
    // Numeric mirror of severity so queries can sort most severe first.
    rank: { type: Number, required: true },
    title: { type: String, required: true },
    description: String,
    recommendation: String,
    suggestedCode: String,
    file: String,
    line: Number,
    evidence: String,
    effort: { type: String, enum: EFFORTS, default: "medium" },
    source: { type: String, enum: ["static", "ai", "dependency"], required: true },
    confidence: String,
    model: String,
    status: { type: String, enum: ["open", "resolved", "ignored"], default: "open" },
    fix: {
      type: new mongoose.Schema(
        { explanation: String, code: String, language: String, steps: [String], caveats: [String], provider: String, generatedAt: Date },
        { _id: false }
      ),
      default: undefined
    }
  },
  { timestamps: true }
);

findingSchema.index({ project: 1, category: 1, rank: 1 });

module.exports = mongoose.model("Finding", findingSchema);

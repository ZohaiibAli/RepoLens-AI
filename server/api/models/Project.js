// api/models/Project.js
const mongoose = require("mongoose");

const analysisSchema = {
  totalFiles: Number,
  totalFolders: Number,
  components: Number,
  services: Number,
  totalDependencies: Number,
  complexityScore: Number,
  architectureType: String,
  healthLevel: String,
  healthScore: Number,
  riskLevel: String,
  criticalCount: Number,
  truncated: Boolean
};

const projectSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    name: String,
    repoUrl: String,
    branch: { type: String, default: "main" },
    repoSource: { type: String, enum: ["github"], default: "github" },
    description: String,
    techStack: [String],
    status: {
      type: String,
      enum: ["created", "scanning", "completed", "failed"],
      default: "created"
    },
    error: String,
    latestScan: { type: mongoose.Schema.Types.ObjectId, ref: "Scan" },
    // default: undefined (not the implicit {}) so an unscanned project's analysis
    // reads back as genuinely absent — "project.analysis || null" only works if
    // Mongoose doesn't silently default nested-object fields to an empty object.
    analysis: { type: analysisSchema, default: undefined },
    previousAnalysis: { type: analysisSchema, default: undefined },
    repoMeta: {
      language: String,
      license: String,
      description: String,
      stars: Number
    },
    readme: String,
    // Summary of the latest deep analysis; the full report lives in Analysis/Finding.
    quality: {
      type: new mongoose.Schema(
        { scores: mongoose.Schema.Types.Mixed, counts: mongoose.Schema.Types.Mixed, aiStatus: String, analyzedAt: Date },
        { _id: false }
      ),
      default: undefined
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model("Project", projectSchema);

// api/models/Scan.js
const mongoose = require("mongoose");

const scanSchema = new mongoose.Schema(
  {
    project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true },
    status: {
      type: String,
      enum: ["queued", "running", "completed", "failed"],
      default: "queued"
    },
    progress: { type: Number, default: 0 },
    currentStepIndex: { type: Number, default: 0 },
    error: String,
    startedAt: Date,
    completedAt: Date
  },
  { timestamps: true }
);

module.exports = mongoose.model("Scan", scanSchema);

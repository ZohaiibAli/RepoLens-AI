// api/models/TimelineEvent.js
const mongoose = require("mongoose");

const timelineEventSchema = new mongoose.Schema(
  {
    project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true },
    sha: { type: String, required: true },
    message: { type: String, required: true },
    description: String,
    author: String,
    authorInitials: String,
    date: { type: Date, required: true },
    type: {
      type: String,
      enum: ["Added", "Modified", "Removed", "Deprecated", "Restored"],
      default: "Modified"
    },
    impact: {
      type: String,
      enum: ["Breaking", "High", "Low", "None"],
      default: "Low"
    },
    isRelease: { type: Boolean, default: false },
    version: String
  },
  { timestamps: true }
);

timelineEventSchema.index({ project: 1, sha: 1 }, { unique: true });
timelineEventSchema.index({ project: 1, date: -1 });

module.exports = mongoose.model("TimelineEvent", timelineEventSchema);

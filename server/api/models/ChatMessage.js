// api/models/ChatMessage.js — assistant conversation, one thread per project.
const mongoose = require("mongoose");

const chatMessageSchema = new mongoose.Schema(
  {
    project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    role: { type: String, enum: ["user", "assistant"], required: true },
    content: { type: String, required: true },
    finding: { type: mongoose.Schema.Types.ObjectId, ref: "Finding" },
    contextFiles: [String],
    provider: String,
    interrupted: Boolean
  },
  { timestamps: true }
);

chatMessageSchema.index({ project: 1, createdAt: 1 });

module.exports = mongoose.model("ChatMessage", chatMessageSchema);

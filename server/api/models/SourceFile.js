// api/models/SourceFile.js
//
// Secret-masked source kept so the assistant can quote real code. Replaced on every
// scan and removed when the project is deleted.
const mongoose = require("mongoose");

const sourceFileSchema = new mongoose.Schema(
  {
    project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true },
    path: { type: String, required: true },
    language: String,
    content: String,
    lines: Number,
    size: Number
  },
  { timestamps: false }
);

sourceFileSchema.index({ project: 1, path: 1 });

module.exports = mongoose.model("SourceFile", sourceFileSchema);

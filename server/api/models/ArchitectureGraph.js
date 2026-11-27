// api/models/ArchitectureGraph.js
const mongoose = require("mongoose");

const nodeSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    layer: {
      type: String,
      enum: ["API", "Service", "Database", "Queue", "Cache", "UI"],
      required: true
    },
    risk: { type: String, enum: ["Low", "Medium", "High", "Critical"], required: true },
    health: { type: String, enum: ["Healthy", "Warning", "Critical"], required: true },
    healthScore: { type: Number, required: true },
    dependencies: { type: Number, default: 0 },
    description: String,
    kind: { type: String, enum: ["code", "infra"], default: "code" }
  },
  { _id: false }
);

const edgeSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    from: { type: String, required: true },
    to: { type: String, required: true },
    type: { type: String, enum: ["sync", "async", "event", "data"], required: true },
    bidirectional: { type: Boolean, default: false },
    derivation: { type: String, enum: ["manifest", "compose", "convention"], required: true }
  },
  { _id: false }
);

const architectureGraphSchema = new mongoose.Schema(
  {
    project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true, unique: true },
    scan: { type: mongoose.Schema.Types.ObjectId, ref: "Scan" },
    nodes: [nodeSchema],
    edges: [edgeSchema],
    meta: {
      truncated: { type: Boolean, default: false },
      manifestFound: { type: Boolean, default: false },
      composeFound: { type: Boolean, default: false },
      manifestType: String
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model("ArchitectureGraph", architectureGraphSchema);

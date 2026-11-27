// api/controllers/timeline.controller.js
const TimelineEvent = require("../models/TimelineEvent");
const { getOwnedProject } = require("./project.controller");

exports.getTimeline = async (req, res) => {
  const project = await getOwnedProject(req);
  const entries = await TimelineEvent.find({ project: project._id })
    .sort({ date: -1 })
    .limit(200);

  res.json({ entries });
};

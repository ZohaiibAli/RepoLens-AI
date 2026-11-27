// api/controllers/documentation.controller.js
const ArchitectureGraph = require("../models/ArchitectureGraph");
const { getOwnedProject } = require("./project.controller");

function summarizeLayers(nodes) {
  const byLayer = {};
  nodes.forEach(n => {
    byLayer[n.layer] = byLayer[n.layer] || { layer: n.layer, count: 0, totalHealth: 0 };
    byLayer[n.layer].count++;
    byLayer[n.layer].totalHealth += n.healthScore;
  });
  return Object.values(byLayer).map(l => ({
    layer: l.layer,
    count: l.count,
    avgHealth: Math.round(l.totalHealth / l.count)
  }));
}

exports.getDocumentation = async (req, res) => {
  const project = await getOwnedProject(req);
  const graph = await ArchitectureGraph.findOne({ project: project._id });

  res.json({
    project: {
      name: project.name,
      description: project.description || project.repoMeta?.description || "",
      repoUrl: project.repoUrl,
      branch: project.branch
    },
    about: {
      language: project.repoMeta?.language || null,
      license: project.repoMeta?.license || null,
      stars: project.repoMeta?.stars || 0
    },
    techStack: project.techStack || [],
    analysis: project.analysis || null,
    layers: graph ? summarizeLayers(graph.nodes) : [],
    manifestFound: graph?.meta?.manifestFound || false,
    composeFound: graph?.meta?.composeFound || false,
    readme: project.readme || null
  });
};

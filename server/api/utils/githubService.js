// api/utils/githubService.js
const axios = require("axios");
const { AppError } = require("./errors");

const githubAPI = axios.create({
  baseURL: "https://api.github.com",
  headers: {
    Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
    Accept: "application/vnd.github+json"
  }
});

// Wraps a GitHub API call so every caller gets a distinguishing, honest error
// instead of one generic "GitHub scan failed" message.
async function ghRequest(promise) {
  try {
    return await promise;
  } catch (error) {
    const status = error.response?.status;
    const remaining = error.response?.headers?.["x-ratelimit-remaining"];

    if (status === 403 && remaining === "0") {
      throw new AppError(429, "GitHub API rate limit exceeded. Please try again later.");
    }
    if (status === 404) {
      throw new AppError(404, "Repository not found. It may be private, renamed, or misspelled.");
    }
    if (status === 401 || status === 403) {
      throw new AppError(403, "GitHub access denied for this repository.");
    }
    throw new AppError(502, "Failed to reach GitHub. Please try again.");
  }
}

function extractRepoInfo(repoUrl) {
  if (typeof repoUrl !== "string") {
    throw new AppError(400, "Repository URL is required.");
  }

  const match = repoUrl
    .trim()
    .match(/^https?:\/\/(www\.)?github\.com\/([^/\s]+)\/([^/\s#?]+?)(\.git)?\/?$/i);

  if (!match) {
    throw new AppError(400, "Only public GitHub repository URLs are supported (https://github.com/owner/repo).");
  }

  return { owner: match[2], repo: match[3] };
}

async function getRepoMeta(owner, repo) {
  const res = await ghRequest(githubAPI.get(`/repos/${owner}/${repo}`));
  const data = res.data;

  return {
    defaultBranch: data.default_branch,
    language: data.language,
    license: data.license?.name || null,
    description: data.description || "",
    stars: data.stargazers_count || 0,
    private: !!data.private
  };
}

async function getRepoTree(owner, repo, branch) {
  // Branch names legitimately contain "/" (feature/login) — without encoding, the
  // slash is read as another path segment and GitHub 404s on a branch that exists.
  const res = await ghRequest(
    githubAPI.get(
      `/repos/${owner}/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`
    )
  );

  return {
    tree: res.data.tree || [],
    truncated: !!res.data.truncated
  };
}

const MANIFEST_CANDIDATES = [
  { path: "package.json", type: "node" },
  { path: "requirements.txt", type: "python" },
  { path: "pyproject.toml", type: "python" },
  { path: "go.mod", type: "go" },
  { path: "pom.xml", type: "java" },
  { path: "build.gradle", type: "java" }
];

async function getFileContent(owner, repo, path) {
  // Encode each segment separately so nested paths stay paths but spaces/#/? in a
  // filename don't break the request URL.
  const safePath = path.split("/").map(encodeURIComponent).join("/");
  const res = await ghRequest(
    githubAPI.get(`/repos/${owner}/${repo}/contents/${safePath}`)
  );

  if (Array.isArray(res.data) || !res.data.content) return null;
  return Buffer.from(res.data.content, res.data.encoding || "base64").toString("utf-8");
}

// Only looks at the first 1-2 tree levels for a known manifest filename —
// a bounded, "structural" lookup, not full-repo content parsing.
async function getManifestContent(owner, repo, tree) {
  const shallowPaths = new Set(
    tree
      .filter(item => item.type === "blob" && item.path.split("/").length <= 2)
      .map(item => item.path)
  );

  for (const candidate of MANIFEST_CANDIDATES) {
    const found = [...shallowPaths].find(
      p => p === candidate.path || p.endsWith(`/${candidate.path}`)
    );
    if (!found) continue;

    const content = await getFileContent(owner, repo, found).catch(() => null);
    if (content) return { type: candidate.type, path: found, content };
  }

  return null;
}

async function getComposeFile(owner, repo, tree) {
  // "compose.yaml" is Docker Compose v2's current default filename; "docker-compose.yml"
  // is the older one. Repos in the wild use either, so match both.
  const composePath = tree.find(
    item =>
      item.type === "blob" &&
      /^(docker-)?compose\.ya?ml$/i.test(item.path)
  );
  if (!composePath) return null;

  const content = await getFileContent(owner, repo, composePath.path).catch(() => null);
  return content ? { path: composePath.path, content } : null;
}

async function getReadme(owner, repo) {
  try {
    const res = await githubAPI.get(`/repos/${owner}/${repo}/readme`);
    return Buffer.from(res.data.content, res.data.encoding || "base64").toString("utf-8");
  } catch {
    return null;
  }
}

// Capped, paginated commit history — last ~100 commits, not the entire log.
async function getCommits(owner, repo, branch, { perPage = 50, maxPages = 2 } = {}) {
  const commits = [];

  for (let page = 1; page <= maxPages; page++) {
    const res = await ghRequest(
      githubAPI.get(`/repos/${owner}/${repo}/commits`, {
        params: { sha: branch, per_page: perPage, page }
      })
    );
    commits.push(...res.data);
    if (res.data.length < perPage) break;
  }

  return commits;
}

async function getTags(owner, repo) {
  const res = await ghRequest(
    githubAPI.get(`/repos/${owner}/${repo}/tags`, { params: { per_page: 30 } })
  ).catch(() => ({ data: [] }));

  return res.data || [];
}

module.exports = {
  extractRepoInfo,
  getRepoMeta,
  getRepoTree,
  getManifestContent,
  getComposeFile,
  getReadme,
  getCommits,
  getTags
};

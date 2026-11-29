// api/services/analysis/sourceFetcher.js
//
// Downloads a repository once as a gzipped tarball and reads it entirely in memory.
// One request instead of one per file keeps well inside GitHub's rate limit, and
// nothing from an untrusted repository is ever written to disk or executed.
const zlib = require("zlib");
const axios = require("axios");
const tar = require("tar-stream");
const { AppError } = require("../../utils/errors");
const selector = require("./fileSelector");

const LIMITS = {
  compressedBytes: 120 * 1024 * 1024,
  unpackedBytes: 600 * 1024 * 1024,
  keptBytes: 12 * 1024 * 1024,
  keptFiles: 1500,
  timeoutMs: 120000
};

/** Reads a gzipped tar stream into `{ files, allPaths, truncated }`. */
function extractTarball(input, limits = LIMITS) {
  return new Promise((resolve, reject) => {
    const files = [];
    const allPaths = [];
    let compressed = 0;
    let unpacked = 0;
    let kept = 0;
    let truncated = false;
    let settled = false;

    const gunzip = zlib.createGunzip();
    const extract = tar.extract();

    const fail = error => {
      if (settled) return;
      settled = true;
      input.destroy?.();
      gunzip.destroy();
      extract.destroy();
      reject(error);
    };

    input.on("data", chunk => {
      compressed += chunk.length;
      if (compressed > limits.compressedBytes) {
        fail(new AppError(413, "Repository is too large to analyze (over 120 MB compressed)."));
      }
    });

    gunzip.on("data", chunk => {
      unpacked += chunk.length;
      if (unpacked > limits.unpackedBytes) {
        fail(new AppError(413, "Repository is too large to analyze once unpacked."));
      }
    });

    extract.on("entry", (header, stream, next) => {
      // GitHub wraps everything in a single "<owner>-<repo>-<sha>/" folder.
      const path = header.name.split("/").slice(1).join("/");
      const skip = () => {
        stream.on("end", next);
        stream.resume();
      };

      if (header.type !== "file" || !path) return skip();
      allPaths.push({ path, size: header.size });
      if (!selector.isReadable(path, header.size)) return skip();

      const isLock = selector.isLockfile(path);
      if (!isLock && (files.length >= limits.keptFiles || kept + header.size > limits.keptBytes)) {
        truncated = true;
        return skip();
      }

      const chunks = [];
      stream.on("data", c => chunks.push(c));
      stream.on("end", () => {
        const buffer = Buffer.concat(chunks);
        if (!buffer.includes(0)) {
          const content = buffer.toString("utf-8").replace(/\r\n?/g, "\n");
          files.push({ path, content, size: header.size });
          if (!isLock) kept += header.size;
        }
        next();
      });
    });

    extract.on("finish", () => {
      if (settled) return;
      settled = true;
      resolve({ files, allPaths, truncated });
    });

    input.on("error", fail);
    gunzip.on("error", () => fail(new AppError(502, "GitHub returned a corrupt repository archive.")));
    extract.on("error", () => fail(new AppError(502, "Could not unpack the repository archive.")));

    input.pipe(gunzip).pipe(extract);
  });
}

async function fetchRepositorySource(owner, repo, branch) {
  let response;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LIMITS.timeoutMs);

  try {
    response = await axios.get(
      `https://api.github.com/repos/${owner}/${repo}/tarball/${encodeURIComponent(branch)}`,
      {
        responseType: "stream",
        signal: controller.signal,
        headers: {
          Accept: "application/vnd.github+json",
          "User-Agent": "RepoLens-AI",
          ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {})
        }
      }
    );
    return await extractTarball(response.data);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (controller.signal.aborted) throw new AppError(504, "Timed out downloading the repository.");
    if (error.response?.status === 404) throw new AppError(404, `Branch "${branch}" was not found in this repository.`);
    throw new AppError(502, "Failed to download the repository from GitHub.");
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { fetchRepositorySource, extractTarball };

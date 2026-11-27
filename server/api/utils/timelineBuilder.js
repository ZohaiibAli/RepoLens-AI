// api/utils/timelineBuilder.js
//
// Turns real GitHub commits into TimelineEvent-shaped entries. Classification is a
// message-only heuristic (conventional-commit signals preferred, keyword fallback) —
// deliberately does not fetch per-commit file/stat data (one extra GitHub API call
// per commit does not scale and burns rate limit fast).
const CONVENTIONAL_RE = /^(\w+)(\([^)]*\))?(!)?:\s*(.+)/;

const TYPE_MAP = {
  feat: "Added", feature: "Added",
  fix: "Modified", bugfix: "Modified",
  refactor: "Modified", perf: "Modified", style: "Modified",
  chore: "Modified", docs: "Modified", test: "Modified", ci: "Modified", build: "Modified",
  revert: "Restored"
};

function classifyCommit(message) {
  const firstLine = message.split("\n")[0];
  const lowerFull = message.toLowerCase();
  // Real conventional-commit breaking-change signal, not a keyword guess.
  const hasBreakingFooter = /breaking[ -]change:/i.test(message);
  const match = firstLine.match(CONVENTIONAL_RE);
  const breakingBang = match?.[3] === "!";

  let type = "Modified";
  if (/\bdeprecat/.test(lowerFull)) type = "Deprecated";
  else if (/\b(revert|rollback|restore)\b/.test(lowerFull)) type = "Restored";
  else if (/\b(remove|delete|drop)\b/.test(lowerFull)) type = "Removed";
  else if (match && TYPE_MAP[match[1].toLowerCase()]) type = TYPE_MAP[match[1].toLowerCase()];
  else if (/\b(add|introduce|implement|new)\b/.test(lowerFull)) type = "Added";

  let impact = "Low";
  if (breakingBang || hasBreakingFooter) impact = "Breaking";
  else if (["Removed", "Deprecated", "Restored"].includes(type)) impact = "High";

  return { type, impact };
}

function authorInitialsFromName(name) {
  if (!name) return "??";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function buildTimelineEvents(commits, tags) {
  const tagBySha = {};
  (tags || []).forEach(t => {
    if (t.commit?.sha) tagBySha[t.commit.sha] = t.name;
  });

  return (commits || []).map(c => {
    const message = c.commit?.message || "(no message)";
    const { type, impact } = classifyCommit(message);
    // GitHub returns author:null for commits from deleted/unlinked accounts.
    const authorName = c.author?.login || c.commit?.author?.name || "Unknown";
    const dateStr = c.commit?.author?.date || c.commit?.committer?.date;
    const lines = message.split("\n");
    const subject = lines[0].slice(0, 200);
    const body = lines.slice(1).join("\n").trim();

    return {
      sha: c.sha,
      message: subject,
      description: (body || subject).slice(0, 1000),
      author: authorName,
      authorInitials: authorInitialsFromName(authorName),
      date: dateStr ? new Date(dateStr) : new Date(),
      type,
      impact,
      isRelease: !!tagBySha[c.sha],
      version: tagBySha[c.sha] || c.sha.slice(0, 7)
    };
  });
}

module.exports = { classifyCommit, buildTimelineEvents };

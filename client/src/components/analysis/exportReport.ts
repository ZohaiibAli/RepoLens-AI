import type { AnalysisReport, Finding, ReviewAreaKey } from "../../lib/api";
import { CATEGORIES, CATEGORY_META, EFFORT_LABEL, SEVERITIES } from "./common";

const AREAS: [ReviewAreaKey, string][] = [
  ["architecture", "Architecture"],
  ["folderStructure", "Folder structure"],
  ["dependencies", "Dependencies"],
  ["scalability", "Scalability"],
];

/** A fence long enough that code containing backticks cannot close it early. */
function fence(code: string, lang = "") {
  const longest = Math.max(2, ...(code.match(/`+/g) || []).map(m => m.length));
  const ticks = "`".repeat(longest + 1);
  return `${ticks}${lang}\n${code}\n${ticks}`;
}

export function buildReportMarkdown(
  project: { name: string; repoUrl: string; branch: string },
  report: AnalysisReport,
  findings: Finding[]
): string {
  const out: string[] = [];
  const open = findings.filter(f => f.status === "open");
  const s = report.scores;

  out.push(`# ${project.name} — RepoLens AI report`, "");
  out.push(`Repository: ${project.repoUrl} (branch \`${project.branch}\`)  `);
  out.push(`Analyzed: ${new Date(report.updatedAt).toLocaleString()}`, "");
  out.push("## Scores", "");
  out.push("| Area | Score |", "| --- | --- |", `| **Overall** | **${s.overall}** |`);
  for (const c of CATEGORIES) out.push(`| ${CATEGORY_META[c].label} | ${s[c]} |`);
  out.push("");
  if (report.summary) out.push("## Summary", "", report.summary, "");

  out.push(`## Findings (${open.length} open)`, "");
  for (const sev of SEVERITIES) {
    const group = open.filter(f => f.severity === sev);
    if (!group.length) continue;
    out.push(`### ${sev[0].toUpperCase()}${sev.slice(1)} (${group.length})`, "");
    for (const f of group) {
      out.push(`#### ${f.title}`, "");
      out.push(`- **Category:** ${CATEGORY_META[f.category].label}`);
      if (f.file) out.push(`- **Location:** \`${f.file}${f.line ? `:${f.line}` : ""}\``);
      out.push(`- **Effort:** ${EFFORT_LABEL[f.effort]}`, "");
      out.push(f.description, "", `**Better approach:** ${f.recommendation}`, "");
      const code = f.fix?.code || f.suggestedCode;
      if (code) out.push(fence(code), "");
    }
  }

  out.push("## Architecture review", "");
  for (const [key, title] of AREAS) {
    const area = report.review[key];
    out.push(`### ${title}${area.score !== null ? ` — ${area.score}/100` : ""}`, "", area.assessment, "");
    for (const sug of area.suggestions) out.push(`- **${sug.title}** (${sug.priority} priority): ${sug.suggestion}`);
    out.push("");
  }
  if (report.review.recommendedStructure) {
    out.push("### Recommended structure", "", fence(report.review.recommendedStructure), "");
  }

  const vulnerable = report.dependencies.filter(d => d.vulnerabilities.length);
  if (vulnerable.length) {
    out.push("## Vulnerable dependencies", "", "| Package | Version | Advisories | Fixed in |", "| --- | --- | --- | --- |");
    for (const d of vulnerable) {
      const fixes = d.vulnerabilities.map(v => v.fixedIn).filter(Boolean).join(", ") || "—";
      out.push(`| ${d.name} | ${d.version ?? d.declared} | ${d.vulnerabilities.map(v => v.id).join(", ")} | ${fixes} |`);
    }
    out.push("");
  }

  out.push("## Roadmap", "");
  for (const phase of report.roadmap.phases) {
    out.push(`### ${phase.title}${phase.timeframe ? ` (${phase.timeframe})` : ""}`, "");
    if (phase.goal) out.push(`_${phase.goal}_`, "");
    for (const item of phase.items) out.push(`- [${item.done ? "x" : " "}] **${item.title}** — ${item.detail}`);
    out.push("");
  }

  return out.join("\n");
}

export function downloadText(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

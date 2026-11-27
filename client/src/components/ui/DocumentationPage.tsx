/**
 * Code Chronicle — Documentation
 * -------------------------------------------
 * Auto-generated system documentation with sidebar navigation.
 * Color palette aligned 1:1 with Dashboard.tsx
 *
 * @tech  React 18 · TypeScript · Tailwind CSS · react-markdown
 * @note  Real repo facts + README, fetched per project.
 */

import React, { useState, useRef, useCallback, useEffect } from "react";
import { useParams } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { docsApi, ApiError, type DocumentationResponse } from "../../lib/api";
import AppNavbar from "../AppNavbar";

// ─── Types ────────────────────────────────────────────────────────────────────

type BlockType =
  | "h1" | "h2" | "h3" | "h4"
  | "p" | "code" | "callout" | "table"
  | "list" | "divider" | "badge-row" | "markdown";

type CalloutVariant = "info" | "warning" | "danger" | "success";
type BadgeVariant   = "blue" | "cyan" | "green" | "amber" | "rose" | "violet" | "slate";

interface HeadingBlock  { type: "h1"|"h2"|"h3"|"h4"; text: string; anchor: string; }
interface ParagraphBlock { type: "p";   text: string; }
interface CodeBlock     { type: "code"; lang: string; code: string; }
interface CalloutBlock  { type: "callout"; variant: CalloutVariant; title: string; text: string; }
interface TableBlock    { type: "table"; headers: string[]; rows: string[][]; }
interface ListBlock     { type: "list"; ordered?: boolean; items: string[]; }
interface DividerBlock  { type: "divider"; }
interface BadgeRowBlock { type: "badge-row"; items: { label: string; variant: BadgeVariant }[]; }
interface MarkdownBlock { type: "markdown"; text: string; }

type ContentBlock =
  | HeadingBlock | ParagraphBlock | CodeBlock | CalloutBlock
  | TableBlock   | ListBlock      | DividerBlock | BadgeRowBlock | MarkdownBlock;

interface DocSection {
  id: string;
  title: string;
  icon: React.ReactNode;
  subsections: { id: string; title: string }[];
  content: ContentBlock[];
}

// ─── SVG Icons ────────────────────────────────────────────────────────────────

const IcoChevronRight = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <polyline points="9 18 15 12 9 6"/>
  </svg>
);
const IcoChevronDown = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <polyline points="6 9 12 15 18 9"/>
  </svg>
);
const IcoBook = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <path d="M2 3h6a4 4 0 014 4v14a3 3 0 00-3-3H2z"/>
    <path d="M22 3h-6a4 4 0 00-4 4v14a3 3 0 013-3h7z"/>
  </svg>
);
const IcoLayers = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <polygon points="12 2 2 7 12 12 22 7 12 2"/>
    <polyline points="2 17 12 22 22 17"/>
    <polyline points="2 12 12 17 22 12"/>
  </svg>
);
const IcoCode = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <polyline points="16 18 22 12 16 6"/>
    <polyline points="8 6 2 12 8 18"/>
  </svg>
);
const IcoServer = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <rect x="2" y="2" width="20" height="8" rx="2" ry="2"/>
    <rect x="2" y="14" width="20" height="8" rx="2" ry="2"/>
    <line x1="6" y1="6" x2="6.01" y2="6"/>
    <line x1="6" y1="18" x2="6.01" y2="18"/>
  </svg>
);
const IcoDownload = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/>
    <polyline points="7 10 12 15 17 10"/>
    <line x1="12" y1="15" x2="12" y2="3"/>
  </svg>
);
const IcoCopy = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
    <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/>
  </svg>
);
const IcoCheck = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <polyline points="20 6 9 17 4 12"/>
  </svg>
);
const IcoMenu = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
    <line x1="3" y1="6" x2="21" y2="6"/>
    <line x1="3" y1="12" x2="21" y2="12"/>
    <line x1="3" y1="18" x2="21" y2="18"/>
  </svg>
);
const IcoSearch = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
  </svg>
);
const IcoInfo = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <circle cx="12" cy="12" r="10"/>
    <line x1="12" y1="8" x2="12" y2="12"/>
    <line x1="12" y1="16" x2="12.01" y2="16"/>
  </svg>
);
const IcoAlert = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
    <line x1="12" y1="9" x2="12" y2="13"/>
    <line x1="12" y1="17" x2="12.01" y2="17"/>
  </svg>
);
const IcoX = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
    <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
  </svg>
);

// ─── Real Doc Content ─────────────────────────────────────────────────────────
// Every block below is derived from the actual scanned repo — no fabricated
// ADR narratives, API tables, or deployment configs (those can't be honestly
// derived under the structural-heuristic scan, so they're cut, not faked).

function buildDocSections(doc: DocumentationResponse): DocSection[] {
  const badges: { label: string; variant: BadgeVariant }[] = [];
  if (doc.about.language) badges.push({ label: doc.about.language, variant: "blue" });
  doc.techStack.forEach(t => badges.push({ label: t, variant: "cyan" }));
  if (doc.about.license) badges.push({ label: doc.about.license, variant: "slate" });
  badges.push({
    label: doc.manifestFound ? "Manifest Detected" : "No Manifest Detected",
    variant: doc.manifestFound ? "green" : "amber",
  });
  if (doc.composeFound) badges.push({ label: "docker-compose Detected", variant: "green" });

  const overviewContent: ContentBlock[] = [
    { type: "h1", text: doc.project.name, anchor: "overview-intro" },
    { type: "p", text: doc.project.description || "No description provided in the repository." },
    { type: "badge-row", items: badges },
    {
      type: "callout",
      variant: "info",
      title: "Auto-Generated Documentation",
      text: `Generated from the latest scan of ${doc.project.repoUrl} (branch: ${doc.project.branch}). Every fact below is derived directly from the repository — nothing here is hand-written.`,
    },
  ];

  if (doc.analysis) {
    overviewContent.push(
      { type: "h2", text: "Health Summary", anchor: "overview-health" },
      {
        type: "table",
        headers: ["Metric", "Value"],
        rows: [
          ["Architecture Type", doc.analysis.architectureType],
          ["Health Score", `${doc.analysis.healthScore} / 100 (${doc.analysis.healthLevel})`],
          ["Risk Level", doc.analysis.riskLevel],
          ["Complexity Score", `${doc.analysis.complexityScore} / 100`],
          ["Total Files", String(doc.analysis.totalFiles)],
          ["Total Folders", String(doc.analysis.totalFolders)],
          ["Components", String(doc.analysis.components)],
          ["Dependencies", String(doc.analysis.totalDependencies)],
          ["Critical-Risk Components", String(doc.analysis.criticalCount)],
        ],
      }
    );
    if (doc.analysis.truncated) {
      overviewContent.push({
        type: "callout",
        variant: "warning",
        title: "Partial Scan",
        text: "This repository exceeded GitHub's tree size limit — the analysis above is based on a partial file listing.",
      });
    }
  } else {
    overviewContent.push({ type: "callout", variant: "warning", title: "Not Yet Scanned", text: "Run a scan to populate health metrics." });
  }

  const archContent: ContentBlock[] = [
    { type: "h1", text: "System Architecture", anchor: "arch-layers" },
    {
      type: "p",
      text: "Components below were identified structurally from the repository's file/folder layout, package manifest, and (if present) docker-compose.yml.",
    },
  ];
  if (doc.layers.length > 0) {
    archContent.push({
      type: "table",
      headers: ["Layer", "Components", "Avg Health"],
      rows: doc.layers.map(l => [l.layer, String(l.count), `${l.avgHealth}%`]),
    });
  } else {
    archContent.push({ type: "callout", variant: "info", title: "No components detected", text: "Run a scan to populate the architecture graph." });
  }

  archContent.push({ type: "h2", text: "Technology Stack", anchor: "arch-techstack" });
  archContent.push(
    doc.techStack.length > 0
      ? { type: "list", items: doc.techStack }
      : { type: "p", text: "No tech stack was specified when this project was created." }
  );

  return [
    {
      id: "overview",
      title: "Overview",
      icon: <IcoBook />,
      subsections: [
        { id: "overview-intro", title: "Introduction" },
        { id: "overview-health", title: "Health Summary" },
      ],
      content: overviewContent,
    },
    {
      id: "architecture",
      title: "Architecture",
      icon: <IcoLayers />,
      subsections: [
        { id: "arch-layers", title: "Layers" },
        { id: "arch-techstack", title: "Technology Stack" },
      ],
      content: archContent,
    },
    {
      id: "readme",
      title: "README",
      icon: <IcoCode />,
      subsections: [{ id: "readme-content", title: "README.md" }],
      content: [
        { type: "h1", text: "README", anchor: "readme-content" },
        doc.readme
          ? { type: "markdown", text: doc.readme }
          : { type: "callout", variant: "info", title: "No README found", text: "This repository does not have a README.md file." },
      ],
    },
  ];
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function badgeVariantCls(v: BadgeVariant): string {
  return {
    blue:   "bg-blue-500/15 text-blue-300 ring-blue-500/25",
    cyan:   "bg-cyan-500/15 text-cyan-300 ring-cyan-500/25",
    green:  "bg-emerald-500/15 text-emerald-300 ring-emerald-500/25",
    amber:  "bg-amber-500/15 text-amber-300 ring-amber-500/25",
    rose:   "bg-rose-500/15 text-rose-300 ring-rose-500/25",
    violet: "bg-violet-500/15 text-violet-300 ring-violet-500/25",
    slate:  "bg-slate-700/40 text-slate-400 ring-slate-600/25",
  }[v];
}

function calloutCls(v: CalloutVariant) {
  return {
    info:    { wrap: "border-blue-500/25 bg-blue-500/[0.06]",    icon: "text-blue-400",    title: "text-blue-300",    Ico: IcoInfo  },
    warning: { wrap: "border-amber-500/25 bg-amber-500/[0.06]",  icon: "text-amber-400",   title: "text-amber-300",   Ico: IcoAlert },
    danger:  { wrap: "border-rose-500/25 bg-rose-500/[0.06]",    icon: "text-rose-400",    title: "text-rose-300",    Ico: IcoAlert },
    success: { wrap: "border-emerald-500/25 bg-emerald-500/[0.06]",icon:"text-emerald-400",title: "text-emerald-300", Ico: IcoCheck },
  }[v];
}

function langLabel(lang: string): string {
  return { typescript:"TypeScript", javascript:"JavaScript", bash:"Shell", json:"JSON", yaml:"YAML", go:"Go", python:"Python" }[lang] ?? lang.toUpperCase();
}

function sectionToMarkdown(section: DocSection): string {
  const lines: string[] = [`# ${section.title}\n`];
  section.content.forEach(b => {
    switch (b.type) {
      case "h1": lines.push(`# ${b.text}\n`); break;
      case "h2": lines.push(`## ${b.text}\n`); break;
      case "h3": lines.push(`### ${b.text}\n`); break;
      case "h4": lines.push(`#### ${b.text}\n`); break;
      case "p": lines.push(`${b.text}\n`); break;
      case "code": lines.push(`\`\`\`${b.lang}\n${b.code}\n\`\`\`\n`); break;
      case "callout": lines.push(`> **${b.title}**: ${b.text}\n`); break;
      case "list": b.items.forEach((item, i) => lines.push(b.ordered ? `${i+1}. ${item}` : `- ${item}`)); lines.push(""); break;
      case "table":
        lines.push(`| ${b.headers.join(" | ")} |`);
        lines.push(`| ${b.headers.map(() => "---").join(" | ")} |`);
        b.rows.forEach(r => lines.push(`| ${r.join(" | ")} |`));
        lines.push("");
        break;
      case "divider": lines.push("---\n"); break;
      case "markdown": lines.push(`${b.text}\n`); break;
      default: break;
    }
  });
  return lines.join("\n");
}

// ─── Content Renderers ────────────────────────────────────────────────────────

const CodeBlock: React.FC<{ block: CodeBlock }> = ({ block }) => {
  const [copied, setCopied] = useState(false);
  const copy = useCallback(async () => {
    await navigator.clipboard.writeText(block.code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [block.code]);

  const lines = block.code.split("\n");

  return (
    <div className="my-5 overflow-hidden rounded-xl border border-white/[0.08] bg-[#070d1a] shadow-xl shadow-black/40">
      {/* Header bar */}
      <div className="flex items-center justify-between border-b border-white/[0.06] bg-white/[0.02] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <div className="flex gap-1.5">
            <span className="h-3 w-3 rounded-full bg-rose-500/40" />
            <span className="h-3 w-3 rounded-full bg-amber-500/40" />
            <span className="h-3 w-3 rounded-full bg-emerald-500/40" />
          </div>
          <span className="ml-2 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
            {langLabel(block.lang)}
          </span>
        </div>
        <button
          onClick={copy}
          className="flex items-center gap-1.5 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-1 text-[10px] font-semibold text-slate-500 transition hover:bg-white/[0.06] hover:text-slate-300"
        >
          {copied ? <IcoCheck /> : <IcoCopy />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      {/* Code body */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm font-mono">
          <tbody>
            {lines.map((line, i) => (
              <tr key={i} className="group">
                <td className="select-none border-r border-white/[0.04] px-4 py-0 text-right text-[11px] leading-6 text-slate-700 group-hover:text-slate-600 w-10 align-top">
                  {i + 1}
                </td>
                <td className="px-4 py-0 leading-6 text-slate-300 whitespace-pre">
                  {line || " "}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// Styles the real, fetched README markdown to match this page's dark theme.
const markdownComponents = {
  h1: (props: React.HTMLAttributes<HTMLHeadingElement>) => <h1 className="mt-8 mb-3 text-2xl font-bold text-white" {...props} />,
  h2: (props: React.HTMLAttributes<HTMLHeadingElement>) => <h2 className="mt-6 mb-2 text-lg font-semibold text-white" {...props} />,
  h3: (props: React.HTMLAttributes<HTMLHeadingElement>) => <h3 className="mt-5 mb-2 text-base font-semibold text-slate-200" {...props} />,
  p: (props: React.HTMLAttributes<HTMLParagraphElement>) => <p className="my-3 text-sm leading-7 text-slate-300" {...props} />,
  a: (props: React.AnchorHTMLAttributes<HTMLAnchorElement>) => <a className="text-blue-400 hover:text-blue-300 underline" target="_blank" rel="noopener noreferrer" {...props} />,
  ul: (props: React.HTMLAttributes<HTMLUListElement>) => <ul className="my-3 ml-5 list-disc space-y-1.5 text-sm text-slate-300" {...props} />,
  ol: (props: React.OlHTMLAttributes<HTMLOListElement>) => <ol className="my-3 ml-5 list-decimal space-y-1.5 text-sm text-slate-300" {...props} />,
  li: (props: React.LiHTMLAttributes<HTMLLIElement>) => <li className="leading-relaxed" {...props} />,
  code: (props: React.HTMLAttributes<HTMLElement>) => <code className="rounded bg-white/[0.08] px-1.5 py-0.5 text-xs font-mono text-cyan-300" {...props} />,
  pre: (props: React.HTMLAttributes<HTMLPreElement>) => <pre className="my-4 overflow-x-auto rounded-xl bg-[#070d1a] border border-white/[0.08] p-4 text-xs font-mono text-slate-300" {...props} />,
  blockquote: (props: React.BlockquoteHTMLAttributes<HTMLQuoteElement>) => <blockquote className="my-4 border-l-2 border-blue-500/40 pl-4 text-slate-400 italic" {...props} />,
  table: (props: React.TableHTMLAttributes<HTMLTableElement>) => <div className="my-5 overflow-x-auto rounded-xl border border-white/[0.08]"><table className="w-full text-sm" {...props} /></div>,
  thead: (props: React.HTMLAttributes<HTMLTableSectionElement>) => <thead className="border-b border-white/[0.06] bg-white/[0.03]" {...props} />,
  th: (props: React.ThHTMLAttributes<HTMLTableCellElement>) => <th className="px-4 py-3 text-left text-[10px] font-semibold uppercase tracking-widest text-slate-500" {...props} />,
  td: (props: React.TdHTMLAttributes<HTMLTableCellElement>) => <td className="px-4 py-3 text-slate-300 border-b border-white/[0.04]" {...props} />,
  img: (props: React.ImgHTMLAttributes<HTMLImageElement>) => <img className="my-4 max-w-full rounded-lg" {...props} />,
  hr: () => <div className="my-8 h-px bg-gradient-to-r from-transparent via-slate-700/60 to-transparent" />,
};

const ContentRenderer: React.FC<{ blocks: ContentBlock[] }> = ({ blocks }) => (
  <div className="space-y-0">
    {blocks.map((block, idx) => {
      switch (block.type) {
        case "h1": return (
          <h1 key={idx} id={block.anchor}
            className="mt-10 mb-4 first:mt-0 scroll-mt-24 text-2xl sm:text-3xl font-bold tracking-tight text-white border-b border-white/[0.06] pb-3">
            {block.text}
          </h1>
        );
        case "h2": return (
          <h2 key={idx} id={block.anchor}
            className="mt-8 mb-3 scroll-mt-24 text-lg sm:text-xl font-semibold text-white">
            {block.text}
          </h2>
        );
        case "h3": return (
          <h3 key={idx} id={block.anchor}
            className="mt-6 mb-2 scroll-mt-24 text-base font-semibold text-slate-200">
            {block.text}
          </h3>
        );
        case "h4": return (
          <h4 key={idx} id={block.anchor}
            className="mt-4 mb-1 scroll-mt-24 text-sm font-semibold uppercase tracking-widest text-slate-400">
            {block.text}
          </h4>
        );
        case "p": return (
          <p key={idx} className="my-3 text-sm leading-7 text-slate-300">
            {block.text}
          </p>
        );
        case "code": return <CodeBlock key={idx} block={block} />;
        case "callout": {
          const cls = calloutCls(block.variant);
          return (
            <div key={idx} className={`my-5 flex gap-3 rounded-xl border ${cls.wrap} p-4`}>
              <div className={`flex-shrink-0 mt-0.5 ${cls.icon}`}><cls.Ico /></div>
              <div>
                <p className={`text-sm font-semibold mb-1 ${cls.title}`}>{block.title}</p>
                <p className="text-xs text-slate-400 leading-relaxed">{block.text}</p>
              </div>
            </div>
          );
        }
        case "table": return (
          <div key={idx} className="my-5 overflow-x-auto rounded-xl border border-white/[0.08]">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/[0.06] bg-white/[0.03]">
                  {block.headers.map(h => (
                    <th key={h} className="px-4 py-3 text-left text-[10px] font-semibold uppercase tracking-widest text-slate-500 whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row, ri) => (
                  <tr key={ri} className={`border-b border-white/[0.04] transition-colors hover:bg-white/[0.02] ${ri === block.rows.length - 1 ? "border-none" : ""}`}>
                    {row.map((cell, ci) => (
                      <td key={ci} className={`px-4 py-3 text-sm ${ci === 0 ? "font-semibold text-slate-200 whitespace-nowrap" : "text-slate-400"}`}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
        case "list": return (
          <ul key={idx} className={`my-3 space-y-2 pl-0 ${block.ordered ? "list-none" : "list-none"}`}>
            {block.items.map((item, ii) => (
              <li key={ii} className="flex items-start gap-3 text-sm text-slate-300 leading-relaxed">
                <span className="flex-shrink-0 mt-1.5 flex items-center justify-center">
                  {block.ordered
                    ? <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-500/20 text-[10px] font-bold text-blue-400 ring-1 ring-blue-500/30">{ii + 1}</span>
                    : <span className="h-1.5 w-1.5 rounded-full bg-blue-400/70" />
                  }
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        );
        case "divider": return (
          <div key={idx} className="my-8 h-px bg-gradient-to-r from-transparent via-slate-700/60 to-transparent" />
        );
        case "badge-row": return (
          <div key={idx} className="my-4 flex flex-wrap gap-2">
            {block.items.map(b => (
              <span key={b.label} className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 ${badgeVariantCls(b.variant)}`}>
                {b.label}
              </span>
            ))}
          </div>
        );
        case "markdown": return (
          <div key={idx} className="my-3">
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
              {block.text}
            </ReactMarkdown>
          </div>
        );
        default: return null;
      }
    })}
  </div>
);

// ─── Sidebar ──────────────────────────────────────────────────────────────────

interface SidebarProps {
  sections: DocSection[];
  activeId: string;
  onSelect: (id: string) => void;
  search: string;
  onSearchChange: (v: string) => void;
  isOpen: boolean;
  onClose: () => void;
}

const Sidebar: React.FC<SidebarProps> = ({
  sections, activeId, onSelect, search, onSearchChange, isOpen, onClose,
}) => {
  const [expanded, setExpanded] = useState<Record<string, boolean>>(
    Object.fromEntries(sections.map(s => [s.id, true]))
  );

  const toggle = (id: string) => setExpanded(p => ({ ...p, [id]: !p[id] }));

  const filteredSections = sections.map(s => ({
    ...s,
    subsections: s.subsections.filter(
      sub => search === "" || sub.title.toLowerCase().includes(search.toLowerCase())
    ),
    visible: search === "" || s.title.toLowerCase().includes(search.toLowerCase()) ||
      s.subsections.some(sub => sub.title.toLowerCase().includes(search.toLowerCase())),
  })).filter(s => s.visible);

  return (
    <>
      {/* Mobile overlay */}
      {isOpen && (
        <div className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm lg:hidden" onClick={onClose} />
      )}

      <aside className={[
        "fixed lg:relative top-0 left-0 z-40 lg:z-auto",
        "h-full lg:h-auto w-64 xl:w-72 flex-shrink-0",
        "flex flex-col",
        "border-r border-white/[0.06] bg-[#080e1a] lg:bg-transparent",
        "transition-transform duration-300 ease-in-out",
        "pt-16 lg:pt-0",
        isOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
      ].join(" ")}>

        {/* Sidebar header */}
        <div className="flex items-center justify-between px-4 py-4 border-b border-white/[0.06] lg:border-none">
          <span className="text-xs font-semibold uppercase tracking-widest text-slate-500">
            Contents
          </span>
          <button onClick={onClose} className="flex lg:hidden h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:text-white transition">
            <IcoX />
          </button>
        </div>

        {/* Search */}
        <div className="px-3 py-3">
          <div className="relative">
            <div className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-600">
              <IcoSearch />
            </div>
            <input
              type="text"
              placeholder="Search docs…"
              value={search}
              onChange={e => onSearchChange(e.target.value)}
              className="w-full rounded-xl border border-white/[0.08] bg-white/[0.04] py-2 pl-9 pr-3 text-xs text-white placeholder-slate-600 outline-none transition focus:border-blue-500/40 focus:ring-1 focus:ring-blue-500/20"
            />
          </div>
        </div>

        {/* Nav tree */}
        <nav className="flex-1 overflow-y-auto overscroll-contain px-2 pb-6">
          {filteredSections.map(section => (
            <div key={section.id} className="mb-1">
              {/* Section header */}
              <button
                onClick={() => { onSelect(section.id); toggle(section.id); onClose(); }}
                className={[
                  "w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all duration-150",
                  activeId === section.id
                    ? "bg-gradient-to-r from-blue-600/20 to-indigo-600/20 text-white border border-blue-500/20"
                    : "text-slate-400 hover:bg-white/[0.04] hover:text-white",
                ].join(" ")}
              >
                <span className={activeId === section.id ? "text-blue-400" : "text-slate-600"}>
                  {section.icon}
                </span>
                <span className="flex-1 text-left">{section.title}</span>
                <span className={`transition-transform duration-200 text-slate-600 ${expanded[section.id] ? "rotate-0" : "-rotate-90"}`}>
                  <IcoChevronDown />
                </span>
              </button>

              {/* Subsections */}
              {expanded[section.id] && section.subsections.length > 0 && (
                <div className="ml-3 mt-0.5 mb-1 border-l border-white/[0.06] pl-3 space-y-0.5">
                  {section.subsections.map(sub => (
                    <button
                      key={sub.id}
                      onClick={() => {
                        onSelect(section.id);
                        onClose();
                        setTimeout(() => {
                          document.getElementById(sub.id)?.scrollIntoView({ behavior: "smooth", block: "start" });
                        }, 100);
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs text-left transition-colors hover:bg-white/[0.04] text-slate-500 hover:text-slate-300"
                    >
                      <span className="h-1 w-1 rounded-full bg-slate-700 flex-shrink-0" />
                      {sub.title}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}

          {filteredSections.length === 0 && (
            <div className="px-3 py-8 text-center text-xs text-slate-600">
              No results for "{search}"
            </div>
          )}
        </nav>
      </aside>
    </>
  );
};

// ─── Main Page ────────────────────────────────────────────────────────────────

const DocumentationPage: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>();
  const [doc, setDoc] = useState<DocumentationResponse | null>(null);
  const [docSections, setDocSections] = useState<DocSection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeSection, setActiveSection] = useState("overview");
  const [sidebarOpen, setSidebarOpen]     = useState(false);
  const [search, setSearch]               = useState("");
  const [copiedSection, setCopiedSection] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!projectId) return;
    (async () => {
      try {
        const res = await docsApi.get(projectId);
        setDoc(res);
        setDocSections(buildDocSections(res));
        setError(null);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Failed to load documentation");
      } finally {
        setLoading(false);
      }
    })();
  }, [projectId]);

  const section = docSections.find(s => s.id === activeSection) ?? docSections[0];

  // Copy section as markdown
  const handleCopySection = useCallback(async () => {
    if (!section) return;
    const md = sectionToMarkdown(section);
    await navigator.clipboard.writeText(md).catch(() => {});
    setCopiedSection(true);
    setTimeout(() => setCopiedSection(false), 2000);
  }, [section]);

  // Download all docs as markdown
  const handleDownload = useCallback(() => {
    const full = docSections.map(sectionToMarkdown).join("\n\n---\n\n");
    const blob = new Blob([full], { type: "text/markdown" });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a");
    a.href     = url;
    const slug = (doc?.project.name || "project").toLowerCase().replace(/[^a-z0-9]+/g, "-");
    a.download = `${slug}-docs.md`;
    a.click();
    URL.revokeObjectURL(url);
  }, [docSections, doc]);

  // Scroll to top when section changes
  useEffect(() => {
    contentRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, [activeSection]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#060d1a]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
      </div>
    );
  }

  if (error || !section) {
    return (
      <div className="min-h-screen bg-[#060d1a] text-white">
        <AppNavbar section="Documentation" />
        <main className="relative mx-auto max-w-screen-xl px-4 pb-24 pt-10 sm:px-8">
          <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] py-16 text-center">
            <p className="text-sm text-slate-400">{error || "No documentation available yet."}</p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-[#060d1a] text-white overflow-hidden">
      {/* Background glows */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 h-[600px] w-[900px] -translate-x-1/2 rounded-full bg-blue-900/20 blur-3xl" />
        <div className="absolute top-0 right-0 h-96 w-96 bg-indigo-900/10 blur-3xl" />
        <div className="absolute bottom-0 left-1/4 h-80 w-80 bg-blue-900/10 blur-3xl" />
      </div>

      <AppNavbar
        section="Documentation"
        leadingAction={
          <button
            onClick={() => setSidebarOpen(o => !o)}
            className="flex lg:hidden h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/[0.06] hover:text-white"
          >
            <IcoMenu />
          </button>
        }
        badge={
          doc?.project.name ? (
            <span className="flex items-center gap-1.5 rounded-full bg-blue-500/10 px-3 py-1 text-xs font-semibold text-blue-400 ring-1 ring-blue-500/20">
              <IcoBook />
              {doc.project.name}
            </span>
          ) : undefined
        }
      />

      {/* Body: sidebar + content */}
      <div className="relative flex flex-1 overflow-hidden">

        {/* Sidebar */}
        <Sidebar
          sections={docSections}
          activeId={activeSection}
          onSelect={id => { setActiveSection(id); }}
          search={search}
          onSearchChange={setSearch}
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />

        {/* Main content */}
        <main
          ref={contentRef}
          className="relative flex-1 overflow-y-auto overscroll-y-contain"
        >
          {/* Content area with max-width */}
          <div className="mx-auto max-w-3xl px-4 sm:px-8 py-10 pb-24">

            {/* Content header bar */}
            <div className="mb-8 flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-blue-400">{section.icon}</span>
                  <span className="text-xs font-semibold uppercase tracking-widest text-blue-500">
                    {section.title}
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  {doc?.project.name} · Auto-generated from the latest scan
                </p>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <button
                  onClick={handleCopySection}
                  className="flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2 text-xs font-semibold text-slate-400 transition hover:bg-white/[0.08] hover:text-white active:scale-95"
                >
                  {copiedSection ? <IcoCheck /> : <IcoCopy />}
                  <span className="hidden sm:inline">{copiedSection ? "Copied" : "Copy MD"}</span>
                </button>
                <button
                  onClick={handleDownload}
                  className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-3 sm:px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-blue-900/40 transition hover:from-blue-500 hover:to-indigo-500 active:scale-95"
                >
                  <IcoDownload />
                  <span className="hidden sm:inline">Download</span>
                </button>
              </div>
            </div>

            {/* Section tab strip */}
            <div className="mb-8 flex gap-1 overflow-x-auto rounded-xl border border-white/[0.08] bg-white/[0.02] p-1 no-scrollbar">
              {docSections.map(s => (
                <button
                  key={s.id}
                  onClick={() => setActiveSection(s.id)}
                  className={[
                    "flex items-center gap-2 flex-shrink-0 rounded-lg px-3 sm:px-4 py-2 text-xs font-semibold transition-all duration-200",
                    activeSection === s.id
                      ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-900/30"
                      : "text-slate-400 hover:text-white hover:bg-white/[0.06]",
                  ].join(" ")}
                >
                  <span className={activeSection === s.id ? "text-white/80" : "text-slate-600"}>
                    {s.icon}
                  </span>
                  <span className="hidden sm:inline">{s.title}</span>
                  <span className="sm:hidden">{s.title.split(" ")[0]}</span>
                </button>
              ))}
            </div>

            {/* Rendered doc content */}
            <div className="relative overflow-hidden rounded-2xl border border-blue-400/20 bg-gradient-to-br from-[#16213e] to-[#0f1a32] shadow-2xl shadow-black/40">
              <div className="h-px bg-gradient-to-r from-transparent via-blue-400/50 to-transparent" />
              <div className="pointer-events-none absolute -right-8 -top-8 h-40 w-40 rounded-full bg-blue-500/8 blur-2xl" />
              <div className="relative px-6 sm:px-8 py-8">
                <ContentRenderer blocks={section.content} />
              </div>
            </div>

            {/* Prev / Next navigation */}
            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {docSections.findIndex(s => s.id === activeSection) > 0 && (() => {
                const prev = docSections[docSections.findIndex(s => s.id === activeSection) - 1];
                return (
                  <button
                    onClick={() => setActiveSection(prev.id)}
                    className="group flex items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] px-5 py-4 text-left transition hover:border-white/[0.12] hover:bg-white/[0.04]"
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 text-slate-600 group-hover:text-blue-400 transition flex-shrink-0">
                      <polyline points="15 18 9 12 15 6"/>
                    </svg>
                    <div className="min-w-0">
                      <p className="text-[10px] uppercase tracking-widest text-slate-600 mb-0.5">Previous</p>
                      <p className="text-sm font-semibold text-slate-300 group-hover:text-white transition truncate">{prev.title}</p>
                    </div>
                  </button>
                );
              })()}
              {docSections.findIndex(s => s.id === activeSection) < docSections.length - 1 && (() => {
                const next = docSections[docSections.findIndex(s => s.id === activeSection) + 1];
                return (
                  <button
                    onClick={() => setActiveSection(next.id)}
                    className="group flex items-center justify-end gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] px-5 py-4 text-right transition hover:border-white/[0.12] hover:bg-white/[0.04] sm:col-start-2"
                  >
                    <div className="min-w-0">
                      <p className="text-[10px] uppercase tracking-widest text-slate-600 mb-0.5">Next</p>
                      <p className="text-sm font-semibold text-slate-300 group-hover:text-white transition truncate">{next.title}</p>
                    </div>
                    <IcoChevronRight />
                  </button>
                );
              })()}
            </div>

            {/* Footer */}
            <div className="mt-8 flex items-center justify-center gap-3 text-xs text-slate-700">
              <div className="h-px w-12 bg-gradient-to-r from-transparent via-slate-700/40 to-transparent" />
              Auto-generated by Code Chronicle
              <div className="h-px w-12 bg-gradient-to-l from-transparent via-slate-700/40 to-transparent" />
            </div>
          </div>
        </main>
      </div>

      {/* Custom scrollbar hiding */}
      <style>{`
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>
    </div>
  );
};

export default DocumentationPage;
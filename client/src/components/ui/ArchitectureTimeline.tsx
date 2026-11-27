/**
 * Code Chronicle — Architecture Timeline
 * ---------------------------------------------------
 * System evolution visualization built from real commit history.
 * Color palette aligned 1:1 with Dashboard.tsx
 *
 * @tech  React 18 · TypeScript · Tailwind CSS
 */

import React, { useState, useMemo, useRef, useEffect } from "react";
import { useParams } from "react-router-dom";
import { timelineApi, ApiError, type TimelineEntry as ApiTimelineEntry } from "../../lib/api";
import AppNavbar from "../AppNavbar";
import Avatar from "./Avatar";

// ─── Types ────────────────────────────────────────────────────────────────────

type ChangeType = "Added" | "Modified" | "Removed" | "Deprecated" | "Restored";
type ImpactLevel = "Breaking" | "High" | "Low" | "None";

interface TimelineEntry {
  id: string;
  date: string;           // ISO
  version: string;
  title: string;
  description: string;
  type: ChangeType;
  impact: ImpactLevel;
  author: string;
  authorInitials: string;
  isRelease?: boolean;
}

interface CompareVersion {
  version: string;
  date: string;
  label: string;
}

// Maps the raw commits/tags the backend returns into the shape this page renders.
function mapEntry(e: ApiTimelineEntry): TimelineEntry {
  return {
    id: e.sha,
    date: e.date,
    version: e.version,
    title: e.message,
    description: e.description || e.message,
    type: e.type,
    impact: e.impact,
    author: e.author,
    authorInitials: e.authorInitials,
    isRelease: e.isRelease,
  };
}

function buildCompareVersions(entries: TimelineEntry[]): CompareVersion[] {
  return entries
    .filter(e => e.isRelease)
    .map(e => ({ version: e.version, date: e.date, label: `${e.version} — ${formatDateShort(e.date)}` }))
    .filter((v, i, arr) => arr.findIndex(x => x.version === v.version) === i);
}

function formatDateShort(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function formatDateFull(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", {
    weekday: "short", month: "short", day: "numeric", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

function relativeTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const days = Math.floor(diff / 86400000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  if (days < 30) return `${Math.floor(days / 7)}w ago`;
  return `${Math.floor(days / 30)}mo ago`;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function changeTypeCfg(type: ChangeType) {
  return {
    Added:      { badge: "bg-emerald-500/15 text-emerald-400 ring-emerald-500/30", dot: "bg-emerald-400",  glow: "rgba(52,211,153,0.35)",  line: "#34d399" },
    Modified:   { badge: "bg-blue-500/15 text-blue-400 ring-blue-500/30",          dot: "bg-blue-400",    glow: "rgba(96,165,250,0.35)",  line: "#60a5fa" },
    Removed:    { badge: "bg-rose-500/15 text-rose-400 ring-rose-500/30",          dot: "bg-rose-500",    glow: "rgba(244,63,94,0.4)",    line: "#f43f5e" },
    Deprecated: { badge: "bg-amber-500/15 text-amber-400 ring-amber-500/30",       dot: "bg-amber-400",   glow: "rgba(251,191,36,0.35)",  line: "#fbbf24" },
    Restored:   { badge: "bg-violet-500/15 text-violet-400 ring-violet-500/30",    dot: "bg-violet-400",  glow: "rgba(167,139,250,0.35)", line: "#a78bfa" },
  }[type];
}

function impactCfg(impact: ImpactLevel) {
  return {
    Breaking: { badge: "bg-rose-500/15 text-rose-400 ring-rose-500/30",     icon: "🔴" },
    High:     { badge: "bg-orange-500/15 text-orange-400 ring-orange-500/30", icon: "🟠" },
    Low:      { badge: "bg-blue-500/15 text-blue-400 ring-blue-500/30",       icon: "🔵" },
    None:     { badge: "bg-slate-700/40 text-slate-500 ring-slate-600/20",    icon: "⚪" },
  }[impact];
}

// ─── SVG Icons ────────────────────────────────────────────────────────────────

const IconChevron = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 text-slate-600">
    <polyline points="9 18 15 12 9 6"/>
  </svg>
);

const IconChevronDown = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <polyline points="6 9 12 15 18 9"/>
  </svg>
);

const IconSearch = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
  </svg>
);

const IconFilter = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>
  </svg>
);

const IconGitBranch = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <line x1="6" y1="3" x2="6" y2="15"/>
    <circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/>
    <path d="M18 9a9 9 0 01-9 9"/>
  </svg>
);

const IconCompare = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <path d="M18 20V10M12 20V4M6 20v-6"/>
  </svg>
);

const IconTag = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5">
    <path d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z"/>
    <line x1="7" y1="7" x2="7.01" y2="7"/>
  </svg>
);

const IconClock = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5">
    <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
  </svg>
);

const IconAlert = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5">
    <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
    <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
  </svg>
);

const IconX = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
  </svg>
);

const IconArrowRight = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <line x1="5" y1="12" x2="19" y2="12"/>
    <polyline points="12 5 19 12 12 19"/>
  </svg>
);

const IconLayers = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <polygon points="12 2 2 7 12 12 22 7 12 2"/>
    <polyline points="2 17 12 22 22 17"/>
    <polyline points="2 12 12 17 22 12"/>
  </svg>
);


// ─── Version Dropdown ─────────────────────────────────────────────────────────

interface VersionDropdownProps {
  versions: CompareVersion[];
  value: CompareVersion | null;
  onChange: (v: CompareVersion) => void;
  placeholder: string;
  exclude?: string;
}

const VersionDropdown: React.FC<VersionDropdownProps> = ({ versions, value, onChange, placeholder, exclude }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const options = versions.filter(v => v.version !== exclude);

  return (
    <div ref={ref} className="relative min-w-[180px] sm:min-w-[220px]">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 py-2.5 text-sm font-semibold text-left transition hover:bg-white/[0.08] group"
      >
        <span className={`flex-1 truncate ${value ? "text-white" : "text-slate-500"}`}>
          {value ? value.label : placeholder}
        </span>
        <IconChevronDown />
      </button>

      {open && (
        <div className="absolute left-0 top-full mt-2 z-30 w-full rounded-xl border border-white/[0.08] bg-[#0d1628] shadow-2xl shadow-black/60 overflow-hidden">
          <div className="max-h-60 overflow-y-auto py-1">
            {options.map(v => (
              <button
                key={v.version}
                onClick={() => { onChange(v); setOpen(false); }}
                className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm text-left transition hover:bg-white/[0.06] ${value?.version === v.version ? "bg-white/[0.06]" : ""}`}
              >
                <span className="flex-shrink-0 rounded-full bg-blue-500/10 px-2 py-0.5 text-[10px] font-bold text-blue-400 ring-1 ring-blue-500/20">
                  {v.version}
                </span>
                <span className="text-slate-400 text-xs truncate">{formatDateShort(v.date)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

// ─── Compare Panel ────────────────────────────────────────────────────────────

interface ComparePanelProps { entries: TimelineEntry[]; versions: CompareVersion[]; }

const ComparePanel: React.FC<ComparePanelProps> = ({ entries, versions }) => {
  const [versionA, setVersionA] = useState<CompareVersion | null>(null);
  const [versionB, setVersionB] = useState<CompareVersion | null>(null);
  const [result, setResult]     = useState<{ added: number; modified: number; removed: number } | null>(null);

  const handleCompare = () => {
    if (!versionA || !versionB) return;
    const dateA = new Date(versionA.date).getTime();
    const dateB = new Date(versionB.date).getTime();
    const [from, to] = dateA < dateB ? [dateA, dateB] : [dateB, dateA];
    const between = entries.filter(e => {
      const d = new Date(e.date).getTime();
      return d >= from && d <= to;
    });
    setResult({
      added:    between.filter(e => e.type === "Added").length,
      modified: between.filter(e => e.type === "Modified").length,
      removed:  between.filter(e => e.type === "Removed" || e.type === "Deprecated").length,
    });
  };

  const canCompare = versionA && versionB && versionA.version !== versionB.version;

  return (
    <div className="relative overflow-hidden rounded-2xl border border-blue-400/20 bg-gradient-to-br from-[#16213e] to-[#0f1a32] shadow-2xl shadow-black/40">
      <div className="h-px bg-gradient-to-r from-transparent via-blue-400/50 to-transparent" />
      <div className="pointer-events-none absolute -right-6 -top-6 h-28 w-28 rounded-full bg-blue-500/10 blur-2xl" />

      <div className="relative p-6">
        {/* Header */}
        <div className="flex items-center gap-3 mb-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/10 text-blue-400 ring-1 ring-blue-500/20">
            <IconCompare />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-white">Compare Architectures</h3>
            <p className="text-xs text-slate-500 mt-0.5">Diff two release snapshots</p>
          </div>
        </div>

        {/* Selectors row */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <VersionDropdown
            versions={versions}
            value={versionA}
            onChange={setVersionA}
            placeholder="Select version A"
            exclude={versionB?.version}
          />

          <div className="flex items-center justify-center flex-shrink-0 text-slate-600">
            <IconArrowRight />
          </div>

          <VersionDropdown
            versions={versions}
            value={versionB}
            onChange={setVersionB}
            placeholder="Select version B"
            exclude={versionA?.version}
          />

          <button
            onClick={handleCompare}
            disabled={!canCompare}
            className={[
              "flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition-all duration-200 active:scale-[0.98] whitespace-nowrap",
              canCompare
                ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-900/40 hover:from-blue-500 hover:to-indigo-500 hover:shadow-blue-800/50 cursor-pointer"
                : "bg-white/[0.04] text-slate-600 border border-white/[0.06] cursor-not-allowed",
            ].join(" ")}
          >
            <IconCompare />
            Compare
          </button>
        </div>

        {/* Result */}
        {result && (
          <div className="mt-5 pt-5 border-t border-white/[0.06]">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">
                Diff: {versionA?.version} → {versionB?.version}
              </p>
              <button onClick={() => setResult(null)} className="text-slate-600 hover:text-slate-400 transition">
                <IconX />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: "Added",    value: result.added,    cfg: changeTypeCfg("Added")    },
                { label: "Modified", value: result.modified, cfg: changeTypeCfg("Modified") },
                { label: "Removed",  value: result.removed,  cfg: changeTypeCfg("Removed")  },
              ].map(s => (
                <div key={s.label} className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-3 text-center">
                  <div className={`inline-block h-2 w-2 rounded-full mb-2 ${s.cfg.dot}`} />
                  <p className="text-xl font-bold text-white">{s.value}</p>
                  <p className={`text-[10px] font-semibold mt-0.5 ${s.cfg.badge.includes("emerald") ? "text-emerald-400" : s.cfg.badge.includes("blue") ? "text-blue-400" : "text-rose-400"}`}>
                    {s.label}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// ─── Timeline Entry Card ──────────────────────────────────────────────────────

interface EntryCardProps {
  entry: TimelineEntry;
  isLast: boolean;
  isFirst: boolean;
}

const EntryCard: React.FC<EntryCardProps> = ({ entry, isLast, isFirst }) => {
  const [expanded, setExpanded] = useState(false);
  const tc = changeTypeCfg(entry.type);
  const ic = impactCfg(entry.impact);

  return (
    <div className="relative flex gap-4 sm:gap-6">
      {/* Timeline spine */}
      <div className="relative flex flex-col items-center flex-shrink-0" style={{ width: 32 }}>
        {/* Top connector line */}
        {!isFirst && (
          <div
            className="absolute top-0 w-px"
            style={{
              height: "calc(50% - 10px)",
              background: "linear-gradient(to bottom, rgba(255,255,255,0.06), rgba(255,255,255,0.04))",
            }}
          />
        )}

        {/* Dot */}
        <div className="relative z-10 mt-5 flex-shrink-0">
          {/* Glow behind dot */}
          <div
            className="absolute inset-0 rounded-full blur-md"
            style={{ background: tc.glow, transform: "scale(2.2)" }}
          />
          {/* Release marker — larger star */}
          {entry.isRelease ? (
            <div
              className={`relative flex h-5 w-5 items-center justify-center rounded-full border-2 ${tc.dot} border-[#060d1a]`}
              style={{ boxShadow: `0 0 10px ${tc.glow}` }}
            >
              <div className="h-1.5 w-1.5 rounded-full bg-white/80" />
            </div>
          ) : (
            <div
              className={`relative h-3.5 w-3.5 rounded-full border-2 ${tc.dot} border-[#060d1a]`}
              style={{ boxShadow: `0 0 8px ${tc.glow}` }}
            />
          )}
        </div>

        {/* Bottom connector line */}
        {!isLast && (
          <div
            className="flex-1 w-px mt-1"
            style={{
              minHeight: 40,
              background: "linear-gradient(to bottom, rgba(255,255,255,0.04), rgba(255,255,255,0.02))",
            }}
          />
        )}
      </div>

      {/* Card */}
      <div
        className={`flex-1 mb-6 overflow-hidden rounded-2xl border transition-all duration-200 cursor-pointer group
          ${expanded
            ? "border-blue-400/30 bg-gradient-to-br from-[#16213e] to-[#0f1a32] shadow-2xl shadow-black/40"
            : "border-white/[0.06] bg-white/[0.02] hover:border-white/[0.10] hover:bg-white/[0.03]"
          }`}
        onClick={() => setExpanded(e => !e)}
      >
        {/* Shimmer on expanded */}
        {expanded && <div className="h-px bg-gradient-to-r from-transparent via-blue-400/40 to-transparent" />}

        {/* Card header */}
        <div className="relative px-4 sm:px-6 py-4 sm:py-5">
          {/* Hover left accent */}
          <div
            className={`absolute inset-y-0 left-0 w-[3px] rounded-l-2xl transition-opacity duration-200 ${expanded ? "opacity-100" : "opacity-0 group-hover:opacity-60"}`}
            style={{ background: tc.line }}
          />

          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            {/* Left: badges + title */}
            <div className="min-w-0 flex-1">
              {/* Badge row */}
              <div className="flex flex-wrap items-center gap-1.5 mb-2">
                {/* Release pill */}
                {entry.isRelease && (
                  <span className="flex items-center gap-1 rounded-full bg-gradient-to-r from-blue-600/30 to-indigo-600/30 px-2.5 py-0.5 text-[10px] font-bold text-blue-300 ring-1 ring-blue-500/30">
                    <IconTag />
                    Release
                  </span>
                )}
                <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ring-1 ${tc.badge}`}>
                  {entry.type}
                </span>
                {entry.impact !== "None" && (
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${ic.badge}`}>
                    {entry.impact} impact
                  </span>
                )}
              </div>

              {/* Title */}
              <h3 className="text-sm sm:text-base font-semibold text-white leading-snug group-hover:text-blue-100 transition-colors">
                {entry.title}
              </h3>

              {/* Meta row */}
              <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                <span className="flex items-center gap-1">
                  <IconClock />
                  {relativeTime(entry.date)}
                </span>
                {/* Identicon rather than initials: commit lists are long, and a
                    generated pattern is far easier to scan for repeats than two letters. */}
                <span className="flex items-center gap-1.5">
                  <Avatar name={entry.author} variant="identicon" size={18} />
                  {entry.author}
                </span>
                <span className="flex items-center gap-1">
                  <IconTag />
                  {entry.version}
                </span>
              </div>
            </div>

            {/* Right: date + expand indicator */}
            <div className="flex items-center gap-3 sm:flex-col sm:items-end sm:gap-1.5 flex-shrink-0">
              <span className="text-xs text-slate-600 hidden sm:block whitespace-nowrap">
                {formatDateShort(entry.date)}
              </span>
              <div className={`h-5 w-5 rounded-full border border-white/[0.08] flex items-center justify-center text-slate-600 transition-transform duration-200 ${expanded ? "rotate-180" : ""}`}>
                <IconChevronDown />
              </div>
            </div>
          </div>
        </div>

        {/* Expanded body */}
        {expanded && (
          <div
            className="border-t border-white/[0.06] px-4 sm:px-6 py-4 sm:py-5 space-y-4"
            onClick={e => e.stopPropagation()}
          >
            {/* Description */}
            <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line">{entry.description}</p>

            {/* Breaking-change note */}
            {entry.impact === "Breaking" && (
              <div className="flex gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
                <div className="flex-shrink-0 mt-0.5 text-rose-400">
                  <IconAlert />
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-300 mb-1">Breaking Change</p>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    This commit was marked as a breaking change (conventional-commit `!` or a BREAKING CHANGE footer).
                  </p>
                </div>
              </div>
            )}

            {/* Commit hash */}
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-600 mb-2">
                Commit
              </p>
              <span className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-xs font-mono text-slate-400">
                {entry.id.slice(0, 7)}
              </span>
            </div>

            {/* Full date */}
            <div className="flex items-center gap-2 text-xs text-slate-600 pt-1 border-t border-white/[0.04]">
              <IconClock />
              {formatDateFull(entry.date)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// ─── Month Divider ────────────────────────────────────────────────────────────

const MonthDivider: React.FC<{ label: string }> = ({ label }) => (
  <div className="relative flex items-center gap-4 pl-0 mb-4 ml-0 sm:ml-2">
    {/* Spacer matching spine width */}
    <div className="flex-shrink-0" style={{ width: 32 }} />
    <div className="flex items-center gap-3 flex-1">
      <div className="h-px flex-1 max-w-[32px] bg-gradient-to-r from-transparent via-slate-700/60 to-transparent" />
      <span className="rounded-full border border-slate-700/50 bg-slate-800/60 px-3 py-1 text-[10px] uppercase tracking-widest text-slate-500">
        {label}
      </span>
      <div className="h-px flex-1 bg-gradient-to-r from-slate-700/60 to-transparent" />
    </div>
  </div>
);

// ─── Filters Bar ──────────────────────────────────────────────────────────────

interface FiltersBarProps {
  search: string;
  onSearchChange: (v: string) => void;
  typeFilter: ChangeType | "All";
  onTypeChange: (v: ChangeType | "All") => void;
}

const ALL_CHANGE_TYPES: (ChangeType | "All")[] = ["All", "Added", "Modified", "Removed", "Deprecated", "Restored"];

const FiltersBar: React.FC<FiltersBarProps> = ({
  search, onSearchChange, typeFilter, onTypeChange,
}) => {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-8">
      {/* Search */}
      <div className="relative max-w-xs w-full">
        <div className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">
          <IconSearch />
        </div>
        <input
          type="text"
          placeholder="Search timeline…"
          value={search}
          onChange={e => onSearchChange(e.target.value)}
          className="w-full rounded-xl border border-white/[0.08] bg-white/[0.04] py-2.5 pl-9 pr-4 text-sm text-white placeholder-slate-500 outline-none transition focus:border-blue-500/50 focus:ring-2 focus:ring-blue-500/20 hover:border-white/[0.12]"
        />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Change type filter pills */}
        <div className="flex gap-1 rounded-xl border border-white/[0.08] bg-white/[0.02] p-1">
          {ALL_CHANGE_TYPES.map(t => (
            <button
              key={t}
              onClick={() => onTypeChange(t)}
              className={[
                "px-2.5 sm:px-3 py-1.5 rounded-lg text-[10px] sm:text-xs font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap",
                typeFilter === t
                  ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-900/40"
                  : "text-slate-400 hover:text-white hover:bg-white/[0.06]",
              ].join(" ")}
            >
              {t}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

// ─── Stats Strip ─────────────────────────────────────────────────────────────

const StatsStrip: React.FC<{ entries: TimelineEntry[] }> = ({ entries }) => {
  const counts = {
    Added:      entries.filter(e => e.type === "Added").length,
    Modified:   entries.filter(e => e.type === "Modified").length,
    Removed:    entries.filter(e => e.type === "Removed").length,
    Deprecated: entries.filter(e => e.type === "Deprecated").length,
    Breaking:   entries.filter(e => e.impact === "Breaking").length,
  };

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 mb-10">
      {[
        { label: "Added",        value: counts.Added,      cfg: changeTypeCfg("Added")      },
        { label: "Modified",     value: counts.Modified,   cfg: changeTypeCfg("Modified")   },
        { label: "Removed",      value: counts.Removed,    cfg: changeTypeCfg("Removed")    },
        { label: "Deprecated",   value: counts.Deprecated, cfg: changeTypeCfg("Deprecated") },
        { label: "Breaking Chg", value: counts.Breaking,   cfg: changeTypeCfg("Removed")    },
      ].map(stat => (
        <div
          key={stat.label}
          className="group relative overflow-hidden rounded-2xl border border-blue-400/20 bg-gradient-to-br from-[#16213e] to-[#1a2a50] p-5 shadow-2xl shadow-black/40 transition duration-300 hover:-translate-y-1 hover:border-blue-400/40"
        >
          <div className="pointer-events-none absolute -right-4 -top-4 h-20 w-20 rounded-full bg-blue-500/10 blur-xl transition group-hover:bg-blue-400/20" />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-blue-400/40 to-transparent" />
          <div className={`inline-block h-2 w-2 rounded-full mb-3 ${stat.cfg.dot}`} />
          <p className="text-2xl sm:text-3xl font-bold tracking-tight text-white">{stat.value}</p>
          <p className="mt-1 text-xs text-slate-400">{stat.label}</p>
        </div>
      ))}
    </div>
  );
};

// ─── Main Page ────────────────────────────────────────────────────────────────

const ArchitectureTimelinePage: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>();
  const [entries, setEntries] = useState<TimelineEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch]           = useState("");
  const [typeFilter, setTypeFilter]   = useState<ChangeType | "All">("All");

  useEffect(() => {
    if (!projectId) return;
    (async () => {
      try {
        const res = await timelineApi.get(projectId);
        setEntries(res.entries.map(mapEntry));
        setError(null);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Failed to load timeline");
      } finally {
        setLoading(false);
      }
    })();
  }, [projectId]);

  const versions = useMemo(() => buildCompareVersions(entries), [entries]);

  const filtered = useMemo(() => {
    return entries.filter(e => {
      const matchSearch =
        search === "" ||
        e.title.toLowerCase().includes(search.toLowerCase()) ||
        e.description.toLowerCase().includes(search.toLowerCase());
      const matchType  = typeFilter === "All" || e.type === typeFilter;
      return matchSearch && matchType;
    });
  }, [entries, search, typeFilter]);

  // Group by month for month dividers
  const groupedByMonth = useMemo(() => {
    const groups: { month: string; entries: TimelineEntry[] }[] = [];
    filtered.forEach(entry => {
      const month = new Date(entry.date).toLocaleDateString("en-US", { month: "long", year: "numeric" });
      const last = groups[groups.length - 1];
      if (!last || last.month !== month) {
        groups.push({ month, entries: [entry] });
      } else {
        last.entries.push(entry);
      }
    });
    return groups;
  }, [filtered]);

  const flatWithMonthMarkers = useMemo(() => {
    type Item =
      | { kind: "divider"; month: string; id: string }
      | { kind: "entry"; entry: TimelineEntry; isFirst: boolean; isLast: boolean };

    const result: Item[] = [];
    groupedByMonth.forEach(group => {
      result.push({ kind: "divider", month: group.month, id: `divider-${group.month}` });
      group.entries.forEach((entry, i) => {
        result.push({
          kind: "entry",
          entry,
          isFirst: i === 0 && result.length === 1,
          isLast: i === group.entries.length - 1 && groupedByMonth.indexOf(group) === groupedByMonth.length - 1,
        });
      });
    });
    return result;
  }, [groupedByMonth]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#060d1a]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#060d1a] text-white">
      {/* Background glows */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 h-[600px] w-[900px] -translate-x-1/2 rounded-full bg-blue-900/20 blur-3xl" />
        <div className="absolute top-0 right-0 h-96 w-96 bg-indigo-900/10 blur-3xl" />
        <div className="absolute bottom-0 left-1/4 h-80 w-80 bg-blue-900/10 blur-3xl" />
      </div>

      <AppNavbar
        section="Timeline"
        badge={
          <span className="flex items-center gap-1.5 rounded-full bg-blue-500/10 px-3 py-1 text-xs font-semibold text-blue-400 ring-1 ring-blue-500/20">
            <IconGitBranch />
            {entries.length} changes
          </span>
        }
      />

      <main className="relative mx-auto max-w-screen-xl px-4 pb-24 pt-10 sm:px-8">

        {error && (
          <div className="mb-6 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
            {error}
          </div>
        )}

        {/* ── Page Header ── */}
        <div className="mb-10 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-widest text-blue-500">
              Change History
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Architecture Timeline
            </h1>
            <p className="mt-2 text-slate-400">
              A complete history of structural changes across your system
            </p>
          </div>
          <div className="flex items-center gap-2 self-start mt-2 sm:mt-0">
            <span className="rounded-full border border-slate-700/50 bg-slate-800/60 px-3 py-1.5 text-xs font-semibold text-slate-400">
              {entries.length} total changes
            </span>
          </div>
        </div>

        {/* ── Stats Strip ── */}
        <StatsStrip entries={entries} />

        {/* ── Compare Mode Panel ── */}
        <div className="mb-10">
          <ComparePanel entries={entries} versions={versions} />
        </div>

        {/* ── Section Divider ── */}
        <div className="mb-8 flex items-center gap-4">
          <div className="h-px flex-1 bg-gradient-to-r from-transparent via-slate-700/60 to-transparent" />
          <span className="rounded-full border border-slate-700/50 bg-slate-800/60 px-3 py-1 text-[10px] uppercase tracking-widest text-slate-500 flex items-center gap-1.5">
            <IconGitBranch />
            Change History
          </span>
          <div className="h-px flex-1 bg-gradient-to-r from-transparent via-slate-700/60 to-transparent" />
        </div>

        {/* ── Filters ── */}
        <FiltersBar
          search={search}
          onSearchChange={setSearch}
          typeFilter={typeFilter}
          onTypeChange={setTypeFilter}
        />

        {/* ── Timeline ── */}
        {entries.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/[0.08] py-20 px-8 text-center">
            <p className="text-sm font-semibold text-slate-400">No commit history available for this project yet.</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/[0.08] py-20 px-8 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-500/10 ring-1 ring-blue-500/20">
              <IconSearch />
            </div>
            <p className="text-sm font-semibold text-slate-400">No entries match your filters</p>
            <button
              onClick={() => { setSearch(""); setTypeFilter("All"); }}
              className="mt-3 text-xs text-blue-400 hover:text-blue-300 transition-colors"
            >
              Clear filters →
            </button>
          </div>
        ) : (
          <div className="relative">
            {flatWithMonthMarkers.map((item) => {
              if (item.kind === "divider") {
                return <MonthDivider key={item.id} label={item.month} />;
              }
              return (
                <EntryCard
                  key={item.entry.id}
                  entry={item.entry}
                  isFirst={item.isFirst}
                  isLast={item.isLast}
                />
              );
            })}
          </div>
        )}

        {/* Bottom fade */}
        {filtered.length > 0 && (
          <div className="mt-6 flex items-center justify-center gap-3 text-xs text-slate-600">
            <div className="h-px w-16 bg-gradient-to-r from-transparent via-slate-700/40 to-transparent" />
            <span>End of timeline · {filtered.length} entries</span>
            <div className="h-px w-16 bg-gradient-to-l from-transparent via-slate-700/40 to-transparent" />
          </div>
        )}
      </main>
    </div>
  );
};

export default ArchitectureTimelinePage;
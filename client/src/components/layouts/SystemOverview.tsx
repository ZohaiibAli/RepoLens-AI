/**
 * RepoLens AI — Project Overview Page
 * ---------------------------------------------------
 * "System DNA" summary — entry point to graph, impact, timeline, and docs.
 *
 * @tech  React 18 · TypeScript · Tailwind CSS
 */

import React, { useState, useEffect, useCallback } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { projectsApi, scansApi, ApiError, type ProjectOverviewResponse } from "../../lib/api";
import AppNavbar from "../AppNavbar";

// ─── Types ────────────────────────────────────────────────────────────────────

type HealthLevel = "excellent" | "good" | "warning" | "critical";
type InsightKind = "warning" | "info" | "error";

interface StatCard {
  id: string;
  label: string;
  value: string | number;
  sub: string;
  trend?: { dir: "up" | "down" | "flat"; label: string };
  accent: "blue" | "indigo" | "emerald" | "amber";
}

interface ActionTile {
  id: string;
  label: string;
  description: string;
  icon: React.ReactNode;
  accent: "blue" | "indigo" | "violet" | "cyan";
  badge?: string;
}

interface Insight {
  id: string;
  kind: InsightKind;
  title: string;
  detail: string;
  location?: string;
  timestamp: string;
}

// ─── Derived from real data ───────────────────────────────────────────────────

/**
 * Insight timestamps arrive as the project's ISO `updatedAt`. Rendering that
 * string directly put "2026-08-12T09:14:33.418Z" in the UI — format it, and fall
 * back to the raw value rather than crashing on anything unparseable.
 */
function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function healthLevelFromScore(score: number | undefined): HealthLevel {
  if (score === undefined) return "warning";
  if (score >= 85) return "excellent";
  if (score >= 70) return "good";
  if (score >= 50) return "warning";
  return "critical";
}

function buildStatCards(overview: ProjectOverviewResponse): StatCard[] {
  const a = overview.analysis;
  const prev = overview.previousAnalysis;

  const trendFor = (
    key: "components" | "totalDependencies" | "healthScore"
  ): StatCard["trend"] => {
    if (!a || !prev) return undefined;
    const delta = a[key] - prev[key];
    if (delta === 0) return { dir: "flat", label: "Unchanged since last scan" };
    return {
      dir: delta > 0 ? "up" : "down",
      label: `${delta > 0 ? "+" : ""}${delta} since last scan`,
    };
  };

  return [
    {
      id: "components",
      label: "Total Components",
      value: a?.components ?? "—",
      sub: a ? `${a.services} identified as services` : "Not yet scanned",
      trend: trendFor("components"),
      accent: "blue",
    },
    {
      id: "dependencies",
      label: "Total Dependencies",
      value: a?.totalDependencies ?? "—",
      sub: a ? `${a.architectureType}` : "Not yet scanned",
      trend: trendFor("totalDependencies"),
      accent: "indigo",
    },
    {
      id: "health",
      label: "Architecture Health",
      value: a ? `${a.healthScore} / 100` : "—",
      sub: a ? `${a.healthLevel} — ${a.criticalCount} critical component${a.criticalCount === 1 ? "" : "s"}` : "Not yet scanned",
      trend: trendFor("healthScore"),
      accent: "emerald",
    },
    {
      id: "risk",
      label: "Risk Level",
      value: a?.riskLevel ?? "—",
      sub: a ? `${a.totalFiles} files across ${a.totalFolders} folders` : "Not yet scanned",
      accent: "amber",
    },
  ];
}

// ─── SVG Icons ────────────────────────────────────────────────────────────────

const IconGitHub = ({ className = "w-4 h-4" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
    <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
  </svg>
);

const IconBranch = ({ className = "w-3.5 h-3.5" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <line x1="6" y1="3" x2="6" y2="15" />
    <circle cx="18" cy="6" r="3" />
    <circle cx="6" cy="18" r="3" />
    <path d="M18 9a9 9 0 01-9 9" />
  </svg>
);

const IconGraph = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6">
    <circle cx="5" cy="12" r="2" />
    <circle cx="19" cy="5" r="2" />
    <circle cx="19" cy="19" r="2" />
    <circle cx="12" cy="8" r="2" />
    <line x1="7" y1="11.5" x2="10.2" y2="9" />
    <line x1="7" y1="12.5" x2="17" y2="18" />
    <line x1="14" y1="8" x2="17" y2="6.2" />
    <line x1="13.5" y1="9.5" x2="17.5" y2="17.5" />
  </svg>
);

const IconImpact = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6">
    <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
  </svg>
);

const IconTimeline = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6">
    <line x1="3" y1="12" x2="21" y2="12" />
    <circle cx="7" cy="12" r="2.5" />
    <circle cx="14" cy="12" r="2.5" />
    <line x1="7" y1="6" x2="7" y2="9.5" />
    <line x1="14" y1="6" x2="14" y2="9.5" />
    <line x1="7" y1="14.5" x2="7" y2="18" />
  </svg>
);

const IconDocs = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6">
    <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
    <polyline points="14 2 14 8 20 8" />
    <line x1="9" y1="13" x2="15" y2="13" />
    <line x1="9" y1="17" x2="13" y2="17" />
  </svg>
);

const IconReport = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6">
    <path d="M12 3l8 3v6c0 4.5-3.2 8.2-8 9-4.8-.8-8-4.5-8-9V6z" />
    <path d="M9 12l2 2 4-4" />
  </svg>
);

const IconChat = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6">
    <path d="M21 12a8 8 0 01-11.6 7.1L4 20l1-4.6A8 8 0 1121 12z" />
  </svg>
);

const IconArrow = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <path d="M5 12h14M12 5l7 7-7 7" />
  </svg>
);

const IconClock = ({ className = "w-3.5 h-3.5" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <circle cx="12" cy="12" r="10" />
    <polyline points="12 6 12 12 16 14" />
  </svg>
);

const IconRefresh = ({ className = "w-3.5 h-3.5" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <polyline points="1 4 1 10 7 10" />
    <path d="M3.51 15a9 9 0 102.13-9.36L1 10" />
  </svg>
);

const IconWarning = ({ className = "w-4 h-4" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
    <line x1="12" y1="9" x2="12" y2="13" />
    <line x1="12" y1="17" x2="12.01" y2="17" />
  </svg>
);

const IconError = ({ className = "w-4 h-4" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <circle cx="12" cy="12" r="10" />
    <line x1="12" y1="8" x2="12" y2="12" />
    <line x1="12" y1="16" x2="12.01" y2="16" />
  </svg>
);

const IconInfo = ({ className = "w-4 h-4" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <circle cx="12" cy="12" r="10" />
    <line x1="12" y1="16" x2="12" y2="12" />
    <line x1="12" y1="8" x2="12.01" y2="8" />
  </svg>
);

const IconTrendUp = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3">
    <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
    <polyline points="17 6 23 6 23 12" />
  </svg>
);

const IconTrendDown = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3">
    <polyline points="23 18 13.5 8.5 8.5 13.5 1 6" />
    <polyline points="17 18 23 18 23 12" />
  </svg>
);

const IconMinus = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className="w-3 h-3">
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

const IconPin = ({ className = "w-3 h-3" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
    <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5S10.62 6.5 12 6.5s2.5 1.12 2.5 2.5S13.38 11.5 12 11.5z" />
  </svg>
);


// ─── Health Badge ─────────────────────────────────────────────────────────────

const healthConfig: Record<HealthLevel, { label: string; dot: string; ring: string; text: string; bg: string }> = {
  excellent: { label: "Excellent",  dot: "bg-emerald-400", ring: "ring-emerald-500/30", text: "text-emerald-400", bg: "bg-emerald-500/10" },
  good:      { label: "Good",       dot: "bg-blue-400",    ring: "ring-blue-500/30",    text: "text-blue-400",   bg: "bg-blue-500/10"   },
  warning:   { label: "Warning",    dot: "bg-amber-400",   ring: "ring-amber-500/30",   text: "text-amber-400",  bg: "bg-amber-500/10"  },
  critical:  { label: "Critical",   dot: "bg-rose-400",    ring: "ring-rose-500/30",    text: "text-rose-400",   bg: "bg-rose-500/10"   },
};

const HealthBadge: React.FC<{ health: HealthLevel }> = ({ health }) => {
  const cfg = healthConfig[health];
  return (
    <span className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${cfg.bg} ${cfg.text} ring-1 ${cfg.ring}`}>
      <span className={`inline-block h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
      {cfg.label}
    </span>
  );
};

// ─── Stat Card ────────────────────────────────────────────────────────────────

const accentMap: Record<StatCard["accent"], { glow: string; icon: string; trend: string; border: string; via: string }> = {
  blue:    { glow: "bg-blue-500/10",    icon: "text-blue-400",    trend: "text-blue-400",    border: "border-blue-400/20",    via: "via-blue-400/50"    },
  indigo:  { glow: "bg-indigo-500/10",  icon: "text-indigo-400",  trend: "text-indigo-400",  border: "border-indigo-400/20",  via: "via-indigo-400/50"  },
  emerald: { glow: "bg-emerald-500/10", icon: "text-emerald-400", trend: "text-emerald-400", border: "border-emerald-400/20", via: "via-emerald-400/50" },
  amber:   { glow: "bg-amber-500/10",   icon: "text-amber-400",   trend: "text-amber-400",   border: "border-amber-400/20",   via: "via-amber-400/50"   },
};

const statIcons: Record<string, React.ReactNode> = {
  components: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </svg>
  ),
  dependencies: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
      <path d="M12 2L2 7l10 5 10-5-10-5z" />
      <path d="M2 17l10 5 10-5M2 12l10 5 10-5" />
    </svg>
  ),
  health: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
      <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
    </svg>
  ),
  risk: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
      <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  ),
};

const StatCardComponent: React.FC<{ card: StatCard }> = ({ card }) => {
  const a = accentMap[card.accent];
  return (
    <div className={`relative overflow-hidden rounded-2xl border ${a.border} bg-gradient-to-br from-[#16213e] to-[#0f1a32] shadow-xl shadow-black/40 transition-all duration-200 hover:shadow-2xl hover:-translate-y-0.5`}>
      {/* Shimmer */}
      <div className={`absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent ${a.via} to-transparent`} />
      {/* Glow */}
      <div className={`pointer-events-none absolute -right-6 -top-6 h-28 w-28 rounded-full ${a.glow} blur-2xl`} />

      <div className="relative p-5">
        <div className="flex items-start justify-between mb-4">
          <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${a.glow} ${a.icon} ring-1 ring-white/[0.06]`}>
            {statIcons[card.id]}
          </div>
          {card.trend && (
            <span className={`flex items-center gap-1 rounded-full bg-white/[0.04] border border-white/[0.06] px-2 py-0.5 text-[10px] font-semibold ${
              card.trend.dir === "up"
                ? "text-emerald-400"
                : card.trend.dir === "down"
                  ? "text-rose-400"
                  : "text-slate-500"
            }`}>
              {card.trend.dir === "up"   ? <IconTrendUp />   :
               card.trend.dir === "down" ? <IconTrendDown /> :
               <IconMinus />}
              {card.trend.label}
            </span>
          )}
        </div>

        <p className="text-2xl font-bold text-white tracking-tight tabular-nums mb-0.5">
          {card.value}
        </p>
        <p className="text-xs font-semibold uppercase tracking-widest text-slate-400 mb-1">
          {card.label}
        </p>
        <p className="text-xs text-slate-500">{card.sub}</p>
      </div>
    </div>
  );
};

// ─── Action Tile ─────────────────────────────────────────────────────────────

const actionAccentMap: Record<ActionTile["accent"], {
  border: string; via: string; glow: string; iconBg: string; iconText: string;
  hoverBorder: string; btnGrad: string; btnShadow: string;
}> = {
  blue:   { border: "border-blue-400/20",   via: "via-blue-400/50",   glow: "bg-blue-500/10",   iconBg: "bg-blue-500/10",   iconText: "text-blue-400",   hoverBorder: "hover:border-blue-400/40",   btnGrad: "from-blue-600 to-indigo-600",   btnShadow: "shadow-blue-900/40"   },
  indigo: { border: "border-indigo-400/20", via: "via-indigo-400/50", glow: "bg-indigo-500/10", iconBg: "bg-indigo-500/10", iconText: "text-indigo-400", hoverBorder: "hover:border-indigo-400/40", btnGrad: "from-indigo-600 to-violet-600", btnShadow: "shadow-indigo-900/40" },
  violet: { border: "border-violet-400/20", via: "via-violet-400/50", glow: "bg-violet-500/10", iconBg: "bg-violet-500/10", iconText: "text-violet-400", hoverBorder: "hover:border-violet-400/40", btnGrad: "from-violet-600 to-purple-600", btnShadow: "shadow-violet-900/40" },
  cyan:   { border: "border-cyan-400/20",   via: "via-cyan-400/40",   glow: "bg-cyan-500/10",   iconBg: "bg-cyan-500/10",   iconText: "text-cyan-400",   hoverBorder: "hover:border-cyan-400/40",   btnGrad: "from-cyan-600 to-blue-600",   btnShadow: "shadow-cyan-900/40"   },
};

const ActionTileComponent: React.FC<{ tile: ActionTile; onClick: () => void }> = ({ tile, onClick }) => {
  const a = actionAccentMap[tile.accent];
  return (
    <div
      onClick={onClick}
      className={`group relative overflow-hidden rounded-2xl border ${a.border} ${a.hoverBorder} bg-gradient-to-br from-[#16213e] to-[#0f1a32] shadow-xl shadow-black/40 cursor-pointer transition-all duration-200 hover:shadow-2xl hover:-translate-y-0.5`}
    >
      {/* Shimmer */}
      <div className={`absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent ${a.via} to-transparent`} />
      {/* Glow */}
      <div className={`pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full ${a.glow} blur-2xl transition-all duration-300 group-hover:opacity-150`} />

      <div className="relative p-6 flex flex-col gap-4 h-full">
        <div className="flex items-start justify-between">
          <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${a.iconBg} ${a.iconText} ring-1 ring-white/[0.08]`}>
            {tile.icon}
          </div>
          {tile.badge && (
            <span className="rounded-md bg-white/[0.06] border border-white/[0.08] px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
              {tile.badge}
            </span>
          )}
        </div>

        <div className="flex-1">
          <h3 className="text-sm font-bold text-white mb-1.5 tracking-tight">{tile.label}</h3>
          <p className="text-xs text-slate-500 leading-relaxed">{tile.description}</p>
        </div>

        <div className={`inline-flex items-center gap-2 self-start rounded-xl bg-gradient-to-r ${a.btnGrad} px-4 py-2 text-xs font-semibold text-white shadow-lg ${a.btnShadow} transition-all duration-200 group-hover:brightness-110`}>
          Open
          <IconArrow />
        </div>
      </div>
    </div>
  );
};

// ─── Insight Card ─────────────────────────────────────────────────────────────

const insightConfig: Record<InsightKind, {
  border: string; bg: string; iconText: string; glow: string; via: string;
  titleText: string; badge: string; badgeBg: string; badgeRing: string;
  icon: React.ReactNode;
}> = {
  warning: {
    border: "border-amber-500/20", bg: "bg-amber-500/[0.04]", iconText: "text-amber-400",
    glow: "bg-amber-500/10", via: "via-amber-400/40", titleText: "text-amber-200",
    badge: "Warning", badgeBg: "bg-amber-500/10", badgeRing: "ring-amber-500/20",
    icon: <IconWarning className="w-4 h-4" />,
  },
  error: {
    border: "border-rose-500/20", bg: "bg-rose-500/[0.04]", iconText: "text-rose-400",
    glow: "bg-rose-500/10", via: "via-rose-400/40", titleText: "text-rose-200",
    badge: "Critical", badgeBg: "bg-rose-500/10", badgeRing: "ring-rose-500/20",
    icon: <IconError className="w-4 h-4" />,
  },
  info: {
    border: "border-cyan-500/20", bg: "bg-cyan-500/[0.04]", iconText: "text-cyan-400",
    glow: "bg-cyan-500/10", via: "via-cyan-400/40", titleText: "text-cyan-200",
    badge: "Info", badgeBg: "bg-cyan-500/10", badgeRing: "ring-cyan-500/20",
    icon: <IconInfo className="w-4 h-4" />,
  },
};

const InsightCard: React.FC<{ insight: Insight }> = ({ insight }) => {
  const cfg = insightConfig[insight.kind];
  return (
    <div className={`relative overflow-hidden rounded-xl border ${cfg.border} ${cfg.bg}`}>
      <div className={`absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent ${cfg.via} to-transparent`} />
      <div className={`pointer-events-none absolute -right-4 -top-4 h-20 w-20 rounded-full ${cfg.glow} blur-xl`} />

      <div className="relative p-4 flex gap-3">
        {/* Icon */}
        <div className={`flex-shrink-0 mt-0.5 ${cfg.iconText}`}>
          {cfg.icon}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2 mb-1.5 flex-wrap">
            <h4 className={`text-sm font-semibold ${cfg.titleText} leading-tight`}>{insight.title}</h4>
            <span className={`flex-shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${cfg.badgeBg} ${cfg.iconText} ring-1 ${cfg.badgeRing}`}>
              {cfg.badge}
            </span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed mb-2">{insight.detail}</p>
          <div className="flex items-center gap-3 flex-wrap">
            {insight.location && (
              <span className="flex items-center gap-1 text-[10px] text-slate-600 font-mono">
                <IconPin className="w-2.5 h-2.5" />
                {insight.location}
              </span>
            )}
            <span className="flex items-center gap-1 text-[10px] text-slate-600">
              <IconClock className="w-2.5 h-2.5" />
              {formatTimestamp(insight.timestamp)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

// ─── Section Header ───────────────────────────────────────────────────────────

interface SectionHeaderProps {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}

const SectionHeader: React.FC<SectionHeaderProps> = ({ icon, title, subtitle, right }) => (
  <div className="flex items-center justify-between gap-4 pb-5 border-b border-white/[0.06]">
    <div className="flex items-center gap-3">
      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/10 text-blue-400 ring-1 ring-blue-500/20 flex-shrink-0">
        {icon}
      </div>
      <div>
        <h2 className="text-sm font-semibold text-white">{title}</h2>
        {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
      </div>
    </div>
    {right}
  </div>
);

// ─── Action Tiles Data ────────────────────────────────────────────────────────

const ACTION_TILES: ActionTile[] = [
  {
    id: "analysis",
    label: "AI Analysis Report",
    description: "Bugs, security holes, performance issues and code quality problems — each with a better approach and improved code.",
    icon: <IconReport />,
    accent: "blue",
    badge: "AI",
  },
  {
    id: "assistant",
    label: "Ask the AI Assistant",
    description: "Discuss your project, understand any issue, and generate improved code grounded in your actual files.",
    icon: <IconChat />,
    accent: "cyan",
    badge: "AI",
  },
  {
    id: "graph",
    label: "View Architecture Graph",
    description: "Explore the interactive force-directed graph. Drill into components, clusters, and dependency edges.",
    icon: <IconGraph />,
    accent: "indigo",
  },
  {
    id: "impact",
    label: "Run Impact Simulation",
    description: "Select a component and simulate cascading failure or change propagation across the system.",
    icon: <IconImpact />,
    accent: "violet",
  },
  {
    id: "timeline",
    label: "View Timeline",
    description: "Track how your architecture has evolved across scans. Spot regressions and improvements over time.",
    icon: <IconTimeline />,
    accent: "indigo",
  },
  {
    id: "docs",
    label: "View Documentation",
    description: "Auto-generated system documentation: component catalog, API surface, and dependency matrix.",
    icon: <IconDocs />,
    accent: "violet",
  },
];

// ─── Page ─────────────────────────────────────────────────────────────────────

const ProjectOverviewPage: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>();
  const [overview, setOverview] = useState<ProjectOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rescanning, setRescanning] = useState(false);
  const navigate = useNavigate();

  const loadOverview = useCallback(async () => {
    if (!projectId) return;
    try {
      const data = await projectsApi.overview(projectId);
      setOverview(data);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load this project");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleRescan = async () => {
    if (rescanning || !projectId) return;
    setRescanning(true);
    try {
      await scansApi.start(projectId);
      navigate(`/scan-progress/${projectId}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to start scan");
      setRescanning(false);
    }
  };

  const handleAction = (id: string) => {
    if (!projectId) return;
    switch (id) {
      case "analysis":
        navigate(`/analysis/${projectId}`);
        break;
      case "assistant":
        navigate(`/assistant/${projectId}`);
        break;
      case "graph":
        navigate(`/graph-page/${projectId}`);
        break;
      case "impact":
        navigate(`/impact-simulation/${projectId}`);
        break;
      case "timeline":
        navigate(`/architecture-timeline/${projectId}`);
        break;
      case "docs":
        navigate(`/documentation/${projectId}`);
        break;
      default:
        break;
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#060d1a]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
      </div>
    );
  }

  const project = overview?.project;
  const analysis = overview?.analysis;
  const insights = overview?.insights || [];

  return (
    <div className="min-h-screen bg-[#060d1a] text-white">

      {/* Background decoration */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 h-[600px] w-[900px] -translate-x-1/2 rounded-full bg-blue-900/20 blur-3xl" />
        <div className="absolute top-0 right-0 h-96 w-96 bg-indigo-900/10 blur-3xl" />
        <div className="absolute bottom-0 left-1/4 h-80 w-80 bg-blue-900/10 blur-3xl" />
      </div>

      <AppNavbar section="Projects" projectName={project?.name} />

      <main className="relative mx-auto max-w-screen-xl px-4 pb-24 pt-10 sm:px-8">

        {error && (
          <div className="mb-6 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
            {error}
          </div>
        )}

        {/* ─────────────────────────────────────────────────
            1. PROJECT HEADER
        ───────────────────────────────────────────────── */}
        {project && (
        <div className="relative overflow-hidden rounded-2xl border border-blue-400/20 bg-gradient-to-br from-[#16213e] to-[#0f1a32] shadow-2xl shadow-black/40 mb-6">
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-blue-400/50 to-transparent" />
          <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-blue-500/10 blur-3xl" />
          <div className="pointer-events-none absolute -left-8 -bottom-8 h-40 w-40 rounded-full bg-indigo-500/10 blur-2xl" />

          <div className="relative px-6 py-6 sm:px-8 sm:py-7">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">

              {/* Left: Project identity */}
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 shadow-lg shadow-blue-900/40">
                  <svg viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" className="h-6 w-6">
                    <circle cx="12" cy="12" r="3" />
                    <path d="M12 1v4M12 19v4M4.22 4.22l2.83 2.83M16.95 16.95l2.83 2.83M1 12h4M19 12h4M4.22 19.78l2.83-2.83M16.95 7.05l2.83-2.83" />
                  </svg>
                </div>
                <div>
                  <div className="flex items-center gap-3 flex-wrap mb-1">
                    <h1 className="text-xl font-bold text-white tracking-tight sm:text-2xl">{project.name}</h1>
                    <HealthBadge health={healthLevelFromScore(analysis?.healthScore)} />
                    <span className="rounded-md bg-white/[0.06] border border-white/[0.08] px-2 py-0.5 text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                      {project.status}
                    </span>
                  </div>
                  <p className="text-sm text-slate-400 max-w-xl leading-relaxed mb-3">{project.description || "No description provided."}</p>
                  <div className="flex items-center gap-3 flex-wrap">
                    <span className="flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.04] px-3 py-1 text-xs text-slate-400">
                      <IconGitHub />
                      {project.repoUrl.replace(/^https?:\/\//, "")}
                    </span>
                    <span className="flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.04] px-3 py-1 text-xs text-slate-400">
                      <IconBranch />
                      {project.branch}
                    </span>
                    <span className="flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.04] px-3 py-1 text-xs text-slate-500">
                      <IconClock />
                      Last scanned {new Date(project.lastScanAt).toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>

              {/* Right: Actions */}
              <div className="flex items-center gap-2 flex-shrink-0 sm:flex-col sm:items-end">
                <button
                  onClick={handleRescan}
                  disabled={rescanning || project.status === "scanning"}
                  className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 py-2.5 text-xs font-semibold text-slate-300 transition-all duration-200 hover:bg-white/[0.08] hover:text-white disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <span className={rescanning ? "animate-spin" : ""}>
                    <IconRefresh className="w-3.5 h-3.5" />
                  </span>
                  {rescanning || project.status === "scanning" ? "Scanning…" : "Re-scan"}
                </button>
              </div>
            </div>
          </div>

          {/* Bottom strip */}
          <div className="border-t border-white/[0.06] bg-white/[0.02] px-6 py-3 sm:px-8 flex items-center justify-between flex-wrap gap-2">
            <span className="text-xs text-slate-600">System DNA · Project Overview</span>
            <div className="flex items-center gap-1.5">
              <span className={`inline-block h-1.5 w-1.5 rounded-full ${project.status === "failed" ? "bg-rose-400" : "bg-emerald-400"}`} />
              <span className="text-xs text-slate-600">
                {project.status === "failed" ? (project.error || "Last scan failed") : "All systems operational"}
              </span>
            </div>
          </div>
        </div>
        )}

        {/* ─────────────────────────────────────────────────
            2. ARCHITECTURE SUMMARY CARDS
        ───────────────────────────────────────────────── */}
        {overview && (
        <div className="mb-6">
          <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
            {buildStatCards(overview).map(card => (
              <StatCardComponent key={card.id} card={card} />
            ))}
          </div>
        </div>
        )}

        {/* ─────────────────────────────────────────────────
            3 + 4. ACTIONS & INSIGHTS — two-column layout
        ───────────────────────────────────────────────── */}
        <div className="grid gap-6 lg:grid-cols-[1fr_400px] xl:grid-cols-[1fr_440px]">

          {/* ── Primary Navigation Actions ── */}
          <div className="relative overflow-hidden rounded-2xl border border-blue-400/20 bg-gradient-to-br from-[#16213e] to-[#0f1a32] shadow-2xl shadow-black/40">
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-blue-400/50 to-transparent" />
            <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-blue-500/8 blur-2xl" />

            {/* Card header */}
            <div className="border-b border-white/[0.06] bg-white/[0.02] px-6 py-4 sm:px-7">
              <SectionHeader
                icon={
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="w-4 h-4">
                    <rect x="3" y="3" width="7" height="7" rx="1" />
                    <rect x="14" y="3" width="7" height="7" rx="1" />
                    <rect x="3" y="14" width="7" height="7" rx="1" />
                    <rect x="14" y="14" width="7" height="7" rx="1" />
                  </svg>
                }
                title="Navigation"
                subtitle="Jump to any section of your system analysis"
              />
            </div>

            <div className="relative p-6 sm:p-7">
              <div className="grid gap-4 sm:grid-cols-2">
                {ACTION_TILES.map(tile => (
                  <ActionTileComponent
                    key={tile.id}
                    tile={tile}
                    onClick={() => handleAction(tile.id)}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* ── System Insights Panel ── */}
          <div className="relative overflow-hidden rounded-2xl border border-blue-400/20 bg-gradient-to-br from-[#16213e] to-[#0f1a32] shadow-2xl shadow-black/40">
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-blue-400/50 to-transparent" />
            <div className="pointer-events-none absolute -left-6 -bottom-6 h-32 w-32 rounded-full bg-indigo-500/8 blur-2xl" />

            {/* Card header */}
            <div className="border-b border-white/[0.06] bg-white/[0.02] px-6 py-4">
              <SectionHeader
                icon={
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="w-4 h-4">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </svg>
                }
                title="System Insights"
                subtitle="Detected during last scan"
                right={
                  <span className="flex items-center gap-1.5 rounded-full bg-rose-500/10 px-2.5 py-1 text-[10px] font-semibold text-rose-400 ring-1 ring-rose-500/20">
                    <span className="animate-pulse inline-block h-1.5 w-1.5 rounded-full bg-rose-400" />
                    {insights.filter(i => i.kind !== "info").length} issues
                  </span>
                }
              />
            </div>

            <div className="relative p-5 flex flex-col gap-3">
              {insights.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500">
                  {overview ? "No issues detected in the last scan." : "Run a scan to see insights."}
                </p>
              ) : (
                insights.map(insight => (
                  <InsightCard key={insight.id} insight={insight} />
                ))
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <p className="mt-8 text-center text-xs text-slate-600">
          RepoLens AI ·{" "}
          <span
            onClick={() => handleAction("docs")}
            className="text-blue-500/70 hover:text-blue-400 cursor-pointer transition-colors duration-200"
          >
            View documentation →
          </span>
        </p>
      </main>
    </div>
  );
};

export default ProjectOverviewPage;
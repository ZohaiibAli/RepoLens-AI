/**
 * Code Chronicle — Impact Simulation (Blast Radius)
 * --------------------------------------------------------------
 * Cascading failure visualization driven by the real backend simulation.
 * Color palette aligned 1:1 with Dashboard.tsx
 *
 * @tech  React 18 · TypeScript · Tailwind CSS
 * @note  CSS-based animations.
 */

import React, { useState, useEffect, useCallback } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import {
  graphApi,
  ApiError,
  type GraphNode as ServiceNode,
  type SimulationResult,
  type SimulationImpacted as ImpactedService,
} from "../../lib/api";
import AppNavbar from "../AppNavbar";

// ─── Types ────────────────────────────────────────────────────────────────────

type ScenarioType = "failure" | "latency" | "removal";
type SeverityLevel = "Critical" | "High" | "Medium" | "Low";
type LayerType = "API" | "Service" | "Database" | "Queue" | "Cache" | "UI";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function severityConfig(s: SeverityLevel) {
  return {
    Critical: { dot: "bg-rose-500",   text: "text-rose-400",   badge: "bg-rose-500/15 text-rose-400 ring-rose-500/30",     bar: "bg-rose-500",   glow: "rgba(244,63,94,0.4)"  },
    High:     { dot: "bg-orange-400", text: "text-orange-400", badge: "bg-orange-500/15 text-orange-400 ring-orange-500/30", bar: "bg-orange-400", glow: "rgba(251,146,60,0.35)" },
    Medium:   { dot: "bg-amber-400",  text: "text-amber-400",  badge: "bg-amber-500/15 text-amber-400 ring-amber-500/30",  bar: "bg-amber-400",  glow: "rgba(251,191,36,0.3)"  },
    Low:      { dot: "bg-blue-400",   text: "text-blue-400",   badge: "bg-blue-500/15 text-blue-400 ring-blue-500/30",     bar: "bg-blue-400",   glow: "rgba(96,165,250,0.25)" },
  }[s];
}

function overallSeverityGradient(s: SeverityLevel) {
  return {
    Critical: "from-rose-900/30 via-[#0f1a32] to-[#0a0f1e]",
    High:     "from-orange-900/20 via-[#0f1a32] to-[#0a0f1e]",
    Medium:   "from-amber-900/15 via-[#0f1a32] to-[#0a0f1e]",
    Low:      "from-blue-900/20 via-[#0f1a32] to-[#0a0f1e]",
  }[s];
}

function layerBadge(layer: string) {
  const map: Record<string, string> = {
    API:      "bg-blue-500/10 text-blue-400 ring-blue-500/20",
    Service:  "bg-indigo-500/10 text-indigo-400 ring-indigo-500/20",
    Database: "bg-violet-500/10 text-violet-400 ring-violet-500/20",
    Queue:    "bg-cyan-500/10 text-cyan-400 ring-cyan-500/20",
    Cache:    "bg-teal-500/10 text-teal-400 ring-teal-500/20",
    UI:       "bg-sky-500/10 text-sky-400 ring-sky-500/20",
  };
  return map[layer] ?? "bg-slate-500/10 text-slate-400 ring-slate-500/20";
}

// ─── SVG Icons ────────────────────────────────────────────────────────────────

const IconChevron = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 text-slate-600">
    <polyline points="9 18 15 12 9 6"/>
  </svg>
);

const IconImpact = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
    <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
    <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
  </svg>
);

const IconPlay = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <polygon points="5 3 19 12 5 21 5 3"/>
  </svg>
);

const IconRefresh = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <path d="M23 4v6h-6M1 20v-6h6"/>
    <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"/>
  </svg>
);

const IconShield = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
  </svg>
);

const IconClock = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
  </svg>
);

const IconDollar = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <line x1="12" y1="1" x2="12" y2="23"/>
    <path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/>
  </svg>
);

const IconCheck = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3">
    <polyline points="20 6 9 17 4 12"/>
  </svg>
);

const IconChevronDown = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <polyline points="6 9 12 15 18 9"/>
  </svg>
);

// ─── Ripple Canvas ────────────────────────────────────────────────────────────

interface RippleCanvasProps {
  result: Omit<SimulationResult, "scenario" | "sourceId">;
  sourceName: string;
  running: boolean;
}

const RippleCanvas: React.FC<RippleCanvasProps> = ({ result, sourceName, running }) => {
  const sc = severityConfig(result.overallSeverity);

  const ring1 = result.impacted.filter(n => n.ring === 1);
  const ring2 = result.impacted.filter(n => n.ring === 2);
  const ring3 = result.impacted.filter(n => n.ring === 3);

  // Place nodes evenly around each ring
  function ringNodes(nodes: ImpactedService[]) {
    return nodes.map((node, i) => ({
      node,
      angle: (i / nodes.length) * 2 * Math.PI - Math.PI / 2,
      sc2: severityConfig(node.severity),
    }));
  }

  const allRingItems = [...ringNodes(ring1), ...ringNodes(ring2), ...ringNodes(ring3)];

  // The layout's reference frame, in px. Ring radii and the central node are
  // expressed here and then converted to percentages, so the connector lines and
  // the absolutely-positioned nodes share one coordinate system — previously the
  // SVG used a fixed 700×420 viewBox while the nodes used container percentages,
  // so the lines drifted off the nodes at any other container width.
  const FRAME_W = 700;
  const FRAME_H = 420;
  const RING_R = [0, 140, 230, 310];
  const CENTER_R = 44; // half of the 88px central node

  /** Polar (px radius, angle) → { x, y } as percentages of the frame. */
  const toPct = (radius: number, angle: number) => ({
    x: 50 + ((radius / FRAME_W) * 100) * Math.cos(angle),
    y: 50 + ((radius / FRAME_H) * 100) * Math.sin(angle),
  });

  return (
    <div className="relative flex items-center justify-center w-full" style={{ minHeight: 420 }}>
      {/* Ambient background glow */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `radial-gradient(ellipse 60% 50% at 50% 50%, ${
            result.overallSeverity === "Critical" ? "rgba(244,63,94,0.08)" :
            result.overallSeverity === "High" ? "rgba(249,115,22,0.07)" :
            result.overallSeverity === "Medium" ? "rgba(245,158,11,0.06)" :
            "rgba(59,130,246,0.07)"
          }, transparent)`,
        }}
      />

      {/* Ripple rings — CSS animated */}
      {running && [1, 2, 3, 4].map(i => (
        <div
          key={i}
          className="absolute rounded-full border pointer-events-none"
          style={{
            width:  i * 155 + 60,
            height: i * 155 + 60,
            borderColor: result.overallSeverity === "Critical" ? "rgba(244,63,94,0.18)" :
                         result.overallSeverity === "High" ? "rgba(249,115,22,0.16)" :
                         result.overallSeverity === "Medium" ? "rgba(245,158,11,0.14)" :
                         "rgba(59,130,246,0.16)",
            animation: `ripplePulse 3s ease-out infinite`,
            animationDelay: `${(i - 1) * 0.7}s`,
          }}
        />
      ))}

      {/* Static ring guides */}
      {RING_R.slice(1).map(r => (
        <div
          key={r}
          className="absolute rounded-full border pointer-events-none"
          style={{
            width:  r * 2,
            height: r * 2,
            borderColor: "rgba(255,255,255,0.04)",
            borderStyle: "dashed",
          }}
        />
      ))}

      {/* SVG connector lines layer — normalized 0–100 space with no aspect
          correction, so a line endpoint lands exactly on its node's left/top %. */}
      <svg
        className="absolute pointer-events-none"
        style={{ width: "100%", height: "100%", top: 0, left: 0 }}
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
      >
        {allRingItems.map(({ node, angle }) => {
          const start = toPct(CENTER_R, angle);
          const end = toPct(RING_R[node.ring], angle);
          return (
            <line
              key={node.id}
              x1={start.x} y1={start.y} x2={end.x} y2={end.y}
              stroke={
                node.severity === "Critical" ? "rgba(244,63,94,0.35)" :
                node.severity === "High" ? "rgba(249,115,22,0.3)" :
                node.severity === "Medium" ? "rgba(245,158,11,0.25)" :
                "rgba(96,165,250,0.2)"
              }
              strokeWidth="0.2"
              strokeDasharray="0.7 0.5"
              vectorEffect="non-scaling-stroke"
            />
          );
        })}
      </svg>

      {/* Central node */}
      <div className="absolute z-10 flex flex-col items-center" style={{ top: "50%", left: "50%", transform: "translate(-50%,-50%)" }}>
        {/* Outer glow ring */}
        <div
          className="absolute inset-0 rounded-full blur-xl pointer-events-none"
          style={{ background: sc.glow, transform: "scale(2)", opacity: running ? 1 : 0.4, transition: "opacity 0.5s" }}
        />
        <div
          className="relative flex items-center justify-center rounded-full border-2 z-10"
          style={{
            width: 88, height: 88,
            borderColor: result.overallSeverity === "Critical" ? "#f43f5e" :
                         result.overallSeverity === "High" ? "#f97316" :
                         result.overallSeverity === "Medium" ? "#f59e0b" : "#3b82f6",
            background: "radial-gradient(circle at 35% 35%, #1e2d4a, #0a111f)",
            boxShadow: running ? `0 0 32px ${sc.glow}, 0 0 64px ${sc.glow}` : `0 0 12px ${sc.glow}`,
            transition: "box-shadow 0.5s",
          }}
        >
          <div className={`${sc.text}`}>
            <IconImpact />
          </div>
        </div>
        <div className="mt-3 text-center z-10">
          <p className="text-xs font-bold text-white whitespace-nowrap">{sourceName}</p>
          <p className={`text-[10px] font-semibold mt-0.5 ${sc.text}`}>EPICENTER</p>
        </div>
      </div>

      {/* Ring nodes positioned absolutely around center */}
      {allRingItems.map(({ node, angle, sc2 }) => {
        const pos = toPct(RING_R[node.ring], angle);

        return (
          <div
            key={node.id}
            className="absolute z-10 flex flex-col items-center"
            style={{
              left: `${pos.x}%`,
              top:  `${pos.y}%`,
              transform: "translate(-50%, -50%)",
              animation: running ? `nodeAppear 0.5s ease-out both` : "none",
              animationDelay: `${node.ring * 0.3}s`,
            }}
          >
            <div
              className="relative flex items-center justify-center rounded-full border"
              style={{
                width:  node.ring === 1 ? 48 : node.ring === 2 ? 42 : 36,
                height: node.ring === 1 ? 48 : node.ring === 2 ? 42 : 36,
                borderColor:
                  node.severity === "Critical" ? "rgba(244,63,94,0.7)" :
                  node.severity === "High" ? "rgba(249,115,22,0.65)" :
                  node.severity === "Medium" ? "rgba(245,158,11,0.55)" :
                  "rgba(96,165,250,0.45)",
                background: "radial-gradient(circle at 35% 35%, #1e2d4a, #0a111f)",
                boxShadow: `0 0 8px ${sc2.glow}`,
              }}
            >
              {/* Degradation fill */}
              <div
                className="absolute bottom-0 left-0 right-0 rounded-b-full opacity-30"
                style={{
                  height: `${node.degradation}%`,
                  background: sc2.glow,
                }}
              />
              <span className={`relative text-[10px] font-bold ${sc2.text}`}>{node.degradation}%</span>
            </div>
            <div className="mt-1.5 text-center pointer-events-none" style={{ maxWidth: 80 }}>
              <p className="text-[9px] font-semibold text-slate-300 leading-tight text-center break-words">{node.name}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
};

// ─── Affected Services Table ──────────────────────────────────────────────────

interface AffectedTableProps {
  impacted: ImpactedService[];
}

const AffectedTable: React.FC<AffectedTableProps> = ({ impacted }) => {
  const sorted = [...impacted].sort((a, b) => {
    const order: Record<SeverityLevel, number> = { Critical: 0, High: 1, Medium: 2, Low: 3 };
    return order[a.severity] - order[b.severity];
  });

  return (
    <div className="overflow-hidden rounded-2xl border border-blue-400/20 bg-gradient-to-br from-[#16213e] to-[#0f1a32] shadow-2xl shadow-black/40">
      {/* Top shimmer */}
      <div className="h-px bg-gradient-to-r from-transparent via-blue-400/50 to-transparent" />
      {/* Header row */}
      <div className="hidden sm:grid grid-cols-12 gap-4 border-b border-white/[0.06] bg-white/[0.02] px-6 py-3">
        <span className="col-span-3 text-[10px] font-semibold uppercase tracking-widest text-slate-500">Service</span>
        <span className="col-span-2 text-[10px] font-semibold uppercase tracking-widest text-slate-500">Severity</span>
        <span className="col-span-2 text-[10px] font-semibold uppercase tracking-widest text-slate-500">Degradation</span>
        <span className="col-span-2 text-[10px] font-semibold uppercase tracking-widest text-slate-500">Ring</span>
        <span className="col-span-3 text-[10px] font-semibold uppercase tracking-widest text-slate-500">Reason</span>
      </div>

      {sorted.map((item, i) => {
        const sc = severityConfig(item.severity);
        const isLast = i === sorted.length - 1;

        return (
          <div
            key={item.id}
            className={`group relative flex flex-col sm:grid sm:grid-cols-12 gap-2 sm:gap-4 px-6 py-4 transition-colors hover:bg-cyan-950/20 ${!isLast ? "border-b border-slate-700/30" : ""}`}
          >
            {/* Hover left accent */}
            <div className={`absolute inset-y-0 left-0 w-[3px] opacity-0 transition-opacity group-hover:opacity-100 ${
              item.severity === "Critical" ? "bg-rose-500" : item.severity === "High" ? "bg-orange-400" : item.severity === "Medium" ? "bg-amber-400" : "bg-blue-400"
            }`} />

            {/* Service name */}
            <div className="sm:col-span-3 flex items-center gap-2 min-w-0">
              <span className={`inline-block h-2 w-2 rounded-full flex-shrink-0 ${sc.dot}`} />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white truncate">{item.name}</p>
                <span className={`text-[10px] font-semibold rounded-full px-1.5 ring-1 ${layerBadge(item.layer)}`}>{item.layer}</span>
              </div>
            </div>

            {/* Severity badge */}
            <div className="sm:col-span-2 flex items-center">
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${sc.badge}`}>
                {item.severity}
              </span>
            </div>

            {/* Degradation bar */}
            <div className="sm:col-span-2 flex flex-col justify-center gap-1.5">
              <div className="flex items-center justify-between">
                <span className={`text-xs font-bold ${sc.text}`}>{item.degradation}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-700 ${sc.bar}`}
                  style={{ width: `${item.degradation}%` }}
                />
              </div>
            </div>

            {/* Ring distance */}
            <div className="sm:col-span-2 flex items-center">
              <div className="flex items-center gap-1.5">
                {[1, 2, 3].map(r => (
                  <div
                    key={r}
                    className={`h-2 w-2 rounded-full transition-all ${
                      r <= item.ring
                        ? (item.severity === "Critical" ? "bg-rose-500" : item.severity === "High" ? "bg-orange-400" : item.severity === "Medium" ? "bg-amber-400" : "bg-blue-400")
                        : "bg-white/[0.08]"
                    }`}
                  />
                ))}
                <span className="text-xs text-slate-500 ml-1">Ring {item.ring}</span>
              </div>
            </div>

            {/* Reason */}
            <div className="sm:col-span-3 flex items-center">
              <p className="text-xs text-slate-400 leading-relaxed">{item.reason}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
};

// ─── Impact Summary Card ──────────────────────────────────────────────────────

interface SummaryCardProps {
  result: Omit<SimulationResult, "scenario" | "sourceId">;
  sourceName: string;
  scenario: ScenarioType;
}

const SummaryCard: React.FC<SummaryCardProps> = ({ result, sourceName, scenario }) => {
  const sc = severityConfig(result.overallSeverity);

  const scenarioLabel: Record<ScenarioType, string> = {
    failure: "Complete Failure", latency: "Latency Spike", removal: "Service Removal",
  };

  return (
    <div className="relative overflow-hidden rounded-2xl border border-blue-400/20 bg-gradient-to-br from-[#16213e] to-[#0f1a32] shadow-2xl shadow-black/40">
      <div className="h-px bg-gradient-to-r from-transparent via-blue-400/50 to-transparent" />
      <div className="pointer-events-none absolute -right-6 -top-6 h-28 w-28 rounded-full bg-blue-500/10 blur-2xl" />

      <div className="relative p-6 space-y-5">
        {/* Summary header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-slate-500 mb-1">Impact Summary</p>
            <h3 className="text-base font-bold text-white">{sourceName}</h3>
            <p className="text-xs text-slate-400 mt-0.5">Scenario: {scenarioLabel[scenario]}</p>
          </div>
          <span className={`flex-shrink-0 rounded-full px-3 py-1.5 text-xs font-bold ring-1 ${sc.badge}`}>
            {result.overallSeverity}
          </span>
        </div>

        {/* Stats grid */}
        <div className="grid grid-cols-1 gap-3">
          {[
            { icon: <IconImpact />, label: "Affected Services", value: `${result.affectedCount} components`, color: sc.text },
            { icon: <IconClock />,  label: "Estimated Impact",  value: result.estimatedImpact,                color: "text-slate-300" },
            { icon: <IconDollar />, label: "Avg Degradation",   value: `${result.avgDegradation}%`,           color: sc.text },
          ].map(stat => (
            <div key={stat.label} className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-3">
              <div className={`flex-shrink-0 ${stat.color} opacity-80`}>{stat.icon}</div>
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-wider text-slate-600">{stat.label}</p>
                <p className={`text-sm font-bold mt-0.5 ${stat.color} truncate`}>{stat.value}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Divider */}
        <div className="flex items-center gap-3">
          <div className="h-px flex-1 bg-gradient-to-r from-transparent via-slate-700/60 to-transparent" />
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <IconShield />
            Mitigations
          </div>
          <div className="h-px flex-1 bg-gradient-to-r from-transparent via-slate-700/60 to-transparent" />
        </div>

        {/* Mitigations */}
        <ul className="space-y-2.5">
          {result.mitigations.map((m, i) => (
            <li key={i} className="flex gap-3 items-start">
              <span className="flex-shrink-0 mt-0.5 h-4 w-4 rounded-full bg-blue-500/20 ring-1 ring-blue-500/30 flex items-center justify-center text-blue-400">
                <IconCheck />
              </span>
              <p className="text-xs text-slate-400 leading-relaxed">{m}</p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};

// ─── Service Selector Dropdown ────────────────────────────────────────────────

interface ServiceSelectorProps {
  services: ServiceNode[];
  selected: ServiceNode;
  onSelect: (s: ServiceNode) => void;
}

const ServiceSelector: React.FC<ServiceSelectorProps> = ({ services, selected, onSelect }) => {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(o => !o)}
        className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/[0.08] active:scale-95 min-w-[200px]"
      >
        <span className={`inline-block h-2 w-2 rounded-full flex-shrink-0 ${
          selected.healthScore >= 75 ? "bg-emerald-400" : selected.healthScore >= 50 ? "bg-amber-400" : "bg-rose-500"
        }`} />
        <span className="flex-1 text-left truncate">{selected.name}</span>
        <span className={`flex-shrink-0 text-xs font-semibold ${
          selected.healthScore >= 75 ? "text-emerald-400" : selected.healthScore >= 50 ? "text-amber-400" : "text-rose-400"
        }`}>{selected.healthScore}%</span>
        <IconChevronDown />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-full mt-2 z-20 w-64 rounded-xl border border-white/[0.08] bg-[#0d1628] shadow-2xl shadow-black/60 overflow-hidden">
            <div className="max-h-72 overflow-y-auto">
              {services.map(s => (
                <button
                  key={s.id}
                  onClick={() => { onSelect(s); setOpen(false); }}
                  className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm transition hover:bg-white/[0.06] text-left ${selected.id === s.id ? "bg-white/[0.06]" : ""}`}
                >
                  <span className={`inline-block h-2 w-2 rounded-full flex-shrink-0 ${
                    s.healthScore >= 75 ? "bg-emerald-400" : s.healthScore >= 50 ? "bg-amber-400" : "bg-rose-500"
                  }`} />
                  <span className="flex-1 text-slate-200 truncate">{s.name}</span>
                  <span className={`text-xs font-semibold flex-shrink-0 ${
                    s.healthScore >= 75 ? "text-emerald-400" : s.healthScore >= 50 ? "text-amber-400" : "text-rose-400"
                  }`}>{s.healthScore}%</span>
                  <span className={`text-[10px] rounded-full px-1.5 ring-1 ${layerBadge(s.layer)}`}>{s.layer}</span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

// ─── Main Page ────────────────────────────────────────────────────────────────

const SCENARIO_OPTIONS: { id: ScenarioType; label: string; desc: string }[] = [
  { id: "failure", label: "Failure",       desc: "Complete service outage" },
  { id: "latency", label: "Latency Spike", desc: "High-latency degradation" },
  { id: "removal", label: "Removal",       desc: "Decommission scenario"   },
];

const ImpactSimulationPage: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>();
  // The graph page links here with ?source=<nodeId> so "Simulate" on a node lands
  // on that node instead of whichever one happens to be first.
  const [searchParams] = useSearchParams();
  const requestedSourceId = searchParams.get("source");

  const [services, setServices] = useState<ServiceNode[]>([]);
  const [selectedService, setSelectedService] = useState<ServiceNode | null>(null);
  const [scenario, setScenario] = useState<ScenarioType>("failure");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Load the project's graph once to populate the service selector.
  useEffect(() => {
    if (!projectId) return;
    (async () => {
      try {
        const graph = await graphApi.get(projectId);
        setServices(graph.nodes);
        const preselected = requestedSourceId
          ? graph.nodes.find(n => n.id === requestedSourceId)
          : undefined;
        setSelectedService(preselected ?? graph.nodes[0] ?? null);
        setError(null);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Failed to load this project's graph");
      } finally {
        setLoading(false);
      }
    })();
  }, [projectId, requestedSourceId]);

  const handleRun = useCallback(async () => {
    if (!projectId || !selectedService) return;
    setRunning(false);
    setResult(null); // clears the canvas so the ripple animation restarts cleanly
    try {
      const res = await graphApi.simulate(projectId, { sourceNodeId: selectedService.id, scenario });
      setTimeout(() => {
        setResult(res);
        setRunning(true);
      }, 80);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Simulation failed");
    }
  }, [projectId, selectedService, scenario]);

  const handleReset = useCallback(() => {
    setRunning(false);
    setResult(null);
  }, []);

  // Run whenever the selected service or scenario changes.
  useEffect(() => {
    if (selectedService) handleRun();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedService?.id, scenario]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#060d1a]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
      </div>
    );
  }

  if (!selectedService) {
    return (
      <div className="min-h-screen bg-[#060d1a] text-white">
        <AppNavbar section="Impact Simulation" />
        <main className="relative mx-auto max-w-screen-2xl px-4 pb-20 pt-8 sm:px-8">
          <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] py-16 text-center">
            <p className="text-sm text-slate-400">
              {error || "This project has no architecture graph yet — run a scan first."}
            </p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#060d1a] text-white">
      {/* Keyframe styles */}
      <style>{`
        @keyframes ripplePulse {
          0%   { transform: scale(0.85); opacity: 0.7; }
          60%  { transform: scale(1.08); opacity: 0.3; }
          100% { transform: scale(1.18); opacity: 0;   }
        }
        @keyframes nodeAppear {
          from { opacity: 0; transform: translate(-50%, -50%) scale(0.5); }
          to   { opacity: 1; transform: translate(-50%, -50%) scale(1);   }
        }
        @keyframes pulseRing {
          0%, 100% { opacity: 0.5; transform: scale(1); }
          50%       { opacity: 1;   transform: scale(1.05); }
        }
      `}</style>

      {/* Background glows */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 h-[600px] w-[900px] -translate-x-1/2 rounded-full bg-blue-900/20 blur-3xl" />
        <div className="absolute top-0 right-0 h-96 w-96 bg-indigo-900/10 blur-3xl" />
        {result && (
          <div
            className="absolute top-1/3 left-1/2 -translate-x-1/2 h-[500px] w-[500px] rounded-full blur-3xl transition-all duration-1000"
            style={{
              background: result.overallSeverity === "Critical" ? "rgba(244,63,94,0.06)" :
                          result.overallSeverity === "High" ? "rgba(249,115,22,0.05)" :
                          "rgba(245,158,11,0.04)",
            }}
          />
        )}
      </div>

      <AppNavbar section="Impact Simulation" />

      <main className="relative mx-auto max-w-screen-2xl px-4 pb-20 pt-8 sm:px-8">

        {error && (
          <div className="mb-6 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
            {error}
          </div>
        )}

        {/* ── Page Header ── */}
        <div className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-widest text-blue-500">
              Simulation Engine
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Impact Simulation
            </h1>
            <p className="mt-2 text-slate-400">
              Model cascading failures and quantify blast radius before they happen
            </p>
          </div>
          {result && (
            <div className="flex items-center gap-2 self-start">
              <span className={`rounded-full px-3 py-1.5 text-xs font-bold ring-1 ${severityConfig(result.overallSeverity).badge}`}>
                {result.overallSeverity} severity
              </span>
              <span className="rounded-full bg-white/[0.04] border border-white/[0.08] px-3 py-1.5 text-xs text-slate-400">
                {result.affectedCount} services affected
              </span>
            </div>
          )}
        </div>

        {/* ── Controls Row ── */}
        <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">

          {/* Left: Service selector + Scenario segmented control */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            {/* Service dropdown */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                Source Component
              </label>
              <ServiceSelector services={services} selected={selectedService} onSelect={setSelectedService} />
            </div>

            {/* Scenario segmented control */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                Failure Scenario
              </label>
              <div className="flex rounded-xl border border-white/[0.08] bg-white/[0.02] p-1 gap-1">
                {SCENARIO_OPTIONS.map(opt => (
                  <button
                    key={opt.id}
                    onClick={() => setScenario(opt.id)}
                    title={opt.desc}
                    className={[
                      "px-3 sm:px-4 py-2 rounded-lg text-xs font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap",
                      scenario === opt.id
                        ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-900/40"
                        : "text-slate-400 hover:text-white hover:bg-white/[0.06]",
                    ].join(" ")}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Run / Reset */}
          <div className="flex items-center gap-3">
            <button
              onClick={handleReset}
              className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 py-2.5 text-sm font-semibold text-slate-400 transition hover:bg-white/[0.08] hover:text-white active:scale-95"
            >
              <IconRefresh />
              Reset
            </button>
            <button
              onClick={handleRun}
              className="group flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-900/40 transition hover:from-blue-500 hover:to-indigo-500 hover:shadow-blue-800/50 active:scale-[0.98]"
            >
              <IconPlay />
              Run Simulation
            </button>
          </div>
        </div>

        {/* ── Scenario description chip ── */}
        <div className="mb-6 flex items-center gap-3">
          <div className="flex items-center gap-2 rounded-full border border-white/[0.06] bg-white/[0.02] px-3 py-1.5">
            <span className={`h-1.5 w-1.5 rounded-full ${running ? "bg-rose-400 animate-pulse" : "bg-slate-600"}`} />
            <span className="text-xs text-slate-400">
              {running ? `Simulating ${SCENARIO_OPTIONS.find(s => s.id === scenario)?.desc.toLowerCase()} on` : "Configure and run simulation for"}
              {" "}<strong className="text-slate-200">{selectedService.name}</strong>
            </span>
          </div>
        </div>

        {/* ── Main Grid ── */}
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">

          {/* Blast Radius Canvas — spans 2 cols on xl */}
          <div className="xl:col-span-2">
            <div className="relative overflow-hidden rounded-2xl border border-blue-400/20 bg-gradient-to-br from-[#16213e] to-[#0f1a32] shadow-2xl shadow-black/40">
              {/* Top shimmer */}
              <div className="h-px bg-gradient-to-r from-transparent via-blue-400/50 to-transparent" />
              {/* Header */}
              <div className="flex items-center justify-between border-b border-white/[0.06] bg-white/[0.02] px-6 py-4">
                <span className="text-xs font-semibold uppercase tracking-widest text-slate-400">
                  Blast Radius Visualization
                </span>
                <div className="flex items-center gap-3">
                  {/* Ring legend */}
                  {[1, 2, 3].map(r => (
                    <div key={r} className="hidden sm:flex items-center gap-1.5">
                      <div className="flex gap-0.5">
                        {[1,2,3].map(d => (
                          <div key={d} className={`h-1.5 w-1.5 rounded-full ${d <= r ? "bg-slate-400" : "bg-white/[0.08]"}`} />
                        ))}
                      </div>
                      <span className="text-[10px] text-slate-600">Ring {r}</span>
                    </div>
                  ))}
                  {result && (
                    <span className={`rounded-full bg-cyan-500/10 px-2.5 py-0.5 text-xs font-semibold text-cyan-400 ring-1 ring-cyan-500/20`}>
                      {result.affectedCount} affected
                    </span>
                  )}
                </div>
              </div>

              {/* Canvas */}
              <div className="relative px-4 py-8 sm:px-8" style={{ minHeight: 460 }}>
                {result ? (
                  <RippleCanvas
                    result={result}
                    sourceName={selectedService.name}
                    running={running}
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center" style={{ minHeight: 400 }}>
                    <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-500/10 ring-1 ring-blue-500/20">
                      <IconPlay />
                    </div>
                    <p className="text-sm text-slate-500">Select a component and run the simulation</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Summary Panel */}
          {result && (
            <div className="xl:col-span-1">
              <SummaryCard result={result} sourceName={selectedService.name} scenario={scenario} />
            </div>
          )}
        </div>

        {/* ── Divider ── */}
        <div className="mt-12 mb-6 flex items-center gap-4">
          <div className="h-px flex-1 bg-gradient-to-r from-transparent via-slate-700/60 to-transparent" />
          <span className="rounded-full border border-slate-700/50 bg-slate-800/60 px-3 py-1 text-[10px] uppercase tracking-widest text-slate-500">
            Affected Services
          </span>
          <div className="h-px flex-1 bg-gradient-to-r from-transparent via-slate-700/60 to-transparent" />
        </div>

        {/* ── Affected Services Table ── */}
        {result && result.impacted.length > 0 ? (
          <AffectedTable impacted={result.impacted} />
        ) : result ? (
          <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] py-12 text-center">
            <p className="text-sm text-slate-500">No services impacted under this scenario.</p>
          </div>
        ) : null}

        {/* ── Severity Distribution Footer ── */}
        {result && (
          <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-4">
            {(["Critical", "High", "Medium", "Low"] as SeverityLevel[]).map(sev => {
              const count = result.impacted.filter(n => n.severity === sev).length;
              const sc2 = severityConfig(sev);
              return (
                <div key={sev} className="group relative overflow-hidden rounded-2xl border border-blue-400/20 bg-gradient-to-br from-[#16213e] to-[#1a2a50] p-5 shadow-2xl shadow-black/40 transition duration-300 hover:-translate-y-1 hover:border-blue-400/40">
                  <div className="pointer-events-none absolute -right-4 -top-4 h-20 w-20 rounded-full bg-blue-500/10 blur-xl transition group-hover:bg-blue-400/20" />
                  <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-blue-400/40 to-transparent" />
                  <div className={`flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/10 ring-1 ring-blue-500/20 ${sc2.text} mb-3`}>
                    <IconImpact />
                  </div>
                  <p className="text-2xl font-bold text-white">{count}</p>
                  <p className={`mt-1 text-xs font-semibold ${sc2.text}`}>{sev}</p>
                  <p className="text-xs text-slate-500 mt-0.5">services</p>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
};

export default ImpactSimulationPage;
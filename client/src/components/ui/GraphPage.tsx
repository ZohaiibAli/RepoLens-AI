/**
 * Code Chronicle — Architecture Graph Page
 * ------------------------------------------------------
 * Interactive dependency visualization fed by the real scanned architecture graph.
 * Color palette aligned 1:1 with Dashboard.tsx
 *
 * @tech  React 18 · TypeScript · Tailwind CSS
 * @note  SVG-based graph.
 */

import React, { useState, useCallback, useRef, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { graphApi, projectsApi, ApiError, type GraphNode as ApiGraphNode, type GraphEdge as ApiGraphEdge, type Project } from "../../lib/api";
import AppNavbar from "../AppNavbar";

// ─── Types ────────────────────────────────────────────────────────────────────

type RiskLevel = "Low" | "Medium" | "High" | "Critical";
type LayerType = "API" | "Service" | "Database" | "Queue" | "Cache" | "UI";
type DepType = "sync" | "async" | "event" | "data";
type HealthStatus = "Healthy" | "Warning" | "Critical";

interface GraphNode {
  id: string;
  name: string;
  layer: LayerType;
  risk: RiskLevel;
  health: HealthStatus;
  healthScore: number;
  dependencies: number;
  x: number; // percentage 0-100
  y: number; // percentage 0-100
  description: string;
}

interface GraphEdge {
  id: string;
  from: string;
  to: string;
  type: DepType;
  bidirectional?: boolean;
}

interface FilterState {
  layers: LayerType[];
  risks: RiskLevel[];
  depTypes: DepType[];
  showReverse: boolean;
}

// ─── Layout ───────────────────────────────────────────────────────────────────
// The backend graph carries no visual position — this assigns each node an x/y
// percentage using a layered top-down layout keyed by its real layer
// classification, grouping nodes that land in the same row so they don't overlap.

const LAYER_Y: Record<LayerType, number> = {
  UI: 10,
  API: 10,
  Service: 40,
  Queue: 62,
  Cache: 62,
  Database: 85,
};

function layoutNodes(nodes: ApiGraphNode[]): GraphNode[] {
  const rows = new Map<number, ApiGraphNode[]>();
  nodes.forEach(n => {
    const y = LAYER_Y[n.layer] ?? 50;
    const row = rows.get(y) || [];
    row.push(n);
    rows.set(y, row);
  });

  const result: GraphNode[] = [];
  rows.forEach((row, y) => {
    row.forEach((n, i) => {
      const x = row.length === 1 ? 50 : 12 + (i / (row.length - 1)) * 76;
      result.push({ ...n, x, y });
    });
  });
  return result;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const ALL_LAYERS:    LayerType[] = ["API", "Service", "Database", "Queue", "Cache", "UI"];
const ALL_RISKS:     RiskLevel[] = ["Low", "Medium", "High", "Critical"];
const ALL_DEP_TYPES: DepType[]   = ["sync", "async", "event", "data"];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function riskColor(risk: RiskLevel) {
  return {
    Low:      { node: "#22d3ee", glow: "rgba(34,211,238,0.35)",  badge: "bg-cyan-500/10 text-cyan-400 ring-cyan-500/20"  },
    Medium:   { node: "#f59e0b", glow: "rgba(245,158,11,0.35)",  badge: "bg-amber-500/10 text-amber-400 ring-amber-500/20" },
    High:     { node: "#f97316", glow: "rgba(249,115,22,0.35)",  badge: "bg-orange-500/10 text-orange-400 ring-orange-500/20" },
    Critical: { node: "#f43f5e", glow: "rgba(244,63,94,0.35)",   badge: "bg-rose-500/10 text-rose-400 ring-rose-500/20"   },
  }[risk];
}

function healthColor(h: HealthStatus) {
  return {
    Healthy:  { bar: "bg-emerald-400", text: "text-emerald-400", badge: "bg-emerald-500/15 text-emerald-400 ring-emerald-500/30" },
    Warning:  { bar: "bg-amber-400",   text: "text-amber-400",   badge: "bg-amber-500/15 text-amber-400 ring-amber-500/30"   },
    Critical: { bar: "bg-rose-500",    text: "text-rose-400",    badge: "bg-rose-500/15 text-rose-400 ring-rose-500/30"      },
  }[h];
}

function layerIcon(layer: LayerType) {
  switch (layer) {
    case "API":      return <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round"/>;
    case "Service":  return <><circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.8" fill="none"/><path d="M12 1v4M12 19v4M4.22 4.22l2.83 2.83M16.95 16.95l2.83 2.83M1 12h4M19 12h4M4.22 19.78l2.83-2.83M16.95 7.05l2.83-2.83" stroke="currentColor" strokeWidth="1.8"/></>;
    case "Database": return <><ellipse cx="12" cy="5" rx="9" ry="3" stroke="currentColor" strokeWidth="1.8" fill="none"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" stroke="currentColor" strokeWidth="1.8" fill="none"/></>;
    case "Queue":    return <><rect x="3" y="8" width="18" height="8" rx="2" stroke="currentColor" strokeWidth="1.8" fill="none"/><path d="M7 8V6a2 2 0 012-2h6a2 2 0 012 2v2M7 16v2a2 2 0 002 2h6a2 2 0 002-2v-2" stroke="currentColor" strokeWidth="1.8"/></>;
    case "Cache":    return <><path d="M22 12h-4l-3 9L9 3l-3 9H2" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round"/></>;
    case "UI":       return <><rect x="2" y="3" width="20" height="14" rx="2" stroke="currentColor" strokeWidth="1.8" fill="none"/><path d="M8 21h8M12 17v4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></>;
  }
}

function edgeStroke(type: DepType) {
  return {
    sync:  { stroke: "#3b82f6", dash: "none",    label: "Sync"  },
    async: { stroke: "#8b5cf6", dash: "6,4",     label: "Async" },
    event: { stroke: "#06b6d4", dash: "2,4",     label: "Event" },
    data:  { stroke: "#6366f1", dash: "8,3,2,3", label: "Data"  },
  }[type];
}

function layerBadgeColor(layer: LayerType) {
  return {
    API:      "bg-blue-500/10 text-blue-400 ring-blue-500/20",
    Service:  "bg-indigo-500/10 text-indigo-400 ring-indigo-500/20",
    Database: "bg-violet-500/10 text-violet-400 ring-violet-500/20",
    Queue:    "bg-cyan-500/10 text-cyan-400 ring-cyan-500/20",
    Cache:    "bg-teal-500/10 text-teal-400 ring-teal-500/20",
    UI:       "bg-sky-500/10 text-sky-400 ring-sky-500/20",
  }[layer];
}

// ─── SVG Icons ────────────────────────────────────────────────────────────────

const IconRefresh = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <path d="M23 4v6h-6M1 20v-6h6"/>
    <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"/>
  </svg>
);

const IconZoomIn = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/>
  </svg>
);

const IconZoomOut = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/>
  </svg>
);

const IconX = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
  </svg>
);

const IconFilter = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>
  </svg>
);

const IconEye = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>
  </svg>
);

const IconImpact = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
  </svg>
);

const IconMenu = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
    <line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>
  </svg>
);

const IconChevronLeft = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <polyline points="15 18 9 12 15 6"/>
  </svg>
);


// ─── Filter Toggle Pill ───────────────────────────────────────────────────────

interface FilterPillProps {
  label: string;
  active: boolean;
  onClick: () => void;
  color?: string;
}

const FilterPill: React.FC<FilterPillProps> = ({ label, active, onClick, color }) => (
  <button
    onClick={onClick}
    className={[
      "px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all duration-200 cursor-pointer",
      active
        ? color ?? "bg-gradient-to-r from-blue-600 to-indigo-600 border-blue-500/40 text-white shadow-md shadow-blue-900/30"
        : "border-white/[0.08] bg-white/[0.04] text-slate-400 hover:bg-white/[0.08] hover:text-white hover:border-white/[0.12]",
    ].join(" ")}
  >
    {label}
  </button>
);

// ─── Control Panel ────────────────────────────────────────────────────────────

interface ControlPanelProps {
  filters: FilterState;
  onFiltersChange: (f: FilterState) => void;
  onReset: () => void;
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  nodeCount: number;
  edgeCount: number;
  isOpen: boolean;
  onClose: () => void;
}

const ControlPanel: React.FC<ControlPanelProps> = ({
  filters, onFiltersChange, onReset, zoom, onZoomIn, onZoomOut,
  nodeCount, edgeCount, isOpen, onClose,
}) => {
  const toggleLayer = (l: LayerType) => {
    const next = filters.layers.includes(l)
      ? filters.layers.filter(x => x !== l)
      : [...filters.layers, l];
    onFiltersChange({ ...filters, layers: next });
  };

  const toggleRisk = (r: RiskLevel) => {
    const next = filters.risks.includes(r)
      ? filters.risks.filter(x => x !== r)
      : [...filters.risks, r];
    onFiltersChange({ ...filters, risks: next });
  };

  const toggleDepType = (d: DepType) => {
    const next = filters.depTypes.includes(d)
      ? filters.depTypes.filter(x => x !== d)
      : [...filters.depTypes, d];
    onFiltersChange({ ...filters, depTypes: next });
  };

  return (
    <>
      {/* Mobile overlay backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={onClose}
        />
      )}

      <aside className={[
        "fixed lg:relative top-0 left-0 z-40 lg:z-auto h-full lg:h-auto",
        "w-72 lg:w-64 xl:w-72 flex-shrink-0",
        "flex flex-col gap-0 overflow-hidden",
        "border-r border-white/[0.06] bg-[#080e1a] lg:bg-transparent",
        "transition-transform duration-300 ease-in-out",
        "pt-16 lg:pt-0",
        isOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
      ].join(" ")}>
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-4">

          {/* Mobile close button */}
          <button
            onClick={onClose}
            className="flex lg:hidden items-center gap-2 text-slate-400 hover:text-white text-xs font-semibold mb-2 transition-colors"
          >
            <IconChevronLeft />
            Close Panel
          </button>

          {/* Panel header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-slate-400">
              <IconFilter />
              Filters
            </div>
            <button
              onClick={onReset}
              className="flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] px-2.5 py-1.5 text-xs font-semibold text-slate-400 transition hover:bg-white/[0.08] hover:text-white"
            >
              <IconRefresh />
              Reset
            </button>
          </div>

          {/* Stats mini row */}
          <div className="grid grid-cols-2 gap-2">
            {[
              { label: "Nodes",  value: nodeCount, color: "text-blue-400"  },
              { label: "Edges",  value: edgeCount, color: "text-cyan-400"  },
            ].map(s => (
              <div key={s.label} className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
                <p className={`text-lg font-bold ${s.color}`}>{s.value}</p>
                <p className="text-[10px] uppercase tracking-wider text-slate-600 mt-0.5">{s.label}</p>
              </div>
            ))}
          </div>

          {/* Layer filter */}
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 space-y-3">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Layer</p>
            <div className="flex flex-wrap gap-1.5">
              {ALL_LAYERS.map(l => (
                <FilterPill
                  key={l}
                  label={l}
                  active={filters.layers.includes(l)}
                  onClick={() => toggleLayer(l)}
                />
              ))}
            </div>
          </div>

          {/* Risk Level filter */}
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 space-y-3">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Risk Level</p>
            <div className="flex flex-wrap gap-1.5">
              {ALL_RISKS.map(r => {
                const c = riskColor(r);
                return (
                  <FilterPill
                    key={r}
                    label={r}
                    active={filters.risks.includes(r)}
                    onClick={() => toggleRisk(r)}
                    color={filters.risks.includes(r)
                      ? `${c.badge} ring-1 border-transparent shadow-md`
                      : undefined
                    }
                  />
                );
              })}
            </div>
          </div>

          {/* Dependency Type filter */}
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 space-y-3">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Dependency Type</p>
            <div className="flex flex-wrap gap-1.5">
              {ALL_DEP_TYPES.map(d => {
                const es = edgeStroke(d);
                return (
                  <button
                    key={d}
                    onClick={() => toggleDepType(d)}
                    className={[
                      "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all duration-200 cursor-pointer",
                      filters.depTypes.includes(d)
                        ? "border-white/[0.15] bg-white/[0.06] text-white"
                        : "border-white/[0.08] bg-white/[0.04] text-slate-400 hover:bg-white/[0.08] hover:text-white",
                    ].join(" ")}
                  >
                    <span className="inline-block w-4 h-px" style={{ backgroundColor: es.stroke, boxShadow: `0 0 4px ${es.stroke}` }} />
                    {es.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Show Reverse Dependencies toggle */}
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-300">Reverse Dependencies</p>
                <p className="text-[10px] text-slate-600 mt-0.5">Show upstream callers</p>
              </div>
              <button
                onClick={() => onFiltersChange({ ...filters, showReverse: !filters.showReverse })}
                className={[
                  "relative w-10 h-5 rounded-full transition-all duration-300 cursor-pointer flex-shrink-0",
                  filters.showReverse
                    ? "bg-gradient-to-r from-blue-600 to-indigo-600 shadow-md shadow-blue-900/40"
                    : "bg-white/[0.08]",
                ].join(" ")}
              >
                <span className={[
                  "absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all duration-300",
                  filters.showReverse ? "left-[calc(100%-1.125rem)]" : "left-0.5",
                ].join(" ")} />
              </button>
            </div>
          </div>

          {/* Zoom controls */}
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 space-y-3">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Zoom</p>
            <div className="flex items-center gap-2">
              <button onClick={onZoomOut} className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.04] text-slate-400 transition hover:bg-white/[0.08] hover:text-white">
                <IconZoomOut />
              </button>
              <div className="flex-1 h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 transition-all duration-300"
                  style={{ width: `${((zoom - 0.5) / 1.5) * 100}%` }}
                />
              </div>
              <button onClick={onZoomIn} className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.04] text-slate-400 transition hover:bg-white/[0.08] hover:text-white">
                <IconZoomIn />
              </button>
              <span className="text-xs font-mono text-slate-500 w-10 text-right">{Math.round(zoom * 100)}%</span>
            </div>
          </div>

          {/* Legend */}
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 space-y-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Edge Legend</p>
            {ALL_DEP_TYPES.map(d => {
              const es = edgeStroke(d);
              return (
                <div key={d} className="flex items-center gap-3">
                  <svg width="32" height="8" className="flex-shrink-0">
                    <line x1="0" y1="4" x2="32" y2="4" stroke={es.stroke} strokeWidth="1.5"
                      strokeDasharray={es.dash === "none" ? undefined : es.dash} />
                  </svg>
                  <span className="text-xs text-slate-400">{es.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      </aside>
    </>
  );
};

// ─── Hover / Click Panel ──────────────────────────────────────────────────────

interface NodePanelProps {
  node: GraphNode | null;
  mode: "hover" | "click";
  onClose: () => void;
  onSimulateImpact: (n: GraphNode) => void;
}

const NodePanel: React.FC<NodePanelProps> = ({ node, mode, onClose, onSimulateImpact }) => {
  const [expanded, setExpanded] = useState(false);

  // Collapse the detail drawer whenever the panel switches to a different node,
  // so a newly selected node never opens pre-expanded from the previous one.
  useEffect(() => {
    setExpanded(false);
  }, [node?.id]);

  if (!node) return null;
  const hc = healthColor(node.health);
  const rc = riskColor(node.risk);

  return (
    <div className={[
      "absolute z-20 w-64 sm:w-72",
      "rounded-2xl border border-blue-400/20",
      "bg-gradient-to-br from-[#16213e] to-[#0f1a32]",
      "shadow-2xl shadow-black/60",
      "overflow-hidden",
      "transition-all duration-200",
      // Position: top-right on desktop, bottom on mobile
      "bottom-4 left-4 right-4 sm:left-auto sm:right-4 sm:bottom-4 sm:top-auto",
      "lg:top-4 lg:right-4 lg:bottom-auto lg:left-auto",
    ].join(" ")}>
      {/* Top shimmer */}
      <div className="h-px bg-gradient-to-r from-transparent via-blue-400/50 to-transparent" />
      {/* Glow */}
      <div className="pointer-events-none absolute -right-6 -top-6 h-28 w-28 rounded-full bg-blue-500/10 blur-2xl" />

      <div className="relative p-4 space-y-3">
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${layerBadgeColor(node.layer)}`}>
                {node.layer}
              </span>
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${rc.badge}`}>
                {node.risk}
              </span>
            </div>
            <h3 className="mt-1.5 text-sm font-bold text-white truncate">{node.name}</h3>
            <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">{node.description}</p>
          </div>
          {mode === "click" && (
            <button onClick={onClose} className="flex-shrink-0 flex h-6 w-6 items-center justify-center rounded-lg text-slate-500 hover:text-white hover:bg-white/[0.06] transition">
              <IconX />
            </button>
          )}
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2">
            <p className="text-[10px] uppercase tracking-wider text-slate-600">Health</p>
            <p className={`text-sm font-bold mt-0.5 ${hc.text}`}>{node.healthScore}%</p>
            <div className="mt-1.5 h-1 w-full rounded-full bg-white/[0.08] overflow-hidden">
              <div className={`h-full rounded-full ${hc.bar}`} style={{ width: `${node.healthScore}%` }} />
            </div>
          </div>
          <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2">
            <p className="text-[10px] uppercase tracking-wider text-slate-600">Deps</p>
            <p className="text-sm font-bold mt-0.5 text-white">{node.dependencies}</p>
            <p className={`text-[10px] mt-1 font-semibold rounded-full inline-block px-1.5 ring-1 ${hc.badge}`}>{node.health}</p>
          </div>
        </div>

        {/* Expanded detail drawer */}
        {mode === "click" && expanded && (
          <div className="space-y-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
            {[
              { k: "Layer", v: node.layer },
              { k: "Risk", v: node.risk },
              { k: "Health status", v: node.health },
              { k: "Health score", v: `${node.healthScore}%` },
              { k: "Graph connections", v: String(node.dependencies) },
              { k: "Node ID", v: node.id },
            ].map(row => (
              <div key={row.k} className="flex items-center justify-between gap-3">
                <span className="text-[10px] uppercase tracking-wider text-slate-600">{row.k}</span>
                <span className="text-[11px] font-semibold text-slate-300">{row.v}</span>
              </div>
            ))}
          </div>
        )}

        {/* Action buttons — only in click mode */}
        {mode === "click" && (
          <div className="flex gap-2 pt-1">
            <button
              onClick={() => setExpanded(e => !e)}
              className="flex-1 flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-500 active:scale-95"
            >
              <IconEye />
              {expanded ? "Hide Details" : "View Details"}
            </button>
            <button
              onClick={() => onSimulateImpact(node)}
              className="flex-1 flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] px-3 py-2 text-xs font-semibold text-slate-400 transition hover:border-cyan-500/40 hover:bg-cyan-950/40 hover:text-cyan-300 active:scale-95"
            >
              <IconImpact />
              Simulate
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

// ─── Graph Canvas ─────────────────────────────────────────────────────────────

interface GraphCanvasProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  zoom: number;
  hoveredNode: string | null;
  selectedNode: string | null;
  onNodeHover: (id: string | null) => void;
  onNodeClick: (id: string) => void;
  showReverse: boolean;
}

const GraphCanvas: React.FC<GraphCanvasProps> = ({
  nodes, edges, zoom, hoveredNode, selectedNode, onNodeHover, onNodeClick, showReverse,
}) => {
  const canvasRef = useRef<HTMLDivElement>(null);
  const [dims, setDims] = useState({ w: 900, h: 600 });

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const ro = new ResizeObserver(entries => {
      const { width, height } = entries[0].contentRect;
      setDims({ w: Math.max(width, 320), h: Math.max(height, 300) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const toXY = useCallback((node: GraphNode) => ({
    x: (node.x / 100) * dims.w,
    y: (node.y / 100) * dims.h,
  }), [dims]);

  const isHighlighted = (nodeId: string) => {
    if (!hoveredNode && !selectedNode) return true;
    const active = selectedNode ?? hoveredNode;
    if (nodeId === active) return true;
    return edges.some(e =>
      (e.from === active && e.to === nodeId) ||
      (e.to === active && e.from === nodeId) ||
      (showReverse && e.from === nodeId && e.to === active)
    );
  };

  const isEdgeHighlighted = (edge: GraphEdge) => {
    if (!hoveredNode && !selectedNode) return true;
    const active = selectedNode ?? hoveredNode;
    return edge.from === active || edge.to === active ||
      (showReverse && (edge.from === active || edge.to === active));
  };

  return (
    <div ref={canvasRef} className="relative w-full h-full overflow-hidden">
      {/* Dot-grid background */}
      <div
        className="absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage: `radial-gradient(circle, #3b82f6 1px, transparent 1px)`,
          backgroundSize: "40px 40px",
        }}
      />
      {/* Radial center glow */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[400px] rounded-full bg-blue-900/10 blur-3xl" />
      </div>

      {/* Scaled graph */}
      <div
        className="absolute inset-0 origin-center transition-transform duration-300"
        style={{ transform: `scale(${zoom})` }}
      >
        {/* SVG layer for edges */}
        <svg
          className="absolute inset-0 w-full h-full pointer-events-none"
          viewBox={`0 0 ${dims.w} ${dims.h}`}
          preserveAspectRatio="none"
        >
          <defs>
            {ALL_DEP_TYPES.map(type => {
              const es = edgeStroke(type);
              return (
                <marker
                  key={`arrow-${type}`}
                  id={`arrow-${type}`}
                  viewBox="0 0 10 10"
                  refX="9" refY="5"
                  markerWidth="6" markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 0 L 10 5 L 0 10 z" fill={es.stroke} opacity="0.8" />
                </marker>
              );
            })}
            {/* Animated dash filter */}
            <filter id="glow">
              <feGaussianBlur stdDeviation="2" result="coloredBlur"/>
              <feMerge><feMergeNode in="coloredBlur"/><feMergeNode in="SourceGraphic"/></feMerge>
            </filter>
          </defs>

          {edges.map(edge => {
            const fromNode = nodes.find(n => n.id === edge.from);
            const toNode   = nodes.find(n => n.id === edge.to);
            if (!fromNode || !toNode) return null;
            const from = toXY(fromNode);
            const to   = toXY(toNode);
            const es   = edgeStroke(edge.type);
            const highlighted = isEdgeHighlighted(edge);
            // Bezier control point
            const mx = (from.x + to.x) / 2;
            const my = (from.y + to.y) / 2 - Math.abs(to.x - from.x) * 0.15;
            const d  = `M ${from.x} ${from.y} Q ${mx} ${my} ${to.x} ${to.y}`;

            return (
              <g key={edge.id}>
                <path
                  d={d}
                  stroke={es.stroke}
                  strokeWidth={highlighted ? 1.8 : 0.8}
                  strokeDasharray={es.dash === "none" ? undefined : es.dash}
                  fill="none"
                  opacity={highlighted ? 0.85 : 0.15}
                  markerEnd={`url(#arrow-${edge.type})`}
                  filter={highlighted ? "url(#glow)" : undefined}
                  style={{ transition: "opacity 0.3s, stroke-width 0.3s" }}
                />
                {edge.bidirectional && (
                  <path
                    d={`M ${to.x} ${to.y} Q ${mx} ${my} ${from.x} ${from.y}`}
                    stroke={es.stroke}
                    strokeWidth={highlighted ? 1.4 : 0.6}
                    strokeDasharray="4,3"
                    fill="none"
                    opacity={highlighted ? 0.6 : 0.1}
                    markerEnd={`url(#arrow-${edge.type})`}
                    style={{ transition: "opacity 0.3s" }}
                  />
                )}
              </g>
            );
          })}
        </svg>

        {/* Node layer */}
        {nodes.map(node => {
          const pos = toXY(node);
          const rc  = riskColor(node.risk);
          const hc  = healthColor(node.health);
          const highlighted = isHighlighted(node.id);
          const isActive = node.id === (selectedNode ?? hoveredNode);

          return (
            <div
              key={node.id}
              className="absolute group cursor-pointer"
              style={{
                left: pos.x,
                top:  pos.y,
                transform: "translate(-50%, -50%)",
                transition: "opacity 0.3s, transform 0.2s",
                opacity: highlighted ? 1 : 0.2,
                zIndex: isActive ? 10 : 1,
              }}
              onMouseEnter={() => onNodeHover(node.id)}
              onMouseLeave={() => onNodeHover(null)}
              onClick={(e) => { e.stopPropagation(); onNodeClick(node.id); }}
            >
              {/* Outer pulse ring */}
              {isActive && (
                <span
                  className="absolute inset-0 rounded-full animate-ping"
                  style={{
                    background: "transparent",
                    border: `2px solid ${rc.node}`,
                    opacity: 0.5,
                    transform: "scale(1.8)",
                  }}
                />
              )}
              {/* Ambient glow */}
              <div
                className="absolute inset-0 rounded-full blur-lg transition-all duration-300"
                style={{
                  background: rc.glow,
                  transform: isActive ? "scale(2.2)" : "scale(1.4)",
                  opacity: isActive ? 1 : 0.5,
                }}
              />
              {/* Node body */}
              <div
                className="relative flex flex-col items-center justify-center rounded-full border-2 transition-all duration-200"
                style={{
                  width:  isActive ? 56 : 48,
                  height: isActive ? 56 : 48,
                  borderColor: rc.node,
                  background: `radial-gradient(circle at 35% 35%, #1e2d4a, #0a111f)`,
                  boxShadow: isActive
                    ? `0 0 20px ${rc.glow}, 0 0 40px ${rc.glow}`
                    : `0 0 8px ${rc.glow}`,
                }}
              >
                <svg viewBox="0 0 24 24" className="w-5 h-5" style={{ color: rc.node }}>
                  {layerIcon(node.layer)}
                </svg>
              </div>
              {/* Label */}
              <div
                className="absolute top-full mt-1.5 text-center pointer-events-none"
                style={{ left: "50%", transform: "translateX(-50%)", whiteSpace: "nowrap" }}
              >
                <span className={[
                  "text-[10px] font-semibold px-2 py-0.5 rounded-full",
                  "border transition-all duration-200",
                  isActive
                    ? "border-white/[0.15] bg-[#16213e]/90 text-white text-xs"
                    : "border-white/[0.06] bg-[#080e1a]/80 text-slate-400",
                ].join(" ")}>
                  {node.name}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Zoom level badge */}
      <div className="absolute bottom-4 right-4 rounded-lg border border-white/[0.06] bg-[#080e1a]/80 px-2.5 py-1.5 text-xs font-mono text-slate-500 backdrop-blur-sm">
        {Math.round(zoom * 100)}%
      </div>
    </div>
  );
};

// ─── Main Page ────────────────────────────────────────────────────────────────

const ArchitectureGraphPage: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const [project, setProject] = useState<Project | null>(null);
  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const [edges, setEdges] = useState<GraphEdge[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [filters, setFilters] = useState<FilterState>({
    layers:    [...ALL_LAYERS],
    risks:     [...ALL_RISKS],
    depTypes:  [...ALL_DEP_TYPES],
    showReverse: false,
  });
  const [zoom, setZoom]               = useState(1);
  const [hoveredNode, setHoveredNode] = useState<string | null>(null);
  const [selectedNode, setSelectedNode] = useState<string | null>(null);
  const [panelMode, setPanelMode]     = useState<"hover" | "click">("hover");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (!projectId) return;
    (async () => {
      try {
        const [graph, proj] = await Promise.all([
          graphApi.get(projectId),
          projectsApi.get(projectId),
        ]);
        setNodes(layoutNodes(graph.nodes));
        setEdges(graph.edges);
        setProject(proj);
        setError(null);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Failed to load architecture graph");
      } finally {
        setLoading(false);
      }
    })();
  }, [projectId]);

  const activeNodeId = panelMode === "click" ? selectedNode : hoveredNode;
  const activeNode   = nodes.find(n => n.id === activeNodeId) ?? null;

  // Filtered data
  const visibleNodes = nodes.filter(n =>
    filters.layers.includes(n.layer) && filters.risks.includes(n.risk)
  );
  const visibleNodeIds = new Set(visibleNodes.map(n => n.id));
  const visibleEdges = edges.filter(e =>
    visibleNodeIds.has(e.from) &&
    visibleNodeIds.has(e.to) &&
    filters.depTypes.includes(e.type)
  );

  const handleNodeHover = useCallback((id: string | null) => {
    if (panelMode !== "click") {
      setHoveredNode(id);
      setPanelMode("hover");
    } else {
      setHoveredNode(id);
    }
  }, [panelMode]);

  const handleNodeClick = useCallback((id: string) => {
    setSelectedNode(prev => prev === id ? null : id);
    setPanelMode("click");
  }, []);

  const handleClosePanel = useCallback(() => {
    setSelectedNode(null);
    setHoveredNode(null);
    setPanelMode("hover");
  }, []);

  const handleReset = useCallback(() => {
    setFilters({ layers: [...ALL_LAYERS], risks: [...ALL_RISKS], depTypes: [...ALL_DEP_TYPES], showReverse: false });
    setZoom(1);
    setSelectedNode(null);
    setHoveredNode(null);
  }, []);

  const handleZoomIn  = () => setZoom(z => Math.min(z + 0.15, 2));
  const handleZoomOut = () => setZoom(z => Math.max(z - 0.15, 0.5));

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#060d1a]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="min-h-screen h-screen flex flex-col bg-[#060d1a] text-white overflow-hidden">
      {/* Background glows */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 h-[600px] w-[900px] -translate-x-1/2 rounded-full bg-blue-900/20 blur-3xl" />
        <div className="absolute top-0 right-0 h-96 w-96 bg-indigo-900/10 blur-3xl" />
        <div className="absolute bottom-0 left-1/4 h-80 w-80 bg-blue-900/10 blur-3xl" />
      </div>

      <AppNavbar
        section="Architecture Graph"
        leadingAction={
          <button
            onClick={() => setSidebarOpen(o => !o)}
            className="flex lg:hidden h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/[0.06] hover:text-white"
          >
            <IconMenu />
          </button>
        }
        badge={
          <span className="rounded-full bg-blue-500/10 px-3 py-1 text-xs font-semibold text-blue-400 ring-1 ring-blue-500/20">
            {nodes.length} nodes · {edges.length} edges
          </span>
        }
      />

      {/* Page header bar */}
      <div className="relative border-b border-white/[0.06] bg-[#080e1a]/60 px-4 sm:px-6 py-3 flex items-center justify-between gap-4 backdrop-blur-sm flex-shrink-0">
        <div className="flex items-center gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-blue-500">{project?.name || "Project"}</p>
            <h1 className="text-base sm:text-lg font-bold tracking-tight text-white leading-tight">Architecture Graph</h1>
          </div>
          <div className="hidden md:flex items-center gap-2">
            <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-400 ring-1 ring-emerald-500/20">
              Live
            </span>
            {project?.updatedAt && (
              <span className="text-xs text-slate-500">
                Last scan: {new Date(project.updatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {/* Mobile filter toggle */}
          <button
            onClick={() => setSidebarOpen(o => !o)}
            className="flex lg:hidden items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-slate-400 transition hover:bg-white/[0.08] hover:text-white"
          >
            <IconFilter />
            Filters
          </button>
          <button
            onClick={handleReset}
            className="hidden sm:flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-slate-400 transition hover:bg-white/[0.08] hover:text-white active:scale-95"
          >
            <IconRefresh />
            Reset View
          </button>
        </div>
      </div>

      {error && (
        <div className="relative mx-4 mt-3 sm:mx-6 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300 flex-shrink-0">
          {error}
        </div>
      )}

      {/* Main layout */}
      <div className="relative flex flex-1 overflow-hidden">

        {/* Left control panel */}
        <ControlPanel
          filters={filters}
          onFiltersChange={setFilters}
          onReset={handleReset}
          zoom={zoom}
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
          nodeCount={visibleNodes.length}
          edgeCount={visibleEdges.length}
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />

        {/* Graph canvas area */}
        <main className="relative flex-1 overflow-hidden">
          {/* Canvas */}
          <div
            className="absolute inset-0"
            onClick={() => {
              if (panelMode === "click") handleClosePanel();
            }}
          >
            <GraphCanvas
              nodes={visibleNodes}
              edges={visibleEdges}
              zoom={zoom}
              hoveredNode={hoveredNode}
              selectedNode={selectedNode}
              onNodeHover={handleNodeHover}
              onNodeClick={(id) => {
                handleNodeClick(id);
              }}
              showReverse={filters.showReverse}
            />
          </div>

          {/* Hover / Click panel */}
          {activeNode && (
            <div className="absolute inset-0 pointer-events-none">
              <div className="pointer-events-auto absolute bottom-4 left-4 right-4 sm:left-auto sm:right-4 sm:bottom-4 lg:top-4 lg:right-4 lg:bottom-auto w-auto sm:w-72">
                <NodePanel
                  node={activeNode}
                  mode={panelMode}
                  onClose={handleClosePanel}
                  // Hand the chosen node to the simulation page rather than dropping
                  // the user on it with an arbitrary default component selected.
                  onSimulateImpact={n =>
                    navigate(`/impact-simulation/${projectId}?source=${encodeURIComponent(n.id)}`)
                  }
                />
              </div>
            </div>
          )}

          {/* Empty state */}
          {visibleNodes.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="text-center px-8">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-500/10 ring-1 ring-blue-500/20">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-8 h-8 text-blue-400/60">
                    <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
                  </svg>
                </div>
                <p className="text-sm font-semibold text-slate-400">No nodes match your filters</p>
                <button onClick={handleReset} className="mt-3 text-xs text-blue-400 hover:text-blue-300 transition-colors">
                  Reset filters →
                </button>
              </div>
            </div>
          )}

          {/* Click-to-select hint */}
          {!activeNode && visibleNodes.length > 0 && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 pointer-events-none">
              <div className="rounded-full border border-white/[0.06] bg-[#080e1a]/80 px-4 py-2 text-xs text-slate-500 backdrop-blur-sm whitespace-nowrap">
                Hover to preview · Click node to inspect
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

export default ArchitectureGraphPage;
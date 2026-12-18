/**
 * RepoLens AI — Scan Progress Page
 * -------------------------------------------------
 * Cinematic "system awakening" repository scan visualization.
 *
 * @tech  React 18 · TypeScript · Tailwind CSS
 */

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { projectsApi, scansApi, ApiError, type Project, type ScanState } from "../../lib/api";
import AppNavbar from "../AppNavbar";

// ─── Types ────────────────────────────────────────────────────────────────────

type ScanStepStatus = "pending" | "active" | "done";

interface ScanStep {
  id: number;
  label: string;
  detail: string;
}

interface LogLine {
  id: number;
  text: string;
  timestamp: string;
  kind: "info" | "success" | "data";
}

// ─── Constants ────────────────────────────────────────────────────────────────
// Steps mirror the real stages the backend's scan pipeline reports via
// currentStepIndex (see STEP in server/api/services/scanRunner.js).

const SCAN_STEPS: ScanStep[] = [
  { id: 0, label: "Connecting to repository",   detail: "Fetching repository metadata" },
  { id: 1, label: "Reading the file tree",       detail: "Walking files and folders" },
  { id: 2, label: "Detecting dependencies",      detail: "Reading manifests & compose files" },
  { id: 3, label: "Mapping architecture",        detail: "Classifying components & computing risk" },
  { id: 4, label: "Downloading source",          detail: "Fetching code to analyze in memory" },
  { id: 5, label: "Static security checks",      detail: "Secrets, injection, unsafe patterns & vulnerable packages" },
  { id: 6, label: "AI code review",              detail: "Reviewing source for bugs, security & performance issues" },
  { id: 7, label: "Architecture evaluation",     detail: "Judging structure, dependencies & scalability" },
  { id: 8, label: "Building your roadmap",       detail: "Prioritizing every fix into phases" },
  { id: 9, label: "Saving results",              detail: "Storing the report & commit history" },
];

// Progress values at which each stage finishes (see STAGE_PROGRESS in scanRunner.js).
const CHECKPOINTS = [
  { label: "Architecture mapped",    at: 30 },
  { label: "Source downloaded",      at: 36 },
  { label: "Static checks done",     at: 44 },
  { label: "AI code review done",    at: 78 },
  { label: "Architecture evaluated", at: 86 },
  { label: "Roadmap built",          at: 92 },
];

// ─── SVG Icons ────────────────────────────────────────────────────────────────

const IconCheck = ({ className = "w-3.5 h-3.5" }: { className?: string }) => (
  <svg viewBox="0 0 16 16" fill="none" className={className}>
    <path d="M3 8l3.5 3.5L13 5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const IconGitHub = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="w-3.5 h-3.5">
    <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
  </svg>
);

const IconBranch = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5">
    <line x1="6" y1="3" x2="6" y2="15" />
    <circle cx="18" cy="6" r="3" />
    <circle cx="6" cy="18" r="3" />
    <path d="M18 9a9 9 0 01-9 9" />
  </svg>
);

const IconArrow = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <path d="M5 12h14M12 5l7 7-7 7" />
  </svg>
);

const IconSparkle = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
    <path d="M12 3v1M12 20v1M4.22 4.22l.7.7M19.07 19.07l.7.7M3 12h1M20 12h1M4.22 19.78l.7-.7M19.07 4.93l.7-.7" />
    <circle cx="12" cy="12" r="4" />
  </svg>
);

const IconTerminal = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <polyline points="4 17 10 11 4 5" />
    <line x1="12" y1="19" x2="20" y2="19" />
  </svg>
);


// ─── Pulsing Dot ─────────────────────────────────────────────────────────────

const PulsingDot: React.FC = () => (
  <span className="relative flex h-2 w-2">
    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-60" />
    <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-400" />
  </span>
);

// ─── Step Node ───────────────────────────────────────────────────────────────

interface StepNodeProps {
  step: ScanStep;
  status: ScanStepStatus;
  isLast: boolean;
}

const StepNode: React.FC<StepNodeProps> = ({ step, status, isLast }) => {
  const isDone = status === "done";
  const isActive = status === "active";

  return (
    <div className="flex gap-4">
      {/* Spine */}
      <div className="flex flex-col items-center">
        {/* Circle */}
        <div className={[
          "relative flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full transition-all duration-500",
          isDone
            ? "bg-blue-500/20 ring-1 ring-blue-500/40 text-blue-400"
            : isActive
              ? "bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-lg shadow-blue-900/60 ring-2 ring-blue-400/30"
              : "bg-white/[0.04] ring-1 ring-white/[0.08] text-slate-600",
        ].join(" ")}>
          {/* Active glow pulse */}
          {isActive && (
            <span className="pointer-events-none absolute inset-0 rounded-full animate-ping bg-blue-500/30" />
          )}
          {isDone
            ? <IconCheck />
            : isActive
              ? <span className="text-[10px] font-bold">{step.id + 1}</span>
              : <span className="text-[10px] font-semibold">{step.id + 1}</span>
          }
        </div>
        {/* Connector line */}
        {!isLast && (
          <div className={[
            "mt-1 w-px flex-1 min-h-[12px] transition-all duration-700",
            isDone ? "bg-blue-500/30" : "bg-white/[0.06]",
          ].join(" ")} />
        )}
      </div>

      {/* Text */}
      <div className={`pb-3 pt-0 transition-all duration-500 ${isLast ? "pb-0" : ""}`}>
        <div className="flex items-center gap-2.5 mb-0.5">
          <span className={[
            "text-sm font-semibold transition-colors duration-300",
            isDone ? "text-slate-300" : isActive ? "text-white" : "text-slate-600",
          ].join(" ")}>
            {step.label}
          </span>
          {isActive && (
            <span className="flex items-center gap-1 rounded-full bg-blue-500/10 px-2 py-0.5 text-[10px] font-semibold text-blue-400 ring-1 ring-blue-500/20">
              <PulsingDot />
              Active
            </span>
          )}
          {isDone && (
            <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-400 ring-1 ring-emerald-500/20">
              Done
            </span>
          )}
        </div>
        <p className={[
          "text-xs transition-colors duration-300",
          isActive ? "text-slate-400" : "text-slate-600",
        ].join(" ")}>
          {step.detail}
        </p>
      </div>
    </div>
  );
};

// ─── Log Kind Styles ──────────────────────────────────────────────────────────

const logKindStyle: Record<LogLine["kind"], string> = {
  info:    "text-slate-400",
  success: "text-emerald-400",
  data:    "text-cyan-400",
};

const logKindPrefix: Record<LogLine["kind"], string> = {
  info:    "●",
  success: "✓",
  data:    "›",
};

// ─── Radial Progress ─────────────────────────────────────────────────────────

interface RadialProgressProps {
  pct: number;
  done: boolean;
}

const RadialProgress: React.FC<RadialProgressProps> = ({ pct, done }) => {
  const r = 54;
  const circ = 2 * Math.PI * r;
  const offset = circ - (pct / 100) * circ;

  return (
    <div className="relative flex items-center justify-center">
      {/* Outer glow ring */}
      <div
        className={[
          "absolute rounded-full transition-all duration-700",
          done
            ? "inset-[-8px] bg-emerald-500/10 blur-xl"
            : "inset-[-12px] bg-blue-500/10 blur-2xl",
        ].join(" ")}
      />
      <svg width="140" height="140" viewBox="0 0 140 140" className="rotate-[-90deg]">
        {/* Track */}
        <circle
          cx="70" cy="70" r={r}
          fill="none"
          stroke="rgba(255,255,255,0.04)"
          strokeWidth="6"
        />
        {/* Progress arc */}
        <circle
          cx="70" cy="70" r={r}
          fill="none"
          stroke={done ? "url(#emeraldGrad)" : "url(#blueGrad)"}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 0.4s ease" }}
        />
        <defs>
          <linearGradient id="blueGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#3b82f6" />
            <stop offset="100%" stopColor="#6366f1" />
          </linearGradient>
          <linearGradient id="emeraldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#10b981" />
            <stop offset="100%" stopColor="#06b6d4" />
          </linearGradient>
        </defs>
      </svg>
      {/* Center label */}
      <div className="absolute flex flex-col items-center justify-center">
        <span className={[
          "text-3xl font-bold tabular-nums tracking-tight transition-colors duration-500",
          done ? "text-emerald-300" : "text-white",
        ].join(" ")}>
          {pct}<span className="text-lg font-semibold opacity-70">%</span>
        </span>
      </div>
    </div>
  );
};

// ─── Page ─────────────────────────────────────────────────────────────────────

const ScanProgressPage: React.FC = () => {
  const navigate = useNavigate();
  const { projectId } = useParams<{ projectId: string }>();

  const [project, setProject] = useState<Project | null>(null);
  const [scan, setScan] = useState<ScanState | null>(null);
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);

  const logRef = useRef<HTMLDivElement>(null);
  const logIdRef = useRef(0);
  const lastMessage = useRef("");
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const addLog = useCallback((text: string, kind: LogLine["kind"]) => {
    const now = new Date();
    const ts = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}`;
    setLogs(prev => [...prev, { id: logIdRef.current++, text, kind, timestamp: ts }]);
    setTimeout(() => {
      if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
    }, 16);
  }, []);

  // The server reports what it is doing right now; log each change once.
  const emitMessage = useCallback((message: string | undefined, status: ScanState["status"]) => {
    if (message && message !== lastMessage.current) {
      lastMessage.current = message;
      addLog(message, status === "completed" ? "success" : "data");
    }
  }, [addLog]);

  // Polls the real backend scan status instead of animating a fake timeline.
  const pollScan = useCallback((scanId: string) => {
    if (pollRef.current) clearInterval(pollRef.current);

    const poll = async () => {
      try {
        const s = await scansApi.get(scanId);
        setScan(s);
        emitMessage(s.message, s.status);

        if (s.status === "completed" || s.status === "failed") {
          if (pollRef.current) clearInterval(pollRef.current);

          if (s.status === "completed" && projectId) {
            const updated = await projectsApi.get(projectId).catch(() => null);
            if (updated) setProject(updated);
          }
        }
      } catch (err) {
        if (pollRef.current) clearInterval(pollRef.current);
        setLoadError(err instanceof ApiError ? err.message : "Lost connection to the scan.");
      }
    };

    poll();
    pollRef.current = setInterval(poll, 1200);
  }, [emitMessage, projectId]);

  // On mount (and on refresh/direct link), resolve the project's latest scan
  // instead of relying on router state — makes refresh mid-scan resume correctly.
  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;

    (async () => {
      try {
        const proj = await projectsApi.get(projectId);
        if (cancelled) return;
        setProject(proj);

        if (proj.latestScan) {
          addLog("Reconnecting to scan…", "info");
          pollScan(proj.latestScan);
        } else {
          setLoadError("No scan has been started for this project yet.");
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof ApiError ? err.message : "Failed to load this project.");
        }
      }
    })();

    return () => {
      cancelled = true;
      if (pollRef.current) clearInterval(pollRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  const handleRetry = async () => {
    if (!projectId) return;
    setRetrying(true);
    setLoadError(null);
    setLogs([]);
    lastMessage.current = "";
    try {
      const res = await scansApi.start(projectId);
      pollScan(res.scanId);
    } catch (err) {
      setLoadError(err instanceof ApiError ? err.message : "Failed to restart the scan.");
    } finally {
      setRetrying(false);
    }
  };

  const pct = scan?.progress ?? 0;
  const activeStep = scan?.currentStepIndex ?? 0;
  const done = scan?.status === "completed";
  const failed = scan?.status === "failed";

  const stepStatuses: ScanStepStatus[] = SCAN_STEPS.map((_, i) => {
    if (done || i < activeStep) return "done";
    if (i === activeStep) return "active";
    return "pending";
  });

  return (
    <div className="min-h-screen bg-[#060d1a] text-white">

      {/* Background decoration */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 h-[600px] w-[900px] -translate-x-1/2 rounded-full bg-blue-900/20 blur-3xl" />
        <div className="absolute top-0 right-0 h-96 w-96 bg-indigo-900/10 blur-3xl" />
        <div className="absolute bottom-0 left-1/4 h-80 w-80 bg-blue-900/10 blur-3xl" />
        {/* Extra ambient for scan feel */}
        {done && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="h-[500px] w-[500px] rounded-full bg-emerald-900/10 blur-3xl animate-pulse" />
          </div>
        )}
      </div>

      <AppNavbar section="Scanning" projectName={project?.name} />

      <main className="relative mx-auto max-w-screen-2xl px-4 pb-6 pt-5 sm:px-6 lg:px-8">

        {loadError && (
          <div className="mb-6 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
            {loadError}
          </div>
        )}

        {/* ── Page Header ── */}
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-widest text-blue-500">
            {done ? "Scan Complete" : failed ? "Scan Failed" : "Analysis In Progress"}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            {done ? "Analysis Complete" : failed ? "Scan Could Not Complete" : "Analyzing Your Repository"}
          </h1>
          </div>
          {project && (
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.04] px-3 py-1 text-xs text-slate-400">
                <IconGitHub />
                {project.repoUrl.replace(/^https?:\/\//, "")}
              </span>
              <span className="flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.04] px-3 py-1 text-xs text-slate-400">
                <IconBranch />
                {project.branch}
              </span>
            </div>
          )}
        </div>

        {/* ── Failure Banner ── */}
        {failed && (
          <div className="mb-6 relative overflow-hidden rounded-2xl border border-rose-500/30 bg-gradient-to-br from-[#2a0f14] to-[#1a0a0d] shadow-2xl shadow-black/40">
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-rose-400/60 to-transparent" />
            <div className="relative flex flex-col items-center gap-4 px-8 py-8 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/15 ring-1 ring-rose-500/30 text-rose-400">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="w-6 h-6">
                  <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                  <line x1="12" y1="9" x2="12" y2="13" />
                  <line x1="12" y1="17" x2="12.01" y2="17" />
                </svg>
              </div>
              <div>
                <h2 className="text-lg font-bold text-white mb-1">The scan failed</h2>
                <p className="text-sm text-rose-200/80 max-w-md">
                  {scan?.error || "An unexpected error occurred while scanning this repository."}
                </p>
              </div>
              <button
                onClick={handleRetry}
                disabled={retrying}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-rose-600 to-orange-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-rose-900/40 transition hover:from-rose-500 hover:to-orange-500 disabled:opacity-50"
              >
                {retrying ? "Retrying…" : "Retry Scan"}
              </button>
            </div>
          </div>
        )}

        {/* ── Main Grid ── */}
        <div className="grid items-stretch gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">

          {/* Left column: Steps + Log */}
          <div className="flex min-w-0 flex-col gap-4">

            {/* ── Steps Card ── */}
            <div className="relative overflow-hidden rounded-2xl border border-blue-400/20 bg-gradient-to-br from-[#16213e] to-[#0f1a32] shadow-2xl shadow-black/40">
              <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-blue-400/50 to-transparent" />
              <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-blue-500/10 blur-2xl" />

              {/* Card header */}
              <div className="border-b border-white/[0.06] bg-white/[0.02] px-6 py-3 flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-widest text-slate-400">
                  Scan Pipeline
                </span>
                {failed
                  ? <span className="flex items-center gap-1.5 rounded-full bg-rose-500/10 px-2.5 py-1 text-[10px] font-semibold text-rose-400 ring-1 ring-rose-500/20">
                      <span className="inline-flex h-1.5 w-1.5 rounded-full bg-rose-400" />
                      Failed
                    </span>
                  : done
                  ? <span className="flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-400 ring-1 ring-emerald-500/20">
                      <span className="inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      Complete
                    </span>
                  : <span className="flex items-center gap-1.5 rounded-full bg-blue-500/10 px-2.5 py-1 text-[10px] font-semibold text-blue-400 ring-1 ring-blue-500/20">
                      <PulsingDot />
                      Running
                    </span>
                }
              </div>

              <div className="relative grid gap-x-8 p-5 md:grid-cols-2">
                {[SCAN_STEPS.slice(0, 5), SCAN_STEPS.slice(5)].map((group, g) => (
                  <div key={g}>
                    {group.map((step, j) => (
                      <StepNode
                        key={step.id}
                        step={step}
                        status={stepStatuses[step.id]}
                        isLast={j === group.length - 1}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </div>

            {/* ── Log Panel ── */}
            <div className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-br from-[#0d1525] to-[#0a1020] shadow-2xl shadow-black/40">
              <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-slate-500/30 to-transparent" />

              {/* Log header */}
              <div className="border-b border-white/[0.06] bg-white/[0.02] px-5 py-3 flex items-center gap-2.5">
                <div className="text-slate-500">
                  <IconTerminal />
                </div>
                <span className="text-xs font-semibold uppercase tracking-widest text-slate-400">
                  Live Output
                </span>
                <div className="ml-auto flex gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-white/[0.06]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-white/[0.06]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-white/[0.06]" />
                </div>
              </div>

              <div
                ref={logRef}
                className="relative h-40 overflow-y-auto px-5 py-3 space-y-1.5 scrollbar-none"
                style={{ scrollbarWidth: "none" }}
              >
                {logs.map((line, idx) => (
                  <div
                    key={line.id}
                    className={[
                      "flex items-start gap-2.5 text-xs font-mono",
                      "transition-all duration-300",
                      idx === logs.length - 1 ? "opacity-100" : "opacity-70",
                    ].join(" ")}
                  >
                    <span className="text-slate-600 flex-shrink-0 tabular-nums">{line.timestamp}</span>
                    <span className={`flex-shrink-0 font-bold ${logKindStyle[line.kind]}`}>
                      {logKindPrefix[line.kind]}
                    </span>
                    <span className={logKindStyle[line.kind]}>{line.text}</span>
                  </div>
                ))}
                {!done && (
                  <div className="flex items-center gap-1.5 text-xs font-mono text-slate-600">
                    <span className="animate-pulse">_</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right column: Radial + bar + completion */}
          <div className="flex flex-col gap-4">

            {/* ── Radial Progress Card ── */}
            <div className="relative overflow-hidden rounded-2xl border border-blue-400/20 bg-gradient-to-br from-[#16213e] to-[#0f1a32] shadow-2xl shadow-black/40">
              <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-blue-400/50 to-transparent" />
              <div className="pointer-events-none absolute -left-6 -bottom-6 h-24 w-24 rounded-full bg-blue-500/10 blur-xl" />

              <div className="border-b border-white/[0.06] bg-white/[0.02] px-5 py-3">
                <span className="text-xs font-semibold uppercase tracking-widest text-slate-400">
                  Progress
                </span>
              </div>

              <div className="relative flex flex-col items-center gap-4 px-6 py-5">
                <RadialProgress pct={pct} done={done} />

                {/* Linear bar */}
                <div className="w-full">
                  <div className="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                    <div
                      className={[
                        "h-full rounded-full transition-all duration-300",
                        done
                          ? "bg-gradient-to-r from-emerald-500 to-cyan-500"
                          : "bg-gradient-to-r from-blue-500 to-indigo-500",
                      ].join(" ")}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                {/* Step count */}
                <div className="text-center">
                  <p className="text-xs text-slate-500">
                    Step{" "}
                    <span className="text-slate-300 font-semibold">
                      {done ? SCAN_STEPS.length : activeStep + 1}
                    </span>
                    {" "}of{" "}
                    <span className="text-slate-300 font-semibold">{SCAN_STEPS.length}</span>
                  </p>
                  <p className="text-[10px] text-slate-600 mt-0.5">
                    {done
                      ? "All steps complete"
                      : SCAN_STEPS[activeStep]?.label}
                  </p>
                </div>
              </div>
            </div>

            {/* ── Stats Chip — real checkpoint progress, not fabricated counts ── */}
            {pct >= 5 && (
              <div className={[
                "relative overflow-hidden rounded-2xl border border-cyan-500/20 bg-gradient-to-br from-[#0d1a2a] to-[#0a1525] shadow-xl shadow-black/30",
                "transition-all duration-500 opacity-100",
              ].join(" ")}>
                <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/40 to-transparent" />
                <div className="pointer-events-none absolute -right-4 -top-4 h-16 w-16 rounded-full bg-cyan-500/10 blur-xl" />

                <div className="border-b border-white/[0.06] bg-white/[0.02] px-5 py-3">
                  <span className="text-xs font-semibold uppercase tracking-widest text-slate-400">
                    Checkpoints
                  </span>
                </div>

                <div className="relative px-5 py-4 flex flex-col gap-3">
                  {CHECKPOINTS.map(stat => {
                    const reached = pct >= stat.at;
                    return (
                      <div key={stat.label} className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-500">{stat.label}</span>
                        <span className={`text-xs font-bold ${reached ? "text-cyan-300" : "text-slate-700"}`}>
                          {reached ? <IconCheck /> : "—"}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ── Completion Banner ── */}
        {done && (
          <div className="mt-4 relative overflow-hidden rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-[#0d2218] to-[#0a1a14] shadow-2xl shadow-black/40">
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/60 to-transparent" />
            <div className="pointer-events-none absolute -left-8 -top-8 h-40 w-40 rounded-full bg-emerald-500/10 blur-2xl" />
            <div className="pointer-events-none absolute -right-8 -bottom-8 h-40 w-40 rounded-full bg-cyan-500/10 blur-2xl" />

            <div className="relative flex flex-col items-center gap-4 px-6 py-5 text-center lg:flex-row lg:justify-between lg:gap-6 lg:text-left">
              {/* Icon */}
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500/20 to-cyan-500/20 ring-1 ring-emerald-500/30 text-emerald-400">
                <IconSparkle />
              </div>

              <div>
                <h2 className="text-xl font-bold text-white mb-1">Your Report Is Ready</h2>
                <p className="text-sm text-slate-400">
                  <span className="font-semibold text-slate-300">{project?.name}</span> has been fully analyzed.
                  {" "}Findings, improved code, architecture review and your roadmap are ready.
                </p>
              </div>

              {/* Stats row */}
              {project?.quality && (
                <div className="flex items-center gap-6 py-4 px-6 rounded-xl border border-white/[0.06] bg-white/[0.03] justify-center flex-wrap">
                  {[
                    { val: String(project.quality.scores.overall), label: "Quality score" },
                    { val: String(project.quality.counts.total), label: "Findings" },
                    { val: String(project.quality.counts.bySeverity.critical), label: "Critical" },
                    { val: String(project.quality.scores.security), label: "Security" },
                  ].map(s => (
                    <div key={s.label} className="flex flex-col items-center gap-0.5">
                      <span className="text-xl font-bold text-emerald-300 tabular-nums">{s.val}</span>
                      <span className="text-[10px] uppercase tracking-wider text-slate-500">{s.label}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* CTA */}
              <button
                onClick={() => navigate(`/analysis/${projectId}`)}
                className="group inline-flex items-center justify-center gap-2.5 w-full max-w-xs shrink-0 rounded-xl px-5 py-3.5 text-sm font-semibold text-white bg-gradient-to-r from-emerald-600 to-cyan-600 shadow-lg shadow-emerald-900/40 hover:from-emerald-500 hover:to-cyan-500 hover:shadow-emerald-800/50 active:scale-[0.98] transition-all duration-200 cursor-pointer"
              >
                <span>View Analysis Report</span>
                <IconArrow />
              </button>
            </div>
          </div>
        )}

        {/* Footer hint */}
        <p className="mt-3 text-center text-xs text-slate-600">
          RepoLens AI
          {!done && (
            <> · <span className="text-blue-500/70">Deep analysis can take a few minutes — it keeps running if you leave</span></>
          )}
        </p>
      </main>
    </div>
  );
};

export default ScanProgressPage;
import { AlertTriangle, CheckCircle2, Cpu, FileSearch, Info } from "lucide-react";
import type { AnalysisReport, Category, Finding, Severity } from "../../lib/api";
import Markdown from "../ui/Markdown";
import { CATEGORIES, CATEGORY_META, Card, SEVERITIES, SEVERITY_STYLE, ScoreRing, SeverityPill, scoreTone } from "./common";

interface Props {
  report: AnalysisReport;
  findings: Finding[];
  onOpenFinding: (finding: Finding) => void;
  onFilterCategory: (category: Category) => void;
}

const AI_STATUS: Record<string, { text: string; tone: string }> = {
  complete: { text: "Every reviewable file was read by AI", tone: "text-emerald-300" },
  partial: { text: "AI review was only partly completed", tone: "text-amber-300" },
  unavailable: { text: "AI review was unavailable — static checks only", tone: "text-rose-300" },
  skipped: { text: "No reviewable source files found", tone: "text-slate-400" },
};

const OverviewTab: React.FC<Props> = ({ report, findings, onOpenFinding, onFilterCategory }) => {
  const open = findings.filter(f => f.status === "open");
  const worst = open.slice(0, 5);
  const total = Math.max(1, open.length);
  const ai = AI_STATUS[report.aiStatus] || AI_STATUS.skipped;
  const c = report.coverage;
  const overall = scoreTone(report.scores.overall);

  return (
    <div className="space-y-6">
      {/* Score + summary */}
      <Card>
        <div className="grid gap-8 p-6 sm:p-8 lg:grid-cols-[auto_1fr]">
          <div className="flex flex-col items-center justify-center gap-2">
            <ScoreRing value={report.scores.overall} size={150} stroke={12} sublabel="overall" />
            <p className={`text-sm font-semibold ${overall.text}`}>{overall.label}</p>
          </div>
          <div className="min-w-0">
            <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-blue-500">Executive summary</p>
            {report.summary ? (
              <Markdown>{report.summary}</Markdown>
            ) : (
              <p className="text-sm text-slate-400">No summary was generated for this scan.</p>
            )}
          </div>
        </div>
      </Card>

      {/* Category scores */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {CATEGORIES.map(cat => {
          const meta = CATEGORY_META[cat];
          const count = open.filter(f => f.category === cat).length;
          return (
            <button
              key={cat}
              onClick={() => onFilterCategory(cat)}
              className="group rounded-2xl border border-white/[0.08] bg-gradient-to-br from-[#16213e] to-[#0f1a32] p-5 text-left shadow-xl shadow-black/30 transition hover:-translate-y-0.5 hover:border-blue-400/40"
            >
              <div className="mb-3 flex items-center justify-between">
                <meta.icon className="h-5 w-5 text-blue-400" />
                <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-semibold text-slate-400">
                  {count} open
                </span>
              </div>
              <div className="flex items-end justify-between">
                <div>
                  <p className="text-sm font-semibold text-white">{meta.label}</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-500">{meta.blurb}</p>
                </div>
                <span className={`text-3xl font-bold tabular-nums ${scoreTone(report.scores[cat]).text}`}>
                  {report.scores[cat]}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        {/* Top issues */}
        <Card>
          <div className="border-b border-white/[0.06] bg-white/[0.02] px-6 py-4">
            <h2 className="text-sm font-semibold text-white">Fix these first</h2>
            <p className="mt-0.5 text-xs text-slate-500">The most severe open findings</p>
          </div>
          <div className="divide-y divide-white/[0.05]">
            {worst.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
                <CheckCircle2 className="h-8 w-8 text-emerald-400" />
                <p className="text-sm text-slate-300">No open findings. Nothing to fix right now.</p>
              </div>
            ) : (
              worst.map(f => (
                <button
                  key={f._id}
                  onClick={() => onOpenFinding(f)}
                  className="flex w-full items-start gap-3 px-6 py-4 text-left transition hover:bg-white/[0.04]"
                >
                  <SeverityPill severity={f.severity} className="mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white">{f.title}</p>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500">
                      {f.file ? `${f.file}${f.line ? `:${f.line}` : ""}` : CATEGORY_META[f.category].label}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>
        </Card>

        {/* Severity breakdown + coverage */}
        <div className="space-y-6">
          <Card className="p-6">
            <h2 className="mb-4 text-sm font-semibold text-white">Open findings by severity</h2>
            <div className="mb-4 flex h-2.5 overflow-hidden rounded-full bg-white/[0.06]">
              {SEVERITIES.map(s => {
                const n = report.counts.bySeverity[s as Severity] || 0;
                return n ? <div key={s} className={SEVERITY_STYLE[s].bar} style={{ width: `${(n / total) * 100}%` }} /> : null;
              })}
            </div>
            <div className="grid grid-cols-2 gap-3">
              {SEVERITIES.map(s => (
                <div key={s} className="flex items-center justify-between rounded-lg bg-white/[0.03] px-3 py-2">
                  <span className="flex items-center gap-2 text-xs text-slate-400">
                    <span className={`h-2 w-2 rounded-full ${SEVERITY_STYLE[s].dot}`} />
                    {SEVERITY_STYLE[s].label}
                  </span>
                  <span className="text-sm font-bold tabular-nums text-white">{report.counts.bySeverity[s] || 0}</span>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-6">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
              <FileSearch className="h-4 w-4 text-blue-400" />
              Analysis coverage
            </h2>
            <dl className="space-y-2.5 text-xs">
              <div className="flex justify-between"><dt className="text-slate-500">Files in repository</dt><dd className="font-semibold text-slate-200">{c.filesTotal}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Files read</dt><dd className="font-semibold text-slate-200">{c.filesRead}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Source files reviewed by AI</dt><dd className="font-semibold text-slate-200">{c.filesAiReviewed} of {c.filesReviewable}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Dependencies audited</dt><dd className="font-semibold text-slate-200">{report.dependenciesChecked ? report.dependencies.length : "unavailable"}</dd></div>
            </dl>
            <p className={`mt-4 flex items-start gap-2 text-xs ${ai.tone}`}>
              <Cpu className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {ai.text}
            </p>
            {report.providers.length > 0 && (
              <p className="mt-2 text-[11px] text-slate-600">Models used: {report.providers.map(p => p.split(":")[1] || p).join(", ")}</p>
            )}
          </Card>
        </div>
      </div>

      {report.warnings.length > 0 && (
        <div className="space-y-2">
          {report.warnings.map(w => (
            <div key={w} className="flex items-start gap-3 rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-4 py-3 text-xs text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              {w}
            </div>
          ))}
        </div>
      )}

      <p className="flex items-start gap-2 text-[11px] leading-relaxed text-slate-600">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        Findings come from static rules, a live vulnerability database and AI review. AI findings are checked against the real
        code before they appear, but severity is a judgment call — review each one before acting on it.
      </p>
    </div>
  );
};

export default OverviewTab;

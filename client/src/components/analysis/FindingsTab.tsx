import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronDown, Loader2, MessageSquare, RotateCcw, Search, Sparkles, Wand2 } from "lucide-react";
import { analysisApi, ApiError, type Category, type Finding, type FindingStatus, type Severity } from "../../lib/api";
import CodeBlock from "../ui/CodeBlock";
import Markdown from "../ui/Markdown";
import {
  CATEGORIES, CATEGORY_META, Chip, EFFORT_LABEL, EmptyNote, SEVERITIES, SEVERITY_STYLE, SeverityPill,
} from "./common";

interface Props {
  projectId: string;
  findings: Finding[];
  category: Category | "all";
  focusId: string | null;
  onCategory: (c: Category | "all") => void;
  onChange: (finding: Finding) => void;
  onStatus: (finding: Finding, status: FindingStatus) => Promise<void>;
}

const SOURCE_LABEL = { ai: "AI review", static: "Static rule", dependency: "Dependency audit" } as const;

function languageFromPath(path?: string) {
  const ext = path?.split(".").pop()?.toLowerCase();
  return ext && ext.length < 6 ? ext : undefined;
}

const FindingCard: React.FC<{
  projectId: string;
  finding: Finding;
  open: boolean;
  onToggle: () => void;
  onChange: (f: Finding) => void;
  onStatus: Props["onStatus"];
}> = ({ projectId, finding: f, open, onToggle, onChange, onStatus }) => {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [fixing, setFixing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const language = languageFromPath(f.file);

  const generate = async (regenerate = false) => {
    setFixing(true);
    setError(null);
    try {
      const { fix } = await analysisApi.fix(projectId, f._id, regenerate);
      onChange({ ...f, fix });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not generate a fix. Try again in a moment.");
    } finally {
      setFixing(false);
    }
  };

  const setStatus = async (status: FindingStatus) => {
    setBusy(true);
    setError(null);
    try {
      await onStatus(f, status);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update this finding.");
    } finally {
      setBusy(false);
    }
  };

  const closed = f.status !== "open";

  return (
    <div className={`overflow-hidden rounded-xl border bg-[#0d1628] transition ${open ? "border-blue-400/30" : "border-white/[0.07] hover:border-white/[0.14]"} ${closed ? "opacity-60" : ""}`}>
      <button onClick={onToggle} aria-expanded={open} className="flex w-full items-start gap-3 px-5 py-4 text-left">
        <SeverityPill severity={f.severity} className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className={`text-sm font-semibold text-white ${closed ? "line-through decoration-slate-600" : ""}`}>{f.title}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {f.file && (
              <span className="max-w-full truncate font-mono text-[11px] text-slate-500">
                {f.file}{f.line ? `:${f.line}` : ""}
              </span>
            )}
            <Chip>{CATEGORY_META[f.category].label}</Chip>
            <Chip>{SOURCE_LABEL[f.source]}</Chip>
            <Chip>{EFFORT_LABEL[f.effort]}</Chip>
            {closed && <Chip className="text-emerald-300">{f.status}</Chip>}
          </div>
        </div>
        <ChevronDown className={`mt-1 h-4 w-4 shrink-0 text-slate-500 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="space-y-5 border-t border-white/[0.06] px-5 py-5">
          <section>
            <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-widest text-slate-500">Why this needs improvement</h4>
            <p className="text-sm leading-relaxed text-slate-300">{f.description}</p>
          </section>

          {f.evidence && (
            <section>
              <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-widest text-slate-500">Current code</h4>
              <CodeBlock
                code={f.evidence}
                language={language}
                title={`${f.file ?? ""}${f.line ? `:${f.line}` : ""}`}
                startLine={f.line ?? undefined}
                maxHeight="14rem"
              />
            </section>
          )}

          <section>
            <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-widest text-slate-500">Better approach</h4>
            <p className="text-sm leading-relaxed text-slate-300">{f.recommendation}</p>
            {f.suggestedCode && (
              <CodeBlock code={f.suggestedCode} language={language} title="Suggested pattern" className="mt-3" maxHeight="16rem" />
            )}
          </section>

          {f.fix && (
            <section className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.05] p-4">
              <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-emerald-300">
                <Sparkles className="h-4 w-4" />
                AI-generated fix
              </h4>
              <Markdown>{f.fix.explanation}</Markdown>
              <CodeBlock code={f.fix.code} language={f.fix.language || language} title={f.file} className="mt-3" maxHeight="26rem" />
              {f.fix.steps.length > 0 && (
                <>
                  <h5 className="mb-1 mt-4 text-xs font-semibold uppercase tracking-widest text-slate-500">How to apply</h5>
                  <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-300">{f.fix.steps.map(s => <li key={s}>{s}</li>)}</ol>
                </>
              )}
              {f.fix.caveats.length > 0 && (
                <>
                  <h5 className="mb-1 mt-4 text-xs font-semibold uppercase tracking-widest text-amber-400/80">Keep in mind</h5>
                  <ul className="list-disc space-y-1 pl-5 text-sm text-slate-400">{f.fix.caveats.map(s => <li key={s}>{s}</li>)}</ul>
                </>
              )}
              <p className="mt-3 text-[11px] text-slate-600">AI-written code can be wrong. Read it, run your tests and review the diff before merging.</p>
            </section>
          )}

          {error && <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">{error}</p>}

          <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-4">
            <button
              onClick={() => generate(!!f.fix)}
              disabled={fixing}
              className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg shadow-blue-900/40 transition hover:from-blue-500 hover:to-indigo-500 disabled:opacity-60"
            >
              {fixing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : f.fix ? <RotateCcw className="h-3.5 w-3.5" /> : <Wand2 className="h-3.5 w-3.5" />}
              {fixing ? "Writing the fix…" : f.fix ? "Regenerate fix" : "Generate improved code"}
            </button>
            <button
              onClick={() => navigate(`/assistant/${projectId}?finding=${f._id}`)}
              className="inline-flex items-center gap-2 rounded-lg border border-white/[0.1] bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.09]"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Discuss with AI
            </button>
            <div className="ml-auto flex gap-2">
              {f.status === "open" ? (
                <>
                  <button disabled={busy} onClick={() => setStatus("resolved")} className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-50">
                    Mark resolved
                  </button>
                  <button disabled={busy} onClick={() => setStatus("ignored")} className="rounded-lg border border-white/[0.1] bg-white/[0.03] px-3 py-2 text-xs font-semibold text-slate-400 transition hover:bg-white/[0.08] disabled:opacity-50">
                    Ignore
                  </button>
                </>
              ) : (
                <button disabled={busy} onClick={() => setStatus("open")} className="rounded-lg border border-white/[0.1] bg-white/[0.03] px-3 py-2 text-xs font-semibold text-slate-300 transition hover:bg-white/[0.08] disabled:opacity-50">
                  Reopen
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const FindingsTab: React.FC<Props> = ({ projectId, findings, category, focusId, onCategory, onChange, onStatus }) => {
  const [severity, setSeverity] = useState<Severity | "all">("all");
  const [view, setView] = useState<"open" | "closed" | "all">("open");
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<string | null>(focusId);
  const focusRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (focusId) {
      setExpanded(focusId);
      setView("all");
      // Wait for the card to render before scrolling to it.
      setTimeout(() => focusRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 80);
    }
  }, [focusId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return findings.filter(f => {
      if (category !== "all" && f.category !== category) return false;
      if (severity !== "all" && f.severity !== severity) return false;
      if (view === "open" && f.status !== "open") return false;
      if (view === "closed" && f.status === "open") return false;
      return !q || `${f.title} ${f.file ?? ""} ${f.description}`.toLowerCase().includes(q);
    });
  }, [findings, category, severity, view, query]);

  const countFor = (cat: Category) => findings.filter(f => f.category === cat && f.status === "open").length;
  const chip = (active: boolean) =>
    `rounded-lg px-3 py-1.5 text-xs font-semibold transition ${active ? "bg-blue-600 text-white shadow-md shadow-blue-900/40" : "border border-white/[0.08] bg-white/[0.04] text-slate-400 hover:bg-white/[0.08] hover:text-white"}`;

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          <button onClick={() => onCategory("all")} className={chip(category === "all")}>
            All · {findings.filter(f => f.status === "open").length}
          </button>
          {CATEGORIES.map(cat => (
            <button key={cat} onClick={() => onCategory(cat)} className={chip(category === cat)}>
              {CATEGORY_META[cat].label} · {countFor(cat)}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search findings or files…"
              className="w-full rounded-xl border border-white/[0.08] bg-white/[0.04] py-2.5 pl-9 pr-4 text-sm text-white placeholder-slate-500 outline-none transition focus:border-blue-500/50 focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button onClick={() => setSeverity("all")} className={chip(severity === "all")}>Any severity</button>
            {SEVERITIES.map(s => (
              <button key={s} onClick={() => setSeverity(s)} className={chip(severity === s)}>{SEVERITY_STYLE[s].label}</button>
            ))}
          </div>
          <div className="flex gap-1.5 sm:ml-auto">
            {(["open", "closed", "all"] as const).map(v => (
              <button key={v} onClick={() => setView(v)} className={`${chip(view === v)} capitalize`}>{v === "closed" ? "Resolved / ignored" : v}</button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyNote title={findings.length === 0 ? "No findings" : "Nothing matches these filters"}>
          {findings.length === 0 ? "The analysis did not find any problems in this repository." : "Try a different category, severity or search."}
        </EmptyNote>
      ) : (
        <div className="space-y-3">
          <p className="text-xs text-slate-500">{filtered.length} finding{filtered.length === 1 ? "" : "s"}</p>
          {filtered.map(f => (
            <div key={f._id} ref={f._id === focusId ? focusRef : undefined}>
              <FindingCard
                projectId={projectId}
                finding={f}
                open={expanded === f._id}
                onToggle={() => setExpanded(expanded === f._id ? null : f._id)}
                onChange={onChange}
                onStatus={onStatus}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default FindingsTab;

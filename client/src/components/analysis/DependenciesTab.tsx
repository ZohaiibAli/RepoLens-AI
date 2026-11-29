import { useMemo, useState } from "react";
import { AlertTriangle, ChevronDown, ExternalLink, Search, ShieldCheck } from "lucide-react";
import type { AnalysisReport, DependencyInfo } from "../../lib/api";
import { Card, Chip, EmptyNote, SEVERITIES, SeverityPill } from "./common";

const Row: React.FC<{ dep: DependencyInfo }> = ({ dep }) => {
  const [open, setOpen] = useState(false);
  const vulnerable = dep.vulnerabilities.length > 0;
  const worst = SEVERITIES.find(s => dep.vulnerabilities.some(v => v.severity === s));

  return (
    <div className="border-b border-white/[0.05] last:border-0">
      <button
        onClick={() => vulnerable && setOpen(o => !o)}
        aria-expanded={vulnerable ? open : undefined}
        className={`flex w-full items-center gap-3 px-5 py-3 text-left ${vulnerable ? "hover:bg-white/[0.03]" : "cursor-default"}`}
      >
        <span className="min-w-0 flex-1 truncate font-mono text-[13px] text-slate-200">{dep.name}</span>
        <span className="hidden w-28 shrink-0 truncate font-mono text-xs text-slate-500 sm:block" title={dep.exact ? "Installed version" : "Inferred from the declared range"}>
          {dep.version ?? dep.declared}{!dep.exact && dep.version ? "~" : ""}
        </span>
        <span className="hidden w-16 shrink-0 text-xs text-slate-600 md:block">{dep.ecosystem}</span>
        <span className="hidden w-16 shrink-0 md:block"><Chip>{dep.dev ? "dev" : "runtime"}</Chip></span>
        <span className="flex w-28 shrink-0 justify-end">
          {worst ? (
            <span className="flex items-center gap-1.5">
              <SeverityPill severity={worst} />
              <span className="text-[11px] font-semibold text-slate-400">×{dep.vulnerabilities.length}</span>
            </span>
          ) : (
            <span className="flex items-center gap-1 text-[11px] text-emerald-400/80"><ShieldCheck className="h-3.5 w-3.5" />clean</span>
          )}
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${open ? "rotate-180" : ""} ${vulnerable ? "" : "invisible"}`} />
      </button>

      {open && (
        <div className="space-y-3 bg-black/20 px-5 py-4">
          {dep.vulnerabilities.map(v => (
            <div key={v.id} className="rounded-lg border border-white/[0.06] bg-[#0a1020] p-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <SeverityPill severity={v.severity} />
                <a href={v.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-mono text-xs text-blue-400 hover:text-blue-300">
                  {v.id}<ExternalLink className="h-3 w-3" />
                </a>
                {v.fixedIn ? (
                  <Chip className="ml-auto text-emerald-300">fixed in {v.fixedIn}</Chip>
                ) : (
                  <Chip className="ml-auto text-rose-300">no fix published</Chip>
                )}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-400">{v.summary}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const DependenciesTab: React.FC<{ report: AnalysisReport }> = ({ report }) => {
  const [query, setQuery] = useState("");
  const [onlyVulnerable, setOnlyVulnerable] = useState(false);
  const deps = report.dependencies;

  const vulnerable = deps.filter(d => d.vulnerabilities.length);
  const advisories = vulnerable.reduce((n, d) => n + d.vulnerabilities.length, 0);
  const runtime = deps.filter(d => !d.dev).length;

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rank = (d: DependencyInfo) => SEVERITIES.findIndex(s => d.vulnerabilities.some(v => v.severity === s));
    return deps
      .filter(d => (!onlyVulnerable || d.vulnerabilities.length) && (!q || d.name.toLowerCase().includes(q)))
      .sort((a, b) => (rank(a) === -1 ? 9 : rank(a)) - (rank(b) === -1 ? 9 : rank(b)) || a.name.localeCompare(b.name));
  }, [deps, query, onlyVulnerable]);

  if (!deps.length) {
    return (
      <EmptyNote title="No dependency manifests found">
        RepoLens reads package.json, requirements.txt and go.mod. None were found in this repository.
      </EmptyNote>
    );
  }

  return (
    <div className="space-y-5">
      {!report.dependenciesChecked && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-4 py-3 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          The vulnerability database could not be reached during this scan, so these packages were not checked. Re-scan to retry.
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-4">
        {[
          { label: "Dependencies", value: deps.length },
          { label: "Runtime", value: runtime },
          { label: "Vulnerable packages", value: report.dependenciesChecked ? vulnerable.length : "—" },
          { label: "Known advisories", value: report.dependenciesChecked ? advisories : "—" },
        ].map(s => (
          <div key={s.label} className="rounded-2xl border border-white/[0.08] bg-gradient-to-br from-[#16213e] to-[#0f1a32] p-5">
            <p className="text-3xl font-bold tabular-nums text-white">{s.value}</p>
            <p className="mt-1 text-xs text-slate-400">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search packages…"
            className="w-full rounded-xl border border-white/[0.08] bg-white/[0.04] py-2.5 pl-9 pr-4 text-sm text-white placeholder-slate-500 outline-none focus:border-blue-500/50 focus:ring-2 focus:ring-blue-500/20"
          />
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-400">
          <input type="checkbox" checked={onlyVulnerable} onChange={e => setOnlyVulnerable(e.target.checked)} className="h-4 w-4 accent-blue-500" />
          Vulnerable only
        </label>
      </div>

      <Card>
        <div className="hidden items-center gap-3 border-b border-white/[0.06] bg-white/[0.03] px-5 py-3 text-[10px] font-semibold uppercase tracking-widest text-slate-500 sm:flex">
          <span className="flex-1">Package</span>
          <span className="w-28">Version</span>
          <span className="hidden w-16 md:block">Type</span>
          <span className="hidden w-16 md:block">Scope</span>
          <span className="w-28 text-right">Vulnerabilities</span>
          <span className="w-4" />
        </div>
        {rows.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-slate-500">No packages match.</p>
        ) : (
          rows.map(d => <Row key={`${d.ecosystem}:${d.name}@${d.version}`} dep={d} />)
        )}
      </Card>
      <p className="text-[11px] text-slate-600">
        Checked against the OSV.dev database. A trailing “~” marks a version inferred from a declared range because no lockfile
        pinned it.
      </p>
    </div>
  );
};

export default DependenciesTab;

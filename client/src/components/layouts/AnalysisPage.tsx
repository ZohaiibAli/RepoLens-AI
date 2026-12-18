/**
 * RepoLens AI — Analysis report
 * Scores, findings with improved code, architecture review, dependency audit and
 * the prioritised roadmap for one scanned repository.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Download, GitBranch, Layers, ListChecks, MessageSquare, Package, RefreshCw, ScanSearch, Sparkles } from "lucide-react";
import {
  analysisApi, scansApi, ApiError,
  type AnalysisResponse, type Category, type Finding, type FindingStatus,
} from "../../lib/api";
import AppNavbar from "../AppNavbar";
import OverviewTab from "../analysis/OverviewTab";
import FindingsTab from "../analysis/FindingsTab";
import ArchitectureTab from "../analysis/ArchitectureTab";
import DependenciesTab from "../analysis/DependenciesTab";
import RoadmapTab from "../analysis/RoadmapTab";
import { EmptyNote, formatDate } from "../analysis/common";
import { buildReportMarkdown } from "../analysis/exportReport";
import { markdownToPdf } from "../analysis/markdownPdf";

const TABS = [
  { id: "overview", label: "Overview", icon: ScanSearch },
  { id: "findings", label: "Findings", icon: ListChecks },
  { id: "architecture", label: "Architecture", icon: Layers },
  { id: "dependencies", label: "Dependencies", icon: Package },
  { id: "roadmap", label: "Roadmap", icon: Sparkles },
] as const;
type TabId = (typeof TABS)[number]["id"];

const Spinner = () => (
  <div className="flex min-h-screen items-center justify-center bg-[#060d1a]">
    <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
  </div>
);

const AnalysisPage: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  const [data, setData] = useState<AnalysisResponse | null>(null);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState<Category | "all">("all");
  const [rescanning, setRescanning] = useState(false);

  const tab: TabId = TABS.some(t => t.id === params.get("tab")) ? (params.get("tab") as TabId) : "overview";
  const focusId = params.get("finding");
  const setTab = (id: TabId) => setParams(prev => { const next = new URLSearchParams(prev); next.set("tab", id); next.delete("finding"); return next; }, { replace: true });

  const load = useCallback(async () => {
    if (!projectId) return;
    try {
      const [report, list] = await Promise.all([analysisApi.get(projectId), analysisApi.findings(projectId)]);
      setData(report);
      setFindings(list.findings);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load the report");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => { load(); }, [load]);

  const report = data?.analysis ?? null;
  const open = useMemo(() => findings.filter(f => f.status === "open"), [findings]);

  const replaceFinding = (updated: Finding) => setFindings(list => list.map(f => (f._id === updated._id ? updated : f)));

  const changeStatus = async (finding: Finding, status: FindingStatus) => {
    if (!projectId) return;
    const res = await analysisApi.setStatus(projectId, finding._id, status);
    replaceFinding({ ...finding, status: res.finding.status });
    // Scores are recomputed server-side so the dials always match the stored report.
    setData(d => (d?.analysis ? { ...d, analysis: { ...d.analysis, scores: res.scores, counts: res.counts } } : d));
  };

  const rescan = async () => {
    if (!projectId || rescanning) return;
    setRescanning(true);
    try {
      await scansApi.start(projectId);
      navigate(`/scan-progress/${projectId}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to start the scan");
      setRescanning(false);
    }
  };

  const exportReport = async () => {
    if (!data || !report) return;
    const slug = data.project.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "report";
    const md = buildReportMarkdown(data.project, report, findings).replace(/^# .*\n+/, "");
    await markdownToPdf(md, {
      title: `${data.project.name} - Analysis Report`,
      subtitle: `${data.project.repoUrl}  |  branch ${data.project.branch}  |  ${new Date(report.updatedAt).toLocaleDateString()}`,
      filename: `${slug}-repolens-report.pdf`,
    });
  };

  if (loading) return <Spinner />;

  const project = data?.project;

  return (
    <div className="min-h-screen bg-[#060d1a] text-white">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 h-[600px] w-[900px] -translate-x-1/2 rounded-full bg-blue-900/20 blur-3xl" />
        <div className="absolute right-0 top-0 h-96 w-96 bg-indigo-900/10 blur-3xl" />
      </div>

      <AppNavbar section="Analysis" projectName={project?.name} />

      <main className="relative mx-auto max-w-screen-xl px-4 pb-24 pt-10 sm:px-8">
        {error && <div className="mb-6 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">{error}</div>}

        {project && (
          <header className="mb-8 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0">
              <p className="mb-1 text-xs font-semibold uppercase tracking-widest text-blue-500">AI analysis report</p>
              <h1 className="truncate text-3xl font-bold tracking-tight sm:text-4xl">{project.name}</h1>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span className="rounded-full border border-white/[0.08] bg-white/[0.04] px-3 py-1">{project.repoUrl.replace(/^https?:\/\//, "")}</span>
                <span className="flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.04] px-3 py-1"><GitBranch className="h-3 w-3" />{project.branch}</span>
                {report && <span className="text-slate-500">Analyzed {formatDate(report.updatedAt)}</span>}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => navigate(`/assistant/${projectId}`)} className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-900/40 transition hover:from-blue-500 hover:to-indigo-500">
                <MessageSquare className="h-4 w-4" />Ask AI
              </button>
              {report && (
                <button onClick={exportReport} className="inline-flex items-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.04] px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:bg-white/[0.09]">
                  <Download className="h-4 w-4" />Export PDF
                </button>
              )}
              <button onClick={() => navigate(`/system-overview/${projectId}`)} className="rounded-xl border border-white/[0.1] bg-white/[0.04] px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:bg-white/[0.09]">
                System map
              </button>
              <button onClick={rescan} disabled={rescanning || project.status === "scanning"} className="inline-flex items-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.04] px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:bg-white/[0.09] disabled:opacity-50">
                <RefreshCw className={`h-4 w-4 ${rescanning ? "animate-spin" : ""}`} />Re-scan
              </button>
            </div>
          </header>
        )}

        {!report ? (
          <EmptyNote title={project?.status === "scanning" ? "Analysis in progress" : "No analysis yet"} icon={<ScanSearch className="h-10 w-10" />}>
            {project?.status === "scanning"
              ? "This repository is being analyzed right now."
              : project?.status === "failed"
                ? project.error || "The last scan failed."
                : "Scan this repository to get security, bug, performance and architecture findings."}
            <div className="mt-5">
              <button
                onClick={() => (project?.status === "scanning" ? navigate(`/scan-progress/${projectId}`) : rescan())}
                className="rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-900/40"
              >
                {project?.status === "scanning" ? "View progress" : "Start analysis"}
              </button>
            </div>
          </EmptyNote>
        ) : (
          <>
            <nav role="tablist" className="mb-8 flex gap-1 overflow-x-auto rounded-xl border border-white/[0.08] bg-white/[0.02] p-1">
              {TABS.map(t => (
                <button
                  key={t.id}
                  role="tab"
                  aria-selected={tab === t.id}
                  onClick={() => setTab(t.id)}
                  className={`flex shrink-0 items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition ${tab === t.id ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-900/30" : "text-slate-400 hover:bg-white/[0.06] hover:text-white"}`}
                >
                  <t.icon className="h-4 w-4" />
                  {t.label}
                  {t.id === "findings" && <span className="rounded-full bg-white/[0.12] px-1.5 text-[10px]">{open.length}</span>}
                </button>
              ))}
            </nav>

            {tab === "overview" && (
              <OverviewTab
                report={report}
                findings={findings}
                onOpenFinding={f => setParams({ tab: "findings", finding: f._id }, { replace: true })}
                onFilterCategory={c => { setCategory(c); setTab("findings"); }}
              />
            )}
            {tab === "findings" && projectId && (
              <FindingsTab
                projectId={projectId}
                findings={findings}
                category={category}
                focusId={focusId}
                onCategory={setCategory}
                onChange={replaceFinding}
                onStatus={changeStatus}
              />
            )}
            {tab === "architecture" && <ArchitectureTab report={report} />}
            {tab === "dependencies" && <DependenciesTab report={report} />}
            {tab === "roadmap" && projectId && (
              <RoadmapTab
                projectId={projectId}
                roadmap={report.roadmap}
                onChange={roadmap => setData(d => (d?.analysis ? { ...d, analysis: { ...d.analysis, roadmap } } : d))}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
};

export default AnalysisPage;

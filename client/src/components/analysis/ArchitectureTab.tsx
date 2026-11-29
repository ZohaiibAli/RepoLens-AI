import { useState } from "react";
import { ChevronDown, FolderTree, Gauge, GitFork, Info, Package, ThumbsUp } from "lucide-react";
import type { AnalysisReport, ReviewAreaKey, ReviewSuggestion } from "../../lib/api";
import CodeBlock from "../ui/CodeBlock";
import { Card, Chip, EFFORT_LABEL, ScoreRing } from "./common";

const AREAS: { key: ReviewAreaKey; title: string; icon: typeof GitFork; blurb: string }[] = [
  { key: "architecture", title: "Architecture", icon: GitFork, blurb: "Layering, boundaries and coupling" },
  { key: "folderStructure", title: "Folder structure", icon: FolderTree, blurb: "How the code is organised" },
  { key: "dependencies", title: "Dependencies", icon: Package, blurb: "Health of third-party packages" },
  { key: "scalability", title: "Scalability", icon: Gauge, blurb: "Readiness for more users and data" },
];

const PRIORITY_TEXT = { high: "text-rose-300", medium: "text-amber-300", low: "text-sky-300" } as const;

const Suggestion: React.FC<{ s: ReviewSuggestion }> = ({ s }) => {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl border border-white/[0.07] bg-[#0a1020]">
      <button onClick={() => setOpen(o => !o)} aria-expanded={open} className="flex w-full items-start gap-3 px-4 py-3 text-left">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-white">{s.title}</p>
          <div className="mt-1.5 flex gap-1.5">
            <Chip className={PRIORITY_TEXT[s.priority]}>{s.priority} priority</Chip>
            <Chip>{EFFORT_LABEL[s.effort]}</Chip>
          </div>
        </div>
        <ChevronDown className={`mt-1 h-4 w-4 shrink-0 text-slate-500 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="space-y-3 border-t border-white/[0.06] px-4 py-4 text-sm leading-relaxed text-slate-300">
          {s.problem && <p><span className="font-semibold text-slate-100">The problem. </span>{s.problem}</p>}
          {s.why && <p><span className="font-semibold text-slate-100">Why it matters. </span>{s.why}</p>}
          <p><span className="font-semibold text-slate-100">Better approach. </span>{s.suggestion}</p>
          {s.example && <CodeBlock code={s.example} title="Example" maxHeight="16rem" />}
        </div>
      )}
    </div>
  );
};

const ArchitectureTab: React.FC<{ report: AnalysisReport }> = ({ report }) => {
  const { review } = report;
  const measured = review.source === "measured";

  return (
    <div className="space-y-6">
      {measured && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-4 py-3 text-xs text-amber-200">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          The AI architecture review could not run for this scan, so only facts measured from the repository are shown and the
          areas are not scored. Re-scan to try again.
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {AREAS.map(({ key, title, icon: Icon, blurb }) => {
          const area = review[key];
          return (
            <Card key={key} className="flex flex-col">
              <div className="flex items-start gap-4 border-b border-white/[0.06] bg-white/[0.02] px-6 py-5">
                <ScoreRing value={area.score} size={72} stroke={7} />
                <div className="min-w-0">
                  <h2 className="flex items-center gap-2 text-base font-bold text-white">
                    <Icon className="h-4 w-4 text-blue-400" />
                    {title}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">{blurb}</p>
                </div>
              </div>
              <div className="flex-1 space-y-4 p-6">
                {area.assessment && <p className="text-sm leading-relaxed text-slate-300">{area.assessment}</p>}
                {area.strengths.length > 0 && (
                  <ul className="space-y-1.5">
                    {area.strengths.map(s => (
                      <li key={s} className="flex items-start gap-2 text-xs text-emerald-300/90">
                        <ThumbsUp className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        {s}
                      </li>
                    ))}
                  </ul>
                )}
                {area.suggestions.length > 0 ? (
                  <div className="space-y-2">
                    <h3 className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">Suggested improvements</h3>
                    {area.suggestions.map(s => <Suggestion key={s.title} s={s} />)}
                  </div>
                ) : (
                  !measured && <p className="text-xs text-slate-500">No improvements suggested for this area.</p>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      {review.recommendedStructure && (
        <Card className="p-6">
          <h2 className="mb-1 flex items-center gap-2 text-base font-bold text-white">
            <FolderTree className="h-4 w-4 text-blue-400" />
            Recommended structure
          </h2>
          <p className="mb-4 text-xs text-slate-500">A target layout that addresses the issues above</p>
          <CodeBlock code={review.recommendedStructure} title="project layout" maxHeight="26rem" />
        </Card>
      )}
    </div>
  );
};

export default ArchitectureTab;

import { useState } from "react";
import { CheckCircle2, Circle, Clock, Flag } from "lucide-react";
import { analysisApi, type AnalysisReport } from "../../lib/api";
import { Card, Chip, EFFORT_LABEL, EmptyNote } from "./common";

const IMPACT_TEXT = { high: "text-rose-300", medium: "text-amber-300", low: "text-sky-300" } as const;

interface Props {
  projectId: string;
  roadmap: AnalysisReport["roadmap"];
  onChange: (roadmap: AnalysisReport["roadmap"]) => void;
}

const RoadmapTab: React.FC<Props> = ({ projectId, roadmap, onChange }) => {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  if (!roadmap.phases.length) {
    return (
      <EmptyNote title="Nothing to plan" icon={<Flag className="h-8 w-8" />}>
        No findings or suggestions were produced, so there is no work to schedule.
      </EmptyNote>
    );
  }

  const items = roadmap.phases.flatMap(p => p.items);
  const done = items.filter(i => i.done).length;

  const toggle = async (phase: number, item: number, value: boolean) => {
    const key = `${phase}:${item}`;
    setPending(key);
    setError(null);
    const previous = roadmap;
    // Optimistic: the tick shows immediately and is rolled back if the save fails.
    onChange({
      ...roadmap,
      phases: roadmap.phases.map((p, pi) =>
        pi !== phase ? p : { ...p, items: p.items.map((it, ii) => (ii === item ? { ...it, done: value } : it)) }
      ),
    });
    try {
      await analysisApi.tickRoadmap(projectId, phase, item, value);
    } catch {
      onChange(previous);
      setError("Could not save that change. Check your connection and try again.");
    } finally {
      setPending(null);
    }
  };

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">Improvement roadmap</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {roadmap.source === "ai" ? "Prioritised by AI from your findings" : "Prioritised by severity and category"} · ordered so each phase unlocks the next
            </p>
          </div>
          <span className="text-sm font-semibold tabular-nums text-slate-300">{done} / {items.length} done</span>
        </div>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/[0.06]">
          <div className="h-full rounded-full bg-gradient-to-r from-blue-500 to-emerald-400 transition-all duration-500" style={{ width: `${(done / items.length) * 100}%` }} />
        </div>
      </Card>

      {error && <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">{error}</p>}

      <ol className="relative space-y-6 border-l border-white/[0.08] pl-6 sm:ml-3">
        {roadmap.phases.map((phase, pi) => {
          const phaseDone = phase.items.filter(i => i.done).length;
          return (
            <li key={phase.title} className="relative">
              <span className="absolute -left-[37px] flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-[11px] font-bold text-white ring-4 ring-[#060d1a]">
                {pi + 1}
              </span>
              <Card>
                <div className="border-b border-white/[0.06] bg-white/[0.02] px-6 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-white">{phase.title}</h3>
                    <div className="flex items-center gap-2">
                      {phase.timeframe && <Chip><Clock className="h-3 w-3" />{phase.timeframe}</Chip>}
                      <Chip>{phaseDone}/{phase.items.length}</Chip>
                    </div>
                  </div>
                  {phase.goal && <p className="mt-1 text-xs text-slate-400">{phase.goal}</p>}
                </div>
                <ul className="divide-y divide-white/[0.05]">
                  {phase.items.map((item, ii) => (
                    <li key={`${item.title}-${ii}`}>
                      <button
                        onClick={() => toggle(pi, ii, !item.done)}
                        disabled={pending === `${pi}:${ii}`}
                        aria-pressed={!!item.done}
                        className="flex w-full items-start gap-3 px-6 py-4 text-left transition hover:bg-white/[0.03]"
                      >
                        {item.done ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" /> : <Circle className="mt-0.5 h-5 w-5 shrink-0 text-slate-600" />}
                        <div className="min-w-0 flex-1">
                          <p className={`text-sm font-semibold ${item.done ? "text-slate-500 line-through" : "text-white"}`}>{item.title}</p>
                          {item.detail && <p className={`mt-1 text-xs leading-relaxed ${item.done ? "text-slate-600" : "text-slate-400"}`}>{item.detail}</p>}
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            <Chip className={IMPACT_TEXT[item.impact]}>{item.impact} impact</Chip>
                            <Chip>{EFFORT_LABEL[item.effort]}</Chip>
                            {item.findingKeys.length > 0 && <Chip>{item.findingKeys.length} finding{item.findingKeys.length === 1 ? "" : "s"}</Chip>}
                          </div>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              </Card>
            </li>
          );
        })}
      </ol>
    </div>
  );
};

export default RoadmapTab;

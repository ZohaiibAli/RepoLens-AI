import type { ReactNode } from "react";
import { Bug, Layers, ShieldAlert, Wrench, Zap, type LucideIcon } from "lucide-react";
import type { Category, Effort, Severity } from "../../lib/api";

export const SEVERITIES: Severity[] = ["critical", "high", "medium", "low"];
export const CATEGORIES: Category[] = ["security", "bug", "performance", "quality", "architecture"];

export const SEVERITY_STYLE: Record<Severity, { label: string; text: string; bg: string; ring: string; dot: string; bar: string }> = {
  critical: { label: "Critical", text: "text-rose-300", bg: "bg-rose-500/15", ring: "ring-rose-500/30", dot: "bg-rose-400", bar: "bg-rose-500" },
  high: { label: "High", text: "text-orange-300", bg: "bg-orange-500/15", ring: "ring-orange-500/30", dot: "bg-orange-400", bar: "bg-orange-500" },
  medium: { label: "Medium", text: "text-amber-300", bg: "bg-amber-500/15", ring: "ring-amber-500/30", dot: "bg-amber-400", bar: "bg-amber-500" },
  low: { label: "Low", text: "text-sky-300", bg: "bg-sky-500/15", ring: "ring-sky-500/30", dot: "bg-sky-400", bar: "bg-sky-500" },
};

export const CATEGORY_META: Record<Category, { label: string; icon: LucideIcon; blurb: string }> = {
  security: { label: "Security", icon: ShieldAlert, blurb: "Vulnerabilities and exposed secrets" },
  bug: { label: "Bugs", icon: Bug, blurb: "Logic and reliability defects" },
  performance: { label: "Performance", icon: Zap, blurb: "Slow paths and wasted work" },
  quality: { label: "Code quality", icon: Wrench, blurb: "Maintainability and clarity" },
  architecture: { label: "Architecture", icon: Layers, blurb: "Structure and scalability" },
};

export const EFFORT_LABEL: Record<Effort, string> = { small: "Quick fix", medium: "Some work", large: "Large effort" };

/** Colour for a 0-100 score. */
export function scoreTone(score: number | null | undefined) {
  if (score === null || score === undefined) return { text: "text-slate-400", stroke: "#64748b", label: "Not rated" };
  if (score >= 85) return { text: "text-emerald-300", stroke: "#34d399", label: "Excellent" };
  if (score >= 70) return { text: "text-sky-300", stroke: "#38bdf8", label: "Good" };
  if (score >= 50) return { text: "text-amber-300", stroke: "#fbbf24", label: "Needs work" };
  return { text: "text-rose-300", stroke: "#fb7185", label: "At risk" };
}

export const Card: React.FC<{ children: ReactNode; className?: string }> = ({ children, className = "" }) => (
  <div className={`relative overflow-hidden rounded-2xl border border-blue-400/20 bg-gradient-to-br from-[#16213e] to-[#0f1a32] shadow-2xl shadow-black/40 ${className}`}>
    <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-blue-400/50 to-transparent" />
    {children}
  </div>
);

export const SeverityPill: React.FC<{ severity: Severity; className?: string }> = ({ severity, className = "" }) => {
  const s = SEVERITY_STYLE[severity];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ring-1 ${s.bg} ${s.text} ${s.ring} ${className}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  );
};

export const Chip: React.FC<{ children: ReactNode; className?: string }> = ({ children, className = "" }) => (
  <span className={`inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[10px] font-semibold text-slate-400 ${className}`}>
    {children}
  </span>
);

interface ScoreRingProps {
  value: number | null;
  size?: number;
  stroke?: number;
  label?: string;
  sublabel?: string;
}

/** Circular 0-100 gauge; `null` renders an empty ring with a dash. */
export const ScoreRing: React.FC<ScoreRingProps> = ({ value, size = 96, stroke = 8, label, sublabel }) => {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const tone = scoreTone(value);
  const offset = circ - ((value ?? 0) / 100) * circ;

  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={stroke} />
          <circle
            cx={size / 2} cy={size / 2} r={r} fill="none" stroke={tone.stroke} strokeWidth={stroke}
            strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={offset}
            style={{ transition: "stroke-dashoffset 0.8s ease" }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className={`font-bold tabular-nums leading-none ${tone.text}`} style={{ fontSize: size * 0.3 }}>
            {value ?? "—"}
          </span>
          {sublabel && <span className="mt-0.5 text-[9px] uppercase tracking-wider text-slate-500">{sublabel}</span>}
        </div>
      </div>
      {label && <span className="text-xs font-semibold text-slate-300">{label}</span>}
    </div>
  );
};

export const EmptyNote: React.FC<{ icon?: ReactNode; title: string; children?: ReactNode }> = ({ icon, title, children }) => (
  <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-white/[0.1] bg-[#0a111f]/60 px-6 py-14 text-center">
    {icon && <div className="text-slate-500">{icon}</div>}
    <h3 className="text-base font-semibold text-white">{title}</h3>
    {children && <div className="max-w-md text-sm text-slate-400">{children}</div>}
  </div>
);

export function formatDate(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}

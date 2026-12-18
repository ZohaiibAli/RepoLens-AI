/**
 * RepoLens AI — Auth Shell
 * -----------------------------
 * Shared chrome for /login and /register so the two screens are one continuous
 * experience instead of two separate pages that happen to look similar.
 *
 * Layout is a split with the form on the left and a self-assembling architecture
 * graph on the right (the product demoing itself while you type). The form comes
 * first in DOM order and the page is top-aligned, so the inputs are on screen
 * immediately — nothing about signing in should require a scroll. Below `lg` the
 * panel drops away entirely and only the form remains.
 *
 * Every animation here is entrance- or idle-driven; none of it is tied to scroll
 * position, so the form never waits on a scroll event to become visible.
 *
 * @tech React 18 · TypeScript · Tailwind CSS · Framer Motion
 */

import React, { useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  useReducedMotion,
  type Variants,
} from "framer-motion";
import { Eye, EyeOff, ShieldCheck, Sparkles, AlertCircle, Check } from "lucide-react";
import { AvatarStack } from "../ui/Avatar";
import { Wordmark } from "../ui/Logo";

// ─── Shared motion vocabulary ────────────────────────────────────────────────

const EASE = [0.16, 1, 0.3, 1] as const;

export const authStagger: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.07, delayChildren: 0.12 } },
};

export const authRise: Variants = {
  hidden: { opacity: 0, y: 18, filter: "blur(6px)" },
  show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.6, ease: EASE } },
};

// ─── Left panel: the living graph ────────────────────────────────────────────

const PANEL_NODES = [
  { id: "ui", x: 52, y: 46, r: 13, color: "#22d3ee", label: "Client", layer: "UI" },
  { id: "api", x: 168, y: 30, r: 15, color: "#60a5fa", label: "Gateway", layer: "API" },
  { id: "svc", x: 168, y: 150, r: 15, color: "#818cf8", label: "Service", layer: "Service" },
  { id: "db", x: 292, y: 60, r: 14, color: "#34d399", label: "Database", layer: "Data" },
  { id: "cache", x: 292, y: 168, r: 11, color: "#fbbf24", label: "Cache", layer: "Cache" },
];

const PANEL_EDGES: { from: string; to: string; kind: string }[] = [
  { from: "ui", to: "api", kind: "sync" },
  { from: "api", to: "svc", kind: "sync" },
  { from: "svc", to: "db", kind: "data" },
  { from: "svc", to: "cache", kind: "data" },
  { from: "api", to: "db", kind: "data" },
];

const nodeById = Object.fromEntries(PANEL_NODES.map(n => [n.id, n]));

const LivingGraphPanel: React.FC = () => {
  const reduce = useReducedMotion();

  return (
    <div className="relative w-full">
      {/* Rotating conic halo behind the board */}
      {!reduce && (
        <motion.div
          aria-hidden
          className="pointer-events-none absolute -inset-16 opacity-40 blur-3xl"
          style={{
            background:
              "conic-gradient(from 0deg, rgba(59,130,246,0.30), rgba(99,102,241,0.10), rgba(34,211,238,0.28), rgba(59,130,246,0.30))",
            borderRadius: "9999px",
          }}
          animate={{ rotate: 360 }}
          transition={{ duration: 34, repeat: Infinity, ease: "linear" }}
        />
      )}

      <motion.div
        initial={{ opacity: 0, y: 36, rotateX: 12 }}
        animate={{ opacity: 1, y: 0, rotateX: 0 }}
        transition={{ duration: 0.9, delay: 0.15, ease: EASE }}
        style={{ transformPerspective: 1200 }}
        className="relative overflow-hidden rounded-3xl border border-blue-400/20 bg-gradient-to-br from-[#16213e]/90 to-[#0b1424]/90 p-6 shadow-2xl shadow-black/60 backdrop-blur-xl lg:p-[clamp(0.75rem,2.2vh,1.5rem)]"
      >
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-blue-400/60 to-transparent" />

        {/* Board header */}
        <div className="mb-5 flex items-center justify-between lg:mb-[clamp(0.5rem,1.6vh,1.25rem)]">
          <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-400">
            Live Architecture
          </span>
          <span className="flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-400 ring-1 ring-emerald-500/20">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
            </span>
            Healthy
          </span>
        </div>

        <svg viewBox="0 0 360 210" className="h-60 w-full overflow-visible lg:h-[clamp(8rem,23vh,15rem)]">
          <defs>
            {PANEL_EDGES.map(e => {
              const a = nodeById[e.from];
              const b = nodeById[e.to];
              const mx = (a.x + b.x) / 2;
              const my = (a.y + b.y) / 2 - Math.abs(b.x - a.x) * 0.16;
              return (
                <path
                  key={`p-${e.from}-${e.to}`}
                  id={`edge-${e.from}-${e.to}`}
                  d={`M ${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}`}
                  fill="none"
                />
              );
            })}
          </defs>

          {/* Edges draw themselves in sequence */}
          {PANEL_EDGES.map((e, i) => {
            const a = nodeById[e.from];
            const b = nodeById[e.to];
            const mx = (a.x + b.x) / 2;
            const my = (a.y + b.y) / 2 - Math.abs(b.x - a.x) * 0.16;
            return (
              <motion.path
                key={`${e.from}-${e.to}`}
                d={`M ${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}`}
                fill="none"
                stroke={e.kind === "data" ? "rgba(129,140,248,0.45)" : "rgba(96,165,250,0.5)"}
                strokeWidth={1.6}
                strokeDasharray={e.kind === "data" ? "7,4" : undefined}
                initial={{ pathLength: 0, opacity: 0 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{ duration: 1, delay: 0.5 + i * 0.16, ease: "easeInOut" }}
              />
            );
          })}

          {/* Request packets riding the edges — the graph stays alive, not a still */}
          {!reduce &&
            PANEL_EDGES.map((e, i) => (
              <circle key={`pk-${e.from}-${e.to}`} r="2.6" fill="#93c5fd" opacity="0.9">
                <animateMotion dur={`${2.6 + i * 0.4}s`} repeatCount="indefinite" begin={`${1.4 + i * 0.3}s`}>
                  <mpath href={`#edge-${e.from}-${e.to}`} />
                </animateMotion>
                <animate
                  attributeName="opacity"
                  values="0;0.95;0.95;0"
                  dur={`${2.6 + i * 0.4}s`}
                  repeatCount="indefinite"
                  begin={`${1.4 + i * 0.3}s`}
                />
              </circle>
            ))}

          {/* Nodes */}
          {PANEL_NODES.map((n, i) => (
            <g key={n.id}>
              {/* The pulse ring's `initial` is required, not optional: with only
                  keyframes in `animate`, Framer Motion can't resolve a starting
                  radius and writes r="undefined" on the first render pass. A static
                  r attribute alone does not prevent it — the render overwrites it. */}
              {!reduce && (
                <motion.circle
                  cx={n.x}
                  cy={n.y}
                  r={n.r + 5}
                  fill={n.color}
                  opacity={0.16}
                  initial={{ r: n.r + 5 }}
                  animate={{ r: [n.r + 5, n.r + 13, n.r + 5] }}
                  transition={{ duration: 3, repeat: Infinity, delay: i * 0.35, ease: "easeInOut" }}
                />
              )}
              {/* Grow the radius rather than scaling: an SVG `scale` needs an explicit
                  transform-origin to expand from the node's own centre, and `r` gives
                  the same pop with none of that ambiguity. */}
              <motion.circle
                cx={n.x}
                cy={n.y}
                r={n.r}
                fill={n.color}
                initial={{ r: 0, opacity: 0 }}
                animate={{ r: n.r, opacity: 1 }}
                transition={{ duration: 0.55, delay: 0.35 + i * 0.13, ease: "backOut" }}
              />
              <circle cx={n.x} cy={n.y} r={n.r * 0.42} fill="#070d1a" opacity="0.75" />
              <motion.text
                x={n.x}
                y={n.y + n.r + 15}
                textAnchor="middle"
                fill="#94a3b8"
                style={{ fontSize: 9.5, fontWeight: 600 }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.8 + i * 0.13 }}
              >
                {n.label}
              </motion.text>
            </g>
          ))}
        </svg>

        {/* Derived metrics */}
        <div className="mt-3 grid grid-cols-3 gap-3 border-t border-white/[0.07] pt-4 lg:pt-[clamp(0.5rem,1.4vh,1rem)]">
          {[
            { label: "Components", value: "5" },
            { label: "Dependencies", value: "5" },
            { label: "Health", value: "94%" },
          ].map((stat, i) => (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 1.3 + i * 0.1, duration: 0.5, ease: EASE }}
              className="text-center"
            >
              <p className="text-lg font-bold tabular-nums text-white">{stat.value}</p>
              <p className="text-[10px] uppercase tracking-wider text-slate-500">{stat.label}</p>
            </motion.div>
          ))}
        </div>
      </motion.div>
    </div>
  );
};

// ─── Form primitives ─────────────────────────────────────────────────────────

interface AuthFieldProps {
  label: string;
  type?: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete?: string;
  required?: boolean;
  minLength?: number;
  placeholder?: string;
  icon?: React.ReactNode;
  /** Renders a show/hide toggle and swaps the input type. */
  revealable?: boolean;
  hint?: string;
}

/**
 * Floating-label field. The label rides up on focus-or-value, and the whole
 * shell lifts a touch on focus so the active field is obvious without a border
 * colour change doing all the work.
 */
export const AuthField: React.FC<AuthFieldProps> = ({
  label,
  type = "text",
  value,
  onChange,
  autoComplete,
  required,
  minLength,
  placeholder,
  icon,
  revealable = false,
  hint,
}) => {
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const floated = focused || value.length > 0;
  const inputType = revealable ? (revealed ? "text" : "password") : type;

  return (
    <motion.div variants={authRise} className="flex flex-col gap-1.5">
      {/* Fixed height: the label animates `top` in px, and px→px is the only pair
          Framer Motion can actually tween (mixing 9 and "50%" snaps instead). */}
      <motion.div
        animate={{ y: focused ? -2 : 0 }}
        transition={{ type: "spring", stiffness: 320, damping: 24 }}
        className={[
          "relative h-[58px] rounded-2xl border bg-white/[0.03] transition-colors duration-200",
          focused ? "border-blue-400/60 bg-white/[0.06]" : "border-white/[0.08] hover:border-white/[0.16]",
        ].join(" ")}
      >
        {/* Focus glow */}
        <AnimatePresence>
          {focused && (
            <motion.span
              aria-hidden
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="pointer-events-none absolute -inset-px rounded-2xl"
              style={{ boxShadow: "0 0 0 3px rgba(59,130,246,0.16), 0 12px 30px -12px rgba(59,130,246,0.5)" }}
            />
          )}
        </AnimatePresence>

        {icon && (
          <span
            className={`pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 transition-colors ${
              focused ? "text-blue-400" : "text-slate-500"
            }`}
          >
            {icon}
          </span>
        )}

        <motion.label
          className="pointer-events-none absolute font-medium leading-none"
          initial={false}
          animate={{
            // 10 = tucked under the top edge; 24 = vertically centred in 58px.
            top: floated ? 10 : 24,
            left: icon ? 44 : 18,
            fontSize: floated ? 10 : 13.5,
            letterSpacing: floated ? 1.4 : 0,
            color: focused ? "rgb(96,165,250)" : "rgb(100,116,139)",
          }}
          transition={{ type: "spring", stiffness: 400, damping: 30 }}
          style={{ textTransform: floated ? "uppercase" : "none" }}
        >
          {label}
        </motion.label>

        <input
          type={inputType}
          value={value}
          required={required}
          minLength={minLength}
          autoComplete={autoComplete}
          placeholder={floated ? placeholder : ""}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={e => onChange(e.target.value)}
          className={[
            "relative h-full w-full bg-transparent pb-2 pt-6 text-sm text-white outline-none",
            "placeholder:text-slate-600",
            icon ? "pl-11" : "pl-[18px]",
            revealable ? "pr-12" : "pr-4",
          ].join(" ")}
        />

        {revealable && (
          <button
            type="button"
            onClick={() => setRevealed(r => !r)}
            aria-label={revealed ? "Hide password" : "Show password"}
            className="absolute right-3 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition hover:bg-white/[0.06] hover:text-slate-200"
          >
            {revealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        )}
      </motion.div>

      {hint && <p className="pl-1 text-[11px] text-slate-600">{hint}</p>}
    </motion.div>
  );
};

/** Error banner that shakes once on arrival so a repeat failure is still felt. */
export const AuthError: React.FC<{ message: string | null }> = ({ message }) => (
  <AnimatePresence mode="wait">
    {message && (
      <motion.div
        key={message}
        initial={{ opacity: 0, height: 0, x: 0 }}
        animate={{ opacity: 1, height: "auto", x: [0, -9, 8, -5, 0] }}
        exit={{ opacity: 0, height: 0 }}
        transition={{ duration: 0.42, ease: "easeOut" }}
        className="overflow-hidden"
      >
        <div className="flex items-start gap-2.5 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{message}</span>
        </div>
      </motion.div>
    )}
  </AnimatePresence>
);

/** Submit button that morphs label → spinner → check as the request resolves. */
export const AuthSubmit: React.FC<{
  label: string;
  loadingLabel: string;
  loading: boolean;
  succeeded: boolean;
  disabled?: boolean;
}> = ({ label, loadingLabel, loading, succeeded, disabled }) => (
  <motion.button
    variants={authRise}
    type="submit"
    disabled={loading || succeeded || disabled}
    whileHover={loading || succeeded || disabled ? undefined : { scale: 1.015, y: -1 }}
    whileTap={loading || succeeded || disabled ? undefined : { scale: 0.985 }}
    className={[
      "group relative w-full overflow-hidden rounded-2xl px-5 py-3.5 text-sm font-semibold text-white",
      "shadow-lg shadow-blue-900/40 transition-colors",
      succeeded
        ? "bg-gradient-to-r from-emerald-600 to-teal-600"
        : "bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500",
      disabled && !loading && !succeeded ? "opacity-50" : "",
    ].join(" ")}
  >
    {/* Sheen sweep on hover */}
    <span className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-full" />

    <AnimatePresence mode="wait" initial={false}>
      {succeeded ? (
        <motion.span
          key="done"
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          className="flex items-center justify-center gap-2"
        >
          <Check className="h-4 w-4" />
          Welcome
        </motion.span>
      ) : loading ? (
        <motion.span
          key="loading"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          className="flex items-center justify-center gap-2.5"
        >
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
          {loadingLabel}
        </motion.span>
      ) : (
        <motion.span
          key="idle"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          className="flex items-center justify-center gap-2"
        >
          {label}
          <Sparkles className="h-4 w-4 transition-transform group-hover:rotate-12" />
        </motion.span>
      )}
    </AnimatePresence>
  </motion.button>
);

// ─── Shell ───────────────────────────────────────────────────────────────────

interface AuthShellProps {
  eyebrow: string;
  title: React.ReactNode;
  subtitle: string;
  children: React.ReactNode;
  /** Bottom line of the card, e.g. "Already have an account? Sign in". */
  footer: React.ReactNode;
}

const COMMUNITY = ["Ayesha Raza", "Daniel Okafor", "Mina Sato", "Luis Ferreira", "Zohaib Ali", "Priya Nair"];

const AuthShell: React.FC<AuthShellProps> = ({ eyebrow, title, subtitle, children, footer }) => {
  const reduce = useReducedMotion();
  const cardRef = useRef<HTMLDivElement>(null);

  // Page-wide cursor spotlight
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const spotlight = useTransform(
    [mx, my],
    ([x, y]) => `radial-gradient(620px circle at ${x}px ${y}px, rgba(59,130,246,0.13), transparent 62%)`
  );

  // Card tilt, sprung so it settles rather than snapping
  const tiltX = useSpring(useMotionValue(0), { stiffness: 140, damping: 18 });
  const tiltY = useSpring(useMotionValue(0), { stiffness: 140, damping: 18 });

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    mx.set(e.clientX);
    my.set(e.clientY);
    if (reduce) return;
    const b = cardRef.current?.getBoundingClientRect();
    if (!b) return;
    tiltY.set(((e.clientX - b.left) / b.width - 0.5) * 7);
    tiltX.set(((e.clientY - b.top) / b.height - 0.5) * -7);
  };

  const resetTilt = () => {
    tiltX.set(0);
    tiltY.set(0);
  };

  return (
    <div
      onMouseMove={handleMove}
      onMouseLeave={resetTilt}
      className="relative min-h-screen overflow-hidden bg-[#060d1a] text-white lg:h-[100dvh]"
    >
      {/* ── Ambient background ── */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(255,255,255,0.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.6) 1px, transparent 1px)",
            backgroundSize: "58px 58px",
            maskImage: "radial-gradient(ellipse 75% 65% at 50% 30%, black 35%, transparent 100%)",
            WebkitMaskImage: "radial-gradient(ellipse 75% 65% at 50% 30%, black 35%, transparent 100%)",
          }}
        />
        <motion.div
          className="absolute -top-48 left-1/3 h-[620px] w-[900px] -translate-x-1/2 rounded-full bg-blue-900/25 blur-3xl"
          animate={reduce ? undefined : { y: [0, 32, 0], scale: [1, 1.07, 1] }}
          transition={{ duration: 15, repeat: Infinity, ease: "easeInOut" }}
        />
        <motion.div
          className="absolute right-0 top-1/3 h-96 w-96 rounded-full bg-indigo-900/20 blur-3xl"
          animate={reduce ? undefined : { y: [0, -42, 0], x: [0, -22, 0] }}
          transition={{ duration: 18, repeat: Infinity, ease: "easeInOut" }}
        />
        <motion.div
          className="absolute bottom-0 left-1/4 h-80 w-80 rounded-full bg-cyan-900/15 blur-3xl"
          animate={reduce ? undefined : { y: [0, 30, 0], scale: [1, 1.12, 1] }}
          transition={{ duration: 20, repeat: Infinity, ease: "easeInOut" }}
        />
        <motion.div className="absolute inset-0" style={{ background: spotlight }} />
      </div>

      {/* ── Content ──
          Top-aligned, not centred: the form is the reason this page exists, so the
          inputs must be on screen the moment it loads without any scrolling. The
          form column is also first in DOM order, so keyboard and screen-reader
          users reach it before the marketing panel. */}
      <div className="relative mx-auto flex min-h-screen max-w-[1600px] flex-col px-4 pb-4 pt-4 sm:px-6 lg:h-full lg:min-h-0 lg:px-10 lg:pb-3 lg:pt-4">
        {/* Brand */}
        <motion.div
          initial={{ opacity: 0, y: -14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: EASE }}
          className="mb-3 flex items-center justify-between lg:mb-0"
        >
          <Link to="/" className="inline-flex transition hover:opacity-80">
            <Wordmark size={34} />
          </Link>
          <span className="hidden text-[11px] text-slate-700 lg:block">
            © {new Date().getFullYear()} RepoLens AI
          </span>
        </motion.div>

        <div className="grid items-start gap-8 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,460px)_minmax(0,1fr)] lg:items-center lg:gap-16 xl:gap-24">
          {/* ── Form column — first in the DOM and first on screen ── */}
          <motion.div
            ref={cardRef}
            initial={{ opacity: 0, y: 22, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.6, ease: EASE }}
            style={{ rotateX: tiltX, rotateY: tiltY, transformPerspective: 1400 }}
            className="relative order-1 w-full"
          >
            {/* Animated gradient border. The spinning layer must be clipped by a
                rounded, overflow-hidden frame — rotating a card-sized rectangle on
                its own throws its corners well outside the card as a big diamond. */}
            {!reduce && (
              <div
                aria-hidden
                className="pointer-events-none absolute -inset-px overflow-hidden rounded-[28px] opacity-60"
              >
                <motion.div
                  className="absolute left-1/2 top-1/2 aspect-square w-[160%] -translate-x-1/2 -translate-y-1/2"
                  style={{
                    background:
                      "conic-gradient(from 0deg, transparent 0%, rgba(96,165,250,0.75) 12%, transparent 26%, transparent 62%, rgba(34,211,238,0.55) 74%, transparent 88%)",
                  }}
                  animate={{ rotate: 360 }}
                  transition={{ duration: 9, repeat: Infinity, ease: "linear" }}
                />
                {/* Punch the middle out so only a hairline of gradient shows as a border */}
                <div className="absolute inset-px rounded-[27px] bg-[#0b1424]" />
              </div>
            )}

            <div className="relative overflow-hidden rounded-[28px] border border-white/[0.08] bg-gradient-to-br from-[#141f3a]/95 to-[#0b1424]/95 p-6 shadow-2xl shadow-black/60 backdrop-blur-2xl sm:p-7">
              <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-blue-500/15 blur-3xl" />

              <motion.div variants={authStagger} initial="hidden" animate="show" className="relative">
                <motion.p
                  variants={authRise}
                  className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-blue-400"
                >
                  {eyebrow}
                </motion.p>
                <motion.h1 variants={authRise} className="text-[25px] font-bold leading-tight tracking-tight sm:text-[28px]">
                  {title}
                </motion.h1>
                <motion.p variants={authRise} className="mt-1.5 text-[13px] leading-relaxed text-slate-400">
                  {subtitle}
                </motion.p>

                <div className="mt-4">{children}</div>

                <motion.div variants={authRise} className="mt-4 border-t border-white/[0.06] pt-3 text-center text-xs text-slate-500">
                  {footer}
                </motion.div>
              </motion.div>
            </div>

            {/* Trust row sits below the card, so nothing pushes the inputs down */}
            <motion.div
              variants={authRise}
              initial="hidden"
              animate="show"
              className="mt-5 flex items-center gap-3 lg:hidden"
            >
              <AvatarStack names={COMMUNITY.slice(0, 4)} size={26} max={4} />
              <p className="text-[11px] text-slate-500">
                Engineers already mapping their systems with RepoLens AI.
              </p>
            </motion.div>
          </motion.div>

          {/* ── Marketing panel — desktop only, second in DOM order ── */}
          <motion.div
            variants={authStagger}
            initial="hidden"
            animate="show"
            className="order-2 hidden flex-col lg:flex"
          >
            <motion.span
              variants={authRise}
              className="mb-4 lg:mb-[1.6vh] inline-flex w-fit items-center gap-2 rounded-full border border-blue-400/20 bg-blue-500/10 px-3.5 py-1.5 text-xs font-semibold text-blue-300"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Read-only GitHub access · code never stored
            </motion.span>

            <motion.h2
              variants={authRise}
              className="max-w-2xl text-4xl font-bold leading-tight tracking-tight lg:text-[clamp(1.6rem,4.8vh,3rem)]"
            >
              Know what&apos;s wrong with your code,{" "}
              <span className="bg-gradient-to-r from-blue-400 via-cyan-300 to-indigo-400 bg-clip-text text-transparent">
                before it ships
              </span>
              .
            </motion.h2>

            <motion.p variants={authRise} className="mt-3 max-w-xl text-[15px] leading-relaxed text-slate-400 lg:mt-[1.2vh] lg:text-[clamp(0.8rem,1.9vh,0.95rem)]">
              Paste a GitHub URL. AI reviews your whole repository for bugs, security
              holes and architecture flaws, shows the better approach with real code,
              and hands you a prioritized roadmap.
            </motion.p>

            <motion.div variants={authRise} className="mt-6 max-w-xl lg:mt-[2.2vh]">
              <LivingGraphPanel />
            </motion.div>

            <motion.div variants={authRise} className="mt-5 flex items-center gap-4 lg:mt-[1.8vh]">
              <AvatarStack names={COMMUNITY} size={34} max={5} />
              <p className="text-xs leading-relaxed text-slate-500">
                Engineers mapping their architecture
                <br />
                with RepoLens AI today.
              </p>
            </motion.div>
          </motion.div>
        </div>

        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.1 }}
          className="mt-6 text-center text-[11px] text-slate-700 lg:hidden"
        >
          © {new Date().getFullYear()} RepoLens AI
        </motion.p>
      </div>
    </div>
  );
};

export default AuthShell;

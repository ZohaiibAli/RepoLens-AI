/**
 * RepoLens AI — Public Landing Page
 * --------------------------------------
 * First screen every visitor sees. All CTAs route to /login; from there the
 * existing auth → dashboard → scan → graph/timeline/docs flow takes over.
 *
 * The hero is deliberately sized to one viewport (`100svh` minus the navbar) so
 * the pitch, the CTAs, and the live graph all land without a scroll. Everything
 * below the hero is what scroll is for.
 *
 * @tech  React 18 · TypeScript · Tailwind CSS · Framer Motion
 */

import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  animate,
  motion,
  useInView,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type Variants,
} from "framer-motion";
import {
  GitBranch,
  Network,
  ShieldAlert,
  History,
  FileText,
  ArrowRight,
  Sparkles,
  ChevronDown,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { AvatarStack } from "../components/ui/Avatar";
import { LogoMark, Wordmark } from "../components/ui/Logo";

function scrollToId(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
}

const EASE = [0.16, 1, 0.3, 1] as const;

// ─── Motion variants ───────────────────────────────────────────────────────

const fadeUp: Variants = {
  hidden: { opacity: 0, y: 28 },
  show: { opacity: 1, y: 0, transition: { duration: 0.7, ease: EASE } },
};

const stagger: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.12, delayChildren: 0.05 } },
};

const charVariant: Variants = {
  hidden: { opacity: 0, y: 26, rotateX: -70, filter: "blur(8px)" },
  show: {
    opacity: 1,
    y: 0,
    rotateX: 0,
    filter: "blur(0px)",
    transition: { duration: 0.65, ease: EASE },
  },
};

const charStagger: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.022, delayChildren: 0.18 } },
};

// ─── Small shared bits ──────────────────────────────────────────────────────

const PulsingDot: React.FC<{ className?: string }> = ({ className = "bg-blue-400" }) => (
  <span className="relative flex h-2 w-2">
    <span className={`absolute inline-flex h-full w-full animate-ping rounded-full ${className} opacity-60`} />
    <span className={`relative inline-flex h-2 w-2 rounded-full ${className}`} />
  </span>
);

/** Counts from 0 to `to` the first time it scrolls into view, then holds. */
const CountUp: React.FC<{ to: number; suffix?: string; duration?: number }> = ({
  to,
  suffix = "",
  duration = 1.6,
}) => {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  const mv = useMotionValue(0);
  const [display, setDisplay] = useState(0);
  const reduce = useReducedMotion();

  useMotionValueEvent(mv, "change", v => setDisplay(Math.round(v)));

  useEffect(() => {
    if (!inView) return;
    if (reduce) {
      setDisplay(to);
      return;
    }
    const controls = animate(mv, to, { duration, ease: "easeOut" });
    return () => controls.stop();
  }, [inView, to, duration, mv, reduce]);

  return (
    <span ref={ref} className="tabular-nums">
      {display}
      {suffix}
    </span>
  );
};

/** Button that leans toward the cursor while hovered, then springs back. */
const MagneticButton: React.FC<{
  onClick: () => void;
  className?: string;
  children: React.ReactNode;
  strength?: number;
}> = ({ onClick, className = "", children, strength = 0.28 }) => {
  const ref = useRef<HTMLButtonElement>(null);
  const reduce = useReducedMotion();
  const x = useSpring(useMotionValue(0), { stiffness: 260, damping: 18 });
  const y = useSpring(useMotionValue(0), { stiffness: 260, damping: 18 });

  const handleMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (reduce) return;
    const b = ref.current?.getBoundingClientRect();
    if (!b) return;
    x.set((e.clientX - (b.left + b.width / 2)) * strength);
    y.set((e.clientY - (b.top + b.height / 2)) * strength);
  };

  const reset = () => {
    x.set(0);
    y.set(0);
  };

  return (
    <motion.button
      ref={ref}
      onClick={onClick}
      onMouseMove={handleMove}
      onMouseLeave={reset}
      style={{ x, y }}
      whileTap={{ scale: 0.96 }}
      className={className}
    >
      {children}
    </motion.button>
  );
};

/**
 * Cycles a set of words in place, sizing the slot to the longest so the rest of
 * the headline never reflows as it swaps.
 */
const ROTATING = ["security audit.", "bug report.", "architecture review.", "fix-it roadmap."];

const RotatingWord: React.FC = () => {
  const [i, setI] = useState(0);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (reduce) return;
    const t = setInterval(() => setI(prev => (prev + 1) % ROTATING.length), 2800);
    return () => clearInterval(t);
  }, [reduce]);

  return (
    // Every phrase stays mounted so the slot can cross-fade, which means all four
    // are in the accessibility tree at once. Hide the whole thing from assistive
    // tech — the h1's aria-label already carries the real, readable sentence.
    // bg-clip-text only paints inside the element's box, and the h1's tight
    // line-height leaves descenders (g, p, y) outside it. The bottom padding
    // makes room for them; the matching negative margin keeps the layout put.
    <span aria-hidden className="relative -mb-[0.15em] inline-grid align-bottom">
      {/* Invisible sizer: reserves the width of the longest option */}
      <span className="col-start-1 row-start-1 invisible whitespace-nowrap pb-[0.15em]">
        {ROTATING.reduce((a, b) => (b.length > a.length ? b : a))}
      </span>
      {ROTATING.map((word, idx) => (
        <motion.span
          key={word}
          className="col-start-1 row-start-1 whitespace-nowrap pb-[0.15em] bg-gradient-to-r from-blue-400 via-cyan-300 to-indigo-400 bg-clip-text text-left text-transparent"
          initial={false}
          animate={
            idx === i
              ? { opacity: 1, y: 0, filter: "blur(0px)" }
              : { opacity: 0, y: idx < i ? -22 : 22, filter: "blur(7px)" }
          }
          transition={{ duration: 0.55, ease: EASE }}
        >
          {word}
        </motion.span>
      ))}
    </span>
  );
};

// ─── Animated background (orbs + grid + cursor spotlight) ──────────────────

const AmbientBackground: React.FC<{
  mvX: ReturnType<typeof useMotionValue<number>>;
  mvY: ReturnType<typeof useMotionValue<number>>;
}> = ({ mvX, mvY }) => {
  const spotlight = useTransform(
    [mvX, mvY],
    ([x, y]) => `radial-gradient(600px circle at ${x}px ${y}px, rgba(59,130,246,0.14), transparent 60%)`
  );

  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden">
      <div className="absolute inset-0 bg-[#060d1a]" />
      {/* Grid */}
      <div
        className="absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(255,255,255,0.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.6) 1px, transparent 1px)",
          backgroundSize: "56px 56px",
          maskImage: "radial-gradient(ellipse 80% 60% at 50% 0%, black 40%, transparent 100%)",
          WebkitMaskImage: "radial-gradient(ellipse 80% 60% at 50% 0%, black 40%, transparent 100%)",
        }}
      />
      {/* Floating gradient orbs */}
      <motion.div
        className="absolute -top-40 left-1/2 h-[600px] w-[900px] -translate-x-1/2 rounded-full bg-blue-900/25 blur-3xl"
        animate={{ y: [0, 30, 0], scale: [1, 1.06, 1] }}
        transition={{ duration: 14, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="absolute top-1/3 right-0 h-96 w-96 rounded-full bg-indigo-900/20 blur-3xl"
        animate={{ y: [0, -40, 0], x: [0, -20, 0] }}
        transition={{ duration: 16, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="absolute bottom-0 left-1/4 h-80 w-80 rounded-full bg-cyan-900/15 blur-3xl"
        animate={{ y: [0, 30, 0], scale: [1, 1.1, 1] }}
        transition={{ duration: 18, repeat: Infinity, ease: "easeInOut" }}
      />
      {/* Cursor spotlight */}
      <motion.div className="absolute inset-0" style={{ background: spotlight }} />
    </div>
  );
};

// ─── Hero "living graph" visual ─────────────────────────────────────────────

const NODES = [
  { id: "ui", x: 46, y: 58, r: 11, color: "#22d3ee", label: "UI", health: 96 },
  { id: "api", x: 178, y: 28, r: 13, color: "#60a5fa", label: "API", health: 91 },
  { id: "svc", x: 178, y: 148, r: 13, color: "#818cf8", label: "Service", health: 88 },
  { id: "db", x: 318, y: 58, r: 12, color: "#34d399", label: "Database", health: 94 },
  { id: "cache", x: 318, y: 172, r: 9, color: "#fbbf24", label: "Cache", health: 82 },
];

const EDGES: { from: string; to: string; kind: "sync" | "data" }[] = [
  { from: "ui", to: "api", kind: "sync" },
  { from: "api", to: "svc", kind: "sync" },
  { from: "svc", to: "db", kind: "data" },
  { from: "svc", to: "cache", kind: "data" },
  { from: "api", to: "db", kind: "data" },
];

const nodeById = Object.fromEntries(NODES.map(n => [n.id, n]));

const curveFor = (a: typeof NODES[number], b: typeof NODES[number]) => {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2 - Math.abs(b.x - a.x) * 0.17;
  return `M ${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}`;
};

/**
 * The product demoing itself: edges draw in, requests ride the edges, a scan
 * sweep passes over the board, and the card tilts with the cursor in real 3D.
 */
const LiveGraphVisual: React.FC = () => {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const [hovered, setHovered] = useState<string | null>(null);

  const rx = useMotionValue(0);
  const ry = useMotionValue(0);
  const srx = useSpring(rx, { stiffness: 120, damping: 14 });
  const sry = useSpring(ry, { stiffness: 120, damping: 14 });

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (reduce) return;
    const bounds = ref.current?.getBoundingClientRect();
    if (!bounds) return;
    const px = (e.clientX - bounds.left) / bounds.width - 0.5;
    const py = (e.clientY - bounds.top) / bounds.height - 0.5;
    ry.set(px * 16);
    rx.set(py * -16);
  };

  const handleLeave = () => {
    rx.set(0);
    ry.set(0);
    setHovered(null);
  };

  const active = hovered ? nodeById[hovered] : null;

  return (
    <motion.div
      ref={ref}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      style={{ rotateX: srx, rotateY: sry, transformPerspective: 1200, transformStyle: "preserve-3d" }}
      className="relative rounded-2xl border border-blue-400/20 bg-gradient-to-br from-[#16213e] to-[#0f1a32] p-6 shadow-2xl shadow-black/50"
    >
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-blue-400/50 to-transparent" />

      {/* Floating status chip, pushed forward in Z so the tilt reads as depth */}
      <motion.div
        style={{ transform: "translateZ(52px)" }}
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1.5, duration: 0.6, ease: EASE }}
        className="absolute -right-3 -top-3 z-20 flex items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-[#0b1f1a]/95 px-3 py-1.5 text-[10px] font-semibold text-emerald-300 shadow-xl shadow-black/50 backdrop-blur"
      >
        <PulsingDot className="bg-emerald-400" />
        0 critical
      </motion.div>

      <div className="mb-4 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-widest text-slate-400">
          Live Architecture Graph
        </span>
        <span className="flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-400 ring-1 ring-emerald-500/20">
          <PulsingDot className="bg-emerald-400" />
          Healthy
        </span>
      </div>

      <div className="relative" style={{ transform: "translateZ(28px)" }}>
        <svg viewBox="0 0 370 210" className="h-44 w-full overflow-visible sm:h-56">
          <defs>
            {EDGES.map(e => (
              <path
                key={`def-${e.from}-${e.to}`}
                id={`hero-edge-${e.from}-${e.to}`}
                d={curveFor(nodeById[e.from], nodeById[e.to])}
                fill="none"
              />
            ))}
            <linearGradient id="heroSweep" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#22d3ee" stopOpacity="0" />
              <stop offset="50%" stopColor="#22d3ee" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
            </linearGradient>
            {/* Keeps the sweep inside the board — the svg is overflow-visible so the
                node labels aren't clipped, which would otherwise let the sweep run
                past the card edge as a stray bar. */}
            <clipPath id="heroBoard">
              <rect x="0" y="0" width="370" height="210" />
            </clipPath>
          </defs>

          {/* Scan sweep — reads as the analyser passing over the system */}
          {!reduce && (
            <motion.rect
              x="0"
              width="370"
              height="34"
              fill="url(#heroSweep)"
              clipPath="url(#heroBoard)"
              initial={{ y: -40 }}
              animate={{ y: [-40, 210] }}
              transition={{ duration: 4.2, repeat: Infinity, ease: "easeInOut", repeatDelay: 1.8 }}
            />
          )}

          {/* Edges */}
          {EDGES.map((e, i) => {
            const dim = hovered !== null && e.from !== hovered && e.to !== hovered;
            return (
              <motion.path
                key={`${e.from}-${e.to}`}
                d={curveFor(nodeById[e.from], nodeById[e.to])}
                fill="none"
                stroke={e.kind === "data" ? "rgba(129,140,248,0.5)" : "rgba(96,165,250,0.55)"}
                strokeWidth={1.6}
                strokeDasharray={e.kind === "data" ? "7,4" : undefined}
                initial={{ pathLength: 0, opacity: 0 }}
                animate={{ pathLength: 1, opacity: dim ? 0.15 : 1 }}
                transition={{
                  pathLength: { duration: 1.1, delay: 0.3 + i * 0.16, ease: "easeInOut" },
                  opacity: { duration: 0.3 },
                }}
              />
            );
          })}

          {/* Request packets riding each edge */}
          {!reduce &&
            EDGES.map((e, i) => (
              <circle key={`pk-${e.from}-${e.to}`} r="2.8" fill="#93c5fd">
                <animateMotion dur={`${2.4 + i * 0.35}s`} repeatCount="indefinite" begin={`${1.5 + i * 0.28}s`}>
                  <mpath href={`#hero-edge-${e.from}-${e.to}`} />
                </animateMotion>
                <animate
                  attributeName="opacity"
                  values="0;1;1;0"
                  dur={`${2.4 + i * 0.35}s`}
                  repeatCount="indefinite"
                  begin={`${1.5 + i * 0.28}s`}
                />
              </circle>
            ))}

          {/* Nodes */}
          {NODES.map((n, i) => {
            const dim = hovered !== null && hovered !== n.id;
            return (
              <g
                key={n.id}
                onMouseEnter={() => setHovered(n.id)}
                onMouseLeave={() => setHovered(null)}
                style={{ cursor: "pointer" }}
              >
                {/* The pulse ring's `initial` is required, not optional: with only
                    keyframes in `animate`, Framer Motion can't resolve a starting
                    radius and writes r="undefined" on the first render pass. A static
                    r attribute alone does not prevent it — the render overwrites it. */}
                {!reduce && (
                  <motion.circle
                    cx={n.x}
                    cy={n.y}
                    r={n.r + 4}
                    fill={n.color}
                    opacity={0.16}
                    initial={{ r: n.r + 4 }}
                    animate={{ r: [n.r + 4, n.r + 12, n.r + 4] }}
                    transition={{ duration: 2.8, repeat: Infinity, delay: i * 0.3, ease: "easeInOut" }}
                  />
                )}
                <motion.circle
                  cx={n.x}
                  cy={n.y}
                  r={n.r}
                  fill={n.color}
                  initial={{ r: 0, opacity: 0 }}
                  animate={{ r: hovered === n.id ? n.r + 3 : n.r, opacity: dim ? 0.3 : 1 }}
                  transition={{
                    r: { duration: 0.45, delay: hovered ? 0 : 0.15 * i, ease: "backOut" },
                    opacity: { duration: 0.25 },
                  }}
                />
                <circle cx={n.x} cy={n.y} r={n.r * 0.4} fill="#070d1a" opacity="0.7" />
                {/* Generous invisible hit area — the dots themselves are tiny */}
                <circle cx={n.x} cy={n.y} r={n.r + 12} fill="transparent" />
                <text
                  x={n.x}
                  y={n.y + n.r + 16}
                  textAnchor="middle"
                  className="fill-slate-400"
                  style={{ fontSize: 9, fontWeight: 600, opacity: dim ? 0.35 : 1 }}
                >
                  {n.label}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Hover readout — replaces the static caption with the hovered component */}
        <div className="pointer-events-none absolute inset-x-0 -bottom-1 flex justify-center">
          <motion.div
            initial={false}
            animate={{ opacity: active ? 1 : 0, y: active ? 0 : 6 }}
            transition={{ duration: 0.22 }}
            className="rounded-full border border-white/[0.1] bg-[#0b1424]/95 px-3 py-1 text-[10px] font-medium text-slate-300 backdrop-blur"
          >
            {active ? `${active.label} · health ${active.health}%` : ""}
          </motion.div>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3 border-t border-white/[0.06] pt-4">
        {[
          { label: "Components", value: 5, suffix: "" },
          { label: "Dependencies", value: 5, suffix: "" },
          { label: "Health", value: 92, suffix: "%" },
        ].map(stat => (
          <div key={stat.label} className="text-center">
            <p className="text-lg font-bold text-white">
              <CountUp to={stat.value} suffix={stat.suffix} />
            </p>
            <p className="text-[10px] uppercase tracking-wide text-slate-500">{stat.label}</p>
          </div>
        ))}
      </div>
    </motion.div>
  );
};

// ─── Nav ─────────────────────────────────────────────────────────────────────

const Nav: React.FC<{ authed: boolean; onPrimary: () => void }> = ({ authed, onPrimary }) => {
  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 220, damping: 34, restDelta: 0.001 });

  return (
    <motion.header
      initial={{ opacity: 0, y: -16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: "easeOut" }}
      className="sticky top-0 z-50 w-full border-b border-white/[0.06] bg-[#080e1a]/80 backdrop-blur-xl"
    >
      <div className="relative mx-auto flex h-16 max-w-screen-2xl items-center justify-between px-4 sm:px-8">
        <Wordmark size={34} />

        {/* Center: section links — absolutely centered regardless of side content width */}
        <div className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-1 sm:flex">
          <button
            onClick={() => scrollToId("features")}
            className="rounded-lg px-3 py-2 text-sm font-medium text-slate-400 transition hover:text-white"
          >
            Features
          </button>
          <button
            onClick={() => scrollToId("how-it-works")}
            className="rounded-lg px-3 py-2 text-sm font-medium text-slate-400 transition hover:text-white"
          >
            How It Works
          </button>
        </div>

        <motion.button
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.97 }}
          onClick={onPrimary}
          className="rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-lg shadow-blue-900/40 transition hover:from-blue-500 hover:to-indigo-500 sm:px-4 sm:py-2 sm:text-sm"
        >
          {authed ? "Dashboard" : "Sign In"}
        </motion.button>
      </div>

      {/* Reading-progress rail */}
      <motion.div
        style={{ scaleX: progress }}
        className="absolute inset-x-0 bottom-0 h-px origin-left bg-gradient-to-r from-blue-500 via-cyan-400 to-indigo-500"
      />
    </motion.header>
  );
};

// ─── Hero ────────────────────────────────────────────────────────────────────

const HERO_LEAD = "Turn your repository into a";
const HERO_TRUST = ["Ayesha Raza", "Daniel Okafor", "Mina Sato", "Luis Ferreira", "Priya Nair"];

const Hero: React.FC<{ authed: boolean; onPrimary: () => void }> = ({ authed, onPrimary }) => {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();

  // Scroll-linked parallax: the hero recedes as the page moves past it, so the
  // transition into the feature grid feels like depth rather than a cut.
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const copyY = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 90]);
  const visualY = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 170]);
  const heroOpacity = useTransform(scrollYProgress, [0, 0.75], [1, reduce ? 1 : 0]);
  const heroScale = useTransform(scrollYProgress, [0, 1], [1, reduce ? 1 : 0.94]);

  return (
    // One viewport tall, minus the 4rem navbar. `svh` rather than `vh` so mobile
    // browser chrome doesn't push the graph card below the fold.
    <section
      ref={ref}
      className="relative mx-auto flex min-h-[calc(100svh-4rem)] max-w-screen-2xl flex-col items-center justify-center gap-8 px-4 py-6 sm:px-8 lg:flex-row lg:gap-12 lg:py-8 xl:gap-16"
    >
      <motion.div
        style={{ y: copyY, opacity: heroOpacity, scale: heroScale }}
        initial="hidden"
        animate="show"
        variants={stagger}
        className="flex max-w-xl flex-1 flex-col items-center text-center lg:items-start lg:text-left"
      >
        <motion.span
          variants={fadeUp}
          className="mb-4 flex items-center gap-2 rounded-full border border-blue-400/20 bg-blue-500/10 px-3.5 py-1.5 text-[11px] font-semibold text-blue-300 sm:text-xs"
        >
          <PulsingDot />
          AI-powered repository intelligence
        </motion.span>

        {/* Character-level headline, then a rotating closing phrase.
            Splitting into per-character spans strips the real word boundaries from
            the accessibility tree ("Seeyourcodebaseasa"), so the readable sentence
            lives on aria-label and the animated glyphs are hidden from readers. */}
        <h1
          aria-label={`${HERO_LEAD} ${ROTATING[0]}`}
          className="text-[30px] font-bold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-[52px] xl:text-6xl"
        >
          <motion.span
            aria-hidden
            variants={charStagger}
            initial="hidden"
            animate="show"
            className="inline-block"
            style={{ perspective: 700 }}
          >
            {HERO_LEAD.split(" ").map((word, wi) => (
              <span key={wi} className="mr-[0.28em] inline-block whitespace-nowrap">
                {word.split("").map((ch, ci) => (
                  <motion.span key={ci} variants={charVariant} className="inline-block">
                    {ch}
                  </motion.span>
                ))}
              </span>
            ))}
          </motion.span>
          <br />
          <motion.span
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.85, duration: 0.5 }}
            className="inline-block"
          >
            <RotatingWord />
          </motion.span>
        </h1>

        {/* Dropped on short stacked screens — five lines of body copy is the
            cheapest thing to lose when the whole hero has to fit one viewport. */}
        <motion.p
          variants={fadeUp}
          className="mt-4 max-w-lg text-[15px] text-slate-400 [@media(max-height:700px)_and_(max-width:1023px)]:hidden sm:text-lg"
        >
          Paste a public GitHub URL. RepoLens AI reads the whole project, finds bugs,
          security vulnerabilities and performance problems, explains why each matters,
          and shows the better code — with an AI assistant to talk it through.
        </motion.p>

        {/* Row, not a column, on mobile too — stacking these costs ~70px of the
            single-screen budget and pushes the graph card off the fold. */}
        <motion.div variants={fadeUp} className="mt-6 flex flex-row gap-3 sm:gap-4">
          <MagneticButton
            onClick={onPrimary}
            className="group relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-3 text-[13px] font-semibold text-white shadow-lg shadow-blue-900/40 transition-shadow hover:shadow-[0_20px_45px_-12px_rgba(59,130,246,0.6)] sm:px-7 sm:py-3.5 sm:text-sm"
          >
            <span className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
            <span className="relative">{authed ? "Dashboard" : "Get Started Free"}</span>
            <ArrowRight className="relative h-4 w-4 transition group-hover:translate-x-1" />
          </MagneticButton>

          <MagneticButton
            onClick={() => scrollToId("how-it-works")}
            strength={0.18}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.04] px-5 py-3 text-[13px] font-semibold text-slate-200 transition hover:bg-white/[0.08] sm:px-7 sm:py-3.5 sm:text-sm"
          >
            See How It Works
          </MagneticButton>
        </motion.div>

        {/* Social proof — distinct generated avatars, no stock photos.
            Hidden on the shortest screens so the graph card keeps its place. */}
        <motion.div variants={fadeUp} className="mt-6 hidden items-center gap-3 sm:flex">
          <AvatarStack names={HERO_TRUST} size={30} max={5} />
          <p className="text-xs text-slate-500">
            Engineers already mapping their systems
          </p>
        </motion.div>

        <motion.div
          variants={fadeUp}
          className="mt-5 hidden flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-slate-500 sm:flex lg:justify-start"
        >
          {["Security & Bugs", "Improved Code", "Architecture Review", "Prioritized Roadmap"].map(chip => (
            <span key={chip} className="flex items-center gap-1.5">
              <span className="h-1 w-1 rounded-full bg-slate-600" />
              {chip}
            </span>
          ))}
        </motion.div>
      </motion.div>

      <motion.div
        style={{ y: visualY, opacity: heroOpacity }}
        initial={{ opacity: 0, y: 40, scale: 0.94 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.8, delay: 0.3, ease: EASE }}
        // Below `lg` the hero stacks, so on a short phone the graph card is what
        // pushes past the fold. Wide-but-short laptops keep it: there the layout is
        // side-by-side and the card costs no vertical space.
        className="w-full max-w-sm flex-1 [@media(max-height:700px)_and_(max-width:1023px)]:hidden sm:max-w-md"
      >
        <LiveGraphVisual />
      </motion.div>

      {/* Scroll cue */}
      <motion.button
        onClick={() => scrollToId("features")}
        aria-label="Scroll to features"
        style={{ opacity: heroOpacity }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1.8, duration: 0.6 }}
        className="absolute bottom-2 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-1 text-slate-600 transition hover:text-slate-300 lg:flex"
      >
        <span className="text-[10px] uppercase tracking-[0.25em]">Scroll</span>
        <motion.span
          animate={reduce ? undefined : { y: [0, 5, 0] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
        >
          <ChevronDown className="h-4 w-4" />
        </motion.span>
      </motion.button>
    </section>
  );
};

// ─── Feature grid ────────────────────────────────────────────────────────────

const FEATURES = [
  { icon: ShieldAlert, title: "Security & Bug Detection", desc: "Static rules, a live vulnerability database and AI review find injection, leaked secrets, unsafe dependencies and logic errors — each tied to the exact line." },
  { icon: Sparkles, title: "Better Code, Not Just Warnings", desc: "Every finding explains why it matters and what to do instead. One click generates the improved code for it." },
  { icon: Network, title: "Architecture & Scalability Review", desc: "Judges your structure, folder layout, dependencies and readiness to scale, with concrete restructuring suggestions." },
  { icon: FileText, title: "Prioritized Roadmap", desc: "Everything is ordered into phases — secure first, then reliability, performance and scale — so you know what to do Monday morning." },
  { icon: History, title: "AI Assistant for Your Repo", desc: "Ask why something is a problem, request a fix, or plan a refactor. Answers are grounded in your real files, not generic advice." },
  { icon: GitBranch, title: "Verified, Not Fabricated", desc: "Every AI finding is checked against the real code before you see it. Secrets are masked before any model sees your source." },
];

const FeatureGrid: React.FC = () => (
  <section id="features" className="relative mx-auto max-w-screen-2xl scroll-mt-20 px-4 py-24 sm:px-8">
    <motion.div
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.3 }}
      variants={stagger}
      className="mb-14 text-center"
    >
      <motion.p variants={fadeUp} className="mb-2 text-xs font-semibold uppercase tracking-widest text-blue-500">
        Capabilities
      </motion.p>
      <motion.h2 variants={fadeUp} className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
        Everything you need to understand a codebase
      </motion.h2>
    </motion.div>

    <motion.div
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.15 }}
      variants={stagger}
      className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
    >
      {FEATURES.map(f => (
        <motion.div
          key={f.title}
          variants={fadeUp}
          whileHover={{ y: -6, borderColor: "rgba(96,165,250,0.4)" }}
          className="group relative overflow-hidden rounded-2xl border border-blue-400/20 bg-gradient-to-br from-[#16213e] to-[#1a2a50] p-6 shadow-2xl shadow-black/40 transition-colors"
        >
          <div className="pointer-events-none absolute -right-6 -top-6 h-28 w-28 rounded-full bg-blue-500/15 blur-2xl transition group-hover:bg-blue-400/30" />
          <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-blue-500/10 text-blue-400 ring-1 ring-blue-500/20">
            <f.icon className="h-5 w-5" />
          </div>
          <h3 className="mb-2 text-base font-semibold text-white">{f.title}</h3>
          <p className="text-sm leading-relaxed text-slate-400">{f.desc}</p>
        </motion.div>
      ))}
    </motion.div>
  </section>
);

// ─── How it works ────────────────────────────────────────────────────────────

const STEPS = [
  { n: "01", title: "Connect a repository", desc: "Paste a public GitHub URL and branch. That's the entire setup." },
  { n: "02", title: "AI reads the whole project", desc: "Source is analyzed in memory: static checks, dependency audit, and a deep AI code review." },
  { n: "03", title: "Fix what matters first", desc: "Findings with improved code, an architecture review, and a roadmap — plus an assistant to help you act." },
];

const HowItWorks: React.FC = () => {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.8", "end 0.4"] });
  const lineScale = useTransform(scrollYProgress, [0, 1], [0, 1]);

  return (
    <section id="how-it-works" ref={ref} className="relative mx-auto max-w-screen-2xl scroll-mt-20 px-4 py-24 sm:px-8">
      <motion.div
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, amount: 0.4 }}
        variants={stagger}
        className="mb-16 text-center"
      >
        <motion.p variants={fadeUp} className="mb-2 text-xs font-semibold uppercase tracking-widest text-blue-500">
          Process
        </motion.p>
        <motion.h2 variants={fadeUp} className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
          From GitHub URL to fix-it plan in minutes
        </motion.h2>
      </motion.div>

      <div className="relative">
        <div className="absolute left-0 right-0 top-6 hidden h-px bg-white/[0.08] sm:block" />
        <motion.div
          style={{ scaleX: lineScale }}
          className="absolute left-0 right-0 top-6 hidden h-px origin-left bg-gradient-to-r from-blue-500 via-indigo-500 to-cyan-400 sm:block"
        />

        <motion.div
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, amount: 0.3 }}
          variants={stagger}
          className="grid grid-cols-1 gap-10 sm:grid-cols-3"
        >
          {STEPS.map(step => (
            <motion.div key={step.n} variants={fadeUp} className="relative flex flex-col items-center text-center sm:items-start sm:text-left">
              <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-sm font-bold text-white shadow-lg shadow-blue-900/40 ring-4 ring-[#060d1a]">
                {step.n}
              </div>
              <h3 className="mb-2 text-lg font-semibold text-white">{step.title}</h3>
              <p className="text-sm text-slate-400">{step.desc}</p>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  );
};

// ─── Final CTA ───────────────────────────────────────────────────────────────

const FinalCta: React.FC<{ authed: boolean; onPrimary: () => void }> = ({ authed, onPrimary }) => (
  <section className="mx-auto max-w-screen-2xl px-4 pb-24 sm:px-8">
    <motion.div
      initial={{ opacity: 0, y: 30, scale: 0.98 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.5 }}
      transition={{ duration: 0.7, ease: EASE }}
      className="relative overflow-hidden rounded-3xl border border-blue-400/20 bg-gradient-to-br from-[#16213e] to-[#0f1a32] px-8 py-16 text-center shadow-2xl shadow-black/50"
    >
      <div className="pointer-events-none absolute -left-10 -top-10 h-64 w-64 rounded-full bg-blue-500/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-10 -right-10 h-64 w-64 rounded-full bg-indigo-500/15 blur-3xl" />
      <div className="relative">
        <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
          Ready to see what your code is hiding?
        </h2>
        <p className="mx-auto mt-4 max-w-md text-slate-400">
          Free to start. Just a public GitHub repository.
        </p>
        <motion.button
          whileHover={{ scale: 1.05, boxShadow: "0 20px 40px -12px rgba(59,130,246,0.55)" }}
          whileTap={{ scale: 0.96 }}
          onClick={onPrimary}
          className="group mt-8 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-8 py-3.5 text-sm font-semibold text-white shadow-lg shadow-blue-900/40 transition"
        >
          {authed ? "Dashboard" : "Get Started Free"}
          <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
        </motion.button>
      </div>
    </motion.div>
  </section>
);

// ─── Footer ──────────────────────────────────────────────────────────────────

const Footer: React.FC = () => (
  <footer className="relative border-t border-white/[0.06] px-4 py-10 sm:px-8">
    <div className="mx-auto flex max-w-screen-2xl flex-col items-center justify-between gap-4 sm:flex-row">
      <div className="flex items-center gap-2.5">
        <LogoMark size={28} />
        <span className="text-sm font-semibold text-slate-300">RepoLens AI</span>
      </div>
      <p className="text-xs text-slate-600">&copy; {new Date().getFullYear()} RepoLens AI</p>
    </div>
  </footer>
);

// ─── Page ────────────────────────────────────────────────────────────────────

const Landing: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const authed = !!user;

  const mvX = useMotionValue(0);
  const mvY = useMotionValue(0);

  const handlePageMove = (e: React.MouseEvent<HTMLDivElement>) => {
    mvX.set(e.clientX);
    mvY.set(e.clientY);
  };

  const goPrimary = () => navigate(authed ? "/dashboard" : "/login");

  return (
    <div onMouseMove={handlePageMove} className="relative min-h-screen text-white">
      <AmbientBackground mvX={mvX} mvY={mvY} />
      <div className="relative">
        <Nav authed={authed} onPrimary={goPrimary} />
        <Hero authed={authed} onPrimary={goPrimary} />
        <FeatureGrid />
        <HowItWorks />
        <FinalCta authed={authed} onPrimary={goPrimary} />
        <Footer />
      </div>
    </div>
  );
};

export default Landing;

/**
 * Code Chronicle — Avatar system
 * --------------------------------------------
 * One deterministic identity for a person across the whole app: the same name
 * always produces the same colours and the same generated artwork, so a commit
 * author in the timeline is recognisably the same entity as the account chip in
 * the navbar.
 *
 * Four visual variants, each for a different job:
 *   • initials  — account chip / anywhere the real name is also on screen
 *   • identicon — generated symmetric block pattern; good for many rows at once
 *   • orbit     — a tiny node-graph portrait, on-theme for this product
 *   • glyph     — abstract mesh blob for decorative / anonymous faces
 *
 * @tech React 18 · TypeScript · Tailwind CSS · Framer Motion
 */

import React from "react";
import { motion } from "framer-motion";

export type AvatarVariant = "initials" | "identicon" | "orbit" | "glyph";
export type AvatarStatus = "online" | "busy" | "idle" | "offline";

interface AvatarProps {
  /** Display name — drives both the initials and the deterministic palette. */
  name: string;
  variant?: AvatarVariant;
  /** Rendered size in px. Everything inside scales from this. */
  size?: number;
  /** Adds a coloured presence ring in the bottom-right corner. */
  status?: AvatarStatus;
  /** Adds a subtle idle float/pulse. Off by default so lists stay calm. */
  animated?: boolean;
  className?: string;
  title?: string;
}

// ─── Deterministic identity ──────────────────────────────────────────────────
// A stable 32-bit hash of the name. Same input → same colours forever, with no
// state to store and nothing to fetch.

function hashName(name: string): number {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) {
    h ^= name.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Two hues 40–70° apart on the wheel, pinned to the product's blue/indigo/cyan/
 * violet arc so generated avatars never clash with the rest of the UI.
 */
function paletteFor(name: string) {
  const h = hashName(name);
  const base = 190 + (h % 90);          // 190–280: cyan → blue → indigo → violet
  const partner = base + 40 + (h % 30); // a related, not random, second hue
  return {
    hash: h,
    from: `hsl(${base} 85% 60%)`,
    to: `hsl(${partner} 75% 52%)`,
    soft: `hsla(${base} 85% 60% / 0.28)`,
    ink: `hsl(${base} 90% 88%)`,
  };
}

export function initialsFor(name: string): string {
  const clean = (name || "").trim();
  if (!clean) return "??";
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const STATUS_COLOR: Record<AvatarStatus, string> = {
  online: "bg-emerald-400",
  busy: "bg-rose-400",
  idle: "bg-amber-400",
  offline: "bg-slate-500",
};

// ─── Variant renderers ───────────────────────────────────────────────────────

/** Gradient plate with initials. */
const InitialsFace: React.FC<{ name: string; size: number }> = ({ name, size }) => {
  const p = paletteFor(name);
  return (
    <div
      className="flex h-full w-full items-center justify-center rounded-full font-bold text-white"
      style={{
        background: `linear-gradient(135deg, ${p.from}, ${p.to})`,
        fontSize: Math.max(9, size * 0.38),
        letterSpacing: "0.02em",
      }}
    >
      {initialsFor(name)}
    </div>
  );
};

/**
 * 5×5 identicon, mirrored across the vertical axis so it reads as a "face"
 * rather than noise. Only the left 3 columns are generated; the rest is a mirror.
 */
const IdenticonFace: React.FC<{ name: string; size: number }> = ({ name, size }) => {
  const p = paletteFor(name);
  const cells: React.ReactNode[] = [];

  for (let col = 0; col < 3; col++) {
    for (let row = 0; row < 5; row++) {
      // One bit of the hash per cell position.
      const on = ((p.hash >> (col * 5 + row)) & 1) === 1;
      if (!on) continue;
      const fill = (col + row) % 2 === 0 ? p.from : p.to;
      cells.push(<rect key={`${col}-${row}`} x={col} y={row} width={1} height={1} fill={fill} />);
      if (col < 2) {
        cells.push(<rect key={`m-${col}-${row}`} x={4 - col} y={row} width={1} height={1} fill={fill} />);
      }
    }
  }

  return (
    <svg viewBox="0 0 5 5" width={size} height={size} className="rounded-full" shapeRendering="crispEdges">
      <rect x="0" y="0" width="5" height="5" fill="#0b1424" />
      {cells}
    </svg>
  );
};

/**
 * A miniature dependency graph — three satellites on a ring around a core, with
 * the ring angle and satellite count both derived from the name. On-brand for a
 * product whose whole subject is architecture graphs.
 */
const OrbitFace: React.FC<{ name: string; size: number; animated: boolean }> = ({
  name,
  size,
  animated,
}) => {
  const p = paletteFor(name);
  const satellites = 3 + (p.hash % 3); // 3–5 nodes
  const offset = p.hash % 360;

  return (
    <div
      className="relative h-full w-full overflow-hidden rounded-full"
      style={{ background: `radial-gradient(circle at 35% 30%, #16233d, #070d1a)` }}
    >
      <motion.svg
        viewBox="0 0 100 100"
        width={size}
        height={size}
        animate={animated ? { rotate: 360 } : undefined}
        transition={animated ? { duration: 22, repeat: Infinity, ease: "linear" } : undefined}
      >
        <circle cx="50" cy="50" r="30" fill="none" stroke={p.soft} strokeWidth="1.5" />
        {Array.from({ length: satellites }).map((_, i) => {
          const angle = ((i / satellites) * 360 + offset) * (Math.PI / 180);
          const x = 50 + 30 * Math.cos(angle);
          const y = 50 + 30 * Math.sin(angle);
          return (
            <g key={i}>
              <line x1="50" y1="50" x2={x} y2={y} stroke={p.soft} strokeWidth="1.5" />
              <circle cx={x} cy={y} r="7" fill={i % 2 === 0 ? p.from : p.to} />
            </g>
          );
        })}
        <circle cx="50" cy="50" r="13" fill={p.from} />
        <circle cx="50" cy="50" r="6" fill="#070d1a" />
      </motion.svg>
    </div>
  );
};

/** Abstract two-blob mesh — for decorative faces where no real identity exists. */
const GlyphFace: React.FC<{ name: string; size: number }> = ({ name, size }) => {
  const p = paletteFor(name);
  const shift = p.hash % 40;

  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className="rounded-full">
      <defs>
        <radialGradient id={`g1-${p.hash}`}>
          <stop offset="0%" stopColor={p.from} />
          <stop offset="100%" stopColor={p.from} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`g2-${p.hash}`}>
          <stop offset="0%" stopColor={p.to} />
          <stop offset="100%" stopColor={p.to} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="0" y="0" width="100" height="100" fill="#0b1424" />
      <circle cx={30 + shift} cy={35} r="42" fill={`url(#g1-${p.hash})`} />
      <circle cx={70 - shift} cy={68} r="40" fill={`url(#g2-${p.hash})`} />
    </svg>
  );
};

// ─── Public component ────────────────────────────────────────────────────────

const Avatar: React.FC<AvatarProps> = ({
  name,
  variant = "initials",
  size = 36,
  status,
  animated = false,
  className = "",
  title,
}) => {
  const p = paletteFor(name);
  const dot = Math.max(7, Math.round(size * 0.26));

  const face =
    variant === "identicon" ? <IdenticonFace name={name} size={size} /> :
    variant === "orbit"     ? <OrbitFace name={name} size={size} animated={animated} /> :
    variant === "glyph"     ? <GlyphFace name={name} size={size} /> :
    <InitialsFace name={name} size={size} />;

  return (
    <motion.span
      title={title ?? name}
      aria-label={name}
      className={`relative inline-flex shrink-0 items-center justify-center ${className}`}
      style={{ width: size, height: size }}
      animate={animated ? { y: [0, -2, 0] } : undefined}
      transition={animated ? { duration: 4, repeat: Infinity, ease: "easeInOut" } : undefined}
    >
      {/* Identity-tinted halo, so each avatar carries its own colour into the layout.
          Skipped under ~34px: at stack sizes the blur is large relative to the face
          and just reads as smudge around the artwork. */}
      {size >= 34 && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-full blur-md"
          style={{ background: p.soft, transform: "scale(1.25)" }}
        />
      )}
      <span
        className="relative h-full w-full overflow-hidden rounded-full ring-1 ring-white/[0.12]"
        style={{ boxShadow: `0 4px 14px -4px ${p.soft}` }}
      >
        {face}
      </span>

      {status && (
        <span
          className="absolute bottom-0 right-0 rounded-full ring-2 ring-[#0b1424]"
          style={{ width: dot, height: dot }}
        >
          <span className={`block h-full w-full rounded-full ${STATUS_COLOR[status]}`} />
          {status === "online" && (
            <span className={`absolute inset-0 animate-ping rounded-full ${STATUS_COLOR[status]} opacity-60`} />
          )}
        </span>
      )}
    </motion.span>
  );
};

/**
 * Overlapping avatar row — used for the "who's already using this" cluster on the
 * auth screens. Cycles the generated variants so the group reads as a set of
 * distinct people rather than one repeated shape.
 */
export const AvatarStack: React.FC<{
  names: string[];
  size?: number;
  max?: number;
  className?: string;
}> = ({ names, size = 32, max = 5, className = "" }) => {
  const shown = names.slice(0, max);
  const extra = names.length - shown.length;
  const cycle: AvatarVariant[] = ["orbit", "identicon", "glyph", "initials"];

  return (
    <div className={`flex items-center ${className}`}>
      {shown.map((n, i) => (
        <motion.span
          key={n}
          initial={{ opacity: 0, scale: 0.6, x: -8 }}
          animate={{ opacity: 1, scale: 1, x: 0 }}
          transition={{ delay: 0.5 + i * 0.08, type: "spring", stiffness: 320, damping: 22 }}
          whileHover={{ y: -4, zIndex: 10 }}
          className="relative -ml-2 first:ml-0"
          style={{ zIndex: shown.length - i }}
        >
          <Avatar name={n} variant={cycle[i % cycle.length]} size={size} className="ring-2 ring-[#060d1a]" />
        </motion.span>
      ))}
      {extra > 0 && (
        <span
          className="relative -ml-2 flex items-center justify-center rounded-full border border-white/[0.12] bg-white/[0.06] text-[10px] font-bold text-slate-300"
          style={{ width: size, height: size }}
        >
          +{extra}
        </span>
      )}
    </div>
  );
};

export default Avatar;

/**
 * Code Chronicle — brand mark
 * -----------------------------
 * The glyph is a commit graph: a trunk with three commits and one branch peeling
 * off it. That is literally what the product reads out of a repository, so the
 * mark says what the app does rather than being a generic abstract shape.
 *
 * Animation runs in two phases — the graph assembles once on mount (lines draw,
 * commits pop in order), then a marker travels the trunk forever, which is the
 * "chronicle" part: history being walked. `useReducedMotion` drops both.
 *
 * @tech React 18 · TypeScript · Tailwind CSS · Framer Motion
 */

import React from "react";
import { motion, useReducedMotion } from "framer-motion";

// Two branches, one up and one down, so the glyph's mass sits evenly in the
// square. A single branch left the lower-right quadrant empty and the whole mark
// read as bottom-left heavy at navbar size.
const TRUNK = "M 8 4.6 V 19.4";
const BRANCH_UP = "M 8 12 C 8 8.7, 11.4 7, 15.6 7";
const BRANCH_DOWN = "M 8 12 C 8 15.3, 11.4 17, 15.6 17";
const BRANCHES = [BRANCH_UP, BRANCH_DOWN];

/** Commit nodes, in the order they light up: trunk first, then the branch tips. */
const COMMITS = [
  { cx: 8, cy: 4.6, r: 2 },
  { cx: 8, cy: 12, r: 2.3 },
  { cx: 15.6, cy: 7, r: 1.8 },
  { cx: 15.6, cy: 17, r: 1.8 },
  { cx: 8, cy: 19.4, r: 2 },
];

interface LogoMarkProps {
  size?: number;
  /** Set false for static contexts (favicons, print, dense lists). */
  animated?: boolean;
  className?: string;
}

export const LogoMark: React.FC<LogoMarkProps> = ({ size = 36, animated = true, className = "" }) => {
  const reduce = useReducedMotion();
  const play = animated && !reduce;
  // Unique per instance so two marks on one page don't share <mpath> targets.
  const uid = React.useId().replace(/:/g, "");

  return (
    <span
      aria-hidden
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden ${className}`}
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.29,
        background: "linear-gradient(140deg, #3b82f6 0%, #4f46e5 55%, #0891b2 100%)",
        boxShadow: `0 ${size * 0.2}px ${size * 0.6}px -${size * 0.24}px rgba(59,130,246,0.8)`,
      }}
    >
      {/* Occasional sheen sweep so the mark feels lit rather than flat */}
      {play && (
        <motion.span
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(115deg, transparent 36%, rgba(255,255,255,0.45) 50%, transparent 64%)",
          }}
          animate={{ x: ["-130%", "130%"] }}
          transition={{ duration: 2.6, repeat: Infinity, repeatDelay: 4.2, ease: "easeInOut" }}
        />
      )}

      <svg viewBox="0 0 24 24" width={size * 0.74} height={size * 0.74} fill="none" className="relative">
        <defs>
          <path id={`trunk-${uid}`} d={TRUNK} />
        </defs>

        {/* Trunk + branch draw themselves in */}
        <motion.path
          d={TRUNK}
          stroke="white"
          strokeOpacity={0.55}
          strokeWidth={1.7}
          strokeLinecap="round"
          initial={play ? { pathLength: 0 } : false}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.7, ease: "easeInOut" }}
        />
        {BRANCHES.map((d, i) => (
          <motion.path
            key={i}
            d={d}
            stroke="white"
            strokeOpacity={0.55}
            strokeWidth={1.7}
            strokeLinecap="round"
            initial={play ? { pathLength: 0 } : false}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.55, delay: 0.4 + i * 0.1, ease: "easeInOut" }}
          />
        ))}

        {/* Commits land in history order. Radius rather than scale — an SVG scale
            needs an explicit transform-origin to grow from the node's own centre. */}
        {COMMITS.map((c, i) => (
          <motion.circle
            key={i}
            cx={c.cx}
            cy={c.cy}
            // Static r as well as the animated one: with animation disabled there is
            // no `initial`, and a circle whose r only ever arrives via `animate`
            // renders one frame with r="undefined" and logs an SVG error.
            r={c.r}
            fill="white"
            initial={play ? { r: 0 } : false}
            animate={{ r: c.r }}
            transition={{ duration: 0.4, delay: 0.25 + i * 0.12, ease: "backOut" }}
          />
        ))}

        {/* The chronicle: a marker walking the trunk, forever */}
        {play && (
          <circle r="1.15" fill="#a5f3fc">
            <animateMotion dur="3.4s" repeatCount="indefinite" begin="1.1s">
              <mpath href={`#trunk-${uid}`} />
            </animateMotion>
            <animate
              attributeName="opacity"
              values="0;1;1;0"
              dur="3.4s"
              repeatCount="indefinite"
              begin="1.1s"
            />
          </circle>
        )}
      </svg>
    </span>
  );
};

interface WordmarkProps {
  size?: number;
  /** Tailwind text-size class for the name. */
  textClass?: string;
  animated?: boolean;
  className?: string;
}

/** Mark + name. "Chronicle" carries the gradient so the lockup has one accent. */
export const Wordmark: React.FC<WordmarkProps> = ({
  size = 36,
  textClass = "text-base",
  animated = true,
  className = "",
}) => (
  <span className={`flex items-center gap-2.5 ${className}`}>
    <LogoMark size={size} animated={animated} />
    <span className={`font-semibold tracking-tight ${textClass}`}>
      <span className="text-white">Code</span>{" "}
      <span className="bg-gradient-to-r from-blue-400 to-cyan-300 bg-clip-text text-transparent">
        Chronicle
      </span>
    </span>
  </span>
);

export default LogoMark;

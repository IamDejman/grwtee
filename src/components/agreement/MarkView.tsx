"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { Mark } from "@/lib/agreement/flow";

const lengthOf = (line: number[]) => {
  let total = 0;
  for (let i = 2; i < line.length; i += 2) total += Math.hypot(line[i] - line[i - 2], line[i + 1] - line[i - 1]);
  return total;
};

export const pathOf = (line: number[]) => {
  let d = `M${line[0]} ${line[1]}`;
  for (let i = 2; i < line.length; i += 2) d += `L${line[i]} ${line[i + 1]}`;
  return d;
};

/** The box around the ink, so a small signature isn't lost in its pad. */
function bounds(lines: number[][]) {
  const xs = lines.flatMap((l) => l.filter((_, i) => i % 2 === 0));
  const ys = lines.flatMap((l) => l.filter((_, i) => i % 2 === 1));
  const x = Math.min(...xs) - 4;
  const y = Math.min(...ys) - 4;
  return { x, y, w: Math.max(...xs) + 4 - x, h: Math.max(...ys) + 4 - y };
}

/** A signature. With `replay` it is written again, stroke by stroke, at the pace of a hand. */
export function MarkView({ mark, name, replay = false }: { mark: Mark; name: string; replay?: boolean }) {
  const still = useReducedMotion() || !replay;
  const label = `${name}'s signature`;

  if (mark.kind === "typed") {
    return (
      <motion.p
        role="img"
        aria-label={label}
        className="max-w-full overflow-hidden break-words py-1 font-cormorant text-4xl italic leading-tight text-mat-deep"
        initial={still ? false : { clipPath: "inset(0 100% 0 0)" }}
        animate={{ clipPath: "inset(0 0% 0 0)" }}
        transition={{ duration: 1.4, ease: "easeInOut", delay: 0.3 }}
      >
        {mark.text}
      </motion.p>
    );
  }

  if (mark.kind === "image") {
    return (
      <motion.img
        src={mark.data}
        alt={label}
        width={mark.w}
        height={mark.h}
        className="h-20 w-auto max-w-64 object-contain object-left-bottom"
        initial={still ? false : { clipPath: "inset(0 100% 0 0)" }}
        animate={{ clipPath: "inset(0 0% 0 0)" }}
        transition={{ duration: 1.4, ease: "easeInOut", delay: 0.3 }}
      />
    );
  }

  const box = bounds(mark.lines);
  const lengths = mark.lines.map(lengthOf);
  const total = lengths.reduce((a, b) => a + b, 0) || 1;
  const seconds = Math.min(2.4, Math.max(0.9, total / 700));
  const starts = lengths.map((_, i) => lengths.slice(0, i).reduce((a, b) => a + b, 0));
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
      preserveAspectRatio="xMinYMax meet"
      className="h-20 w-full max-w-64"
    >
      {mark.lines.map((line, i) => {
        const delay = 0.3 + (starts[i] / total) * seconds;
        return (
          <motion.path
            key={i}
            d={pathOf(line)}
            fill="none"
            stroke="#2A1242"
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={still ? false : { pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{
              pathLength: { duration: (lengths[i] / total) * seconds, ease: "linear", delay },
              opacity: { duration: 0.01, delay }
            }}
          />
        );
      })}
    </svg>
  );
}

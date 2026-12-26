"use client";

import { animate, useMotionValue, useReducedMotion, useSpring } from "framer-motion";
import { useEffect, useRef, type ReactNode } from "react";

/** The part of the coat a question is about, in coat units (the drawing is 600 by 900). */
export type Focus = "pieces" | "label" | "pocket" | "whole" | "height" | "buttons" | "care" | "lining" | "note" | "tag" | "rail";

interface Region {
  x: number;
  y: number;
  w: number;
  h: number;
}

const WHOLE: Region = { x: 300, y: 440, w: 640, h: 930 };

const REGIONS: Record<Focus, Region> = {
  pieces: { x: 300, y: 450, w: 860, h: 960 },
  label: { x: 300, y: 178, w: 250, h: 200 },
  pocket: { x: 246, y: 556, w: 250, h: 250 },
  whole: WHOLE,
  height: { x: 306, y: 456, w: 700, h: 930 },
  buttons: { x: 300, y: 462, w: 250, h: 290 },
  care: { x: 160, y: 688, w: 230, h: 190 },
  lining: { x: 300, y: 196, w: 210, h: 170 },
  note: { x: 372, y: 660, w: 250, h: 250 },
  tag: { x: 372, y: 456, w: 300, h: 300 },
  rail: { x: 300, y: 420, w: 640, h: 930 }
};

// A phone shows the coat in a short strip, so the wide shots move in on the chest.
const SMALL: Partial<Record<Focus, Region>> = {
  pieces: { x: 300, y: 380, w: 760, h: 640 },
  whole: { x: 300, y: 350, w: 560, h: 620 },
  height: { x: 310, y: 450, w: 700, h: 900 },
  rail: { x: 300, y: 330, w: 560, h: 660 }
};

interface Camera {
  x: number;
  y: number;
  s: number;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Zooms about a fixed point when the scale changes, and lifts off the cloth to pan when it doesn't. */
function between(a: Camera, b: Camera, t: number): Camera {
  const ratio = b.s / a.s;
  const s = a.s * Math.pow(ratio, t);
  if (ratio > 0.66 && ratio < 1.5) {
    const travel = Math.min(Math.hypot(b.x - a.x, b.y - a.y) / 300, 1);
    return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), s: s * (1 - 0.4 * travel * Math.sin(Math.PI * t)) };
  }
  const k = (1 / s - 1 / a.s) / (1 / b.s - 1 / a.s);
  return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), s };
}

/**
 * The cutting mat. One drawing fills the page and a camera moves over it from question to question.
 * The camera writes the SVG transform itself, so a move re-renders nothing and type stays sharp.
 */
export function Stage({ focus, children }: { focus: Focus; children: ReactNode }) {
  const reduce = useReducedMotion() ?? false;
  const svgRef = useRef<SVGSVGElement>(null);
  const cameraRef = useRef<SVGGElement>(null);
  const swingRef = useRef<SVGGElement>(null);
  const camera = useRef<Camera | null>(null);
  const pointer = useSpring(0, { stiffness: 26, damping: 4, mass: 1.1 });
  const kick = useMotionValue(0);

  useEffect(() => {
    const svg = svgRef.current;
    const group = cameraRef.current;
    if (!svg || !group) return;
    let box = svg.getBoundingClientRect();

    const paint = (c: Camera) => {
      camera.current = c;
      const wide = window.matchMedia("(min-width: 1024px)").matches;
      group.setAttribute(
        "transform",
        `translate(${box.width * (wide ? 0.735 : 0.5)} ${box.height / 2}) scale(${c.s}) translate(${-c.x} ${-c.y})`
      );
      svg.style.opacity = "1";
    };
    const aim = (): Camera => {
      const wide = window.matchMedia("(min-width: 1024px)").matches;
      const region = (wide ? undefined : SMALL[focus]) ?? REGIONS[focus];
      const s = Math.min((box.width * (wide ? 0.5 : 1)) / region.w, box.height / region.h);
      return { x: region.x, y: region.y, s };
    };

    const from = camera.current;
    const to = aim();
    let move: ReturnType<typeof animate> | undefined;
    if (!from || reduce) paint(to);
    else {
      move = animate(0, 1, { duration: 1.25, ease: [0.6, 0, 0.16, 1], onUpdate: (t) => paint(between(from, to, t)) });
      // The coat swings to rest on its hook after each move.
      animate(kick, 0, { type: "spring", velocity: to.x < from.x ? 26 : -26, stiffness: 28, damping: 2.6, restDelta: 0.02 });
    }

    const observer = new ResizeObserver(() => {
      const now = svg.getBoundingClientRect();
      if (now.width === box.width && now.height === box.height) return;
      box = now;
      move?.stop();
      paint(aim());
    });
    observer.observe(svg);
    return () => {
      move?.stop();
      observer.disconnect();
    };
  }, [focus, reduce, kick]);

  useEffect(() => {
    if (reduce) {
      swingRef.current?.removeAttribute("transform");
      return;
    }
    const swing = () => {
      // Close up, the same angle travels much further across the screen.
      const angle = (pointer.get() + kick.get()) / Math.max(camera.current?.s ?? 1, 1);
      swingRef.current?.setAttribute("transform", `rotate(${angle.toFixed(3)} 300 20)`);
    };
    const stops = [pointer.on("change", swing), kick.on("change", swing)];
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "mouse") pointer.set((0.5 - e.clientX / window.innerWidth) * 5);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      stops.forEach((stop) => stop());
      window.removeEventListener("pointermove", onMove);
    };
  }, [reduce, pointer, kick]);

  return (
    <div aria-hidden="true" className="pointer-events-none relative h-[32svh] min-h-52 overflow-hidden [@media(max-height:30rem)]:min-h-0 lg:fixed lg:inset-0 lg:h-auto">
      <svg ref={svgRef} className="absolute inset-0 h-full w-full transition-opacity duration-700" style={{ opacity: 0 }}>
        <defs>
          <pattern id="mat-grid" width="150" height="150" patternUnits="userSpaceOnUse">
            <path d="M30 0v150M60 0v150M90 0v150M120 0v150M0 30h150M0 60h150M0 90h150M0 120h150" stroke="#6A4C8A" strokeWidth=".5" opacity=".38" />
            <path d="M0 0h150M0 0v150" stroke="#8465A6" strokeWidth="1" opacity=".5" />
          </pattern>
        </defs>
        <g ref={cameraRef}>
          <rect x="-6000" y="-3000" width="12000" height="6000" fill="url(#mat-grid)" />
          <g ref={swingRef}>{children}</g>
        </g>
      </svg>
      <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-mat to-transparent lg:hidden" />
      {/* Plain mat behind the question, as far as its column reaches. */}
      <div className="absolute inset-0 hidden bg-[linear-gradient(90deg,#3B1D59_min(52%,42rem),transparent_min(63%,53rem))] lg:block" />
    </div>
  );
}

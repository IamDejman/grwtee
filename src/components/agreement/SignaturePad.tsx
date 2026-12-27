"use client";

import { useId, useRef, useState, type PointerEvent } from "react";
import type { Mark } from "@/lib/agreement/flow";
import { pathOf } from "./MarkView";

const W = 500;
const H = 200;
/** The server takes 4,000 points and 400 lines, and nothing narrower than 20. */
const MAX_POINTS = 3900;
const MAX_LINES = 390;
const MIN_WIDTH = 20;

const round = (n: number) => Math.round(n * 10) / 10;
const clamp = (n: number, max: number) => round(Math.min(max, Math.max(0, n)));

const widthOf = (lines: number[][]) => {
  const xs = lines.flatMap((l) => l.filter((_, i) => i % 2 === 0));
  return xs.length ? Math.max(...xs) - Math.min(...xs) : 0;
};

const tabClass = (on: boolean) =>
  `min-h-11 border-b-2 font-body text-base font-medium ${on ? "border-mat text-mat" : "border-transparent text-atelier-muted hover:text-mat"}`;

/** Sign with a finger, pen or mouse, or by typing a name. */
export function SignaturePad({
  name,
  mark,
  onChange,
  error,
  disabled = false
}: {
  name: string;
  mark: Mark | null;
  onChange: (mark: Mark | null) => void;
  error?: string | null;
  disabled?: boolean;
}) {
  const id = useId();
  const [typing, setTyping] = useState(mark?.kind === "typed");
  const [typed, setTyped] = useState(mark?.kind === "typed" ? mark.text : "");
  const [lines, setLines] = useState<number[][]>(mark?.kind === "drawn" ? mark.lines : []);
  /** The strokes as they stand between renders; pointer events arrive faster than React draws. */
  const ink = useRef<number[][]>(lines);
  const pen = useRef<number | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const drawTab = useRef<HTMLButtonElement>(null);

  const give = (next: number[][]) => onChange(widthOf(next) >= MIN_WIDTH ? { kind: "drawn", w: W, h: H, lines: next } : null);
  const show = () => setLines(ink.current.map((l) => l));

  const add = (e: { clientX: number; clientY: number }, box: DOMRect) => {
    const line = ink.current[ink.current.length - 1];
    const x = clamp(((e.clientX - box.left) / box.width) * W, W);
    const y = clamp(((e.clientY - box.top) / box.height) * H, H);
    const n = line.length;
    if (n && Math.hypot(x - line[n - 2], y - line[n - 1]) < 2) return;
    if (ink.current.reduce((sum, l) => sum + l.length / 2, 0) >= MAX_POINTS) return;
    ink.current[ink.current.length - 1] = [...line, x, y];
  };

  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (disabled || pen.current !== null || e.button !== 0 || ink.current.length >= MAX_LINES) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pen.current = e.pointerId;
    ink.current = [...ink.current, []];
    add(e, e.currentTarget.getBoundingClientRect());
    show();
  };

  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (pen.current !== e.pointerId) return;
    const box = e.currentTarget.getBoundingClientRect();
    const between = e.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const point of between.length ? between : [e.nativeEvent]) add(point, box);
    show();
  };

  const up = (e: PointerEvent<SVGSVGElement>) => {
    if (pen.current !== e.pointerId) return;
    pen.current = null;
    // A tap is the dot of an i: a line needs two ends.
    ink.current = ink.current.flatMap((l) => {
      if (l.length >= 4) return [l];
      return l.length ? [[l[0], l[1], Math.min(W, l[0] + 0.5), l[1]]] : [];
    });
    show();
    give(ink.current);
  };

  const clear = () => {
    ink.current = [];
    setLines([]);
    setTyped("");
    onChange(null);
    // This button goes with the signature, so the keyboard needs somewhere to be.
    (typing ? field : drawTab).current?.focus();
  };

  const choose = (type: boolean) => {
    if (type === typing) return;
    setTyping(type);
    if (type) onChange(typed.trim() ? { kind: "typed", text: typed.trim() } : null);
    else give(ink.current);
  };

  return (
    <div>
      <div className="flex items-center gap-6">
        <button ref={drawTab} type="button" aria-pressed={!typing} onClick={() => choose(false)} disabled={disabled} className={tabClass(!typing)}>
          Draw
        </button>
        <button type="button" aria-pressed={typing} onClick={() => choose(true)} disabled={disabled} className={tabClass(typing)}>
          Type
        </button>
        {(typing ? typed : lines.length) ? (
          <button
            type="button"
            onClick={clear}
            disabled={disabled}
            className="ml-auto min-h-11 font-body text-base text-mat underline underline-offset-4 hover:no-underline"
          >
            Clear
          </button>
        ) : null}
      </div>

      <div
        className={`relative mt-2 aspect-[5/2] w-full max-w-lg rounded-[3px] bg-white shadow-[inset_0_0_0_1px] has-[input:focus-visible]:outline has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-mat ${error ? "shadow-red-700" : "shadow-mat/60"}`}
      >
        <svg aria-hidden viewBox={`0 0 ${W} ${H}`} className="pointer-events-none absolute inset-0 h-full w-full">
          <path d={`M30 ${H - 42}H${W - 30}`} stroke="#3B1D59" strokeOpacity="0.45" strokeWidth="2" strokeDasharray="10 7" />
        </svg>
        {typing ? (
          <input
            ref={field}
            id={id}
            value={typed}
            maxLength={80}
            autoComplete="off"
            spellCheck={false}
            disabled={disabled}
            aria-label="Type your name to sign"
            aria-invalid={!!error}
            aria-describedby={error ? `${id}-error` : undefined}
            onChange={(e) => {
              setTyped(e.target.value);
              const text = e.target.value.trim();
              onChange(text ? { kind: "typed", text } : null);
            }}
            className="absolute inset-x-[6%] bottom-[19%] w-[88%] border-0 bg-transparent p-0 pb-1 font-cormorant text-[2.25rem] italic leading-none text-mat-deep outline-none focus:ring-0 focus-visible:outline-none sm:text-5xl"
          />
        ) : (
          <svg
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            aria-label={`Signature box for ${name}. To sign with a keyboard, choose Type.`}
            aria-describedby={error ? `${id}-error` : undefined}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            className={`absolute inset-0 h-full w-full touch-none select-none ${disabled ? "" : "cursor-crosshair"}`}
          >
            {lines.map((line, i) =>
              line.length ? (
                <path key={i} d={pathOf(line)} fill="none" stroke="#2A1242" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
              ) : null
            )}
          </svg>
        )}
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="mt-2 font-body text-base text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}

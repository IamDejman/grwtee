"use client";

import { useId, useRef, useState, type PointerEvent } from "react";
import type { Mark } from "@/lib/agreement/flow";
import { markFrom } from "./ink";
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
  `min-h-11 min-w-11 border-b-2 font-body text-base font-medium ${on ? "border-mat text-mat" : "border-transparent text-atelier-muted hover:text-mat"}`;

type Way = "draw" | "type" | "upload";
const WAY: Record<Mark["kind"], Way> = { drawn: "draw", typed: "type", image: "upload" };

/** Sign with a finger, pen or mouse, by typing a name, or with a picture of a signature. */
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
  const [way, setWay] = useState<Way>(mark ? WAY[mark.kind] : "draw");
  const typing = way === "type";
  const [typed, setTyped] = useState(mark?.kind === "typed" ? mark.text : "");
  const [picture, setPicture] = useState(mark?.kind === "image" ? mark : null);
  const [reading, setReading] = useState(false);
  const [unread, setUnread] = useState<string | null>(null);
  const [lines, setLines] = useState<number[][]>(mark?.kind === "drawn" ? mark.lines : []);
  /** The strokes as they stand between renders; pointer events arrive faster than React draws. */
  const ink = useRef<number[][]>(lines);
  const pen = useRef<number | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const drawTab = useRef<HTMLButtonElement>(null);
  const uploadTab = useRef<HTMLButtonElement>(null);
  const file = useRef<HTMLInputElement>(null);
  /** The latest way chosen: a picture may still be loading when they go back to drawing. */
  const chosen = useRef(way);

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
    setPicture(null);
    onChange(null);
    // This button goes with the signature, so the keyboard needs somewhere to be.
    ({ draw: drawTab, type: field, upload: uploadTab })[way].current?.focus();
  };

  const choose = (next: Way) => {
    if (next === "upload" && !picture && !reading) file.current?.click();
    if (next === way) return;
    chosen.current = next;
    setWay(next);
    setUnread(null);
    if (next === "type") onChange(typed.trim() ? { kind: "typed", text: typed.trim() } : null);
    else if (next === "upload") onChange(picture);
    else give(ink.current);
  };

  const read = async (from: File) => {
    setReading(true);
    setUnread(null);
    try {
      const found = await markFrom(from);
      if (found?.kind !== "image") return setUnread("We couldn't find a signature in that picture. Sign on plain white paper and take a close photo.");
      setPicture(found);
      if (chosen.current === "upload") onChange(found);
    } catch {
      setUnread("We couldn't open that picture. Try a JPG or PNG.");
    } finally {
      setReading(false);
    }
  };

  const wrong = (way === "upload" && unread) || error;

  return (
    <div>
      <div className="flex items-center gap-6">
        <button ref={drawTab} type="button" aria-pressed={way === "draw"} onClick={() => choose("draw")} disabled={disabled} className={tabClass(way === "draw")}>
          Draw
        </button>
        <button type="button" aria-pressed={typing} onClick={() => choose("type")} disabled={disabled} className={tabClass(typing)}>
          Type
        </button>
        <button ref={uploadTab} type="button" aria-pressed={way === "upload"} onClick={() => choose("upload")} disabled={disabled} className={tabClass(way === "upload")}>
          Upload
        </button>
        <input
          ref={file}
          type="file"
          // Naming the types makes an iPhone hand over a JPEG, not a HEIC.
          accept="image/png,image/jpeg,image/webp"
          aria-label="Picture of your signature"
          hidden
          onChange={(e) => {
            const from = e.target.files?.[0];
            e.target.value = "";
            if (from) void read(from);
          }}
        />
        {{ draw: lines.length > 0, type: typed !== "", upload: picture !== null }[way] ? (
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
        className={`relative mt-2 aspect-[5/2] w-full max-w-lg rounded-[3px] bg-white shadow-[inset_0_0_0_1px] has-[input:focus-visible]:outline has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-mat ${wrong ? "shadow-red-700" : "shadow-mat/60"}`}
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
        ) : way === "upload" ? (
          picture ? (
            // eslint-disable-next-line @next/next/no-img-element -- a data URL has nothing to optimise
            <img
              src={picture.data}
              alt={`${name}'s signature`}
              width={picture.w}
              height={picture.h}
              className="absolute inset-x-[6%] bottom-[19%] h-[66%] w-[88%] object-contain object-left-bottom"
            />
          ) : (
            <button
              type="button"
              onClick={() => file.current?.click()}
              disabled={disabled || reading}
              className="absolute inset-0 h-full w-full font-body text-base font-medium text-mat underline underline-offset-4 hover:no-underline"
            >
              {reading ? "Opening…" : "Choose a photo of your signature"}
            </button>
          )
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
      {wrong ? (
        <p id={`${id}-error`} role="alert" className="mt-2 font-body text-base text-red-700">
          {wrong}
        </p>
      ) : null}
    </div>
  );
}

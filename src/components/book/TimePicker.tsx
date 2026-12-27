"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  formatDay,
  formatTime,
  localDate,
  matchesLagos,
  viewerTimeZone,
  type SlotState
} from "@/components/december/SlotPicker";
import { EASE } from "@/components/december/primitives";

export const BOOK_SLOTS = "/api/book/slots";
export const LAGOS = "Africa/Lagos";

const noSubscribe = () => () => {};

/** The client's time zone. Lagos in the server's HTML, so both render the same. */
export const useTimeZone = () => useSyncExternalStore(noSubscribe, viewerTimeZone, () => LAGOS);

const part = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));

const ring = "has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2";

/** Open days in a row, then the times on the chosen day. */
export function TimePicker({
  state,
  onRetry,
  value,
  onChange,
  tz,
  invalid
}: {
  state: SlotState;
  onRetry: () => void;
  value: string | null;
  onChange: (slot: string | null) => void;
  tz: string;
  invalid: boolean;
}) {
  const row = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<string>();
  const still = useReducedMotion();

  // The chosen day may be weeks along: a kept draft, or the next free time after one was taken.
  useEffect(() => {
    const el = row.current;
    const chosen = el?.querySelector("input:checked")?.closest("label")?.getBoundingClientRect();
    if (!el || !chosen) return;
    const box = el.getBoundingClientRect();
    if (chosen.left < box.left || chosen.right > box.right) el.scrollLeft += chosen.left - box.left - chosen.width;
  }, [value, state.status]);

  if (state.status === "error") {
    return (
      <p role="alert" className="font-body text-lg text-cream">
        We couldn&apos;t load the open times.{" "}
        <button type="button" onClick={onRetry} className="min-h-11 text-thread underline underline-offset-4 hover:text-cream">
          Try again
        </button>
      </p>
    );
  }
  if (state.status === "loading") {
    return (
      <div>
        <p role="status" className="sr-only">
          Loading open times
        </p>
        <div aria-hidden="true" className="mt-20 flex gap-2 overflow-hidden motion-safe:animate-pulse">
          {Array.from({ length: 9 }, (_, i) => (
            <span key={i} className="h-[5.25rem] w-[4.25rem] shrink-0 rounded-sm bg-chalk/10" />
          ))}
        </div>
      </div>
    );
  }

  const { days } = state;
  const valueDay = days.find(([, slots]) => value && slots.includes(value))?.[0];
  const day = valueDay ?? (days.some(([d]) => d === picked) ? picked : undefined) ?? days[0][0];
  const slots = days.find(([d]) => d === day)?.[1] ?? [];
  const inLagos = matchesLagos(slots, tz);
  const months = [...new Set(days.map(([d]) => d.slice(0, 7)))];
  const pull = (by: 1 | -1) => {
    const el = row.current;
    el?.scrollBy({ left: by * el.clientWidth * 0.75, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  return (
    <div>
      <div className="flex items-center justify-between">
        <p aria-hidden="true" className="font-heading text-xl italic lining-nums text-cream sm:text-2xl">
          {formatDay(slots[0], LAGOS)}
        </p>
        <div className="flex gap-1">
          {([-1, 1] as const).map((by) => (
            <button
              key={by}
              type="button"
              onClick={() => pull(by)}
              aria-label={by === 1 ? "Later days" : "Earlier days"}
              className="flex h-11 w-11 items-center justify-center text-chalk hover:text-thread"
            >
              <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d={by === 1 ? "M7 4l6 6-6 6" : "M13 4l-6 6 6 6"} strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          ))}
        </div>
      </div>

      <motion.div
        ref={row}
        role="radiogroup"
        aria-label="Day"
        className="mt-2 flex snap-x gap-6 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        initial={{ clipPath: "inset(0 100% 0 0)" }}
        animate={{ clipPath: "inset(0 0% 0 0)" }}
        transition={{ duration: still ? 0 : 0.9, ease: EASE }}
      >
        {months.map((month) => (
          <div key={month} className="shrink-0">
            <span aria-hidden="true" className="sticky left-0 inline-block px-1 font-accent text-base text-chalk">
              {part(`${month}-01`, { month: "long" })}
            </span>
            <div className="flex">
              {days
                .filter(([d]) => d.startsWith(month))
                .map(([d]) => {
                  const selected = d === day;
                  return (
                    <label
                      key={d}
                      className={`relative flex h-[5.25rem] w-[4.25rem] shrink-0 cursor-pointer snap-start flex-col items-center pt-2.5 transition-colors ${ring} has-[:focus-visible]:outline-thread ${
                        selected ? "text-cream" : "text-chalk hover:text-thread"
                      }`}
                    >
                      <input
                        type="radio"
                        name="day"
                        value={d}
                        checked={selected}
                        onChange={() => {
                          setPicked(d);
                          // A time on the old day would be booked without being on screen.
                          onChange(null);
                        }}
                        className="sr-only"
                        aria-label={part(d, { weekday: "long", day: "numeric", month: "long" })}
                      />
                      <span aria-hidden="true" className="font-body text-sm">
                        {part(d, { weekday: "short" })}
                      </span>
                      <span aria-hidden="true" className="font-heading text-[1.75rem] font-bold leading-tight lining-nums">
                        {Number(d.slice(8))}
                      </span>
                      {selected ? (
                        <svg aria-hidden="true" viewBox="0 0 68 84" className="absolute inset-0 h-full w-full" fill="none">
                          <motion.path
                            d="M47 29C30 24 12 33 11 50C10 68 29 76 44 71C60 66 63 46 52 34C46 28 36 27 27 31"
                            stroke="#F5CE47"
                            strokeWidth="2.6"
                            strokeLinecap="round"
                            initial={{ pathLength: 0 }}
                            animate={{ pathLength: 1 }}
                            transition={{ duration: still ? 0 : 0.5, ease: "easeInOut" }}
                          />
                        </svg>
                      ) : null}
                    </label>
                  );
                })}
            </div>
          </div>
        ))}
      </motion.div>

      <div
        key={day}
        role="radiogroup"
        aria-label="Time"
        data-invalid={invalid}
        className="mt-6 grid grid-cols-3 gap-2.5 sm:grid-cols-4"
      >
        {slots.map((slot, i) => {
          const selected = value === slot;
          const lagos = formatTime(slot, LAGOS);
          const nextDay = localDate(slot, tz) !== day;
          return (
            <motion.label
              key={slot}
              className={`relative flex min-h-14 cursor-pointer flex-col items-center justify-center rounded-sm border-2 py-1.5 font-body transition-colors ${ring} has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-thread ${
                selected ? "border-thread bg-thread text-mat-deep" : "border-dashed border-chalk/45 text-cream hover:border-thread active:bg-chalk/15"
              }`}
              initial={{ opacity: 0, y: -14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: i * 0.025, ease: EASE }}
            >
              <input
                type="radio"
                name="time"
                value={slot}
                checked={selected}
                onChange={() => onChange(slot)}
                className="sr-only"
                aria-label={inLagos ? formatTime(slot, tz) : `${formatDay(slot, tz)}, ${formatTime(slot, tz)}, ${lagos} in Lagos`}
              />
              <span aria-hidden="true" className="text-lg font-medium lining-nums tabular-nums">
                {formatTime(slot, tz)}
              </span>
              {inLagos ? null : (
                <span aria-hidden="true" className={`text-center text-[0.8rem] leading-tight tabular-nums ${selected ? "text-mat-deep" : "text-chalk"}`}>
                  {lagos} Lagos
                  {nextDay ? <span className="block">{formatDay(slot, tz, "short").split(" ").slice(1).join(" ")}</span> : null}
                </span>
              )}
            </motion.label>
          );
        })}
      </div>
    </div>
  );
}

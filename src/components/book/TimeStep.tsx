"use client";

import { useState, type Ref } from "react";
import { FieldError } from "@/components/december/primitives";
import { formatDay, formatTime, nearestSlot, useSlots } from "@/components/december/SlotPicker";
import { TurnstileWidget } from "@/components/security/TurnstileWidget";
import { CALLS, callLabel, type BookErrorCode, type CallVia } from "@/lib/book/types";
import { BOOK_SLOTS, TimePicker } from "./TimePicker";
import { Question, Stitch, TextLink } from "./ui";

export type BookOutcome = { ok: true } | { ok: false; code?: BookErrorCode; message: string };

const captchaEnabled = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);
const NO_TIME = "Choose a time.";
const NO_CAPTCHA = "Complete the security check first.";

/** "Tue 5 Jan, 10:00" */
export const shortSlot = (slot: string, tz: string) =>
  `${new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: tz }).format(new Date(slot)).replace(",", "")}, ${formatTime(slot, tz)}`;

export const takenMessage = (next: string, tz: string) =>
  `That time was just taken. The closest is ${formatDay(next, tz)} at ${formatTime(next, tz)}.`;

export function TimeStep({
  minutes,
  tz,
  slot,
  onSlot,
  via,
  onVia,
  headingRef,
  onBook
}: {
  minutes: number;
  tz: string;
  slot: string | null;
  onSlot: (slot: string | null) => void;
  via: CallVia;
  onVia: (via: CallVia) => void;
  headingRef: Ref<HTMLHeadingElement>;
  /** A null slot asks GRWTEE to suggest a time. */
  onBook: (slot: string | null, turnstileToken: string) => Promise<BookOutcome>;
}) {
  const { state, reload } = useSlots(BOOK_SLOTS);
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);
  const [captcha, setCaptcha] = useState("");
  // Turnstile tokens work once: remount the widget after every attempt.
  const [captchaKey, setCaptchaKey] = useState(0);

  const none = state.status === "ready" && state.days.length === 0;
  const selected = state.status === "ready" && slot && state.days.some(([, slots]) => slots.includes(slot)) ? slot : null;

  const problem = (asking: boolean) => {
    const found =
      !asking && !selected ? NO_TIME : captchaEnabled && !captcha ? NO_CAPTCHA : undefined;
    setError(found);
    return found;
  };

  const send = async (chosen: string | null) => {
    setSending(true);
    const outcome = await onBook(chosen, captcha);
    // Once booked, the flow moves on and this step is gone.
    if (outcome.ok) return;
    setSending(false);
    setCaptcha("");
    setCaptchaKey((k) => k + 1);
    if (outcome.code !== "slot_taken" || !chosen) {
      setError(outcome.message);
      return;
    }
    const fresh = await reload();
    const next = fresh && nearestSlot(fresh, chosen);
    onSlot(next);
    setError(next ? takenMessage(next, tz) : outcome.message);
  };

  return (
    <Question
      title={`Choose a time for your ${minutes} minute video call`}
      headingRef={headingRef}
      cta={none ? "Send request" : selected ? `Book ${shortSlot(selected, tz)}` : "Book"}
      loading={sending}
      validate={() => ({ time: problem(none) })}
      onValid={() => void send(none ? null : selected)}
      aside={
        none ? null : (
          <TextLink
            disabled={sending}
            onClick={() => {
              if (!problem(true)) void send(null);
            }}
          >
            Ask for another time
          </TextLink>
        )
      }
    >
      <fieldset disabled={sending} className="mb-6 flex gap-8">
        <legend className="sr-only">Call on</legend>
        {CALLS.map((value) => (
          <label
            key={value}
            className={`relative flex min-h-11 cursor-pointer items-center px-1 font-body text-lg transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-thread ${
              via === value ? "text-thread" : "text-cream hover:text-thread"
            }`}
          >
            <input type="radio" name="callVia" value={value} checked={via === value} onChange={() => onVia(value)} className="sr-only" />
            {callLabel(value)}
            <Stitch on={via === value} />
          </label>
        ))}
      </fieldset>
      {none ? (
        <p className="font-body text-lg text-cream">No times are open right now. Send your request and we&apos;ll email you one.</p>
      ) : (
        <TimePicker
          state={state}
          onRetry={() => void reload()}
          value={selected}
          onChange={(next) => {
            onSlot(next);
            setError(undefined);
          }}
          tz={tz}
          invalid={error === NO_TIME}
        />
      )}
      {captchaEnabled ? <TurnstileWidget key={captchaKey} onToken={setCaptcha} /> : null}
      <FieldError message={error === NO_CAPTCHA && captcha ? undefined : error} />
    </Question>
  );
}

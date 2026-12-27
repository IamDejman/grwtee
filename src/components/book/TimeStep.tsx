"use client";

import { useState, type Ref } from "react";
import { FieldError } from "@/components/december/primitives";
import { formatDay, formatTime, nearestSlot, useSlots } from "@/components/december/SlotPicker";
import { TurnstileWidget } from "@/components/security/TurnstileWidget";
import { CALLS, callLabel, type BookBrief, type BookErrorCode } from "@/lib/book/types";
import { BOOK_SLOTS, TimePicker } from "./TimePicker";
import { Choices, Question, TextLink } from "./ui";
import { phoneError, WhatsAppField, type PhoneBrief } from "./WhatsAppField";

export type BookOutcome = { ok: true } | { ok: false; code?: BookErrorCode; message: string };

const captchaEnabled = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);
const CALL_CHOICES = CALLS.map((value) => ({ value, label: value === "whatsapp" ? "WhatsApp call" : callLabel(value) }));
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
  brief,
  update,
  headingRef,
  onBook
}: {
  minutes: number;
  tz: string;
  slot: string | null;
  onSlot: (slot: string | null) => void;
  brief: PhoneBrief & Pick<BookBrief, "callVia">;
  update: (patch: Partial<BookBrief>) => void;
  headingRef: Ref<HTMLHeadingElement>;
  /** A null slot asks GRWTEE to suggest a time. */
  onBook: (slot: string | null, turnstileToken: string) => Promise<BookOutcome>;
}) {
  const { state, reload } = useSlots(BOOK_SLOTS);
  const [error, setError] = useState<string>();
  const [numberError, setNumberError] = useState<string>();
  // The number from the contact step, to go back to if they leave a wrong one here and choose Google Meet.
  const [given] = useState<PhoneBrief>({ phone: brief.phone, phoneCountry: brief.phoneCountry });
  const [sending, setSending] = useState(false);
  const [captcha, setCaptcha] = useState("");
  // Turnstile tokens work once: remount the widget after every attempt.
  const [captchaKey, setCaptchaKey] = useState(0);

  const none = state.status === "ready" && state.days.length === 0;
  const selected = state.status === "ready" && slot && state.days.some(([, slots]) => slots.includes(slot)) ? slot : null;

  const calling = brief.callVia === "whatsapp";
  // A wrong number can be left here and come back to: keep it in sight whichever call they choose.
  const showNumber = calling || Boolean(phoneError(given));

  const problems = (asking: boolean) => {
    const found = {
      number: phoneError(brief),
      time: !asking && !selected ? NO_TIME : captchaEnabled && !captcha ? NO_CAPTCHA : undefined
    };
    setNumberError(found.number);
    setError(found.time);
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
      title={`Choose a time for your ${minutes} minute call`}
      headingRef={headingRef}
      cta={none ? "Send request" : selected ? `Book ${shortSlot(selected, tz)}` : "Book"}
      loading={sending}
      validate={() => problems(none)}
      onValid={() => void send(none ? null : selected)}
      aside={
        none ? null : (
          <TextLink
            disabled={sending}
            onClick={() => {
              const { number, time } = problems(true);
              if (number) document.getElementById("whatsapp")?.focus();
              else if (!time) void send(null);
            }}
          >
            Ask for another time
          </TextLink>
        )
      }
    >
      <fieldset disabled={sending} className="mb-8">
        <Choices
          label="Call on"
          name="callVia"
          options={CALL_CHOICES}
          value={brief.callVia}
          onChange={(callVia) => {
            update({ callVia, ...(callVia === "meet" && phoneError(brief) ? given : {}) });
            setNumberError(undefined);
          }}
        />
        {showNumber ? (
          <div className="reveal-fade-up mt-5">
            <WhatsAppField
              label={calling ? "We'll call this number" : "WhatsApp"}
              brief={brief}
              onChange={(patch) => {
                update(patch);
                setNumberError(undefined);
              }}
              error={numberError}
            />
          </div>
        ) : null}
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

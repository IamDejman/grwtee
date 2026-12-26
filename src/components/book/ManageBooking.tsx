"use client";

import { useRef, useState, type Ref } from "react";
import { FieldError, RevealText } from "@/components/december/primitives";
import { formatDay, formatTime, nearestSlot, useSlots } from "@/components/december/SlotPicker";
import { emptyBrief, firstName, type BookBrief, type BookErrorCode } from "@/lib/book/types";
import { CalendarLinks, HowToJoin, When } from "./Booked";
import { Coat } from "./Coat";
import { Shell } from "./Shell";
import { BOOK_SLOTS, TimePicker, useTimeZone } from "./TimePicker";
import { shortSlot, takenMessage } from "./TimeStep";
import { Question, LabelButton, LabelLink, TextLink, textLinkClass } from "./ui";

export interface ManageInitial {
  /** What the coat is cut from. */
  brief: Pick<BookBrief, "name" | "services" | "styles" | "heightCm">;
  status: string;
  slotStart: string | null;
  meetUrl: string | null;
  /** The number we ring, when the call is on WhatsApp. */
  whatsapp: string | null;
  canChange: boolean;
  /** The call has ended. */
  over: boolean;
}

type Mode = "view" | "time" | "cancel";

interface ManageResult {
  success?: boolean;
  error?: string;
  code?: BookErrorCode;
  slotStart?: string | null;
  meetUrl?: string | null;
}

async function send(token: string, body: { action: "cancel" } | { action: "reschedule"; slotStart: string }): Promise<ManageResult> {
  try {
    const res = await fetch(`/api/book/manage/${encodeURIComponent(token)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const json = (await res.json().catch(() => ({}))) as ManageResult;
    return { ...json, success: res.ok && json.success, error: json.error ?? "We couldn't save that. Try again." };
  } catch {
    return { success: false, error: "We couldn't reach GRWTEE. Check your connection and try again." };
  }
}

function ChangeTime({
  token,
  current,
  tz,
  slot,
  onSlot,
  headingRef,
  onDone,
  onKeep
}: {
  token: string;
  current: string | null;
  tz: string;
  slot: string | null;
  onSlot: (slot: string | null) => void;
  headingRef: Ref<HTMLHeadingElement>;
  onDone: (result: ManageResult) => void;
  onKeep: () => void;
}) {
  const { state, reload } = useSlots(BOOK_SLOTS);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const none = state.status === "ready" && state.days.length === 0;
  const selected = state.status === "ready" && slot && state.days.some(([, slots]) => slots.includes(slot)) ? slot : null;

  const save = async (chosen: string) => {
    setSaving(true);
    const result = await send(token, { action: "reschedule", slotStart: chosen });
    if (result.success) {
      onDone(result);
      return;
    }
    setSaving(false);
    const fresh = result.code === "slot_taken" ? await reload() : null;
    const next = fresh && nearestSlot(fresh, chosen);
    if (result.code === "slot_taken") onSlot(next);
    setError(next ? takenMessage(next, tz) : result.error);
  };

  return (
    <Question
      title={current ? "Choose a new time" : "Choose a time"}
      headingRef={headingRef}
      cta={none ? undefined : selected ? `${current ? "Change to" : "Book"} ${shortSlot(selected, tz)}` : current ? "Change time" : "Book"}
      loading={saving}
      validate={() => {
        const found = selected ? undefined : "Choose a time.";
        setError(found);
        return { time: found };
      }}
      onValid={() => selected && void save(selected)}
      aside={
        <TextLink onClick={onKeep} disabled={saving}>
          {current ? "Keep my time" : "Not now"}
        </TextLink>
      }
    >
      {none ? (
        <p className="font-body text-lg text-cream">
          No times are open right now. Email{" "}
          <a href="mailto:book@grwtee.com" className="text-thread underline underline-offset-4">
            book@grwtee.com
          </a>
          .
        </p>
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
          invalid={Boolean(error) && !selected}
        />
      )}
      <FieldError message={error} />
    </Question>
  );
}

export function ManageBooking({ token, initial, minutes }: { token: string; initial: ManageInitial; minutes: number }) {
  const tz = useTimeZone();
  const [booking, setBooking] = useState(initial);
  const [mode, setMode] = useState<Mode>("view");
  const [slot, setSlot] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const [cancelling, setCancelling] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  const { slotStart, meetUrl, whatsapp, canChange, over } = booking;
  const cancelled = booking.status === "cancelled";
  const name = firstName(booking.brief.name);
  const show = (target: Mode) => {
    setError(undefined);
    setSlot(null);
    setMode(target);
    moved.current = true;
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  const cancel = async () => {
    setCancelling(true);
    const result = await send(token, { action: "cancel" });
    setCancelling(false);
    if (!result.success) {
      setError(result.error);
      return;
    }
    setBooking((b) => ({ ...b, status: "cancelled", canChange: false }));
    show("view");
  };

  const title = cancelled
    ? "Your booking is cancelled"
    : over
      ? `Thanks for coming, ${name}`
      : slotStart
        ? `See you soon, ${name}`
        : `We have your request, ${name}`;
  const onTag = mode === "time" ? slot : cancelled ? null : slotStart;
  const heading = "font-heading text-[2.2rem] font-medium leading-[1.12] text-cream sm:text-5xl lg:text-[3.4rem]";

  return (
    <Shell
      focus={mode === "time" ? "tag" : "rail"}
      coat={
        <Coat
          brief={{ ...emptyBrief(), ...booking.brief }}
          sewing={false}
          measuring={false}
          tag={onTag ? { day: formatDay(onTag, tz), time: formatTime(onTag, tz) } : null}
          onRail={mode !== "time"}
          plainButtons
        />
      }
      screen={`${mode} ${booking.status}`}
      dir={mode === "view" ? -1 : 1}
      onShown={() => moved.current && headingRef.current?.focus({ preventScroll: true })}
    >
      {mode === "time" ? (
        <ChangeTime
          token={token}
          current={slotStart}
          tz={tz}
          slot={slot}
          onSlot={setSlot}
          headingRef={headingRef}
          onKeep={() => show("view")}
          onDone={(result) => {
            setBooking((b) => ({ ...b, status: "confirmed", slotStart: result.slotStart ?? slot, meetUrl: result.meetUrl ?? null }));
            show("view");
          }}
        />
      ) : mode === "cancel" ? (
        <div>
          <RevealText text={slotStart ? "Cancel your consultation?" : "Cancel your request?"} headingRef={headingRef} className={heading} />
          {slotStart ? (
            <div className="mt-6">
              <When slot={slotStart} tz={tz} />
            </div>
          ) : null}
          <FieldError message={error} />
          <div className="mt-9 flex flex-wrap items-center gap-x-8 gap-y-4">
            <LabelButton type="button" loading={cancelling} onClick={() => void cancel()}>
              Yes, cancel
            </LabelButton>
            <TextLink onClick={() => show("view")} disabled={cancelling}>
              Keep it
            </TextLink>
          </div>
        </div>
      ) : (
        <div>
          <RevealText text={title} headingRef={headingRef} className={heading} />
          {slotStart ? (
            <div className={`mt-6 ${cancelled ? "line-through opacity-70" : ""}`}>
              <When slot={slotStart} tz={tz} />
            </div>
          ) : null}
          {whatsapp && !cancelled && !over ? (
            <div className="mt-4">
              <HowToJoin meetUrl={null} whatsapp={whatsapp} />
            </div>
          ) : null}
          <div className="mt-9 space-y-4">
            {cancelled || over ? (
              <LabelLink href="/book">Book again</LabelLink>
            ) : slotStart ? (
              <CalendarLinks slot={slotStart} minutes={minutes} place={{ meetUrl, whatsapp }} />
            ) : (
              <LabelButton type="button" onClick={() => show("time")}>
                Choose a time
              </LabelButton>
            )}
            {cancelled || over ? null : (
              <div className="flex flex-wrap gap-x-8 gap-y-1">
                {whatsapp ? null : <HowToJoin meetUrl={meetUrl} whatsapp={null} />}
                {canChange && slotStart ? <TextLink onClick={() => show("time")}>Change time</TextLink> : null}
                {canChange ? <TextLink onClick={() => show("cancel")}>Cancel</TextLink> : null}
              </div>
            )}
          </div>
        </div>
      )}
    </Shell>
  );
}

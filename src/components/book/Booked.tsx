"use client";

import type { Ref } from "react";
import { RevealText } from "@/components/december/primitives";
import { formatDay, formatTime } from "@/components/december/SlotPicker";
import { firstName, type BookResponse } from "@/lib/book/types";
import { consultationIcs } from "@/lib/december/ics";
import { LAGOS } from "./TimePicker";
import { LabelLink, TextLink, textLinkClass } from "./ui";

const TITLE = "GRWTEE styling consultation";

function googleCalendarUrl(slot: string, minutes: number, meetUrl: string | null): string {
  const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, "");
  const start = Date.parse(slot);
  const url = new URL("https://calendar.google.com/calendar/render");
  url.search = new URLSearchParams({
    action: "TEMPLATE",
    text: TITLE,
    dates: `${stamp(start)}/${stamp(start + minutes * 60_000)}`,
    ...(meetUrl ? { location: meetUrl } : {})
  }).toString();
  return url.toString();
}

function downloadIcs(slot: string, minutes: number) {
  const url = URL.createObjectURL(
    new Blob([consultationIcs(slot, minutes, { title: TITLE, uid: "book" })], { type: "text/calendar" })
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "grwtee-consultation.ics";
  a.click();
  URL.revokeObjectURL(url);
}

/** Date and time in the client's zone, with Lagos time when it differs. */
export function When({ slot, tz }: { slot: string; tz: string }) {
  const time = formatTime(slot, tz);
  const lagos = formatTime(slot, LAGOS);
  return (
    <p className="font-heading text-2xl leading-snug lining-nums text-thread sm:text-3xl">
      {formatDay(slot, tz)}, {time}
      {time === lagos ? null : <span className="block font-body text-lg text-chalk">{lagos} in Lagos</span>}
    </p>
  );
}

export function CalendarLinks({ slot, minutes, meetUrl }: { slot: string; minutes: number; meetUrl: string | null }) {
  return (
    <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
      <LabelLink href={googleCalendarUrl(slot, minutes, meetUrl)} target="_blank" rel="noreferrer">
        Add to Google Calendar
      </LabelLink>
      <TextLink onClick={() => downloadIcs(slot, minutes)}>Apple or Outlook</TextLink>
    </div>
  );
}

export function Booked({
  name,
  email,
  booking,
  minutes,
  tz,
  headingRef
}: {
  name: string;
  email: string;
  booking: Omit<BookResponse, "success">;
  minutes: number;
  tz: string;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  const { slotStart, meetUrl, manageUrl } = booking;
  return (
    <div>
      <RevealText
        text={slotStart ? `You're booked, ${firstName(name)}` : `Request sent, ${firstName(name)}`}
        headingRef={headingRef}
        className="font-heading text-[2.4rem] font-medium leading-[1.1] text-cream sm:text-6xl"
      />
      <div className="reveal-fade-up mt-7" style={{ animationDelay: "0.25s" }}>
        {slotStart ? <When slot={slotStart} tz={tz} /> : null}
        <p className="mt-4 font-body text-lg leading-relaxed text-cream">
          {slotStart ? "Your invite is on its way to " : "We'll email you a time at "}
          <span className="[overflow-wrap:anywhere]">{email}</span>.
        </p>
      </div>
      <div className="reveal-fade-up mt-9" style={{ animationDelay: "0.4s" }}>
        {slotStart ? <CalendarLinks slot={slotStart} minutes={minutes} meetUrl={meetUrl} /> : null}
        <div className="mt-4 flex flex-wrap gap-x-8 gap-y-1">
          {meetUrl ? (
            <a href={meetUrl} target="_blank" rel="noreferrer" className={textLinkClass}>
              Join Google Meet
            </a>
          ) : null}
          {manageUrl ? (
            <a href={manageUrl} className={textLinkClass}>
              {slotStart ? "Change time or cancel" : "Choose a time or cancel"}
            </a>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function stamp(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** Minimal single-event .ics for "Add to calendar". `uid` names the flow; the start time is added to it. */
export function consultationIcs(
  startIso: string,
  minutes = 30,
  { title = "GRWTEE December consultation", uid = "december" }: { title?: string; uid?: string } = {}
): string {
  const start = new Date(startIso);
  const end = new Date(start.getTime() + minutes * 60_000);
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//GRWTEE//December Consultation//EN",
    "BEGIN:VEVENT",
    `UID:${stamp(start)}-${uid}@grwtee.com`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${title}`,
    "DESCRIPTION:Your Google Meet link is in the invite from book@grwtee.com.",
    "END:VEVENT",
    "END:VCALENDAR"
  ].join("\r\n");
}

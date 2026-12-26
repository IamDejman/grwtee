import {
  button,
  layout,
  para,
  rowsTable,
  send,
  slotBlock,
  stylistInbox,
  title,
  type Email
} from "@/lib/december/emails";
import { describeSlot, formatSlot } from "@/lib/december/format";
import { escapeHtml } from "@/lib/email-templates";
import { callVia, requestRows, type ClientBooking } from "./format";
import { phoneText } from "./phone";
import { callLabel, firstName } from "./types";

/** /book emails, in the same layout as December's. Every send is best effort and never undoes a booking. */

const LAGOS = "Africa/Lagos";
const ABOUT = "GRWTEE";

const lines = (rows: [string, string][]) => rows.map(([label, value]) => `${label}: ${value}`);

/** Said wherever a Meet link would be. */
const ring = (b: ClientBooking) => `We'll call you on WhatsApp: ${phoneText(b.phone)}.`;

/** To the client: booked, or request received when they didn't choose a time. */
export function confirmationEmail(b: ClientBooking, manageUrl: string): Email {
  const timezone = b.timezone ?? LAGOS;
  const slot = b.slotStart && { slotStart: b.slotStart, timezone, meetUrl: b.meetUrl };
  const heading = slot ? `You're booked, ${firstName(b.name)}.` : `We have your request, ${firstName(b.name)}.`;
  const whatsapp = callVia(b) === "whatsapp";
  const place = callLabel(b.callVia);
  const next = slot
    ? whatsapp
      ? `${ring(b)} Your calendar invite is on its way from book@grwtee.com.`
      : "Your calendar invite with the Google Meet link is on its way from book@grwtee.com."
    : `We'll reply with a time for your 30 minute ${place} consultation. You can also choose one yourself.`;
  const when = slot ? describeSlot(slot.slotStart, timezone) : null;
  const action = slot ? "Change time or cancel" : "Choose a time or cancel";
  const html = layout(
    `${title(heading)}
${slot ? slotBlock(slot, place) : ""}
${para(next)}
${rowsTable(requestRows(b))}
<p style="margin:0;">${button(manageUrl, action)}</p>`,
    when ?? next,
    ABOUT
  );
  const text = [
    heading,
    "",
    ...(when ? [when, `30 minutes on ${place}${b.meetUrl ? `: ${b.meetUrl}` : ""}`, ""] : []),
    next,
    "",
    ...lines(requestRows(b)),
    "",
    `${action}: ${manageUrl}`
  ].join("\n");
  return { subject: slot ? `You're booked: ${formatSlot(slot.slotStart, timezone).day}` : "We have your request", html, text };
}

export async function sendConfirmation(b: ClientBooking, manageUrl: string): Promise<boolean> {
  const email = confirmationEmail(b, manageUrl);
  return send(b.email, email.subject, email.html, email.text, await stylistInbox());
}

export type StylistEvent = { kind: "booked" } | { kind: "rescheduled"; previousStart: Date } | { kind: "cancelled" };

function stylistCopy(b: ClientBooking, event: StylistEvent): { heading: string; detail: string } {
  const lagos = b.slotStart && describeSlot(b.slotStart, LAGOS);
  if (event.kind === "cancelled") {
    return {
      heading: `${b.name} cancelled`,
      detail: lagos ? `Was ${lagos}. The time is open again.` : "They hadn't chosen a time."
    };
  }
  if (event.kind === "rescheduled") {
    return {
      heading: `${b.name} moved their consultation`,
      detail: `From ${describeSlot(event.previousStart, LAGOS)} to ${lagos}.`
    };
  }
  if (!b.slotStart) return { heading: `New request: ${b.name}`, detail: "No time chosen. Reply with one." };
  const theirs =
    b.timezone && b.timezone !== LAGOS
      ? ` That's ${formatSlot(b.slotStart, b.timezone).time} for the client (${b.timezone.replace(/_/g, " ")}).`
      : "";
  return { heading: `New booking: ${b.name}`, detail: `${lagos}.${theirs}` };
}

export function stylistEmail(b: ClientBooking, event: StylistEvent, siteUrl: string): Email {
  const { heading, detail } = stylistCopy(b, event);
  const adminUrl = `${siteUrl.replace(/\/$/, "")}/admin/bookings`;
  const rows: [string, string][] = [
    ["Email", b.email],
    ["Phone", b.phone],
    ["Call", callLabel(b.callVia)],
    ...(event.kind === "booked" ? requestRows(b) : [])
  ];
  if (event.kind === "booked" && b.heardFrom.length) rows.push(["Heard from", b.heardFrom.join(", ")]);
  const html = layout(
    `${title(heading)}
${para(escapeHtml(detail))}
${rowsTable(rows)}
<p style="margin:0;">${button(adminUrl, "Open in admin")}</p>`,
    detail,
    ABOUT
  );
  return { subject: heading, html, text: [heading, "", detail, "", ...lines(rows), "", adminUrl].join("\n") };
}

export async function notifyStylist(b: ClientBooking, event: StylistEvent, siteUrl: string): Promise<boolean> {
  const email = stylistEmail(b, event, siteUrl);
  return send(await stylistInbox(), email.subject, email.html, email.text, b.email);
}

export function reminderEmail(b: ClientBooking & { slotStart: Date }): Email {
  // Goes out on the day or the day before, so it doesn't say which.
  const heading = "Your consultation is coming up.";
  const timezone = b.timezone ?? LAGOS;
  const when = describeSlot(b.slotStart, timezone);
  const calling = callVia(b) === "whatsapp" ? ring(b) : "";
  const change = "Need to change the time? Use the link in your confirmation email, or reply to this one.";
  const html = layout(
    `${title(heading)}
${slotBlock({ slotStart: b.slotStart, timezone, meetUrl: b.meetUrl }, callLabel(b.callVia))}
${b.meetUrl ? `<p style="margin:0 0 24px;">${button(b.meetUrl, "Join Google Meet")}</p>` : ""}${calling && para(calling)}
${para(change)}`,
    when,
    ABOUT
  );
  const text = [heading, "", when, ...(b.meetUrl ? [`Join: ${b.meetUrl}`] : []), ...(calling ? [calling] : []), "", change].join("\n");
  return { subject: `Reminder: your GRWTEE consultation, ${formatSlot(b.slotStart, timezone).day}`, html, text };
}

/** Returns whether the email was accepted, so the reminder job can retry on its next run. */
export async function sendReminder(b: ClientBooking & { slotStart: Date }): Promise<boolean> {
  const email = reminderEmail(b);
  return send(b.email, email.subject, email.html, email.text, await stylistInbox());
}

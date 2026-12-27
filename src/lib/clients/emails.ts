import { button, layout, para, rowsTable, title, type Email } from "@/lib/december/emails";
import { whatsappLink } from "@/lib/december/format";
import { escapeHtml } from "@/lib/email-templates";
import { namedDay, timeOf, today } from "./days";
import { sessionMessage, type Told } from "./messages";
import { sessionKind } from "./types";

/** Reminder emails about sessions in person. A client's address is never in one. */

/** The client's. It goes the day before, or on the day itself when that one was missed. */
export function sessionEmail({ kind, startsAt, place }: Told, now: Date): Email {
  const day = today(startsAt);
  const time = timeOf(startsAt);
  const when = day === today(now) ? "today" : "tomorrow";
  const { label, said } = sessionKind(kind);
  const heading = `Tee is going to be with you ${when} at ${time}, as discussed.`;
  const rows: [string, string][] = [
    ["When", `${namedDay(day, now)}, ${time}`],
    ["What", label],
    ["Where", place || "Your home"]
  ];
  const change = "Need to change anything? Reply to this email.";
  return {
    subject: `${when === "today" ? "Today" : "Tomorrow"} at ${time}: your ${said} with Tee`,
    html: layout(`${title(heading)}\n${rowsTable(rows)}\n${para(change)}`, rows[0][1], "GRWTEE"),
    text: [heading, "", ...rows.map(([name, value]) => `${name}: ${value}`), "", change].join("\n")
  };
}

export interface Visit extends Told {
  name: string;
  whatsapp: string;
  url: string; // their record in the admin
  email: "sent" | "failed" | "none"; // how the client's own reminder went; "none" is no address to send it to
}

const EMAILED = {
  sent: "They've had the reminder email.",
  failed: "The reminder email didn't go.",
  none: "No email address for the reminder."
};

/** The stylist's: everyone they're seeing, each with a WhatsApp message ready to send. */
export function visitsEmail(visits: Visit[], now: Date): Email {
  const days = [...new Set(visits.map((v) => today(v.startsAt)))];
  const count = `${visits.length} ${visits.length === 1 ? "session" : "sessions"}`;
  const which = days.length > 1 ? "Today and tomorrow" : days[0] === today(now) ? "Today" : "Tomorrow";
  const heading = `${which}: ${count}`;
  const sections = days.map((day) => ({
    name: namedDay(day, now),
    visits: visits
      .filter((v) => today(v.startsAt) === day)
      .map((v) => ({
        ...v,
        time: timeOf(v.startsAt),
        about: `${sessionKind(v.kind).label}, ${v.place || "their home"}. ${EMAILED[v.email]}`,
        message: whatsappLink(v.whatsapp, sessionMessage(v.name, v, now))
      }))
  }));
  const html = sections.map(
    (section) => `<h2 style="margin:0 0 16px;font-family:Georgia,'Times New Roman',serif;font-weight:normal;font-size:22px;color:#422D64;">${escapeHtml(section.name)}</h2>
${section.visits
  .map(
    (v) => `<p style="margin:0 0 4px;font-size:17px;line-height:1.5;color:#2A2233;">${escapeHtml(v.time)}, <a href="${escapeHtml(v.url)}" style="color:#422D64;text-decoration:underline;">${escapeHtml(v.name)}</a></p>
${para(escapeHtml(v.about))}
<p style="margin:0 0 32px;">${button(v.message, "Remind on WhatsApp")}</p>`
  )
  .join("\n")}`
  );
  return {
    subject: heading,
    html: layout(`${title(heading)}\n${html.join("\n")}`, visits.map((v) => `${timeOf(v.startsAt)} ${v.name}`).join(", "), "GRWTEE"),
    text: [
      heading,
      ...sections.flatMap((section) => [
        "",
        section.name,
        ...section.visits.flatMap((v) => ["", `${v.time}, ${v.name}`, v.about, `Remind on WhatsApp: ${v.message}`, `Their record: ${v.url}`])
      ])
    ].join("\n")
  };
}

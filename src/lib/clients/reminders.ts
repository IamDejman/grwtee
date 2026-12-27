import type { Prisma } from "@prisma/client";
import { siteUrl } from "@/lib/agreement/access";
import { send, stylistInbox, type Email } from "@/lib/december/emails";
import { calendarConfig } from "@/lib/december/google-calendar";
import { prisma } from "@/lib/prisma";
import { addDays, isSoon, momentOf, today } from "./days";
import { sessionEmail, visitsEmail, type Visit } from "./emails";
import { openDetails, whatsappOf } from "./service";
import { sessionGone, sessionView } from "./sessions";
import type { SessionView } from "./types";

/**
 * The day before a session in person, the client is emailed, and the stylist gets the day's list with a WhatsApp
 * message ready for each client. A session is marked before its email goes with the start time the email gives, so
 * nothing goes twice, and one that moves is due again.
 */

const withRecord = { record: { select: { name: true, email: true, sealed: true } } } satisfies Prisma.ClientSessionInclude;
type Session = Prisma.ClientSessionGetPayload<{ include: typeof withRecord }>;
type Mark = "remindedFor" | "notifiedFor";

const isDone = (s: Session, mark: Mark) => s[mark]?.getTime() === s.startsAt.getTime();

/** The session, as long as it hasn't changed since it was read. */
const unchanged = ({ id, startsAt, kind, place }: Session) => ({ id, startsAt, kind, place });

/** False when another run has it, or it was changed or cancelled meanwhile. */
async function claim(s: Session, mark: Mark): Promise<boolean> {
  const { count } = await prisma.clientSession.updateMany({
    where: { ...unchanged(s), [mark]: s[mark] },
    data: { [mark]: s.startsAt }
  });
  return count > 0;
}

/** Its email didn't go, so it's due again on the next run. */
async function release(s: Session, mark: Mark): Promise<void> {
  await prisma.clientSession.updateMany({ where: { id: s.id, [mark]: s.startsAt }, data: { [mark]: s[mark] } });
}

/** The same rule as the consultation reminders: nothing is sent from a developer's computer. */
const isDryRun = () => !calendarConfig() && process.env.NODE_ENV !== "production";

async function deliver(to: string, email: Email, replyTo?: string): Promise<boolean> {
  try {
    return await send(to, email.subject, email.html, email.text, replyTo);
  } catch (err) {
    console.error("[Clients] Reminder failed", err);
    return false;
  }
}

/** Why it couldn't be claimed: it went on another run, or the session was changed or cancelled meanwhile. */
async function lost(s: Session, mark: Mark): Promise<"taken" | "changed"> {
  const taken = await prisma.clientSession.findFirst({ where: { ...unchanged(s), [mark]: s.startsAt }, select: { id: true } });
  return taken ? "taken" : "changed";
}

async function remindClient(s: Session, now: Date): Promise<Visit["email"] | "taken" | "changed"> {
  if (isDone(s, "remindedFor")) return "taken";
  if (!s.record.email) return "none";
  const { kind, place } = sessionView(s);
  if (!(await claim(s, "remindedFor"))) return lost(s, "remindedFor");
  if (await deliver(s.record.email, sessionEmail({ kind, startsAt: s.startsAt, place }, now), await stylistInbox())) return "sent";
  await release(s, "remindedFor");
  return "failed";
}

type Listed = { session: Session; visit: Visit };

/** False when the list didn't go. */
async function tellStylist(list: Listed[], now: Date): Promise<boolean> {
  const claimed: Session[] = [];
  const changed = new Set<Session>();
  for (const { session } of list) {
    if (isDone(session, "notifiedFor")) continue;
    if (await claim(session, "notifiedFor")) claimed.push(session);
    else if ((await lost(session, "notifiedFor")) === "changed") changed.add(session);
    else if (!claimed.length) return true; // another run is sending this list
  }
  if (!claimed.length) return true;
  const visits = list.filter((l) => !changed.has(l.session)).map((l) => l.visit);
  if (await deliver(await stylistInbox(), visitsEmail(visits, now))) return true;
  for (const s of claimed) await release(s, "notifiedFor");
  return false;
}

/** The daily run: tomorrow's sessions, and any later today that were missed or put in since. */
export async function sendSessionReminders(now = new Date()): Promise<{ sent: number; failed: number; skipped: number }> {
  const ahead = await prisma.clientSession.findMany({
    where: { startsAt: { gt: now, lt: momentOf(addDays(today(now), 2), "00:00") } },
    include: withRecord,
    orderBy: [{ startsAt: "asc" }, { createdAt: "asc" }]
  });
  if (isDryRun()) {
    console.info("[Clients] Dry run: %d sessions coming up, nothing sent", ahead.length);
    return { sent: 0, failed: 0, skipped: ahead.length };
  }

  const counts = { sent: 0, failed: 0, skipped: 0 };
  const listed: Listed[] = [];
  for (const session of ahead) {
    const outcome = await remindClient(session, now);
    if (outcome === "none" || outcome === "changed") counts.skipped++;
    else if (outcome !== "taken") counts[outcome]++;
    if (outcome === "changed") continue;
    const { kind, place } = sessionView(session);
    const { name, sealed } = session.record;
    listed.push({
      session,
      visit: {
        kind,
        startsAt: session.startsAt,
        place,
        name,
        whatsapp: whatsappOf(openDetails({ id: session.recordId, sealed })),
        url: `${siteUrl()}/admin/clients/records/${session.recordId}?tab=sessions`,
        email: outcome === "taken" ? "sent" : outcome
      }
    });
  }

  // A day the stylist hasn't been told about in full is listed in full.
  const news = new Set(listed.filter((l) => !isDone(l.session, "notifiedFor")).map((l) => today(l.session.startsAt)));
  const list = listed.filter((l) => news.has(today(l.session.startsAt)));
  if (list.length && !(await tellStylist(list, now))) counts.failed++;
  return counts;
}

/** A session put in, or moved, after its reminders went out: its client is emailed now. Answers with it as kept. */
export async function remindIfSoon(recordId: string, id: string, now = new Date()): Promise<SessionView> {
  const find = async () => {
    const session = await prisma.clientSession.findFirst({ where: { id, recordId }, include: withRecord });
    if (!session) throw sessionGone();
    return session;
  };
  const session = await find();
  if (!isSoon(session.startsAt, now) || isDryRun()) return sessionView(session);
  await remindClient(session, now);
  return sessionView(await find());
}

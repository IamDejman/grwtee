"use client";

import { CalendarDays } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { EmptyState, Panel, RowAction } from "@/components/admin/ui";
import { Button } from "@/components/ui/Button";
import { namedDay, relativeDay, reminderAt, timeOf, today } from "@/lib/clients/days";
import { sessionMessage } from "@/lib/clients/messages";
import { sessionKind, type SessionView } from "@/lib/clients/types";
import { whatsappLink } from "@/lib/december/format";
import { SessionWindow } from "./SessionWindow";

export interface Client {
  name: string;
  email: string;
  whatsapp: string;
  services: string[];
}

/** The time, kept right on a page that stays open: a phone can bring one back days later. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  return now;
}

/** The daily run starts within the hour, so a reminder can only be called missed after that. */
const RUN_MS = 60 * 60 * 1000;

/** What's known of a client's reminder email, or null when this page was loaded too early to tell. */
function reminderOf(session: SessionView, email: string, now: Date, loadedAt: Date): { text: string; missed?: boolean } | null {
  if (session.reminded) return { text: "Reminder sent" };
  if (!email) return { text: "No email address for the reminder" };
  const due = reminderAt(new Date(session.startsAt));
  const over = due.getTime() + RUN_MS;
  if (session.missed || loadedAt.getTime() >= over) return { text: "Reminder not sent", missed: true };
  return now.getTime() < over ? { text: `Reminder goes ${relativeDay(today(due), now)}` } : null;
}

function Row({
  session,
  client,
  now,
  reminder,
  onEdit
}: {
  session: SessionView;
  client: Client;
  now: Date;
  reminder: ReturnType<typeof reminderOf>;
  onEdit: () => void;
}) {
  const id = useId();
  const { kind, place } = session;
  const startsAt = new Date(session.startsAt);
  return (
    <li className="flex flex-col gap-x-6 gap-y-3 py-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 break-words">
        <p id={id} className="font-medium text-atelier-ink">
          {namedDay(today(startsAt), now)}, {timeOf(startsAt)}
        </p>
        <p className="text-atelier-muted">
          {sessionKind(kind).label} at {place || "their home"}
        </p>
        {reminder ? <p className={reminder.missed ? "font-medium text-red-700" : "text-atelier-muted"}>{reminder.text}</p> : null}
      </div>
      <div className="-ml-2.5 flex shrink-0 items-center gap-1 sm:-mr-2.5 sm:ml-0">
        {startsAt > now ? (
          <a
            href={whatsappLink(client.whatsapp, sessionMessage(client.name, { kind, place, startsAt }, now))}
            target="_blank"
            rel="noopener noreferrer"
            aria-describedby={id}
            className="inline-flex min-h-11 items-center rounded-lg px-2.5 text-sm font-medium text-purple-dark transition hover:bg-atelier-lavender"
          >
            Remind on WhatsApp
          </a>
        ) : null}
        <RowAction className="min-h-11" aria-describedby={id} onClick={onEdit}>
          Edit
        </RowAction>
      </div>
    </li>
  );
}

/** When the stylist is with a client in person: what's coming first, then what's been. */
export function SessionsTab({
  url,
  client,
  sessions,
  loadedAt,
  prepare,
  onSaved,
  onDeleted
}: {
  url: string;
  client: Client;
  sessions: SessionView[];
  loadedAt: Date;
  /** Saves what's still being typed, and answers whether that worked. */
  prepare: () => Promise<boolean>;
  onSaved: (session: SessionView) => void;
  onDeleted: (id: string) => void;
}) {
  const now = useNow();
  const [open, setOpen] = useState<{ session: SessionView | null } | null>(null);
  const isAhead = (s: SessionView) => new Date(s.startsAt) > now;
  const groups = [
    { title: "Upcoming", those: sessions.filter(isAhead) },
    { title: "Past", those: sessions.filter((s) => !isAhead(s)).reverse() }
  ].filter((g) => g.those.length);
  const add = (
    <Button size="sm" className="min-h-11" onClick={() => setOpen({ session: null })}>
      Add session
    </Button>
  );
  return (
    <>
      {groups.length ? (
        <div className="space-y-10">
          {groups.map(({ title, those }, i) => (
            <section key={title} aria-labelledby={`sessions-${title}`}>
              <div className="mb-4 flex min-h-11 items-center justify-between gap-4">
                <h2 id={`sessions-${title}`} className="font-cormorant text-2xl font-medium text-atelier-ink">
                  {title}
                </h2>
                {i ? null : add}
              </div>
              <Panel className="!py-0">
                <ul className="divide-y divide-atelier-border/70">
                  {those.map((s) => (
                    <Row
                      key={s.id}
                      session={s}
                      client={client}
                      now={now}
                      reminder={isAhead(s) ? reminderOf(s, client.email, now, loadedAt) : null}
                      onEdit={() => setOpen({ session: s })}
                    />
                  ))}
                </ul>
              </Panel>
            </section>
          ))}
        </div>
      ) : (
        <EmptyState icon={CalendarDays} title="No sessions yet" action={add} />
      )}
      {open ? (
        <SessionWindow
          url={url}
          client={client}
          session={open.session}
          now={now}
          prepare={prepare}
          onSaved={onSaved}
          onDeleted={onDeleted}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </>
  );
}

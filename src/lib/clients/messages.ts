import { namedDay, relativeDay, timeOf, today } from "./days";
import { sessionKind, type SessionKind } from "./types";

/** What clients are told, in WhatsApp messages and emails. Browser-safe. */

const TITLES = new Set(
  "mr mrs ms miss dr prof professor sir madam lady chief alhaji alhaja hajia engr arc barr pastor rev reverend bishop apostle prophet prophetess evang evangelist deacon deaconess elder oba olori otunba prince princess hon honourable senator ambassador captain colonel general major aunty auntie uncle mama iya baba mummy daddy big".split(" ")
);

/** The name to greet someone by: "Ada" for Ada Obi, and all of "Mrs Obi", never just "Mrs". */
export function callName(name: string): string {
  const [first = "", ...rest] = name.trim().split(/\s+/);
  return rest.length && TITLES.has(first.toLowerCase().replace(/\.$/, "")) ? [first, ...rest].join(" ") : first;
}

export interface Told {
  kind: SessionKind;
  startsAt: Date;
  place: string; // "" is the client's home
}

/** The WhatsApp reminder, whichever day it's sent. */
export function sessionMessage(name: string, { kind, startsAt, place }: Told, now = new Date()): string {
  const day = today(startsAt);
  const near = relativeDay(day, now);
  const when = near === "tomorrow" ? `tomorrow, ${namedDay(day, now)},` : near;
  return [
    `Hi ${callName(name)}, Tee is going to be with you ${when} at ${timeOf(startsAt)} for your ${sessionKind(kind).said}, as discussed.`,
    ...(place ? [`Place: ${place}`] : [])
  ].join("\n");
}

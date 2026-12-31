import { RowAction } from "@/components/admin/ui";
import { byMonth, dayInMonth, monthOf } from "@/lib/clients/days";
import type { LookView } from "@/lib/clients/types";
import { toggle } from "./lookbook";

/** The looks to put in a lookbook, numbered in the order they'll come. */
export function LookPicker({ url, looks, picked, onChange }: { url: string; looks: LookView[]; picked: string[]; onChange: (picked: string[]) => void }) {
  return (
    <div className="space-y-6">
      {byMonth(looks).map(([month, group]) => {
        const ids = group.map((look) => look.id);
        const all = ids.every((id) => picked.includes(id)) ? "Clear" : "Select all";
        return (
          <section key={month} aria-labelledby={`pick-${month}`}>
            <div className="mb-2 flex min-h-11 items-center justify-between gap-4">
              <h3 id={`pick-${month}`} className="text-base font-semibold text-atelier-ink">
                {monthOf(month)}
              </h3>
              <RowAction className="min-h-11" aria-label={`${all}, ${monthOf(month)}`} onClick={() => onChange(toggle(picked, ids))}>
                {all}
              </RowAction>
            </div>
            <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5">
              {group.map((look) => {
                const place = picked.indexOf(look.id) + 1;
                const day = dayInMonth(look.day);
                return (
                  <li key={look.id}>
                    <button
                      type="button"
                      aria-pressed={place > 0}
                      aria-label={`${look.title ? `${look.title}, ` : ""}${day}${place ? `, number ${place}` : ""}`}
                      onClick={() => onChange(toggle(picked, [look.id]))}
                      className={`relative block aspect-[3/4] w-full scroll-mb-28 overflow-hidden rounded-xl bg-atelier-lavender transition ${
                        place ? "ring-2 ring-purple-dark ring-offset-2" : "opacity-60 hover:opacity-100"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`${url}/photos/${look.photos[0].id}?small`} alt="" loading="lazy" className="h-full w-full object-cover" />
                      {place ? (
                        <span
                          aria-hidden
                          className="absolute right-1.5 top-1.5 flex h-7 min-w-7 items-center justify-center rounded-full bg-purple-dark px-2 text-sm font-semibold tabular-nums text-white"
                        >
                          {place}
                        </span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

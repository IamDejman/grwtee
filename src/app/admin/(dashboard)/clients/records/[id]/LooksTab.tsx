"use client";

import { Shirt } from "lucide-react";
import { useState } from "react";
import { EmptyState } from "@/components/admin/ui";
import { Button } from "@/components/ui/Button";
import { byMonth, dayInMonth, monthOf } from "@/lib/clients/days";
import type { LookView } from "@/lib/clients/types";
import { LookWindow } from "./LookWindow";
import { usePhotoPicker } from "./usePhotoPicker";

function Card({ url, look, onOpen }: { url: string; look: LookView; onOpen: () => void }) {
  const day = dayInMonth(look.day);
  const about = [look.title ? day : "", look.photos.length > 1 ? `${look.photos.length} photos` : ""].filter(Boolean).join(", ");
  return (
    <button type="button" onClick={onOpen} className="group block w-full rounded-xl text-left">
      <span className="flex aspect-[3/4] items-center justify-center overflow-hidden rounded-xl bg-atelier-lavender text-atelier-muted">
        {look.photos.length ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`${url}/photos/${look.photos[0].id}?small`}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover transition duration-200 group-hover:opacity-90"
          />
        ) : (
          <Shirt className="h-8 w-8" aria-hidden />
        )}
      </span>
      <span className="mt-2 block break-words font-medium text-atelier-ink">{look.title || day}</span>
      {about ? <span className="block text-sm text-atelier-muted">{about}</span> : null}
    </button>
  );
}

/** The outfits put together for a client, newest month first. */
export function LooksTab({
  url,
  looks,
  onSaved,
  onDeleted
}: {
  url: string;
  looks: LookView[];
  onSaved: (look: LookView) => void;
  onDeleted: (id: string) => void;
}) {
  const [open, setOpen] = useState<{ look: LookView | null; files: File[] } | null>(null);
  const picker = usePhotoPicker((files) => setOpen({ look: null, files }));
  const add = (
    <Button size="sm" className="min-h-11" onClick={picker.open}>
      Add looks
    </Button>
  );
  return (
    <>
      {looks.length ? (
        <div className="space-y-10">
          {byMonth(looks).map(([month, group], i) => (
            <section key={month} aria-labelledby={`looks-${month}`}>
              <div className="mb-4 flex min-h-11 items-center justify-between gap-4">
                <h2 id={`looks-${month}`} className="font-cormorant text-2xl font-medium text-atelier-ink">
                  {monthOf(month)}
                </h2>
                {i ? null : add}
              </div>
              <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 xl:grid-cols-4">
                {group.map((look) => (
                  <li key={look.id}>
                    <Card url={url} look={look} onOpen={() => setOpen({ look, files: [] })} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <EmptyState icon={Shirt} title="No looks yet" action={add} />
      )}
      {picker.input}
      {open ? <LookWindow url={url} {...open} onSaved={onSaved} onDeleted={onDeleted} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

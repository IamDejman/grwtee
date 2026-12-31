"use client";

import { Plus, X } from "lucide-react";
import { useCallback } from "react";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { shopOf } from "@/lib/clients/links";
import { LIMITS, type ShopLink } from "@/lib/clients/types";
import { roomIn, shown, takeLinks, type DraftLook } from "./drafts";
import { usePhotoPicker } from "./usePhotoPicker";

const tile = "h-32 w-24 rounded-lg";

/** A photo still on this device. Its address is made when it's shown and given up when it goes. */
function Picked({ bytes, alt }: { bytes: ArrayBuffer; alt: string }) {
  const show = useCallback(
    (img: HTMLImageElement) => {
      const address = URL.createObjectURL(new Blob([bytes], { type: "image/jpeg" }));
      img.src = address;
      return () => URL.revokeObjectURL(address);
    },
    [bytes]
  );
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={show} alt={alt} className={`${tile} object-cover`} />;
}

/** Where the client buys the pieces. A whole list can be pasted, and each link in it gets a row. */
function Links({ look, onChange }: { look: DraftLook; onChange: (words: Partial<Pick<DraftLook, "links" | "adding">>) => void }) {
  const { links, adding } = look;
  const change = (at: number, next: ShopLink[]) => onChange({ links: links.flatMap((link, i) => (i === at ? next : link)) });
  return (
    <fieldset className="min-w-0">
      <legend className="text-sm font-semibold text-gray-dark">Shop links</legend>
      {links.length ? (
        <ul className="mt-1 space-y-2">
          {links.map((link, i) => (
            <li key={link.url} className="flex flex-wrap items-center gap-x-1 sm:flex-nowrap">
              <div className="-mt-1 w-full min-w-0 sm:w-auto sm:flex-1">
                <Input
                  aria-label={`Name of link ${i + 1}`}
                  value={link.name}
                  placeholder="Name"
                  maxLength={LIMITS.linkName}
                  autoComplete="off"
                  onChange={(e) => change(i, [{ ...link, name: e.target.value }])}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.preventDefault();
                  }}
                  className="min-h-11"
                />
              </div>
              <a
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-11 min-w-0 flex-1 items-center px-3 text-sm text-purple-dark underline underline-offset-4 sm:w-40 sm:flex-none sm:px-2"
              >
                <span className="truncate">{shopOf(link.url)}</span>
              </a>
              <button
                type="button"
                aria-label={`Remove link ${i + 1}`}
                onClick={() => change(i, [])}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-atelier-muted transition hover:bg-atelier-lavender hover:text-atelier-ink"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <Textarea
        aria-label="Add shop links"
        placeholder="Paste links"
        rows={1}
        value={adding}
        autoComplete="off"
        onChange={(e) => {
          const typed = e.target.value;
          // Pasted, or finished with Enter. A link being typed is left alone until then.
          const whole = typed.length - adding.length > 10 || typed.endsWith("\n");
          const { links, adding: left } = takeLinks(look, typed);
          onChange(whole && links !== look.links ? { links, adding: left } : { adding: typed });
        }}
        className="min-h-11"
      />
    </fieldset>
  );
}

/** One look's photos, title, note and shop links. */
export function LookFields({
  url,
  look,
  beside,
  onChange,
  onAdd,
  onRemove
}: {
  url: string;
  look: DraftLook;
  /** On a wide screen, puts the words beside the photos. */
  beside: boolean;
  onChange: (words: Partial<Pick<DraftLook, "title" | "note" | "links" | "adding">>) => void;
  onAdd: (files: File[]) => void;
  onRemove: (photoId: string) => void;
}) {
  const picker = usePhotoPicker(onAdd);
  const photos = shown(look);
  return (
    <div className={beside ? "grid grid-cols-1 gap-4 sm:grid-cols-[19rem_minmax(0,1fr)] sm:gap-6" : "space-y-4"}>
      <ul className="flex flex-wrap content-start gap-2">
        {photos.map((photo, i) => (
          <li key={photo.id} className="relative">
            {photo.state === "reading" ? (
              <span className={`${tile} block animate-pulse bg-atelier-lavender motion-reduce:animate-none`} />
            ) : photo.state === "ready" ? (
              <Picked bytes={photo.bytes} alt={`Photo ${i + 1}`} />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`${url}/photos/${photo.id}?small`} alt={`Photo ${i + 1}`} className={`${tile} bg-atelier-lavender object-cover`} />
            )}
            {photos.length > 1 ? (
              <button
                type="button"
                aria-label={`Remove photo ${i + 1}`}
                onClick={() => onRemove(photo.id)}
                className="group absolute right-0 top-0 flex h-11 w-11 items-start justify-end rounded-lg p-1.5"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-atelier-ink shadow transition group-hover:bg-atelier-lavender">
                  <X className="h-4 w-4" aria-hidden />
                </span>
              </button>
            ) : null}
          </li>
        ))}
        {roomIn(look) > 0 ? (
          <li>
            <button
              type="button"
              aria-label={photos.length ? "Add photos to this look" : "Add photos"}
              onClick={picker.open}
              className={`${tile} flex items-center justify-center border border-dashed border-atelier-faint text-atelier-muted transition hover:border-purple-dark hover:text-purple-dark`}
            >
              <Plus className="h-5 w-5" aria-hidden />
            </button>
            {picker.input}
          </li>
        ) : null}
      </ul>
      <div className="space-y-3">
        <Input
          label="Title"
          value={look.title}
          maxLength={LIMITS.title}
          autoComplete="off"
          onChange={(e) => onChange({ title: e.target.value })}
          // Enter would save every look in the window, often before the next one has its title.
          onKeyDown={(e) => {
            if (e.key === "Enter") e.preventDefault();
          }}
          className="min-h-11"
        />
        <Textarea label="Note" rows={2} value={look.note} maxLength={LIMITS.text} onChange={(e) => onChange({ note: e.target.value })} />
        <Links look={look} onChange={onChange} />
      </div>
    </div>
  );
}

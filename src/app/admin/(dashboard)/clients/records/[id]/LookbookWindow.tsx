"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/admin/Modal";
import { answer, post } from "@/components/agreement/api";
import { Button } from "@/components/ui/Button";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/Input";
import { adminFetch } from "@/lib/adminFetch";
import { formatDay } from "@/app/admin/(dashboard)/bookings/booking";
import { shrinkImage } from "@/lib/browser-image";
import type { FoundCover } from "@/lib/clients/covers";
import { FIRST_DAY, LAST_DAY, today } from "@/lib/clients/days";
import { COVER_TITLE, LIMITS, type LookView } from "@/lib/clients/types";
import { clientMessage } from "../../message";
import { firstPick, pagesIn, titleFor, titleSize, toBlob } from "./lookbook";
import { LookPicker } from "./LookPicker";
import { fetchPdf, PdfButtons, useWork } from "./pdf-file";
import { useBack } from "./useBack";
import { usePhotoPicker } from "./usePhotoPicker";

type Cover = { src: string; image: Blob };

/** The cover as the PDF draws it. Its sizes are parts of the page's width, so it holds at any size. */
function Preview({ cover, title, name, date }: { cover: string | null; title: string; name: string; date: string }) {
  const size = (points: number) => `${(points / COVER_TITLE.page) * 100}cqw`;
  return (
    <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl bg-purple-dark text-white [container-type:inline-size]">
      {cover ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={cover} alt="" className="absolute inset-0 h-full w-full object-cover" />
      ) : null}
      <div className={`absolute inset-0 flex flex-col items-center justify-center px-[6cqw] text-center ${cover ? "bg-black/[0.38]" : ""}`}>
        <p className="max-w-full break-words font-cormorant font-bold uppercase leading-none" style={{ fontSize: size(titleSize(title)) }}>
          {title}
        </p>
        <p className="mt-[2cqw] max-w-full break-words font-cormorant italic leading-tight" style={{ fontSize: size(24) }}>
          {name}
        </p>
        <p className="mt-[1cqw]" style={{ fontSize: size(12) }}>
          {date}
        </p>
      </div>
    </div>
  );
}

/** Puts together a lookbook: a cover for where the client is going, then the looks chosen for it. */
export function LookbookWindow({
  url,
  name,
  looks,
  prepare,
  onClose
}: {
  url: string;
  name: string;
  /** Only those with photos. */
  looks: LookView[];
  prepare: () => Promise<boolean>;
  onClose: () => void;
}) {
  const [place, setPlace] = useState("");
  const [title, setTitle] = useState<string | null>(null); // until it's changed, it follows the place
  const [who, setWho] = useState(name);
  const [day, setDay] = useState(today);
  const [cover, setCover] = useState<Cover | null>(null);
  const [found, setFound] = useState<FoundCover[] | null>(null);
  const [finding, setFinding] = useState(false);
  const [picked, setPicked] = useState(() => firstPick(looks));
  const [file, setFile] = useState<File | null>(null);
  const [touched, setTouched] = useState(false);
  const { confirm, dialog } = useConfirm();
  const work = useWork();
  const { setError } = work;

  /** Any change means the file made before is out of date. */
  const changed = () => {
    setTouched(true);
    setFile(null);
    setError(null);
  };
  const choose = (next: Cover) => {
    changed();
    setCover(next);
  };

  const source = cover?.src;
  useEffect(() => () => {
    if (source?.startsWith("blob:")) URL.revokeObjectURL(source);
  }, [source]);

  const upload = usePhotoPicker(([photo]) => {
    void shrinkImage(photo, 2000)
      .catch(() => photo)
      .then((image) => {
        // One the browser can't open comes back as it was.
        if (image === photo) setError(`${photo.name} couldn't be opened. Use a JPEG, PNG or WebP photo.`);
        else choose({ src: URL.createObjectURL(image), image });
      });
  }, false);

  const find = async () => {
    setFinding(true);
    setFound(null);
    setError(null);
    try {
      const { data } = await answer<{ data: { covers: FoundCover[] } }>(adminFetch("/api/admin/clients/covers", post({ place })));
      setFound(data.covers);
      const [best] = data.covers;
      if (!best) return;
      changed();
      // One they uploaded stays until they tap another.
      setCover((now) => (now?.src.startsWith("blob:") ? now : { src: best.image, image: toBlob(best.image) }));
    } catch (err) {
      setError(clientMessage(err));
    } finally {
      setFinding(false);
    }
  };

  const heading = title ?? titleFor(place);
  const pages = pagesIn(looks, picked);
  const goodDay = day >= FIRST_DAY && day <= LAST_DAY;

  const make = async (): Promise<File | null> => {
    if (file) return file;
    if (!(await prepare())) {
      setError("The latest changes aren't saved, so they'd be missing from the lookbook. Close this and try again.");
      return null;
    }
    const body = new FormData();
    body.set("options", JSON.stringify({ title: heading, name: who, day, looks: picked }));
    if (cover) body.set("cover", new File([cover.image], "cover.jpg", { type: "image/jpeg" }));
    const made = await fetchPdf(`${url}/lookbook`, { method: "POST", body });
    setFile(made);
    return made;
  };

  const close = async () => {
    if (work.busy) return;
    const leave = !touched || file || (await confirm({ title: "Discard this lookbook?", confirmLabel: "Discard", cancelLabel: "Keep editing", danger: true }));
    if (leave) onClose();
  };
  useBack(() => void close());

  return (
    <Modal open onClose={() => void close()} title="Lookbook">
      <fieldset disabled={work.busy !== null} className="min-w-0 space-y-8">
        <div className="grid gap-6 sm:grid-cols-[15rem_minmax(0,1fr)] sm:items-start">
          <div className="mx-auto w-full max-w-[15rem]">
            <Preview cover={cover?.src ?? null} title={heading} name={who} date={goodDay ? formatDay(day) : ""} />
          </div>
          <div className="space-y-4">
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (place.trim().length > 1 && !finding) void find();
              }}
            >
              <Input
                label="Place"
                value={place}
                maxLength={LIMITS.place}
                autoComplete="off"
                onChange={(e) => {
                  changed();
                  setPlace(e.target.value);
                }}
                className="min-h-11 bg-white"
              />
              <div className="flex flex-wrap gap-2">
                <Button type="submit" variant="outline" size="sm" className="min-h-11" loading={finding} disabled={place.trim().length < 2}>
                  {finding ? "Finding photos…" : "Find photos"}
                </Button>
                <Button type="button" variant="ghost" size="sm" className="min-h-11" onClick={upload.open}>
                  Upload a photo
                </Button>
              </div>
            </form>
            <Input
              label="Title"
              value={heading}
              maxLength={LIMITS.title}
              error={heading.trim() ? undefined : "Enter a title"}
              onChange={(e) => {
                changed();
                setTitle(e.target.value);
              }}
              className="min-h-11 bg-white"
            />
            <div className="grid gap-4 min-[420px]:grid-cols-2">
              <Input
                label="Name"
                value={who}
                maxLength={LIMITS.name}
                error={who.trim() ? undefined : "Enter a name"}
                onChange={(e) => {
                  changed();
                  setWho(e.target.value);
                }}
                className="min-h-11 bg-white"
              />
              <Input
                label="Date"
                type="date"
                min={FIRST_DAY}
                max={LAST_DAY}
                value={day}
                error={goodDay ? undefined : "Choose a day"}
                onChange={(e) => {
                  changed();
                  setDay(e.target.value);
                }}
                className="min-h-11 bg-white"
              />
            </div>
          </div>
        </div>

        <div role="status" className="empty:hidden">
          {finding ? (
            <>
              <span className="sr-only">Finding photos…</span>
              <div aria-hidden className="grid grid-cols-3 gap-3 sm:grid-cols-6">
                {Array.from({ length: 6 }, (_, i) => (
                  <div key={i} className="aspect-[3/4] animate-pulse rounded-xl bg-atelier-lavender" />
                ))}
              </div>
            </>
          ) : found && !found.length ? (
            <p className="text-sm text-atelier-ink">No photos without a watermark were found. Try a landmark there, or upload a photo.</p>
          ) : null}
        </div>
        {found?.length ? (
          <ul aria-label="Cover photos" className="grid grid-cols-3 gap-3 sm:grid-cols-6">
            {found.map(({ image, from }, i) => (
              <li key={image}>
                <button
                  type="button"
                  aria-pressed={image === cover?.src}
                  aria-label={`Photo ${i + 1}, from ${from}`}
                  title={from}
                  onClick={() => choose({ src: image, image: toBlob(image) })}
                  className={`block aspect-[3/4] w-full scroll-mb-28 overflow-hidden rounded-xl transition ${
                    image === cover?.src ? "ring-2 ring-purple-dark ring-offset-2" : "hover:opacity-80"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={image} alt="" className="h-full w-full object-cover" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        <LookPicker
          url={url}
          looks={looks}
          picked={picked}
          onChange={(next) => {
            changed();
            setPicked(next);
          }}
        />
        {upload.input}
      </fieldset>
      <div className="sticky bottom-0 -mx-5 -mb-[calc(1.25rem+env(safe-area-inset-bottom))] mt-6 space-y-3 border-t border-atelier-border bg-white px-5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 sm:-mx-7 sm:-mb-7 sm:rounded-b-2xl sm:px-7">
        {work.error || pages > LIMITS.lookbookPhotos ? (
          <p className="break-words rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700" role="alert">
            {work.error ?? `A lookbook holds ${LIMITS.lookbookPhotos} photos, and these looks have ${pages}. Take some out.`}
          </p>
        ) : null}
        <div className="flex justify-end">
          <PdfButtons
            made={file !== null}
            work={work}
            make={make}
            // A search still running is about to change the cover.
            disabled={finding || !pages || pages > LIMITS.lookbookPhotos || !goodDay || !heading.trim() || !who.trim()}
          />
        </div>
      </div>
      {dialog}
    </Modal>
  );
}

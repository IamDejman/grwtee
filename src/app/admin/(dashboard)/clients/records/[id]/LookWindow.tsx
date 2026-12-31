"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/admin/Modal";
import { RowAction } from "@/components/admin/ui";
import { useUnsavedChanges } from "@/components/admin/useUnsavedChanges";
import { codeOf, post } from "@/components/agreement/api";
import { Button } from "@/components/ui/Button";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/Input";
import { shrinkImage } from "@/lib/browser-image";
import { FIRST_DAY, LAST_DAY, today } from "@/lib/clients/days";
import { LIMITS, type LookView } from "@/lib/clients/types";
import { clientMessage } from "../../message";
import {
  draftOf,
  fitsAbove,
  joinAbove,
  leftBehind,
  newLook,
  picked,
  roomIn,
  send,
  sendLook,
  setPhoto,
  takeLinks,
  uploadsTo,
  viewOf,
  type DraftLook,
  type Leftover
} from "./drafts";
import { LookFields } from "./LookFields";
import { useBack } from "./useBack";
import { usePhotoPicker } from "./usePhotoPicker";

/** Adds the photos just picked, each as a look of its own, or changes a look that's there. */
export function LookWindow({
  url,
  look,
  files,
  onSaved,
  onDeleted,
  onClose
}: {
  url: string;
  look: LookView | null;
  files: File[];
  onSaved: (look: LookView) => void;
  onDeleted: (id: string) => void;
  onClose: () => void;
}) {
  const [day, setDay] = useState(() => look?.day ?? today());
  const [looks, setLooks] = useState<DraftLook[]>(() => (look ? [draftOf(look)] : files.map(newLook)));
  const [uploads] = useState(() => uploadsTo(url));
  const [leftovers, setLeftovers] = useState<Leftover[]>([]);
  const [touched, setTouched] = useState(!look);
  const [saving, setSaving] = useState(0); // which look is on its way, from 1
  const [refused, setRefused] = useState<string[]>([]);
  const [error, setError] = useState<{ text: string; signedOut?: boolean } | null>(null);
  const { confirm, dialog } = useConfirm();
  const unsaved = touched && looks.length > 0;
  useUnsavedChanges(unsaved);

  const edit = (change: (looks: DraftLook[]) => DraftLook[]) => {
    setTouched(true);
    setError(null);
    setLooks(change);
    setLeftovers((all) => [...all, ...leftBehind(looks, change(looks))]);
    uploads.keep(change(looks));
  };
  const fail = (err: unknown) => {
    setError({ text: clientMessage(err), signedOut: codeOf(err) === "signed_out" });
    setSaving(0);
  };
  const more = usePhotoPicker((added) => edit((all) => [...all, ...added.map(newLook)]));

  // Photos are made smaller one at a time, since each takes a lot of a phone's memory while it's open.
  const reading = looks.flatMap((l) => l.photos).find((p) => p.state === "reading");
  useEffect(() => {
    if (reading?.state !== "reading") return;
    let current = true;
    const { id, file } = reading;
    void shrinkImage(file, LIMITS.photoEdge)
      .catch(() => file)
      // One the browser can't open comes back as it was, and the server couldn't open it either.
      .then((blob) => (blob === file ? null : blob.arrayBuffer()))
      .catch(() => null)
      .then((bytes) => {
        if (!current) return;
        if (bytes) void uploads.get({ id, bytes }).catch(() => undefined);
        else setRefused((names) => [...names, file.name]);
        setLooks((all) => setPhoto(all, id, bytes && { id, state: "ready", bytes }));
      });
    return () => {
      current = false;
    };
  }, [reading, uploads]);

  const addTo = (id: string, added: File[]) => {
    const room = roomIn(looks.find((l) => l.id === id)!);
    edit((all) => all.map((l) => (l.id === id ? { ...l, photos: [...l.photos, ...added.slice(0, room).map(picked)] } : l)));
    if (added.length > room) setError({ text: `A look holds ${LIMITS.photos} photos, so ${added.length - room} were left out.` });
  };

  const removePhoto = (id: string) => {
    const photo = looks.flatMap((l) => l.photos).find((p) => p.id === id);
    edit((all) => setPhoto(all, id, photo?.state === "kept" ? { ...photo, state: "removed" } : null));
  };

  const close = async () => {
    if (saving) return;
    const leave =
      !unsaved ||
      (await confirm({
        title: look ? "Discard your changes?" : "Discard what isn't saved?",
        confirmLabel: "Discard",
        cancelLabel: "Keep editing",
        danger: true
      }));
    if (!leave) return;
    // Best effort: one that stays is there to delete next time.
    for (const leftover of [...leftovers, ...leftBehind(looks, [])]) void send(url, () => post(leftover)).catch(() => undefined);
    uploads.keep([]);
    onClose();
  };
  useBack(() => void close());

  const save = async () => {
    setError(null);
    setRefused([]);
    const ready = looks.map((look) => takeLinks(look));
    setLooks(ready);
    const stuck = ready.find((l) => l.adding.trim());
    if (stuck) {
      const full = stuck.links.length >= LIMITS.links;
      setError({ text: full ? `A look holds ${LIMITS.links} shop links. Take some out to add more.` : `There's no link in "${stuck.adding.trim().slice(0, 60)}".` });
      return;
    }
    setSaving(1);
    const done = new Set<string>();
    try {
      for (const leftover of leftovers) {
        await send(url, () => post(leftover));
        setLeftovers((all) => all.filter((l) => l !== leftover));
      }
      // Photos the connection dropped all go again now, not one look at a time.
      for (const photo of ready.flatMap((l) => l.photos)) if (photo.state === "ready") void uploads.get(photo).catch(() => undefined);
      for (const draft of ready) {
        setSaving(done.size + 1);
        await sendLook(url, day, draft, uploads, (next) => {
          setLooks((all) => all.map((l) => (l.id === next.id ? next : l)));
          if (next.was) onSaved(viewOf(next, day));
        });
        done.add(draft.id);
      }
      onClose();
    } catch (err) {
      // The saved ones go, so the one that failed comes first and the button sends the rest.
      setLooks((all) => all.filter((l) => !done.has(l.id)));
      fail(err);
    }
  };

  const remove = async (id: string) => {
    if (!(await confirm({ title: "Delete this look?", body: "You can't undo this.", confirmLabel: "Delete", danger: true }))) return;
    setSaving(1);
    setError(null);
    try {
      await send(url, () => post({ action: "delete-look", look: id }));
      onDeleted(id);
      uploads.keep([]);
      onClose();
    } catch (err) {
      fail(err);
    }
  };

  const goodDay = day >= FIRST_DAY && day <= LAST_DAY;
  const several = looks.length > 1;
  return (
    <Modal open onClose={() => void close()} title={look ? "Edit look" : "Add looks"} size={look ? "md" : "lg"}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <fieldset disabled={saving > 0} className="min-w-0 space-y-8">
          <div className="sm:max-w-[12rem]">
            <Input
              label="Day"
              type="date"
              min={FIRST_DAY}
              max={LAST_DAY}
              value={day}
              error={goodDay ? undefined : "Choose a day"}
              onChange={(e) => {
                setTouched(true);
                setDay(e.target.value);
              }}
              className="min-h-11 bg-white"
            />
          </div>
          <ul className="space-y-8">
            {looks.map((draft, i) => (
              <li key={draft.id}>
                <LookFields
                  url={url}
                  look={draft}
                  beside={!look}
                  onChange={(words) => edit((all) => all.map((l) => (l.id === draft.id ? { ...l, ...words } : l)))}
                  onAdd={(added) => addTo(draft.id, added)}
                  onRemove={removePhoto}
                />
                {draft.was ? null : (
                  <div className="mt-1 flex justify-end">
                    {fitsAbove(looks, i) ? (
                      <RowAction className="min-h-11" onClick={() => edit((all) => joinAbove(all, i))}>
                        Join to the look above
                      </RowAction>
                    ) : null}
                    {several ? (
                      <RowAction danger className="min-h-11" onClick={() => edit((all) => all.filter((l) => l.id !== draft.id))}>
                        Remove
                      </RowAction>
                    ) : null}
                  </div>
                )}
              </li>
            ))}
          </ul>
          {look ? null : (
            <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={more.open}>
              Add more photos
            </Button>
          )}
          {more.input}
        </fieldset>
        <div className="sticky bottom-0 -mx-5 -mb-[calc(1.25rem+env(safe-area-inset-bottom))] mt-6 space-y-3 border-t border-atelier-border bg-white px-5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 sm:-mx-7 sm:-mb-7 sm:rounded-b-2xl sm:px-7">
          {error || refused.length ? (
            <p className="break-words rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700" role="alert">
              {error?.signedOut ? (
                <>
                  You&apos;re signed out.{" "}
                  <a href="/admin/login" target="_blank" className="underline">
                    Sign in
                  </a>
                  , then try again.
                </>
              ) : (
                error?.text ?? `${refused.join(", ")} couldn't be opened. Use JPEG, PNG or WebP photos.`
              )}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center justify-end gap-2">
            {look ? (
              <Button type="button" variant="ghost" size="sm" className="mr-auto min-h-11 !px-3 !text-red-700 hover:!bg-red-50" disabled={saving > 0} onClick={() => void remove(look.id)}>
                Delete look
              </Button>
            ) : null}
            <Button type="button" variant="ghost" size="sm" className="min-h-11" disabled={saving > 0} onClick={() => void close()}>
              Cancel
            </Button>
            <Button type="submit" size="sm" className="min-h-11" loading={saving > 0} disabled={!looks.length || Boolean(reading) || !goodDay}>
              {look ? "Save" : several ? (saving ? `Saving ${saving} of ${looks.length}` : `Save ${looks.length} looks`) : "Save look"}
            </Button>
          </div>
        </div>
      </form>
      {dialog}
    </Modal>
  );
}

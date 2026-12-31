"use client";

import { useMemo, useRef, useState } from "react";
import { Modal } from "@/components/admin/Modal";
import { PageHeader, Panel, SkeletonRows } from "@/components/admin/ui";
import { useToast } from "@/components/admin/Toast";
import { useFirst, useHydrated } from "@/components/admin/useFirst";
import { useUnsavedChanges } from "@/components/admin/useUnsavedChanges";
import { answer } from "@/components/agreement/api";
import { Blank, Waiting } from "@/components/agreement/Blank";
import { Document } from "@/components/agreement/Document";
import { MarkView } from "@/components/agreement/MarkView";
import { SignaturePad } from "@/components/agreement/SignaturePad";
import { SignedLine } from "@/components/agreement/SignedLine";
import { Button, ButtonLink } from "@/components/ui/Button";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { adminFetch } from "@/lib/adminFetch";
import { fieldsOf, isPerClient, MAX_DEFAULT, parseDocument, withDefaults, type Values } from "@/lib/agreement/document";
import type { Mark, TemplateView } from "@/lib/agreement/flow";
import { adminMessage, signsHere } from "../admin";

const url = "/api/admin/agreements/template";
const put = (body: object): RequestInit => ({ method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export function TemplateScreen({ first }: { first: TemplateView | null }) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [loaded, setLoaded] = useState<TemplateView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const hydrated = useHydrated();
  const ready = useFirst(first, () =>
    answer<{ data: TemplateView }>(adminFetch(url))
      .then(({ data }) => setLoaded((now) => now ?? data))
      .catch((err: unknown) => setError(adminMessage(err)))
  );
  const template = hydrated ? (loaded ?? ready) : null;
  /** What the owner has typed since the last save. */
  const [typed, setTyped] = useState<Values>({});
  const [signing, setSigning] = useState(false);
  const [busy, setBusy] = useState(false);
  const rateCard = useRef<HTMLInputElement>(null);
  const agreement = useRef<HTMLInputElement>(null);

  const body = template?.body ?? "";
  const blocks = useMemo(() => parseDocument(body), [body]);
  const fields = useMemo(() => new Map(fieldsOf(body).map((f) => [f.key, f])), [body]);
  const dirty = Object.entries(typed).some(([key, value]) => value.trim() !== fields.get(key)?.fallback);
  useUnsavedChanges(dirty);

  const send = async (path: string, init: RequestInit, said: string) => {
    setBusy(true);
    setError(null);
    try {
      const { data } = await answer<{ data: TemplateView }>(adminFetch(path, init));
      setLoaded(data);
      toast.success(said);
      return true;
    } catch (err) {
      toast.error(adminMessage(err));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (await send(url, put({ body: withDefaults(body, typed) }), "Agreement saved")) setTyped({});
  };

  const uploadRateCard = (chosen: File) => {
    if (chosen.size > 4 * 1024 * 1024) return setError("That PDF is over 4 MB. Save a smaller copy.");
    void send(
      `${url}/rate-card?name=${encodeURIComponent(chosen.name)}`,
      { method: "POST", headers: { "Content-Type": "application/pdf" }, body: chosen },
      "Rate card saved"
    );
  };

  const uploadAgreement = async (chosen: File) => {
    const sure =
      !body ||
      (await confirm({ title: "Replace the agreement?", body: "Agreements you've already made keep their words.", confirmLabel: "Replace", danger: true }));
    if (!sure) return;
    const text = await chosen.text().catch(() => null);
    if (text === null) return setError("We couldn't open that file. Choose it again.");
    if (await send(url, put({ body: text }), "Agreement saved")) setTyped({});
  };

  return (
    <>
      <PageHeader
        title="Agreement and rate card"
        actions={
          <ButtonLink href="/admin/agreements" variant="ghost" size="sm" className="max-sm:-ml-6">
            Back to agreements
          </ButtonLink>
        }
      />
      {error ? (
        <p className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      {!template ? (
        error ? null : (
          <Panel>
            <SkeletonRows />
          </Panel>
        )
      ) : (
        <div className="space-y-6">
          <Panel title="Rate card">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="min-w-0 break-words text-atelier-ink">{template.rateCard ?? "No rate card yet"}</p>
              <div className="flex flex-wrap gap-2">
                <input
                  ref={rateCard}
                  type="file"
                  accept="application/pdf"
                  aria-label="Rate card PDF"
                  className="hidden"
                  onChange={(e) => {
                    const chosen = e.target.files?.[0];
                    e.target.value = "";
                    if (chosen) uploadRateCard(chosen);
                  }}
                />
                <Button size="sm" variant="outline" disabled={busy} onClick={() => rateCard.current?.click()}>
                  {template.rateCard ? "Replace rate card" : "Upload rate card"}
                </Button>
                {template.rateCard ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={async () => {
                      if (await confirm({ title: "Remove the rate card?", body: "Agreements already sent keep theirs.", confirmLabel: "Remove", danger: true })) {
                        await send(`${url}/rate-card`, { method: "DELETE" }, "Rate card removed");
                      }
                    }}
                  >
                    Remove
                  </Button>
                ) : null}
              </div>
            </div>
          </Panel>

          <input
            ref={agreement}
            type="file"
            accept=".txt,text/plain"
            aria-label="Agreement text file"
            className="hidden"
            onChange={(e) => {
              const chosen = e.target.files?.[0];
              e.target.value = "";
              if (chosen) void uploadAgreement(chosen);
            }}
          />
          {body ? (
            <section aria-label="Agreement">
              <div className="-mx-4 bg-mat p-2 sm:mx-0 sm:rounded-2xl sm:p-6">
                <div className="mx-auto max-w-3xl">
                  <Document
                    blocks={blocks}
                    values={{}}
                    blank={(key) => {
                      const field = fields.get(key);
                      if (!field) return null;
                      if (isPerClient(field)) return <Waiting field={field} />;
                      return (
                        <Blank
                          field={field}
                          value={typed[key] ?? field.fallback}
                          max={MAX_DEFAULT}
                          onChange={(value) => setTyped((were) => ({ ...were, [key]: value }))}
                        />
                      );
                    }}
                    tick={({ number }) => <p className="mt-2 font-semibold text-mat">The client agrees to clause {number}</p>}
                    sign={(role) =>
                      role === "stylist" ? (
                        <div className="max-w-md pt-6">
                          {template.signature ? (
                            <div className="border-b-2 border-dashed border-mat/40 pb-1">
                              <MarkView mark={template.signature} name="You" />
                            </div>
                          ) : null}
                          <div className="flex flex-wrap gap-2 pt-3">
                            <Button size="sm" variant={template.signature ? "outline" : "primary"} disabled={busy} onClick={() => setSigning(true)}>
                              {template.signature ? "Change your signature" : "Add your signature"}
                            </Button>
                            {template.signature ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={busy}
                                onClick={async () => {
                                  if (await confirm({ title: "Remove your signature?", body: "Agreements you've signed keep it.", confirmLabel: "Remove", danger: true })) {
                                    await send(url, put({ signature: null }), "Signature removed");
                                  }
                                }}
                              >
                                Remove
                              </Button>
                            ) : null}
                          </div>
                        </div>
                      ) : (
                        <SignedLine>{signsHere(role)}</SignedLine>
                      )
                    }
                  />
                </div>
              </div>
              {dirty ? (
                <div className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-20 -mx-4 flex flex-wrap justify-end gap-2 border-t border-atelier-border bg-atelier-canvas px-4 py-3 sm:mx-0 lg:bottom-0">
                  <Button size="sm" variant="ghost" disabled={busy} onClick={() => setTyped({})}>
                    Undo changes
                  </Button>
                  <Button size="sm" loading={busy} onClick={save}>
                    Save
                  </Button>
                </div>
              ) : null}
              <div className="mt-4 flex justify-end">
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => agreement.current?.click()}>
                  Replace agreement
                </Button>
              </div>
            </section>
          ) : (
            <Panel title="Agreement">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-atelier-ink">No agreement yet</p>
                <Button size="sm" loading={busy} onClick={() => agreement.current?.click()}>
                  Upload agreement
                </Button>
              </div>
            </Panel>
          )}
        </div>
      )}
      {signing ? (
        <YourSignature
          first={template?.signature ?? null}
          onSave={(signature) => send(url, put({ signature }), "Signature saved")}
          onClose={() => setSigning(false)}
        />
      ) : null}
      {dialog}
    </>
  );
}

/** Kept for when she signs, so she only makes it once. */
function YourSignature({ first, onSave, onClose }: { first: Mark | null; onSave: (mark: Mark) => Promise<boolean>; onClose: () => void }) {
  const [mark, setMark] = useState(first);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!mark) return setError("Add your signature first.");
    setBusy(true);
    const saved = await onSave(mark);
    setBusy(false);
    if (saved) onClose();
  };

  return (
    <Modal open onClose={() => (busy ? undefined : onClose())} title="Your signature" size="md">
      <SignaturePad
        name="You"
        mark={mark}
        onChange={(next) => {
          setMark(next);
          setError(null);
        }}
        error={error}
        disabled={busy}
      />
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button type="button" size="sm" variant="ghost" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button type="button" size="sm" loading={busy} onClick={save}>
          Save
        </Button>
      </div>
    </Modal>
  );
}

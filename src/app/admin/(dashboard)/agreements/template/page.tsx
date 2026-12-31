"use client";

import { useEffect, useRef, useState } from "react";
import { PageHeader, Panel, SkeletonRows } from "@/components/admin/ui";
import { useToast } from "@/components/admin/Toast";
import { useUnsavedChanges } from "@/components/admin/useUnsavedChanges";
import { answer } from "@/components/agreement/api";
import { Button, ButtonLink } from "@/components/ui/Button";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { adminFetch } from "@/lib/adminFetch";
import type { TemplateView } from "@/lib/agreement/flow";
import { adminMessage } from "../admin";
import { Preview, Wording } from "../Wording";

const url = "/api/admin/agreements/template";

export default function TemplatePage() {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [template, setTemplate] = useState<TemplateView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  useUnsavedChanges(dirty);

  useEffect(() => {
    answer<{ data: TemplateView }>(adminFetch(url))
      .then(({ data }) => setTemplate(data))
      .catch((err: unknown) => setError(adminMessage(err)));
  }, []);

  const send = async (path: string, init: RequestInit, said: string) => {
    setBusy(true);
    setError(null);
    try {
      const { data } = await answer<{ data: TemplateView }>(adminFetch(path, init));
      setTemplate(data);
      toast.success(said);
      return true;
    } catch (err) {
      toast.error(adminMessage(err));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const upload = (chosen: File) => {
    if (chosen.size > 4 * 1024 * 1024) return setError("That PDF is over 4 MB. Save a smaller copy.");
    void send(
      `${url}/rate-card?name=${encodeURIComponent(chosen.name)}`,
      { method: "POST", headers: { "Content-Type": "application/pdf" }, body: chosen },
      "Rate card saved"
    );
  };

  const cancel = async () => {
    if (dirty && !(await confirm({ title: "Discard your changes?", confirmLabel: "Discard", danger: true }))) return;
    setDirty(false);
    setEditing(false);
  };

  return (
    <>
      <PageHeader
        title="Agreement and rate card"
        actions={
          <ButtonLink href="/admin/agreements" variant="ghost" size="sm">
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
          {template.body && !editing ? (
            <Panel
              title="Agreement"
              actions={
                <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
                  Edit wording
                </Button>
              }
            >
              <Preview body={template.body} />
            </Panel>
          ) : (
            <Panel title="Agreement">
              <Wording
                body={template.body}
                label={template.body ? "Wording" : "Paste your agreement here"}
                cta="Save agreement"
                onDirty={setDirty}
                onCancel={template.body ? cancel : undefined}
                onDone={async (body) => {
                  const saved = await send(
                    url,
                    { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body }) },
                    "Agreement saved"
                  );
                  if (!saved) return;
                  setDirty(false);
                  setEditing(false);
                }}
              />
            </Panel>
          )}
          <Panel title="Rate card">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="min-w-0 break-words text-atelier-ink">{template.rateCard ?? "No rate card yet"}</p>
              <div className="flex flex-wrap gap-2">
                <input
                  ref={file}
                  type="file"
                  accept="application/pdf"
                  aria-label="Rate card PDF"
                  className="hidden"
                  onChange={(e) => {
                    const chosen = e.target.files?.[0];
                    e.target.value = "";
                    if (chosen) upload(chosen);
                  }}
                />
                <Button size="sm" variant="outline" disabled={busy} onClick={() => file.current?.click()}>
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
        </div>
      )}
      {dialog}
    </>
  );
}

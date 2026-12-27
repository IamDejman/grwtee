"use client";

import { useMemo, useState } from "react";
import { Modal } from "@/components/admin/Modal";
import { answer, post } from "@/components/agreement/api";
import { ShareLink } from "@/components/agreement/ShareLink";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { adminFetch } from "@/lib/adminFetch";
import { byMonth, monthOf } from "@/lib/clients/days";
import { callName } from "@/lib/clients/messages";
import { looksForPdf, type LookView } from "@/lib/clients/types";
import { clientMessage } from "../../message";

/** What the PDF can hold: every look, one month's, or none. */
const choices = (looks: LookView[]): { value: string; label: string }[] => [
  { value: "all", label: `All looks (${looks.length})` },
  ...byMonth(looks).map(([month, those]) => ({ value: month, label: `${monthOf(month)} (${those.length})` })),
  { value: "none", label: "No looks" }
];

async function fetchPdf(url: string): Promise<File> {
  const request = adminFetch(url);
  const res = await request.catch(() => null);
  if (!res?.ok) return answer<never>(request);
  const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? "GRWTEE.pdf";
  return new File([await res.blob()], name, { type: "application/pdf" });
}

function download(file: File) {
  const href = URL.createObjectURL(file);
  const link = Object.assign(document.createElement("a"), { href, download: file.name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 60_000);
}

/** A phone passes the file straight to WhatsApp. */
const canSend = () =>
  window.matchMedia("(pointer: coarse)").matches &&
  Boolean(navigator.canShare?.({ files: [new File([""], "GRWTEE.pdf", { type: "application/pdf" })] }));

export function Share({
  url,
  name,
  whatsapp,
  looks,
  link,
  prepare,
  onLink,
  onClose
}: {
  url: string;
  name: string;
  whatsapp: string;
  looks: LookView[];
  link: string | null;
  /** Saves what's still being typed, and answers whether that worked. */
  prepare: () => Promise<boolean>;
  onLink: (link: string | null) => void;
  onClose: () => void;
}) {
  const [which, setWhich] = useState("all");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<"send" | "download" | "link" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sends] = useState(canSend);
  const options = useMemo(() => choices(looks), [looks]);
  const chosen = which === "all" ? looks : looks.filter((l) => l.day.startsWith(which));
  const left = chosen.length - looksForPdf(chosen).length;

  const run = async (kind: NonNullable<typeof busy>, work: () => Promise<void>) => {
    setBusy(kind);
    setError(null);
    try {
      await work();
    } catch (err) {
      setError(clientMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const make = async (): Promise<File | null> => {
    if (file) return file;
    if (!(await prepare())) {
      setError("The latest changes aren't saved, so they'd be missing from the PDF. Close this and try again.");
      return null;
    }
    const made = await fetchPdf(`${url}/pdf?looks=${which}`);
    setFile(made);
    return made;
  };

  const send = () =>
    run("send", async () => {
      const made = await make();
      if (!made) return;
      try {
        await navigator.share({ files: [made] });
      } catch (err) {
        // Closed without sending, or making the file outlived the tap: the button then sends it as is.
        if (!(err instanceof DOMException && ["AbortError", "NotAllowedError"].includes(err.name))) throw err;
      }
    });

  const save = () =>
    run("download", async () => {
      const made = await make();
      if (made) download(made);
    });

  const switchLink = (on: boolean) =>
    run("link", async () => {
      const { data } = await answer<{ data: { link: string | null } }>(adminFetch(url, post({ action: "link", on })));
      onLink(data.link);
    });

  return (
    <Modal open onClose={() => (busy ? undefined : onClose())} title={`Share with ${callName(name)}`} size="md">
      <div className="space-y-8">
        <section aria-labelledby="share-pdf">
          <h3 id="share-pdf" className="text-base font-semibold text-atelier-ink">
            PDF
          </h3>
          <div className="mt-3 space-y-4">
            {looks.length ? (
              <Select
                label="Looks"
                options={options}
                value={which}
                disabled={busy !== null}
                onChange={(e) => {
                  setWhich(e.target.value);
                  setFile(null);
                }}
                className="h-11 bg-white"
              />
            ) : null}
            {left ? (
              <p className="text-sm text-atelier-muted">
                {left === 1 ? "The oldest look doesn't" : `The oldest ${left} looks don't`} fit in one PDF.{" "}
                {which === "all" ? `Pick a month to send ${left === 1 ? "it" : "them"}.` : "The private page shows every look."}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {sends ? (
                <Button size="sm" className="min-h-11" loading={busy === "send"} disabled={busy !== null} onClick={() => void send()}>
                  {file ? "Send the PDF" : "Send PDF"}
                </Button>
              ) : null}
              <Button size="sm" variant={sends ? "outline" : "primary"} className="min-h-11" loading={busy === "download"} disabled={busy !== null} onClick={() => void save()}>
                Download PDF
              </Button>
            </div>
          </div>
        </section>
        {looks.length || link ? (
          <section aria-labelledby="share-link">
            <h3 id="share-link" className="text-base font-semibold text-atelier-ink">
              Private page of their looks
            </h3>
            <div className="mt-3 space-y-2">
              {link ? (
                <>
                  <ShareLink link={link} whatsapp={whatsapp} message={`Hi ${callName(name)}, here are your looks from GRWTEE:`} />
                  <Button size="sm" variant="ghost" className="-ml-2 min-h-11" loading={busy === "link"} disabled={busy !== null} onClick={() => void switchLink(false)}>
                    Turn off the link
                  </Button>
                </>
              ) : (
                <Button size="sm" variant="outline" className="min-h-11" loading={busy === "link"} disabled={busy !== null} onClick={() => void switchLink(true)}>
                  Create link
                </Button>
              )}
            </div>
          </section>
        ) : null}
        {error ? (
          <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

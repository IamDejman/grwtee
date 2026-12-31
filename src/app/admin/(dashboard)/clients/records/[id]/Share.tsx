"use client";

import { useMemo, useState } from "react";
import { Modal } from "@/components/admin/Modal";
import { SwitchRow } from "@/components/admin/ui";
import { answer, post } from "@/components/agreement/api";
import { ShareLink } from "@/components/agreement/ShareLink";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { adminFetch } from "@/lib/adminFetch";
import { byMonth, monthOf } from "@/lib/clients/days";
import { callName } from "@/lib/clients/messages";
import { looksForPdf, type LookView } from "@/lib/clients/types";
import { LookbookWindow } from "./LookbookWindow";
import { fetchPdf, PdfButtons, useWork } from "./pdf-file";

/** What a PDF of the record can hold: every look, one month's, or none. */
const choices = (looks: LookView[]): { value: string; label: string }[] => [
  { value: "all", label: `All looks (${looks.length})` },
  ...byMonth(looks).map(([month, those]) => ({ value: month, label: `${monthOf(month)} (${those.length})` })),
  { value: "none", label: "No looks" }
];

export function Share({
  url,
  name,
  whatsapp,
  looks,
  link,
  shopLinks,
  prepare,
  onLink,
  onShopLinks,
  onClose
}: {
  url: string;
  name: string;
  whatsapp: string;
  looks: LookView[];
  link: string | null;
  /** Whether the client gets the links in their looks. */
  shopLinks: boolean;
  /** Saves what's still being typed, and answers whether that worked. */
  prepare: () => Promise<boolean>;
  onLink: (link: string | null) => void;
  onShopLinks: (on: boolean) => void;
  onClose: () => void;
}) {
  const [which, setWhich] = useState("all");
  const [file, setFile] = useState<File | null>(null);
  const [making, setMaking] = useState(false);
  const work = useWork();
  const { busy, error, setError, run } = work;
  const options = useMemo(() => choices(looks), [looks]);
  const chosen = which === "all" ? looks : looks.filter((l) => l.day.startsWith(which));
  const left = chosen.length - looksForPdf(chosen).length;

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

  const switchLink = (on: boolean) =>
    run("link", async () => {
      const { data } = await answer<{ data: { link: string | null } }>(adminFetch(url, post({ action: "link", on })));
      onLink(data.link);
    });

  const withPhotos = looks.filter((l) => l.photos.length);
  if (making) return <LookbookWindow url={url} name={name} looks={withPhotos} prepare={prepare} onClose={() => setMaking(false)} />;

  return (
    <Modal open onClose={() => (busy ? undefined : onClose())} title={`Share with ${callName(name)}`} size="md">
      <div className="space-y-8">
        {looks.some((l) => l.links.length) ? (
          <SwitchRow
            label="Include shop links"
            checked={shopLinks}
            onChange={(on) => {
              onShopLinks(on);
              setFile(null);
            }}
          />
        ) : null}
        {withPhotos.length ? (
          <section aria-labelledby="share-lookbook">
            <h3 id="share-lookbook" className="text-base font-semibold text-atelier-ink">
              Lookbook
            </h3>
            <Button size="sm" className="mt-3 min-h-11" disabled={busy !== null} onClick={() => setMaking(true)}>
              Create lookbook
            </Button>
          </section>
        ) : null}
        <section aria-labelledby="share-pdf">
          <h3 id="share-pdf" className="text-base font-semibold text-atelier-ink">
            Client record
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
            <PdfButtons made={file !== null} work={work} make={make} />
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

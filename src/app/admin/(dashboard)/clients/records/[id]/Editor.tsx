"use client";

import { Tab } from "@headlessui/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useUnsavedChanges } from "@/components/admin/useUnsavedChanges";
import { answer, post } from "@/components/agreement/api";
import { EditorHeader } from "@/components/stylist/FormParts";
import { Button } from "@/components/ui/Button";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { adminFetch } from "@/lib/adminFetch";
import type { LookView, RecordView, SessionView } from "@/lib/clients/types";
import { parseEmail } from "@/lib/security/email-validation";
import { clientMessage } from "../../message";
import { DetailsForm } from "./DetailsForm";
import { LooksTab } from "./LooksTab";
import { SessionsTab } from "./SessionsTab";
import { Share } from "./Share";
import { useAutosave, type Draft } from "./useAutosave";

const TABS = ["details", "looks", "sessions"] as const;

/** Changes a look in its place or adds it, and keeps the newest day first. */
const withLook = (looks: LookView[], look: LookView): LookView[] =>
  (looks.some((l) => l.id === look.id) ? looks.map((l) => (l.id === look.id ? look : l)) : [...looks, look]).sort((a, b) =>
    b.day.localeCompare(a.day)
  );

/** The same for a session, earliest first. */
const withSession = (sessions: SessionView[], session: SessionView): SessionView[] =>
  [...sessions.filter((s) => s.id !== session.id), session].sort((a, b) => a.startsAt.localeCompare(b.startsAt));

/** What keeps a field from being saved as it stands. */
function problemsIn({ name, email }: Draft): { name?: string; email?: string } {
  const parsed = email.trim() ? parseEmail(email) : null;
  return {
    name: name.trim() ? undefined : "Enter a name",
    email: parsed && !parsed.ok ? parsed.message : undefined
  };
}

export function Editor({ first, firstTab }: { first: RecordView; firstTab: string }) {
  const url = `/api/admin/clients/records/${first.id}`;
  const router = useRouter();
  const { confirm, dialog } = useConfirm();
  const [draft, setDraft] = useState<Draft>({ name: first.name, email: first.email, details: first.details });
  const [whatsapp, setWhatsapp] = useState(first.whatsapp);
  const [looks, setLooks] = useState(first.looks);
  const [sessions, setSessions] = useState(first.sessions);
  const [loadedAt] = useState(() => new Date());
  const [link, setLink] = useState(first.link);
  const [tab, setTab] = useState(() => Math.max(0, TABS.findIndex((t) => t === firstTab)));
  const [sharing, setSharing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const autosave = useAutosave(url, first, (saved) => setWhatsapp(saved.whatsapp));

  // A blank name or half-typed email waits in its field. Everything else is saved, with the last good one.
  const [good, setGood] = useState({ name: first.name, email: first.email });
  const problems = problemsIn(draft);
  const held = Boolean(problems.name || problems.email);
  const edit = (next: Draft) => {
    const wrong = problemsIn(next);
    const fit = { name: wrong.name ? good.name : next.name, email: wrong.email ? good.email : next.email };
    setDraft(next);
    setGood(fit);
    autosave.save({ ...fit, details: next.details });
  };
  /** What goes to the client is made from what's saved, so a field that's held back stops it too. */
  const prepare = async () => !held && autosave.flush();
  useUnsavedChanges(held || autosave.state === "saving" || autosave.state === "failed", held || autosave.state === "failed");

  const name = draft.name.trim() || good.name;
  const said = { untouched: "", saving: "Saving", saved: "Saved", failed: "Not saved" }[held && autosave.state !== "saving" ? "failed" : autosave.state];

  const choose = (index: number) => {
    setTab(index);
    window.history.replaceState(null, "", index ? `?tab=${TABS[index]}` : window.location.pathname);
  };

  const remove = async () => {
    const sure = await confirm({
      title: `Delete ${name}'s record?`,
      body: "Their details, looks and sessions go too. You can't undo this.",
      confirmLabel: "Delete",
      danger: true
    });
    if (!sure) return;
    setDeleting(true);
    setError(null);
    try {
      await answer(adminFetch(url, post({ action: "delete" })));
      autosave.drop();
      router.push("/admin/clients");
    } catch (err) {
      setError(clientMessage(err));
      setDeleting(false);
    }
  };

  return (
    <>
      <EditorHeader
        backHref="/admin/clients"
        backLabel="Back to clients"
        title={name}
        actions={
          <Button size="sm" className="min-h-11" onClick={() => setSharing(true)}>
            Share
          </Button>
        }
      />
      <Tab.Group selectedIndex={tab} onChange={choose}>
        <div className="sticky top-12 z-20 -mx-4 mb-6 flex items-center justify-between gap-3 border-b border-atelier-border bg-atelier-canvas px-4 sm:-mx-6 sm:px-6 lg:top-0 lg:mx-0 lg:px-0">
          <Tab.List className="flex gap-4 sm:gap-6">
            {[
              { label: "Details", count: 0 },
              { label: "Looks", count: looks.length },
              { label: "Sessions", count: sessions.length }
            ].map(({ label, count }) => (
              <Tab
                key={label}
                className="-mb-px flex min-h-12 items-center gap-1.5 border-b-2 border-transparent text-base font-medium text-atelier-muted transition hover:text-atelier-ink aria-selected:border-purple-dark aria-selected:text-atelier-ink"
              >
                {label}
                {count ? <span className="hidden text-sm tabular-nums text-atelier-muted min-[360px]:inline">{count}</span> : null}
              </Tab>
            ))}
          </Tab.List>
          <span role="status" className="shrink-0 text-sm text-atelier-muted">
            {said}
          </span>
        </div>
        {autosave.problem || error ? (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 rounded-xl bg-red-50 px-4 py-1 text-sm font-medium text-red-700" role="alert">
            <p className="py-2">{autosave.problem?.text ?? error}</p>
            {autosave.problem ? (
              <button
                type="button"
                className="min-h-11 underline underline-offset-4"
                onClick={() => (autosave.problem?.stale ? window.location.reload() : void autosave.flush())}
              >
                {autosave.problem.stale ? "Reload" : "Try again"}
              </button>
            ) : null}
          </div>
        ) : null}
        <Tab.Panels>
          <Tab.Panel>
            <DetailsForm draft={draft} problems={problems} onChange={edit} />
            <div className="mt-6 flex justify-end">
              <Button variant="ghost" size="sm" className="min-h-11 !text-red-700 hover:!bg-red-50" loading={deleting} onClick={() => void remove()}>
                Delete client
              </Button>
            </div>
          </Tab.Panel>
          <Tab.Panel>
            <LooksTab
              url={url}
              looks={looks}
              onSaved={(look) => setLooks((all) => withLook(all, look))}
              onDeleted={(id) => setLooks((all) => all.filter((l) => l.id !== id))}
            />
          </Tab.Panel>
          <Tab.Panel>
            <SessionsTab
              url={url}
              client={{ name, email: good.email, whatsapp, services: draft.details.services }}
              sessions={sessions}
              loadedAt={loadedAt}
              prepare={prepare}
              onSaved={(session) => setSessions((all) => withSession(all, session))}
              onDeleted={(id) => setSessions((all) => all.filter((s) => s.id !== id))}
            />
          </Tab.Panel>
        </Tab.Panels>
      </Tab.Group>
      {sharing ? (
        <Share
          url={url}
          name={name}
          whatsapp={whatsapp}
          looks={looks}
          link={link}
          shopLinks={draft.details.shopLinks}
          prepare={prepare}
          onLink={setLink}
          onShopLinks={(shopLinks) => edit({ ...draft, details: { ...draft.details, shopLinks } })}
          onClose={() => setSharing(false)}
        />
      ) : null}
      {dialog}
    </>
  );
}

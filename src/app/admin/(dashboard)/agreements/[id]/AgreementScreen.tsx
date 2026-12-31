"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useToast } from "@/components/admin/Toast";
import { Badge, PageHeader, Panel, SkeletonRows } from "@/components/admin/ui";
import { leaveWith, useFirst, useHydrated } from "@/components/admin/useFirst";
import { useUnsavedChanges } from "@/components/admin/useUnsavedChanges";
import { answer, codeOf, post } from "@/components/agreement/api";
import { Blank, Waiting } from "@/components/agreement/Blank";
import { Document, goTo, signId } from "@/components/agreement/Document";
import { SignedLine, timeOf, useArrivals } from "@/components/agreement/SignedLine";
import { Button, ButtonLink } from "@/components/ui/Button";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { adminFetch } from "@/lib/adminFetch";
import { canWait, clientFills, detailOf, fieldsOf, parseDocument, type Values } from "@/lib/agreement/document";
import { nextRoles, ROLE_NAMES, statementFor, type AdminView, type Mark, type TemplateView } from "@/lib/agreement/flow";
import { parseEmail } from "@/lib/security/email-validation";
import { formatDay } from "../../bookings/booking";
import { adminMessage, signsHere, statusLabel, statusTone } from "../admin";
import { Credentials, DeleteSigned, type Given } from "./Credentials";
import { EndDate } from "./EndDate";
import { People } from "./People";

type Doc = { body: string; values: Values };
type Answer = { data: AdminView; emailed?: boolean };

/** Whether the people panel stands beside the agreement, as Tailwind's xl. */
const isWide = () => window.matchMedia("(min-width: 1280px)").matches;

const SAVE_AFTER = 900;
const CHECK_EVERY = 15_000;

export function AgreementScreen({ id, first }: { id: string; first: AdminView | null }) {
  const [loaded, setLoaded] = useState<AdminView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const hydrated = useHydrated();
  const view =
    useFirst(first, () =>
      answer<Answer>(adminFetch(`/api/admin/agreements/${id}`))
        .then(({ data }) => setLoaded(data))
        .catch((err: unknown) => setError(adminMessage(err)))
    ) ?? loaded;

  if (view && hydrated) return <Agreement first={view} />;
  return (
    <>
      <PageHeader title="Agreement" actions={<Back />} />
      {error ? (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700" role="alert">
          {error}
        </p>
      ) : (
        <Panel>
          <SkeletonRows />
        </Panel>
      )}
    </>
  );
}

const Back = () => (
  <ButtonLink href="/admin/agreements" variant="ghost" size="sm" className="max-sm:-ml-6">
    Back to agreements
  </ButtonLink>
);

function Agreement({ first }: { first: AdminView }) {
  const { id } = first;
  const url = `/api/admin/agreements/${id}`;
  const router = useRouter();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [view, setView] = useState(first);
  /** What the owner has typed: always the latest for a draft, and only while editing once it's sent. */
  const [mine, setMine] = useState<Doc | null>(null);
  const [saving, setSaving] = useState<"saved" | "saving" | "failed">("saved");
  const [problem, setProblem] = useState<{ text: string; stale: boolean } | null>(null);
  const [asking, setAsking] = useState<"sign" | "delete" | "end" | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [kept, setKept] = useState<Mark | null>(null);

  const rev = useRef(first.rev);
  const latest = useRef<Doc | null>(null);
  const saved = useRef<Doc | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const queue = useRef<Promise<boolean>>(Promise.resolve(true));
  /** Requests under way, so a slow check can't put back what one of them changed. */
  const acting = useRef(0);
  const turn = useRef(0);
  const people = useRef<HTMLDivElement>(null);

  const { status, signatures, clientName } = view;
  const draft = status === "draft";
  const editing = draft || mine !== null;
  const doc: Doc = mine ?? view;
  const blocks = useMemo(() => parseDocument(doc.body), [doc.body]);
  const fields = useMemo(() => new Map(fieldsOf(doc.body).map((f) => [f.key, f])), [doc.body]);
  const empty = [...fields.values()].filter((f) => !doc.values[f.key]?.trim());
  const needed = empty.filter((f) => !canWait(f.key));
  const waiting = status === "sent" ? nextRoles(view.roles, signatures.map((s) => s.role)) : [];
  const stylist = view.parties.find((p) => p.role === "stylist");
  const arrived = useArrivals(signatures);
  const differs = mine !== null && (mine.body !== view.body || [...fields.keys()].some((k) => (mine.values[k] ?? "").trim() !== (view.values[k] ?? "")));
  // A link away from a draft saves it on the way out; closing the tab doesn't.
  useUnsavedChanges(draft ? saving !== "saved" : differs, draft ? saving === "failed" : differs);

  const take = (next: AdminView) => {
    rev.current = next.rev;
    setView(next);
  };

  const act = async (body: object) => {
    acting.current += 1;
    turn.current += 1;
    try {
      const { data, emailed } = await answer<Answer>(adminFetch(url, post(body)));
      take(data);
      return { emailed: emailed !== false };
    } finally {
      acting.current -= 1;
    }
  };

  const reload = async () => {
    const asked = ++turn.current;
    const { data } = await answer<Answer>(adminFetch(url));
    if (asked === turn.current && !acting.current) take(data);
  };

  // Not while editing: taking another tab's version here would let this one overwrite it.
  const watching = status === "sent" && !mine;
  useEffect(() => {
    if (!watching) return;
    const check = () => {
      if (document.visibilityState !== "visible" || acting.current) return;
      const asked = ++turn.current;
      answer<Answer>(adminFetch(`/api/admin/agreements/${id}`))
        .then(({ data }) => {
          if (asked !== turn.current || acting.current) return;
          rev.current = data.rev;
          setView(data);
        })
        .catch(() => undefined); // The next check tries again.
    };
    const every = setInterval(check, CHECK_EVERY);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(every);
      document.removeEventListener("visibilitychange", check);
    };
  }, [id, watching]);

  /** Saves a draft's latest wording, one request at a time. */
  const flush = (): Promise<boolean> => {
    clearTimeout(timer.current);
    queue.current = queue.current.then(async () => {
      const sending = latest.current;
      if (!sending || sending === saved.current) return true;
      setSaving("saving");
      try {
        await act({ action: "save", rev: rev.current, ...sending });
        saved.current = sending;
        setProblem(null);
        if (latest.current === sending) setSaving("saved");
        return true;
      } catch (err) {
        setSaving("failed");
        setProblem({ text: adminMessage(err), stale: codeOf(err) === "changed" });
        return false;
      }
    });
    return queue.current;
  };

  // Leaving the page doesn't wait for the timer.
  const leave = useRef(flush);
  useEffect(() => {
    leave.current = flush;
  });
  useEffect(
    () => () => {
      const last = leave.current();
      if (latest.current) leaveWith(last);
    },
    []
  );

  const edit = (next: Doc) => {
    setMine(next);
    if (!draft) return;
    latest.current = next;
    setSaving("saving");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), SAVE_AFTER);
  };

  const nextBlank = (after?: string) => {
    const left = needed.filter((f) => f.key !== after);
    if (left.length) goTo(document.querySelector<HTMLElement>(`[data-blank="${left[0].key}"]`));
  };

  /** On a phone, whoever is next sits above the whole agreement, out of sight. */
  const showPeople = () =>
    requestAnimationFrame(() => {
      if (!isWide()) people.current?.scrollIntoView({ block: "start" });
    });

  const checkEmail = (): boolean => {
    if (parseEmail(doc.values.client_email).ok) return true;
    toast.error("Check the client's email address.");
    goTo(document.querySelector<HTMLElement>('[data-blank="client_email"]'));
    return false;
  };

  const tellSent = (emailed: boolean, done: string) => {
    if (emailed) toast.success(done);
    else toast.error("Saved, but the email didn't go out. Share the link instead.");
    showPeople();
  };

  /** Runs one button's work, showing what went wrong. */
  const run = async (name: string, work: () => Promise<void>) => {
    if (busy) return;
    setBusy(name);
    try {
      await work();
    } catch (err) {
      toast.error(adminMessage(err));
      if (["signed", "closed", "not_yet"].includes(codeOf(err)) || (codeOf(err) === "changed" && !mine)) await reload().catch(() => undefined);
    } finally {
      setBusy(null);
    }
  };

  const send = () =>
    run("send", async () => {
      if (!checkEmail() || !(await flush())) return;
      const email = doc.values.client_email;
      const theirs = new Intl.ListFormat("en-GB").format(empty.map(detailOf));
      const sure = await confirm({
        title: `Send this to ${doc.values.client_name}?`,
        body: `They'll get the link at ${email}${theirs ? `, and fill in their ${theirs}` : ""}.${view.rateCard ? "" : " No rate card is attached."}`,
        confirmLabel: "Send"
      });
      if (!sure) return;
      const { emailed } = await act({ action: "send", rev: rev.current });
      setMine(null);
      tellSent(emailed, `Sent to ${email}`);
    });

  const sendChanges = () =>
    run("send", async () => {
      if (!mine || !differs) return setMine(null);
      if (!checkEmail()) return;
      let sending = mine;
      for (let signed = signatures; ; ) {
        const names = new Intl.ListFormat("en-GB").format(signed.map((s) => s.name));
        const sure = await confirm({
          title: "Send the changes?",
          body: signed.length
            ? `${names} already signed and will have to sign again.`
            : `${mine.values.client_name} will get an email about the new version.`,
          confirmLabel: "Send changes",
          danger: signed.length > 0
        });
        if (!sure) return;
        try {
          const { emailed } = await act({ action: "save", rev: rev.current, ...sending, clearSignatures: signed.length });
          setMine(null);
          return tellSent(emailed, "Changes sent");
        } catch (err) {
          if (codeOf(err) !== "signed") throw err;
          // Someone signed while this was being edited, so ask again with their name in it. The
          // revision stays as it was: another tab's changes must still stop this from saving.
          const { data } = await answer<Answer>(adminFetch(url));
          setView(data);
          signed = data.signatures;
          // What the client filled in as they signed stays, unless the owner changed that very thing.
          const theirs = Object.entries(data.values).filter(([key]) => clientFills(key) && (mine.values[key] ?? "") === (view.values[key] ?? ""));
          sending = { ...mine, values: { ...mine.values, ...Object.fromEntries(theirs) } };
          setMine(sending);
        }
      }
    });

  const discardAll = () => confirm({ title: "Discard your changes?", confirmLabel: "Discard", danger: true });

  const discard = async () => {
    if (differs && !(await discardAll())) return;
    setMine(null);
  };

  const copy = () =>
    run("copy", async () => {
      if (!draft && differs && !(await discardAll())) return;
      if (draft && !(await flush())) return;
      const { data } = await answer<{ data: { id: string } }>(adminFetch("/api/admin/agreements", post({ copyOf: id })));
      router.push(`/admin/agreements/${data.id}`);
    });

  const cancel = () =>
    run("cancel", async () => {
      const sure = await confirm({
        title: "Cancel this agreement?",
        body: "Everyone's link stops working, and we'll email those who already have one.",
        confirmLabel: "Cancel agreement",
        cancelLabel: "Keep it",
        danger: true
      });
      if (!sure) return;
      await act({ action: "cancel" });
      setMine(null);
      toast.success("Agreement cancelled");
    });

  const erase = async (given?: Given) => {
    clearTimeout(timer.current);
    await queue.current;
    latest.current = null;
    await answer(adminFetch(url, post({ action: "delete", ...given })));
    setSaving("saved");
    toast.success("Agreement deleted");
    router.replace("/admin/agreements");
  };

  const remove = () => {
    if (status === "completed") return setAsking("delete");
    void run("delete", async () => {
      if (await confirm({ title: "Delete this agreement?", body: "You can't undo this.", confirmLabel: "Delete", danger: true })) await erase();
    });
  };

  const startSigning = () =>
    run("sign", async () => {
      // Without the saved one they can still draw it.
      const template = await answer<{ data: TemplateView }>(adminFetch("/api/admin/agreements/template")).catch(() => null);
      setKept(template?.data.signature ?? null);
      setAsking("sign");
    });

  const sign = async (given: Given, mark: Mark | null) => {
    try {
      await act({ action: "sign", ...given, version: view.version, mark, ticks: [] });
    } catch (err) {
      if (codeOf(err) === "changed") await reload().catch(() => undefined);
      throw err;
    }
    if (isWide()) requestAnimationFrame(() => goTo(signId("stylist")));
    else showPeople();
  };

  const said = draft
    ? { saved: mine ? "Saved" : "", saving: "Saving", failed: "Not saved" }[saving]
    : mine
      ? "Not sent yet"
      : "";

  const main = () => {
    if (editing && needed.length) {
      return (
        <Button size="sm" onClick={() => nextBlank()}>
          Fill in the next blank ({needed.length} left)
        </Button>
      );
    }
    if (draft) {
      return (
        <Button size="sm" loading={busy === "send"} onClick={send}>
          Send to client
        </Button>
      );
    }
    if (mine) {
      return (
        <Button size="sm" loading={busy === "send"} onClick={sendChanges}>
          Send changes
        </Button>
      );
    }
    if (status === "completed") {
      return (
        <ButtonLink href={`${url}/signed.pdf`} size="sm" prefetch={false} target="_blank">
          Download signed copy
        </ButtonLink>
      );
    }
    return waiting.includes("stylist") ? (
      <Button size="sm" loading={busy === "sign"} onClick={startSigning}>
        Sign
      </Button>
    ) : null;
  };

  const eventText = ({ kind, role, note }: AdminView["events"][number]) =>
    ({
      created: "Created",
      opened: `${role ? ROLE_NAMES[role] : "Someone"} opened the link`,
      email_failed: `The email to the ${role ? ROLE_NAMES[role].toLowerCase() : "client"} didn't go out`,
      sent: "Sent to the client",
      reminded: `Reminder sent to the ${role ? ROLE_NAMES[role].toLowerCase() : "client"}`,
      changed: "New version sent",
      witness: `${note} named as ${role ? ROLE_NAMES[role].toLowerCase() : "witness"}`,
      filled: `Client filled in their ${note}`,
      signed: `${role ? ROLE_NAMES[role] : "Someone"} signed`,
      completed: "Everyone had signed",
      cancelled: "Cancelled",
      // Every line here is made for every event, and only this one's note is a date.
      ends: kind === "ends" && note ? `End date set to ${formatDay(note)}` : "End date removed"
    })[kind] ?? kind;

  return (
    <>
      <PageHeader title={(draft && doc.values.client_name?.trim()) || clientName} actions={<Back />} />

      <div className="sticky top-12 z-20 -mx-4 mb-6 border-b border-atelier-border bg-atelier-canvas px-4 py-3 lg:top-0">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex items-center gap-3 text-sm text-atelier-muted">
            <Badge tone={statusTone[status]}>{statusLabel({ status, waitingFor: waiting })}</Badge>
            <span role="status">{said}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!draft && mine ? (
              <Button size="sm" variant="ghost" onClick={discard}>
                Discard
              </Button>
            ) : null}
            {status === "sent" && !mine ? (
              <Button size="sm" variant="ghost" onClick={() => setMine({ body: view.body, values: view.values })}>
                Edit
              </Button>
            ) : null}
            {main()}
          </div>
        </div>
        {problem ? (
          <p role="alert" className="mt-2 flex flex-wrap items-center gap-x-4 text-sm font-medium text-red-700">
            {problem.text}
            <button
              type="button"
              className="min-h-11 underline underline-offset-4 hover:no-underline"
              onClick={() => (problem.stale ? window.location.reload() : void flush())}
            >
              {problem.stale ? "Reload" : "Try again"}
            </button>
          </p>
        ) : null}
      </div>

      <div className={view.parties.length ? "grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]" : ""}>
        {view.parties.length ? (
          <div ref={people} className="scroll-mt-40 xl:sticky xl:top-24 xl:order-last xl:max-h-[calc(100svh-7rem)] xl:overflow-y-auto">
            <People
              view={view}
              onWitness={async (role, witness) => {
                await act({ action: "witness", role, ...witness });
              }}
              onRemind={(partyId) =>
                run("remind", async () => {
                  await act({ action: "remind", partyId });
                  toast.success(status === "completed" ? "Copy sent" : "Reminder sent");
                })
              }
            />
          </div>
        ) : null}
        <div className="-mx-4 bg-mat p-2 sm:mx-0 sm:rounded-2xl sm:p-6">
          <div className="mx-auto max-w-3xl">
            {view.rateCard ? (
              <p className="px-3 pb-3 pt-1 text-chalk sm:px-0">
                <a href={`${url}/rate-card.pdf`} target="_blank" className="inline-flex min-h-11 items-center underline underline-offset-4 hover:no-underline">
                  Rate card: {view.rateCard}
                </a>
              </p>
            ) : null}
            <Document
              blocks={blocks}
              values={doc.values}
              blank={(key) => {
                const field = fields.get(key);
                if (!field) return null;
                if (!editing) return doc.values[key] ? null : <Waiting field={field} />;
                return (
                  <Blank
                    field={field}
                    value={doc.values[key] ?? ""}
                    onChange={(value) => edit({ body: doc.body, values: { ...doc.values, [key]: value } })}
                    onEnter={() => nextBlank(key)}
                  />
                );
              }}
              tick={({ number }) => <p className="mt-2 font-semibold text-mat">The client agrees to clause {number}</p>}
              sign={(role) => {
                const signature = mine ? undefined : signatures.find((s) => s.role === role);
                return (
                  <SignedLine signature={signature} replay={signature && arrived(signature)}>
                    {role === "stylist" && !mine && waiting.includes("stylist") ? (
                      <Button size="sm" loading={busy === "sign"} onClick={startSigning}>
                        Sign here
                      </Button>
                    ) : (
                      signsHere(role)
                    )}
                  </SignedLine>
                );
              }}
            />
          </div>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-start justify-between gap-4">
        <details className="text-base text-atelier-ink">
          <summary className="flex min-h-11 cursor-pointer items-center font-medium text-purple-dark">History</summary>
          <ol className="space-y-2 pt-1">
            {view.events.map((event) => (
              <li key={event.id}>
                {eventText(event)}, {timeOf(event.at)}
                {event.ip ? `, from ${event.ip}` : null}
              </li>
            ))}
          </ol>
        </details>
        <div className="flex flex-wrap gap-2">
          {status === "completed" ? (
            <Button size="sm" variant="ghost" onClick={() => setAsking("end")}>
              {view.endsOn ? `End date: ${formatDay(view.endsOn)}` : "Set end date"}
            </Button>
          ) : null}
          <Button size="sm" variant="ghost" loading={busy === "copy"} onClick={copy}>
            Copy to a new agreement
          </Button>
          {status === "sent" ? (
            <Button size="sm" variant="ghost" className="!text-red-600 hover:!bg-red-50" loading={busy === "cancel"} onClick={cancel}>
              Cancel agreement
            </Button>
          ) : (
            <Button size="sm" variant="ghost" className="!text-red-600 hover:!bg-red-50" loading={busy === "delete"} onClick={remove}>
              Delete
            </Button>
          )}
        </div>
      </div>

      {asking === "sign" ? (
        <Credentials
          title="Sign the agreement"
          statement={statementFor("stylist", "")}
          cta="Sign"
          mfa={view.mfa}
          signer={stylist?.name ?? "you"}
          signature={kept}
          onConfirm={sign}
          onClose={() => setAsking(null)}
        />
      ) : null}
      {asking === "delete" ? <DeleteSigned name={clientName} mfa={view.mfa} onConfirm={erase} onClose={() => setAsking(null)} /> : null}
      {asking === "end" ? (
        <EndDate
          endsOn={view.endsOn}
          onSave={async (endsOn) => {
            await act({ action: "end", endsOn });
          }}
          onClose={() => setAsking(null)}
        />
      ) : null}
      {dialog}
    </>
  );
}

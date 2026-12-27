"use client";

import { useMemo, useRef, useState, type Ref } from "react";
import { LabelButton, LabelLink, textLinkClass } from "@/components/book/ui";
import { branded } from "@/components/ui/Wordmark";
import { parseDocument, textOf, type Role } from "@/lib/agreement/document";
import { mayStart, ROLE_NAMES, statementFor, type ClientView, type Mark, type SignInput } from "@/lib/agreement/flow";
import { codeOf, messageOf } from "./api";
import { blockId, Document, goTo, placesOf, signId, tickId } from "./Document";
import { NextBar, onMat, Shell } from "./Shell";
import { ShareLink } from "./ShareLink";
import { SignaturePad } from "./SignaturePad";
import { SignedLine, useArrivals } from "./SignedLine";
import { WitnessForm } from "./WitnessForm";

export function ClientAgreement({
  view,
  files,
  headingRef,
  onSign,
  onWitness
}: {
  view: ClientView;
  /** Where this agreement's PDFs are. */
  files: string;
  headingRef: Ref<HTMLHeadingElement>;
  onSign: (input: SignInput) => Promise<void>;
  onWitness: (witness: { name: string; email: string }) => Promise<void>;
}) {
  const { body, values, signatures, witness, changes, version } = view;
  const blocks = useMemo(() => parseDocument(body), [body]);
  const clauses = useMemo(
    () => blocks.flatMap((b) => (b.type === "clause" && b.ack ? [{ number: b.number, text: textOf(b.content, values) }] : [])),
    [blocks, values]
  );
  /** Kept with the words that were agreed to, so a tick falls away if they change. */
  const [ticks, setTicks] = useState<Record<string, string>>({});
  /** Belongs to the version on screen when it was drawn: a signature for other words is no use. */
  const [drawn, setDrawn] = useState<{ version: number; mark: Mark | null } | null>(null);
  const [visited, setVisited] = useState({ version, count: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  const working = useRef(false);
  const emailed = useRef<HTMLParagraphElement>(null);
  const arrived = useArrivals(signatures);

  const signed = signatures.map((s) => s.role);
  const mine = signatures.find((s) => s.role === "client");
  const myTurn = view.status === "sent" && !mine && mayStart("client", signed);
  const unticked = clauses.filter((c) => ticks[c.number] !== c.text);
  const mark = drawn?.version === version ? drawn.mark : null;
  const places = useMemo(() => placesOf(changes), [changes]);
  const seen = visited.version === version ? visited.count : 0;
  const hasWitness = view.roles.includes("client_witness");
  const witnessed = signatures.some((s) => s.role === "client_witness");

  const sign = async () => {
    if (!mark || working.current) return;
    working.current = true;
    setBusy(true);
    setError(null);
    try {
      await onSign({ version, mark, ticks: clauses.map((c) => c.number) });
      // If the wording changes later, they start again from nothing.
      setDrawn(null);
      setTicks({});
      requestAnimationFrame(() => goTo(signId("client")));
    } catch (err) {
      setError(codeOf(err) === "changed" ? "GRWTEE just changed the agreement. Check what's new, then sign." : messageOf(err));
    } finally {
      working.current = false;
      setBusy(false);
    }
  };

  const showWitness = () => {
    setRenaming(false);
    requestAnimationFrame(() => emailed.current?.focus());
  };

  const title =
    view.status === "completed"
      ? "Everyone has signed"
      : mine
        ? "You've signed"
        : changes
          ? "Your agreement has changed"
          : "Read it, then sign it";

  const bar = () => {
    if (view.status === "completed") {
      return (
        <NextBar says="Your signed copy is ready.">
          <LabelLink href={`${files}/signed.pdf`}>Get your copy</LabelLink>
        </NextBar>
      );
    }
    if (myTurn) {
      if (seen < places.length) {
        return (
          <NextBar error={error} says={error ? null : branded("GRWTEE changed the agreement. Check what's new, then sign.")}>
            <LabelButton
              type="button"
              onClick={() => {
                setError(null);
                goTo(blockId(places[seen]));
                setVisited({ version, count: seen + 1 });
              }}
            >
              {places.length === 1 ? "See the change" : `See change ${seen + 1} of ${places.length}`}
            </LabelButton>
          </NextBar>
        );
      }
      if (unticked.length || !mark) {
        const next = unticked[0];
        const clausesLeft = unticked.length === 1 ? "1 clause to agree to" : `${unticked.length} clauses to agree to`;
        return (
          <NextBar error={error} says={!next ? "Draw or type your signature." : mark ? `${clausesLeft}.` : `${clausesLeft}, then your signature.`}>
            <LabelButton
              type="button"
              onClick={() => {
                setError(null);
                goTo(next ? tickId(next.number) : signId("client"));
              }}
            >
              {next ? `Go to clause ${next.number}` : "Go to your signature"}
            </LabelButton>
          </NextBar>
        );
      }
      return (
        <NextBar error={error} says={statementFor("client", "")}>
          <LabelButton type="button" loading={busy} onClick={sign}>
            Sign the agreement
          </LabelButton>
        </NextBar>
      );
    }
    if (hasWitness && !witnessed) {
      return (
        <NextBar says={witness ? `Waiting for ${witness.name} to sign as your witness.` : "Now your witness signs."}>
          <LabelButton type="button" onClick={() => goTo(signId("client_witness"))}>
            {witness ? "Send them the link" : "Add your witness"}
          </LabelButton>
        </NextBar>
      );
    }
    return <NextBar says={branded(`Waiting for ${signed.includes("stylist") ? "GRWTEE's witness" : "GRWTEE"} to sign. We'll email you when your copy is ready.`)} />;
  };

  const signatureOf = (role: Role) => {
    const signature = signatures.find((s) => s.role === role);
    if (signature) return <SignedLine signature={signature} replay={arrived(signature)} />;
    if (role === "client" && myTurn) {
      return (
        <div className="pt-4">
          <SignaturePad key={version} name={view.me.name} mark={mark} onChange={(next) => setDrawn({ version, mark: next })} disabled={busy} />
        </div>
      );
    }
    if (role === "client_witness" && mine && view.status === "sent") {
      return (
        <div className="max-w-md pt-4">
          {witness && !renaming ? (
            <div className="space-y-4">
              <p ref={emailed} tabIndex={-1} className="scroll-mb-44 scroll-mt-28 break-words outline-none">
                Your witness is {witness.name}, {witness.email}.
              </p>
              <ShareLink key={witness.link} link={witness.link} message="Please witness my signature on my agreement with GRWTEE:" />
              <button type="button" onClick={() => setRenaming(true)} className="min-h-11 text-mat underline underline-offset-4 hover:no-underline">
                Choose someone else
              </button>
            </div>
          ) : (
            <WitnessForm
              autoFocus={renaming}
              onSend={async (next) => {
                await onWitness(next);
                showWitness();
              }}
              onCancel={witness ? showWitness : undefined}
            />
          )}
        </div>
      );
    }
    return <SignedLine>{ROLE_NAMES[role]} signs here</SignedLine>;
  };

  return (
    <Shell title={title} headingRef={headingRef} contact={view.status === "sent" ? view.contact : undefined}>
      {view.rateCard ? (
        <p className={`px-2 pt-4 sm:px-0 ${onMat}`}>
          <a href={`${files}/rate-card.pdf`} className={textLinkClass}>
            Download the rate card
          </a>
        </p>
      ) : null}
      <div className="pt-8 sm:pt-10">
        <Document
          blocks={blocks}
          values={values}
          changes={myTurn ? changes : null}
          tick={({ number, text }) => (
            <label className="mt-3 flex min-h-11 w-fit cursor-pointer items-center gap-3 font-semibold text-mat">
              <input
                id={tickId(number)}
                type="checkbox"
                disabled={!myTurn || busy}
                checked={Boolean(mine) || ticks[number] === text}
                onChange={(e) => {
                  const on = e.target.checked;
                  setTicks(({ [number]: _was, ...rest }) => (on ? { ...rest, [number]: text } : rest));
                }}
                className="h-6 w-6 scroll-mt-28 accent-mat disabled:opacity-60"
              />
              I agree to clause {number}
            </label>
          )}
          sign={signatureOf}
        />
      </div>
      {bar()}
    </Shell>
  );
}

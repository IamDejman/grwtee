"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LabelButton } from "@/components/book/ui";
import { branded } from "@/components/ui/Wordmark";
import type { PartyView, SignInput } from "@/lib/agreement/flow";
import { answer, codeOf, messageOf, post } from "./api";
import { ClientAgreement } from "./ClientAgreement";
import { CodeGate } from "./CodeGate";
import { onMat, Shell } from "./Shell";
import { WitnessSign } from "./WitnessSign";

type State =
  | { at: "loading" }
  | { at: "locked"; email: string; notice?: string }
  | { at: "open"; view: PartyView }
  | { at: "stuck"; message: string; gone: boolean };

/** How often an open agreement checks for changes and signatures. */
const EVERY = 15_000;

/** One person's link: the code first, then their view of the agreement, kept up to date. */
export function AgreementPage({ token }: { token: string }) {
  const url = `/api/agreements/${encodeURIComponent(token)}`;
  const [state, setState] = useState<State>({ at: "loading" });
  const [retrying, setRetrying] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  /** Moves on with every action, so an answer from before it can't undo it. */
  const turn = useRef(0);

  const load = useCallback(async () => {
    const started = turn.current;
    try {
      const got = await answer<{ view?: PartyView; email?: string }>(fetch(url, { cache: "no-store" }));
      if (started !== turn.current) return;
      const { view, email = "" } = got;
      if (view) setState({ at: "open", view });
      else setState((was) => (was.at === "locked" ? was : { at: "locked", email, notice: was.at === "open" ? "You've been signed out." : undefined }));
    } catch (err) {
      if (started !== turn.current) return;
      // A dropped connection leaves what they were reading alone.
      const gone = codeOf(err) === "not_found";
      setState((was) => (was.at === "open" && !gone ? was : { at: "stuck", message: messageOf(err), gone }));
    }
  }, [url]);

  const act = async (body: unknown) => {
    turn.current += 1;
    try {
      const { view } = await answer<{ view?: PartyView }>(fetch(url, post(body)));
      if (view) setState({ at: "open", view });
    } catch (err) {
      turn.current += 1;
      if (["changed", "closed", "locked_out", "not_found", "not_yet"].includes(codeOf(err))) await load();
      throw err;
    } finally {
      turn.current += 1;
    }
  };

  /** Says what happened to a screen reader, and keeps the keyboard's place, once the button they pressed has gone. */
  const focusTitle = () => {
    requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
  };

  useEffect(() => {
    void load();
  }, [load]);

  const live = state.at === "open" && state.view.status === "sent";
  useEffect(() => {
    if (!live) return;
    const check = () => {
      if (document.visibilityState === "visible") void load();
    };
    const timer = window.setInterval(check, EVERY);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [live, load]);

  if (state.at === "loading") return <div role="status" aria-label="Opening the agreement" className="min-h-svh bg-mat" />;
  if (state.at === "stuck") {
    if (state.gone) return <Shell title={state.message} />;
    return (
      <Shell title="This agreement didn't open">
        <p role="alert" className="px-2 pt-6 font-body text-lg text-chalk sm:px-0">
          {branded(state.message)}
        </p>
        <div className={`mt-9 flex px-2 sm:px-0 ${onMat}`}>
          <LabelButton
            type="button"
            loading={retrying}
            onClick={async () => {
              setRetrying(true);
              await load();
              setRetrying(false);
            }}
          >
            Try again
          </LabelButton>
        </div>
      </Shell>
    );
  }
  if (state.at === "locked") {
    return (
      <Shell title="Open the agreement">
        <CodeGate
          email={state.email}
          notice={state.notice}
          onSend={() => act({ action: "code" })}
          onVerify={async (code) => {
            await act({ action: "verify", code });
            window.scrollTo(0, 0);
            focusTitle();
          }}
        />
      </Shell>
    );
  }

  const { view } = state;
  const onSign = (input: SignInput) => act({ action: "sign", ...input });
  return view.kind === "client" ? (
    <ClientAgreement view={view} files={url} headingRef={heading} onSign={onSign} onWitness={(witness) => act({ action: "witness", ...witness })} />
  ) : (
    <WitnessSign view={view} headingRef={heading} onSign={(input) => onSign(input).then(focusTitle)} />
  );
}

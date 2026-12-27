"use client";

import { useRef, useState, type ChangeEvent, type Ref } from "react";
import { Input } from "@/components/ui/Input";
import { LabelButton } from "@/components/book/ui";
import { statementFor, type Mark, type SignInput, type WitnessView } from "@/lib/agreement/flow";
import { codeOf, messageOf } from "./api";
import { edgeClass, paperClass } from "./Document";
import { NextBar, Shell } from "./Shell";
import { SignaturePad } from "./SignaturePad";
import { SignedLine, useArrivals } from "./SignedLine";

/** A witness vouches for one signature, so that signature is all they are shown. */
export function WitnessSign({
  view,
  headingRef,
  onSign
}: {
  view: WitnessView;
  headingRef: Ref<HTMLHeadingElement>;
  onSign: (input: SignInput) => Promise<void>;
}) {
  const { principal, principalSignature, signature } = view;
  const [name, setName] = useState(view.me.name);
  const [address, setAddress] = useState("");
  const [occupation, setOccupation] = useState("");
  const [drawn, setDrawn] = useState<{ version: number; mark: Mark | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<Record<string, string | undefined>>({});
  const [error, setError] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const arrived = useArrivals(signature ? [signature] : []);

  const mark = drawn?.version === view.version ? drawn.mark : null;
  const typed = (field: string, set: (value: string) => void) => (e: ChangeEvent<HTMLInputElement>) => {
    set(e.target.value);
    setProblems((were) => ({ ...were, [field]: undefined }));
  };
  const title = signature ? "Thank you, you've signed" : principalSignature ? `Witness ${principal}'s signature` : `${principal} hasn't signed yet`;

  const sign = async () => {
    const found = {
      name: name.trim() ? undefined : "Add your full name.",
      address: address.trim() ? undefined : "Add your address.",
      occupation: occupation.trim() ? undefined : "Add your occupation.",
      mark: mark ? undefined : "Sign in the box."
    };
    setProblems(found);
    setError(null);
    if (!mark || Object.values(found).some(Boolean)) {
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-pad="wrong"]')?.focus());
      return;
    }
    setBusy(true);
    try {
      await onSign({ version: view.version, mark, ticks: [], name: name.trim(), address: address.trim(), occupation: occupation.trim() });
      setDrawn(null);
    } catch (err) {
      // A new version takes the form away, and the page's title says what happens next.
      if (codeOf(err) !== "changed") setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell title={title} headingRef={headingRef}>
      {!principalSignature && !signature ? (
        <p className="px-2 pt-6 font-body text-lg text-chalk sm:px-0">We&apos;ll email you when it&apos;s your turn.</p>
      ) : (
        <form
          ref={form}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy) void sign();
          }}
        >
          <div className={`${paperClass} mt-8 sm:mt-10`}>
            <h2 className="text-balance font-heading text-2xl font-medium leading-tight text-mat">{view.title}</h2>
            {principalSignature ? <SignedLine signature={principalSignature} /> : null}
            <h2 className="pt-12 font-heading text-2xl font-medium leading-tight text-mat">In the presence of</h2>
            {signature ? (
              <SignedLine signature={signature} replay={arrived(signature)} />
            ) : (
              <div className="space-y-5 pt-5 [&_input]:scroll-mt-28">
                <Input label="Your full name" className={edgeClass} autoComplete="name" maxLength={120} value={name} onChange={typed("name", setName)} error={problems.name} disabled={busy} />
                <Input label="Your address" className={edgeClass} autoComplete="street-address" maxLength={300} value={address} onChange={typed("address", setAddress)} error={problems.address} disabled={busy} />
                <Input label="Your occupation" className={edgeClass} autoComplete="organization-title" maxLength={120} value={occupation} onChange={typed("occupation", setOccupation)} error={problems.occupation} disabled={busy} />
                <div data-pad={problems.mark && !mark ? "wrong" : undefined} tabIndex={-1} className="scroll-mb-44 scroll-mt-28 pt-2 outline-none">
                  <SignaturePad key={view.version} name={name} mark={mark} onChange={(next) => setDrawn({ version: view.version, mark: next })} error={mark ? null : problems.mark} disabled={busy} />
                </div>
              </div>
            )}
          </div>
          {signature ? null : (
            <NextBar error={error} says={statementFor(view.me.role, principal)}>
              <LabelButton loading={busy}>Sign as witness</LabelButton>
            </NextBar>
          )}
        </form>
      )}
    </Shell>
  );
}

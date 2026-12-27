"use client";

import { useState, type ReactNode } from "react";
import type { SignatureView } from "@/lib/agreement/flow";
import { MarkView } from "./MarkView";

const WHEN = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Africa/Lagos"
});

/** The same words on every screen and wherever it is read, as in the signed copy. */
export const timeOf = (iso: string) => `${WHEN.format(new Date(iso))}, Lagos`;

const keyOf = (s: SignatureView) => `${s.role} ${s.signedAt}`;

/** Says which signatures arrived while the page was open, so only those are written out. */
export function useArrivals(signatures: SignatureView[]): (s: SignatureView) => boolean {
  const [already] = useState(() => new Set(signatures.map(keyOf)));
  return (s) => !already.has(keyOf(s));
}

/** A signature on its line, or the line waiting for one. */
export function SignedLine({ signature, replay, children }: { signature?: SignatureView; replay?: boolean; children?: ReactNode }) {
  return (
    <div className="max-w-md pt-6">
      <div className="border-b-2 border-dashed border-mat/40 pb-1">
        {signature ? <MarkView mark={signature.mark} name={signature.name} replay={replay} /> : <div className="h-8" />}
      </div>
      <p className="pt-2 text-atelier-muted">
        {signature ? `${signature.name}, ${timeOf(signature.signedAt)}` : children}
      </p>
    </div>
  );
}

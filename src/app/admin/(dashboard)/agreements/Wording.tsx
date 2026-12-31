"use client";

import { useMemo, useRef, useState } from "react";
import { Document } from "@/components/agreement/Document";
import { SignedLine } from "@/components/agreement/SignedLine";
import { Button } from "@/components/ui/Button";
import { fieldsOf, parseDocument, showValue, templateProblem, type Values } from "@/lib/agreement/document";
import { ROLE_NAMES } from "@/lib/agreement/flow";

const marks: [string, string][] = [
  ["# Title", "The agreement's title"],
  ["## Heading", "A section heading"],
  ["= Words", "A centred line"],
  ["**words**", "Bold"],
  ["{{client_name}}", "A blank to fill in"],
  ["{{session_hours=4}}", "A blank already filled in"],
  ["[ack] 11.3", "The client ticks this clause"],
  ["[sign:client]", "A signature line: client, client_witness, stylist or stylist_witness"],
  ["---", "A new page"],
  ["Tab", "Goes between a clause's number and its words"],
  ["Esc, then Tab", "Leaves the box"]
];

/** The agreement as it will look, with its blanks marked. */
export function Preview({ body, values = {} }: { body: string; values?: Values }) {
  const blocks = useMemo(() => parseDocument(body), [body]);
  const fields = useMemo(() => new Map(fieldsOf(body).map((f) => [f.key, f])), [body]);
  return (
    <div role="region" aria-label="Preview" tabIndex={0} className="max-h-[80vh] overflow-y-auto rounded-2xl bg-mat p-3 sm:p-5">
      <Document
        blocks={blocks}
        values={values}
        blank={(key) => {
          const field = fields.get(key);
          return (
            <span className="rounded-[3px] bg-thread/40 px-1">{showValue(key, values[key] || field?.fallback || "") || field?.label}</span>
          );
        }}
        sign={(role) => <SignedLine>{ROLE_NAMES[role]} signs here</SignedLine>}
      />
    </div>
  );
}

/** The agreement as plain text, beside how it will look. */
export function Wording({
  body: saved,
  values,
  label = "Wording",
  cta,
  onDone,
  onCancel,
  onDirty
}: {
  body: string;
  values?: Values;
  label?: string;
  cta: string;
  /** Shows its own errors. */
  onDone: (body: string) => Promise<void> | void;
  onCancel?: () => void;
  onDirty?: (dirty: boolean) => void;
}) {
  const [body, setBody] = useState(saved);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Escape was the last key, so the next Tab moves on instead of typing. */
  const leaving = useRef(false);
  const empty = !body.trim();

  const done = async () => {
    const found = templateProblem(body);
    setProblem(found);
    if (found) return;
    setBusy(true);
    try {
      await onDone(body);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`grid gap-6 ${empty ? "" : "lg:grid-cols-2"}`}>
      <div>
        <label htmlFor="wording" className="block text-sm font-semibold text-atelier-ink">
          {label}
        </label>
        <textarea
          id="wording"
          value={body}
          readOnly={busy}
          onFocus={() => {
            leaving.current = false;
          }}
          onChange={(e) => {
            leaving.current = false;
            setBody(e.target.value);
            setProblem(null);
            onDirty?.(e.target.value !== saved);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") leaving.current = true;
            // Clauses are "1.1<tab>words", so Tab types one.
            if (e.key !== "Tab" || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey || leaving.current || busy) return;
            e.preventDefault();
            e.currentTarget.setRangeText("\t", e.currentTarget.selectionStart, e.currentTarget.selectionEnd, "end");
            setBody(e.currentTarget.value);
            onDirty?.(true);
          }}
          aria-invalid={!!problem}
          aria-describedby={problem ? "wording-problem wording-keys" : "wording-keys"}
          spellCheck
          className={`mt-2 w-full resize-y rounded-xl border border-atelier-border bg-white p-4 text-base leading-relaxed text-atelier-ink focus:border-purple-dark/40 focus:ring-2 focus:ring-purple-dark/10 aria-[invalid=true]:border-red-500 ${empty ? "h-[30vh]" : "h-[60vh] lg:h-[70vh]"}`}
        />
        <span id="wording-keys" hidden>
          Tab types a tab. Press Escape, then Tab, to leave the box.
        </span>
        {problem ? (
          <p id="wording-problem" role="alert" className="mt-2 text-sm font-medium text-red-700">
            {problem}
          </p>
        ) : null}
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" loading={busy} onClick={done}>
            {cta}
          </Button>
          {onCancel ? (
            <Button size="sm" variant="ghost" onClick={onCancel}>
              Cancel
            </Button>
          ) : null}
        </div>
        <details className="mt-4 text-sm text-atelier-ink">
          <summary className="flex min-h-11 cursor-pointer items-center font-medium text-purple-dark">Formatting</summary>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 pt-1">
            {marks.map(([mark, means]) => (
              <div key={mark} className="contents">
                <dt className="font-medium">{mark}</dt>
                <dd className="text-atelier-muted">{means}</dd>
              </div>
            ))}
          </dl>
        </details>
      </div>
      {empty ? null : <Preview body={body} values={values} />}
    </div>
  );
}

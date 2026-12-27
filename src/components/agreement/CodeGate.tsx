"use client";

import { useRef, useState } from "react";
import { Field, LabelButton, TextLink } from "@/components/book/ui";
import { branded } from "@/components/ui/Wordmark";
import { codeOf, messageOf } from "./api";
import { onMat } from "./Shell";

/** The link alone opens nothing: whoever has it must also be able to read that person's email. */
export function CodeGate({
  email,
  notice,
  onSend,
  onVerify
}: {
  email: string;
  notice?: string;
  onSend: () => Promise<void>;
  onVerify: (code: string) => Promise<void>;
}) {
  const [asked, setAsked] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [sent, setSent] = useState(0);
  const form = useRef<HTMLFormElement>(null);

  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await work();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const send = () =>
    run(async () => {
      try {
        await onSend();
      } catch (err) {
        // Refused for asking too often: one is already in their inbox to type.
        if (codeOf(err) === "code") setAsked(true);
        throw err;
      }
      setAsked(true);
      setCode("");
      setSent((n) => n + 1);
      requestAnimationFrame(() => form.current?.querySelector<HTMLInputElement>("input")?.focus());
    });

  const verify = (value: string) =>
    run(async () => {
      try {
        await onVerify(value);
      } catch (err) {
        setCode("");
        throw err;
      }
    });

  return (
    <form
      ref={form}
      noValidate
      className={`mt-8 max-w-md px-2 sm:px-0 ${onMat}`}
      onSubmit={(e) => {
        e.preventDefault();
        if (!asked) void send();
        else if (/^\d{6}$/.test(code)) void verify(code);
        else setError("Type the 6 digits from the email.");
      }}
    >
      <p role="status" className="font-body text-lg text-chalk">
        {notice ? `${notice} ` : ""}
        {asked ? `We've emailed a 6-digit code to ${email}.` : `We'll email a 6-digit code to ${email}.`}
      </p>
      {asked ? (
        <Field
          key={sent}
          id="code"
          label="Code"
          value={code}
          onChange={(value) => {
            const digits = value.replace(/\D/g, "").slice(0, 6);
            setCode(digits);
            if (digits.length === 6 && digits !== code) void verify(digits);
          }}
          error={error}
          inputMode="numeric"
          autoComplete="one-time-code"
          className="mt-8"
          inputClassName="!text-4xl tabular-nums tracking-[0.3em]"
        />
      ) : error ? (
        <p role="alert" className="mt-6 text-base text-coral">
          {branded(error)}
        </p>
      ) : null}
      <div className="mt-9 flex flex-wrap items-center gap-x-8 gap-y-4">
        <LabelButton loading={busy}>{asked ? "Open the agreement" : "Email me the code"}</LabelButton>
        {asked ? (
          <TextLink onClick={send} disabled={busy}>
            Send a new code
          </TextLink>
        ) : null}
      </div>
    </form>
  );
}

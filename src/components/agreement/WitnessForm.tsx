"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { branded } from "@/components/ui/Wordmark";
import { messageOf } from "./api";
import { edgeClass } from "./Document";

/** Names who will watch someone sign. */
export function WitnessForm({
  cta = "Send to witness",
  autoFocus,
  onSend,
  onCancel
}: {
  cta?: string;
  /** For a form that a button just opened. */
  autoFocus?: boolean;
  onSend: (witness: { name: string; email: string }) => Promise<void>;
  onCancel?: () => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        setError(null);
        try {
          await onSend({ name: name.trim(), email: email.trim() });
        } catch (err) {
          setError(messageOf(err));
        } finally {
          setBusy(false);
        }
      }}
    >
      <Input label="Witness's full name" className={edgeClass} autoFocus={autoFocus} value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={120} autoComplete="off" />
      <Input label="Witness's email" className={edgeClass} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={254} autoComplete="off" />
      {error ? (
        <p role="alert" className="text-base text-red-700">
          {branded(error)}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" loading={busy} className="min-h-11">
          {cta}
        </Button>
        {onCancel ? (
          <Button type="button" size="sm" variant="ghost" onClick={onCancel} className="min-h-11">
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}

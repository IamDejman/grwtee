"use client";

import { useRef, useState } from "react";
import { Modal } from "@/components/admin/Modal";
import { SignaturePad } from "@/components/agreement/SignaturePad";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { branded } from "@/components/ui/Wordmark";
import type { Mark } from "@/lib/agreement/flow";
import { adminMessage } from "../admin";

export type Given = { password: string; totp?: string };

type Props = {
  title: string;
  /** What pressing the button means. */
  statement: string;
  cta: string;
  danger?: boolean;
  /** Whether an authenticator code is asked for too. */
  mfa: boolean;
  /** Whose signature to take, if one is needed. */
  signer?: string;
  /** The one they keep for this, to start from. */
  signature?: Mark | null;
  onConfirm: (given: Given, mark: Mark | null) => Promise<void>;
  onClose: () => void;
};

/** Deleting a signed agreement, from its own page or the list of what's due. */
export const DeleteSigned = ({ name, ...props }: Pick<Props, "mfa" | "onConfirm" | "onClose"> & { name: string }) => (
  <Credentials
    title={`Delete ${name}'s signed agreement?`}
    statement="It goes for everyone, signatures included, and can't be brought back. Download the signed copy first if you need it."
    cta="Delete"
    danger
    {...props}
  />
);

/** Asks the owner to prove it's them before something that can't be taken back. */
export function Credentials({ title, statement, cta, danger, mfa, signer, signature = null, onConfirm, onClose }: Props) {
  const [password, setPassword] = useState("");
  const [totp, setTotp] = useState("");
  const [mark, setMark] = useState(signature);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const working = useRef(false);

  const submit = async () => {
    if (working.current) return;
    if (signer && !mark) return setError("Add your signature first.");
    working.current = true;
    setBusy(true);
    setError(null);
    try {
      await onConfirm({ password, totp: totp.trim() || undefined }, mark);
      onClose();
    } catch (err) {
      setError(adminMessage(err));
    } finally {
      working.current = false;
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={() => (busy ? undefined : onClose())} title={title} size="md">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {signer ? <SignaturePad name={signer} mark={mark} onChange={setMark} disabled={busy} /> : null}
        <p className="text-base text-atelier-ink">{branded(statement)}</p>
        <Input label="Your password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        {mfa ? (
          <Input
            label="Authenticator code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={12}
            required
            value={totp}
            onChange={(e) => setTotp(e.target.value)}
          />
        ) : null}
        {error ? (
          <p role="alert" className="text-base text-red-700">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button type="button" size="sm" variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" size="sm" variant={danger ? "danger" : "primary"} loading={busy}>
            {cta}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

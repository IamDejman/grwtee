"use client";

import { useState } from "react";
import { Modal } from "@/components/admin/Modal";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { adminMessage } from "../admin";

type Props = {
  endsOn: string | null;
  onSave: (endsOn: string | null) => Promise<void>;
  onClose: () => void;
};

/** The day the work under a signed agreement ends, which is when the client's details start to age. */
export function EndDate({ endsOn, onSave, onClose }: Props) {
  const [day, setDay] = useState(endsOn ?? "");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState<"save" | "clear" | null>(null);

  const save = async (name: "save" | "clear", next: string | null) => {
    if (busy) return;
    setBusy(name);
    setError(undefined);
    try {
      await onSave(next);
      onClose();
    } catch (err) {
      setError(adminMessage(err));
      setBusy(null);
    }
  };

  return (
    <Modal open onClose={() => (busy ? undefined : onClose())} title="When does this agreement end?" size="md">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void save("save", day);
        }}
      >
        <Input label="End date" type="date" required value={day} error={error} onChange={(e) => setDay(e.target.value)} />
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          {endsOn ? (
            <Button type="button" size="sm" variant="ghost" loading={busy === "clear"} onClick={() => save("clear", null)}>
              Remove date
            </Button>
          ) : null}
          <Button type="submit" size="sm" loading={busy === "save"}>
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}

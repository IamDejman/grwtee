"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Modal } from "@/components/admin/Modal";
import { answer, post } from "@/components/agreement/api";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { adminFetch } from "@/lib/adminFetch";
import { LIMITS, type Suggestion } from "@/lib/clients/types";
import { clientMessage } from "./message";
import { newId } from "./records/[id]/drafts";

const SHOWN = 5;

/** Starts a record from a name, or from a booking, which brings everything the client filled in. */
export function NewClient({ suggestions, onClose }: { suggestions: Suggestion[]; onClose: () => void }) {
  const router = useRouter();
  const [id] = useState(newId); // the same if it's sent again after a lost answer, so it's made once
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<string | null>(null); // the booking it's starting from, or "name"
  const [error, setError] = useState<string | null>(null);

  const typed = name.trim().toLowerCase();
  const matches = suggestions.filter((s) => `${s.name} ${s.email}`.toLowerCase().includes(typed)).slice(0, SHOWN);

  const create = async (from: { id: string; name: string } | { bookingId: string }) => {
    setBusy("bookingId" in from ? from.bookingId : "name");
    setError(null);
    try {
      const { data } = await answer<{ data: { id: string } }>(adminFetch("/api/admin/clients/records", post(from)));
      router.push(`/admin/clients/records/${data.id}`);
    } catch (err) {
      setError(clientMessage(err));
      setBusy(null);
    }
  };

  return (
    <Modal open onClose={() => (busy ? undefined : onClose())} title="New client" size="md">
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim() && !busy) void create({ id, name });
        }}
      >
        <Input
          label="Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={LIMITS.name}
          autoComplete="off"
          autoFocus={window.matchMedia("(pointer: fine)").matches} // On a phone the keyboard would cover the bookings.
          required
          className="min-h-11"
        />
        {matches.length ? (
          <div>
            <h3 id="from-bookings" className="text-sm font-semibold text-gray-dark">
              From a booking
            </h3>
            <ul aria-labelledby="from-bookings" className="-mx-3 mt-1">
              {matches.map((s) => (
                <li key={s.bookingId}>
                  <button
                    type="button"
                    disabled={busy !== null}
                    aria-busy={busy === s.bookingId}
                    onClick={() => void create({ bookingId: s.bookingId })}
                    className="block min-h-11 w-full rounded-xl px-3 py-2 text-left transition hover:bg-atelier-lavender disabled:opacity-60"
                  >
                    <span className="block break-words font-medium text-atelier-ink">{s.name}</span>
                    <span className="block break-words text-sm text-atelier-muted">{s.email}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {error ? (
          <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700" role="alert">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" className="min-h-11" onClick={onClose} disabled={busy !== null}>
            Cancel
          </Button>
          <Button type="submit" size="sm" className="min-h-11" loading={busy === "name"} disabled={!name.trim() || busy !== null}>
            Create record
          </Button>
        </div>
      </form>
    </Modal>
  );
}

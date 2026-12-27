"use client";

import { useState } from "react";
import { Modal } from "@/components/admin/Modal";
import { answer, post } from "@/components/agreement/api";
import { Button } from "@/components/ui/Button";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { adminFetch } from "@/lib/adminFetch";
import { clockOf, FIRST_DAY, isSoon, LAST_DAY, momentOf, today } from "@/lib/clients/days";
import { callName } from "@/lib/clients/messages";
import { LIMITS, SESSION_KINDS, type SessionView } from "@/lib/clients/types";
import { clientMessage } from "../../message";
import { newId } from "./drafts";
import type { Client } from "./SessionsTab";
import { useBack } from "./useBack";

const KINDS = SESSION_KINDS.map(({ value, label }) => ({ value: value as string, label }));
const WHERE = [
  { value: "home", label: "Their home" },
  { value: "away", label: "Somewhere else" }
];

/** What a session starts with: the service the client has, when it's one of these and not both. */
function startWith(session: SessionView | null, services: string[]) {
  if (session) {
    const at = new Date(session.startsAt);
    return { kind: session.kind as string, day: today(at), time: clockOf(at), away: Boolean(session.place), place: session.place };
  }
  const theirs = KINDS.filter((k) => services.includes(k.value));
  return { kind: theirs.length === 1 ? theirs[0].value : "", day: "", time: "", away: false, place: "" };
}

/** Adds a session or changes one. Once the day's reminders have gone, saving it emails the client. */
export function SessionWindow({
  url,
  client,
  session,
  now,
  prepare,
  onSaved,
  onDeleted,
  onClose
}: {
  url: string;
  client: Client;
  session: SessionView | null;
  now: Date;
  prepare: () => Promise<boolean>;
  onSaved: (session: SessionView) => void;
  onDeleted: (id: string) => void;
  onClose: () => void;
}) {
  const [id] = useState(() => session?.id ?? newId());
  const [draft, setDraft] = useState(() => startWith(session, client.services));
  const [busy, setBusy] = useState<"save" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { confirm, dialog } = useConfirm();
  const edit = (change: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...change }));

  const { kind, day, time, away } = draft;
  const place = away ? draft.place.trim() : "";
  const goodDay = day >= FIRST_DAY && day <= LAST_DAY;
  const ready = Boolean(kind && goodDay && time && (place || !away));
  const startsAt = momentOf(day, time);
  const told = session?.reminded && kind === session.kind && place === session.place && startsAt.getTime() === Date.parse(session.startsAt);
  const emails = ready && Boolean(client.email) && !told && isSoon(startsAt, now);
  const upcoming = session ? new Date(session.startsAt) > now : false;
  const misled = upcoming && session?.reminded && !told && !emails;
  const close = () => (busy ? undefined : onClose());
  useBack(close);

  const save = async () => {
    if (
      misled &&
      !(await confirm({
        title: "Change this session?",
        body: "They've had the reminder, so tell them it's changed.",
        confirmLabel: "Save",
        cancelLabel: "Go back"
      }))
    )
      return;
    setBusy("save");
    setError(null);
    try {
      if (emails && !(await prepare())) {
        setError("The latest changes to their details aren't saved, so the email could go to an old address. Close this and try again.");
        return;
      }
      const was = session && { kind: session.kind, startsAt: session.startsAt, place: session.place };
      const body = { action: session ? "save-session" : "add-session", session: id, kind, day, time, place, was: was ?? undefined };
      const { data } = await answer<{ data: SessionView }>(adminFetch(url, post(body)));
      onSaved({ ...data, missed: emails && !data.reminded });
      onClose();
    } catch (err) {
      setError(clientMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    const sure = await confirm(
      upcoming
        ? {
            title: "Cancel this session?",
            body: session?.reminded ? "They've had the reminder, so tell them it's off." : undefined,
            confirmLabel: "Cancel session",
            cancelLabel: "Keep it",
            danger: true
          }
        : { title: "Delete this session?", body: "You can't undo this.", confirmLabel: "Delete", danger: true }
    );
    if (!sure) return;
    setBusy("delete");
    setError(null);
    try {
      await answer(adminFetch(url, post({ action: "delete-session", session: id })));
      onDeleted(id);
      onClose();
    } catch (err) {
      setError(clientMessage(err));
      setBusy(null);
    }
  };

  return (
    <Modal open onClose={close} title={session ? "Edit session" : "Add session"} size="md">
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready && !busy) void save();
        }}
      >
        <fieldset disabled={busy !== null} className="space-y-5">
          <Select
            label="Session"
            options={kind ? KINDS : [{ value: "", label: "Choose one" }, ...KINDS]}
            value={kind}
            onChange={(e) => edit({ kind: e.target.value })}
            className="h-11 bg-white"
          />
          <div className="grid gap-4 min-[360px]:grid-cols-2">
            <Input
              label="Day"
              type="date"
              min={FIRST_DAY}
              max={LAST_DAY}
              value={day}
              error={day && !goodDay ? "Choose a day" : undefined}
              onChange={(e) => edit({ day: e.target.value })}
              className="min-h-11 bg-white"
            />
            <Input label="Time" type="time" value={time} onChange={(e) => edit({ time: e.target.value })} className="min-h-11 bg-white" />
          </div>
          <Select
            label="Where"
            options={WHERE}
            value={away ? "away" : "home"}
            onChange={(e) => edit({ away: e.target.value === "away" })}
            className="h-11 bg-white"
          />
          {away ? (
            <Input label="Place" value={draft.place} maxLength={LIMITS.address} autoComplete="off" onChange={(e) => edit({ place: e.target.value })} className="min-h-11" />
          ) : null}
        </fieldset>
        {error ? (
          <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700" role="alert">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {session ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="mr-auto min-h-11 !px-3 !text-red-700 hover:!bg-red-50"
              loading={busy === "delete"}
              disabled={busy !== null}
              onClick={() => void remove()}
            >
              {upcoming ? "Cancel session" : "Delete session"}
            </Button>
          ) : null}
          <Button type="button" variant="ghost" size="sm" className="min-h-11" disabled={busy !== null} onClick={onClose}>
            {session ? "Close" : "Cancel"}
          </Button>
          <Button type="submit" size="sm" className="min-h-11" loading={busy === "save"} disabled={!ready || busy !== null}>
            {session ? "Save" : emails ? "Add" : "Add session"}
            {emails ? ` and email ${callName(client.name)}` : ""}
          </Button>
        </div>
      </form>
      {dialog}
    </Modal>
  );
}

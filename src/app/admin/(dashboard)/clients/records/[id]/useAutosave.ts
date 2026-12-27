import { useEffect, useRef, useState } from "react";
import { useToast } from "@/components/admin/Toast";
import { answer, codeOf, post } from "@/components/agreement/api";
import { adminFetch } from "@/lib/adminFetch";
import type { RecordView } from "@/lib/clients/types";
import { clientMessage } from "../../message";

export type Draft = Pick<RecordView, "name" | "email" | "details">;
type Saved = Pick<RecordView, "rev" | "whatsapp">;

const SAVE_AFTER = 900;

/** The last save of the record they just left, so opening it again can wait for it. */
let parting: Promise<unknown> = Promise.resolve();
export const lastSave = () => parting;

/** Saves a record a moment after each change, one save at a time. */
export function useAutosave(url: string, first: RecordView, onSaved: (saved: Saved) => void) {
  const toast = useToast();
  const [state, setState] = useState<"untouched" | "saving" | "saved" | "failed">("untouched");
  const [problem, setProblem] = useState<{ text: string; stale: boolean } | null>(null);
  const [start] = useState<Draft>({ name: first.name, email: first.email, details: first.details });
  const latest = useRef(start);
  const saved = useRef(start);
  const unsure = useRef<Draft | null>(null); // sent, but no answer came, so the server may have it
  const rev = useRef(first.rev);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const queue = useRef<Promise<boolean>>(Promise.resolve(true));
  const left = useRef(false);

  const send = async (draft: Draft) => {
    const again = unsure.current === draft;
    unsure.current = draft;
    const request = post({ action: "save", rev: rev.current, ...draft });
    // Finishes even if they leave the page. Browsers refuse that for anything over 64 KB.
    const keepalive = new Blob([String(request.body)]).size < 64_000;
    try {
      const { data } = await answer<{ data: Saved }>(adminFetch(url, { ...request, keepalive }));
      rev.current = data.rev;
      saved.current = draft;
      unsure.current = null;
      onSaved(data);
    } catch (err) {
      // A refusal settles it. "error" can come from in front of the server, so that is asked once more.
      const code = codeOf(err);
      if (code !== "offline" && (again || code !== "error")) unsure.current = null;
      throw err;
    }
  };

  /** Saves what's waiting now. Answers whether everything is on the server. */
  const flush = (): Promise<boolean> => {
    clearTimeout(timer.current);
    queue.current = queue.current.then(async () => {
      if (latest.current === saved.current) return true;
      setState("saving");
      try {
        // Goes again first, or the server would take what it saved then for another tab's changes.
        if (unsure.current && unsure.current !== latest.current) await send(unsure.current);
        const sending = latest.current;
        await send(sending);
        setProblem(null);
        if (latest.current === sending) setState("saved");
        return true;
      } catch (err) {
        setState("failed");
        setProblem({ text: clientMessage(err), stale: codeOf(err) === "changed" });
        if (left.current && codeOf(err) !== "not_found") {
          toast.error(`The last changes to ${latest.current.name}'s record may not be saved.`);
        }
        return false;
      }
    });
    return queue.current;
  };

  const save = (next: Draft) => {
    latest.current = next;
    setState("saving");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), SAVE_AFTER);
  };

  /** For a record that's being deleted: whatever is waiting stays unsaved. */
  const drop = () => {
    clearTimeout(timer.current);
    latest.current = saved.current;
    unsure.current = null;
  };

  // A phone can put the page to sleep the moment another app opens, and links leave without waiting.
  const leave = useRef(flush);
  useEffect(() => {
    leave.current = flush;
  });
  useEffect(() => {
    left.current = false;
    const onHide = () => {
      if (document.visibilityState === "hidden") void leave.current();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      left.current = true;
      parting = leave.current();
    };
  }, []);

  return { state, problem, save, flush, drop };
}

import { useState } from "react";
import { answer } from "@/components/agreement/api";
import { Button } from "@/components/ui/Button";
import { adminFetch } from "@/lib/adminFetch";
import { clientMessage } from "../../message";

export async function fetchPdf(url: string, init?: RequestInit): Promise<File> {
  const request = adminFetch(url, init);
  const res = await request.catch(() => null);
  if (!res?.ok) return answer<never>(request);
  const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? "GRWTEE.pdf";
  return new File([await res.blob()], name, { type: "application/pdf" });
}

function download(file: File) {
  const href = URL.createObjectURL(file);
  const link = Object.assign(document.createElement("a"), { href, download: file.name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 60_000);
}

/** A phone passes the file straight to WhatsApp. */
const canSend = () =>
  window.matchMedia("(pointer: coarse)").matches &&
  Boolean(navigator.canShare?.({ files: [new File([""], "GRWTEE.pdf", { type: "application/pdf" })] }));

/** One thing at a time, with what went wrong if it did. */
export function useWork() {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async <T,>(kind: string, work: () => Promise<T>): Promise<T | undefined> => {
    setBusy(kind);
    setError(null);
    try {
      return await work();
    } catch (err) {
      setError(clientMessage(err));
    } finally {
      setBusy(null);
    }
  };
  return { busy, error, setError, run };
}

/** `make` answers with the file, or null once it has said why there isn't one. */
export function PdfButtons({
  made,
  work: { busy, run, setError },
  disabled = false,
  make
}: {
  made: boolean;
  work: Pick<ReturnType<typeof useWork>, "busy" | "run" | "setError">;
  disabled?: boolean;
  make: () => Promise<File | null>;
}) {
  const [sends] = useState(canSend);
  // An iPhone opens a download as a page, and sharing that page adds its dead link to the message.
  // Its share sheet saves the file too.
  const [saves] = useState(() => !sends || !navigator.vendor.startsWith("Apple"));
  const [late, setLate] = useState(false);

  // Only making the file counts as busy: a share sheet that never reports back would leave the buttons off.
  const send = async () => {
    const file = await run("send", make);
    if (!file) return;
    setLate(false);
    try {
      await navigator.share({ files: [file] });
      setError(null);
    } catch (err) {
      const reason = err instanceof DOMException ? err.name : "";
      if (reason === "NotAllowedError") {
        // A tap counts for five seconds, and making the file can take longer. If a new tap is refused too, it's downloaded.
        if (made) download(file);
        else setLate(true);
      } else setError(reason === "AbortError" ? null : clientMessage(err));
    }
  };
  const save = async () => {
    const file = await run("download", make);
    if (file) download(file);
  };

  const label = (kind: string, text: string) => (busy === kind ? "Making PDF…" : text);
  return (
    <div className="flex flex-wrap gap-2">
      {sends ? (
        <Button type="button" size="sm" className="min-h-11" loading={busy === "send"} disabled={disabled || busy !== null} onClick={() => void send()}>
          {label("send", made && late ? "PDF ready, tap again" : saves ? "Send PDF" : "Send or save PDF")}
        </Button>
      ) : null}
      {saves ? (
        <Button
          type="button"
          size="sm"
          variant={sends ? "outline" : "primary"}
          className="min-h-11"
          loading={busy === "download"}
          disabled={disabled || busy !== null}
          onClick={() => void save()}
        >
          {label("download", "Download PDF")}
        </Button>
      ) : null}
    </div>
  );
}

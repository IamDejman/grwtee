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
  const run = async (kind: string, work: () => Promise<void>) => {
    setBusy(kind);
    setError(null);
    try {
      await work();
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
  work: { busy, run },
  disabled = false,
  make
}: {
  made: boolean;
  work: Pick<ReturnType<typeof useWork>, "busy" | "run">;
  disabled?: boolean;
  make: () => Promise<File | null>;
}) {
  const [sends] = useState(canSend);

  const send = async () => {
    const file = await make();
    if (!file) return;
    try {
      await navigator.share({ files: [file] });
    } catch (err) {
      // Closed without sending, or making the file outlived the tap: the button then sends it as is.
      if (!(err instanceof DOMException && ["AbortError", "NotAllowedError"].includes(err.name))) throw err;
    }
  };
  const save = async () => {
    const file = await make();
    if (file) download(file);
  };

  return (
    <div className="flex flex-wrap gap-2">
      {sends ? (
        <Button type="button" size="sm" className="min-h-11" loading={busy === "send"} disabled={disabled || busy !== null} onClick={() => void run("send", send)}>
          {made ? "Send the PDF" : "Send PDF"}
        </Button>
      ) : null}
      <Button
        type="button"
        size="sm"
        variant={sends ? "outline" : "primary"}
        className="min-h-11"
        loading={busy === "download"}
        disabled={disabled || busy !== null}
        onClick={() => void run("download", save)}
      >
        Download PDF
      </Button>
    </div>
  );
}

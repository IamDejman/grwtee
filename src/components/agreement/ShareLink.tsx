"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";

/** Passes someone their own link: WhatsApp first, since that's where clients are. */
export function ShareLink({ link, message, whatsapp = "" }: { link: string; message: string; whatsapp?: string }) {
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const chat = `https://wa.me/${whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(`${message} ${link}`)}`;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <a
          href={chat}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center justify-center rounded-full bg-purple-dark px-6 font-accent text-sm font-semibold tracking-wide text-white transition hover:bg-purple-medium"
        >
          Send on WhatsApp
        </a>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(link);
              setCopied("yes");
            } catch {
              setCopied("no");
            }
          }}
        >
          {copied === "yes" ? "Copied" : "Copy link"}
        </Button>
      </div>
      <div role="status" className="text-base">
        {copied === "yes" ? <span className="sr-only">Copied</span> : null}
        {copied === "no" ? (
          <>
            <p>Couldn&apos;t copy. Select the link:</p>
            <p className="select-all break-all">{link}</p>
          </>
        ) : null}
      </div>
    </div>
  );
}

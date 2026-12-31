import { NextResponse } from "next/server";
import type { ZodType } from "zod";
import { MissingKeyError } from "./crypto";

/** A refusal the person can act on. `code` is what the screens switch on. */
export class AgreementError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: "invalid" | "not_found" | "locked_out" | "changed" | "signed" | "closed" | "not_yet" | "code" | "email" | "calendar" | "unavailable"
  ) {
    super(message);
    this.name = "AgreementError";
  }
}

export const NO_STORE = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer" };

export const ok = (data: Record<string, unknown> = {}) => NextResponse.json({ success: true, ...data }, { headers: NO_STORE });

/** Reads a JSON body, or refuses it. */
export async function readBody<T>(req: Request, schema: ZodType<T>): Promise<T> {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new AgreementError("Something in that wasn't right. Check it and try again.", 400, "invalid");
  return parsed.data;
}

/** Always a download: the site doesn't let anything be framed, and these shouldn't sit in a tab. */
export const pdfResponse = (bytes: Uint8Array<ArrayBuffer>, name: string) =>
  new NextResponse(bytes, {
    headers: {
      ...NO_STORE,
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${name.replace(/[^\w. -]/g, "_")}"`,
      "X-Content-Type-Options": "nosniff"
    }
  });

function explain(err: unknown, area: string): { error: string; code: string; status: number } {
  if (err instanceof AgreementError) return { error: err.message, code: err.code, status: err.status };
  if (err instanceof MissingKeyError) {
    console.error("[%s] DATA_ENCRYPTION_KEY is not set", area);
    // The admin screens turn this code into what to set and where.
    return { error: "Agreements aren't available right now. Write to GRWTEE.", code: "no_key", status: 503 };
  }
  // Only the kind of failure: a database error's message can quote what was being saved.
  const { name, code } = err as { name?: string; code?: string };
  console.error("[%s] Failed: %s %s", area, name ?? "Error", code ?? "");
  return { error: "Something went wrong. Try again.", code: "error", status: 500 };
}

export function fail(err: unknown, area = "Agreement"): NextResponse {
  const { status, ...rest } = explain(err, area);
  return NextResponse.json({ success: false, ...rest }, { status, headers: NO_STORE });
}

/** For a link that opens a file, where whoever pressed it reads the answer itself. */
export function failFile(err: unknown): NextResponse {
  const { error, status } = explain(err, "Agreement");
  return new NextResponse(error, { status, headers: { ...NO_STORE, "Content-Type": "text/plain; charset=utf-8" } });
}

export const goBack = (path: string) => new NextResponse(null, { status: 303, headers: { ...NO_STORE, Location: path } });

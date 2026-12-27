import { codeOf, messageOf } from "@/components/agreement/api";

/** What the server refused, except where only the owner can put it right. */
export const clientMessage = (err: unknown): string =>
  codeOf(err) === "no_key" ? "Client records need a DATA_ENCRYPTION_KEY. Add one in Vercel, then redeploy." : messageOf(err);

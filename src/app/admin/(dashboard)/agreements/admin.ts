import type { Tone } from "@/components/admin/ui";
import { codeOf, messageOf } from "@/components/agreement/api";
import type { Role } from "@/lib/agreement/document";
import { isWitness, ROLE_NAMES, type AdminRow, type Status } from "@/lib/agreement/flow";

/** The same refusals the client sees, except where only the owner can put it right. */
export const adminMessage = (err: unknown): string =>
  codeOf(err) === "no_key" ? "Agreements need a DATA_ENCRYPTION_KEY. Add one in Vercel, then redeploy." : messageOf(err);

/** What stands on an empty signature line, for the owner. */
export const signsHere = (role: Role): string =>
  role === "stylist" ? "You sign here after the client" : `${ROLE_NAMES[role]} signs here`;

export const statusTone: Record<Status, Tone> = { draft: "neutral", sent: "gold", completed: "green", cancelled: "red" };

export function statusLabel({ status, waitingFor }: Pick<AdminRow, "status" | "waitingFor">): string {
  if (status === "draft") return "Draft";
  if (status === "completed") return "Signed";
  if (status === "cancelled") return "Cancelled";
  if (waitingFor.length > 1) return `Waiting for ${waitingFor.length} ${waitingFor.every(isWitness) ? "witnesses" : "people"}`;
  return waitingFor.length ? `Waiting for ${ROLE_NAMES[waitingFor[0]].toLowerCase()}` : "Sent";
}

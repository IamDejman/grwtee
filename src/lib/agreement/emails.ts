import type { AgreementParty } from "@prisma/client";
import { after } from "next/server";
import { button, layout, para, rowsTable, send, stylistInbox, title } from "@/lib/december/emails";
import { escapeHtml as e } from "@/lib/email-templates";
import { emailBranded } from "@/lib/email-wordmark";
import { prisma } from "@/lib/prisma";
import { linkFor, siteUrl } from "./access";
import type { Role } from "./document";
import { AgreementError } from "./errors";
import { principalOf } from "./flow";
import { ensureFinalPdf } from "./pdf";
import { findAgreement, partyIn } from "./records";
import { invitedParties } from "./service";

/** Subjects never carry a name, a code or a figure: they are written to the server's log. */

const ABOUT = "GRWTEE agreements";
const FINGERPRINT = "PDF fingerprint (SHA-256)";

async function mail(
  to: string,
  m: { subject: string; heading: string; body: string[]; action?: { href: string; label: string }; rows?: [string, string][] }
): Promise<boolean> {
  const html = layout(
    [title(m.heading), ...m.body.map((line) => para(emailBranded(e(line), 11, "purple"))), m.rows ? rowsTable(m.rows) : "", m.action ? button(m.action.href, m.action.label) : ""].join(""),
    m.body[0],
    ABOUT
  );
  const text = [
    m.heading,
    ...m.body,
    ...(m.rows ?? []).map(([label, value]) => `${label}: ${value}`),
    ...(m.action ? [`${m.action.label}: ${m.action.href}`] : [])
  ].join("\n\n");
  return send(to, m.subject, html, text, await stylistInbox());
}

export const sendCodeEmail = (to: string, code: string) =>
  mail(to, {
    subject: "Your code to open the agreement",
    heading: code,
    body: ["Type this code on the page you have open. It works for 10 minutes.", "If you didn't ask for it, ignore this email."]
  });

const open = (party: AgreementParty, label = "Read and sign") => ({ href: linkFor(party.id), label });

type Reason = "sent" | "changed" | "reminder";
const CLIENT: Record<Reason, { subject: string; heading: string; body: string[] }> = {
  sent: {
    subject: "Your GRWTEE agreement is ready to sign",
    heading: "Your agreement is ready",
    body: ["Read it through, fill in your details and sign it on your phone or computer. You'll need a witness: an adult who watches you sign."]
  },
  changed: {
    subject: "Your GRWTEE agreement has changed",
    heading: "Your agreement has changed",
    body: ["Check what changed, then sign the new version."]
  },
  reminder: {
    subject: "Your GRWTEE agreement is waiting for you",
    heading: "Your agreement is waiting for you",
    body: ["It still needs your signature."]
  }
};

const mailWitness = (party: AgreementParty, principal: string) =>
  mail(party.email, {
    subject: "You've been asked to witness a signature",
    heading: "Please witness a signature",
    body: [`${principal} signed an agreement and named you as the person who watched. If you saw them sign, confirm it.`],
    action: open(party, "Confirm and sign")
  });

/** A failed email never undoes what was saved. The owner finds it in the agreement's history. */
async function tracked(agreementId: string, role: Role, task: () => Promise<boolean>): Promise<boolean> {
  try {
    if (await task()) return true;
  } catch (err) {
    console.error("[Agreement] Email to %s failed: %s", role, (err as Error).name);
  }
  await prisma.agreementEvent
    .create({ data: { agreementId, kind: "email_failed", role } })
    // The agreement may have been deleted in the meantime.
    .catch((err: Error) => console.error("[Agreement] Failed email not recorded: %s", err.name));
  return false;
}

/** Runs after the response has gone out. */
function background(task: () => Promise<unknown>) {
  const run = () => task().catch((err: Error) => console.error("[Agreement] After the response: %s", err.name));
  try {
    after(run);
  } catch {
    // Outside a request (scripts, tests).
    void run();
  }
}

/** Awaited, so the owner hears if it failed. */
export const emailClient = (agreementId: string, reason: Reason) =>
  tracked(agreementId, "client", async () => {
    const client = partyIn(await findAgreement(agreementId), "client");
    return !client || mail(client.email, { ...CLIENT[reason], action: open(client) });
  });

export const notifyWitness = (agreementId: string, role: "client_witness" | "stylist_witness") =>
  background(() =>
    tracked(agreementId, role, async () => {
      const agreement = await findAgreement(agreementId);
      const [witness, principal] = [partyIn(agreement, role), partyIn(agreement, principalOf(role))];
      return !witness || !principal || mailWitness(witness, principal.name);
    })
  );

const mailCopy = (client: AgreementParty, sha256: string) =>
  mail(client.email, {
    subject: "Your signed GRWTEE agreement",
    heading: "Everyone has signed",
    body: ["Your agreement is complete. Download your copy and keep it."],
    rows: [[FINGERPRINT, sha256]],
    action: open(client, "Download your copy")
  });

/** Emails someone whose turn it is again, or the client their finished copy. */
export async function remindWaiting(agreementId: string, partyId: string): Promise<boolean> {
  const agreement = await findAgreement(agreementId);
  const client = partyIn(agreement, "client");
  if (agreement.status === "completed" && client?.id === partyId) {
    return mailCopy(client, (await ensureFinalPdf(agreementId)).sha256);
  }
  const party = (await invitedParties(agreementId)).find((i) => i.waiting && i.party.id === partyId)?.party;
  if (!party) throw new AgreementError("They aren't being waited for right now.", 409, "not_yet");
  const sent =
    party.role === "client"
      ? await mail(party.email, { ...CLIENT.reminder, action: open(party) })
      : await mailWitness(party, partyIn(agreement, principalOf(party.role as Role))?.name ?? "GRWTEE");
  if (sent) {
    await prisma.agreementEvent
      .create({ data: { agreementId, kind: "reminded", role: party.role } })
      .catch((err: Error) => console.error("[Agreement] Reminder not recorded: %s", err.name));
  }
  return sent;
}

export function notifySigned({ agreementId, role, completed }: { agreementId: string; role: Role; completed: boolean }) {
  const toStylist = (task: (client: AgreementParty | undefined) => Promise<Parameters<typeof mail>[1]>) =>
    tracked(agreementId, "stylist", async () => {
      const client = partyIn(await findAgreement(agreementId), "client");
      return mail(await stylistInbox(), await task(client));
    });
  const href = `${siteUrl()}/admin/agreements/${agreementId}`;

  if (completed) {
    background(async () => {
      // One after the other: the pool has a single connection, and the PDF is made once.
      const copied = await tracked(agreementId, "client", async () => {
        const { sha256 } = await ensureFinalPdf(agreementId);
        const client = partyIn(await findAgreement(agreementId), "client");
        return !client || mailCopy(client, sha256);
      });
      await toStylist(async (client) => ({
        subject: "An agreement is fully signed",
        heading: "Everyone has signed",
        body: [
          `The agreement with ${client?.name ?? "your client"} is complete.`,
          ...(copied ? [] : ["Their copy didn't reach them by email. Open the agreement to send it again."])
        ],
        rows: [[FINGERPRINT, (await ensureFinalPdf(agreementId)).sha256]],
        action: { href, label: "Open the agreement" }
      }));
    });
    return;
  }
  if (role === "client") {
    notifyWitness(agreementId, "client_witness");
    background(() =>
      toStylist(async (client) => ({
        subject: "An agreement is ready for you to sign",
        heading: "Your turn to sign",
        body: [`${client?.name ?? "Your client"} has signed.`],
        action: { href, label: "Open and sign" }
      }))
    );
  }
  if (role === "stylist") notifyWitness(agreementId, "stylist_witness");
}

/** `parties` come from invitedParties, read before cancelling. */
export const notifyCancelled = (parties: AgreementParty[]) =>
  background(() =>
    Promise.all(
      parties.map((p) =>
        tracked(p.agreementId, p.role as Role, () =>
          mail(p.email, {
            subject: "A GRWTEE agreement was cancelled",
            heading: "This agreement was cancelled",
            body: ["There's nothing left for you to do. Reply to this email if you didn't expect it."]
          })
        )
      )
    )
  );

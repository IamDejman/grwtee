import { randomInt } from "crypto";
import type { AgreementParty } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { mac, same } from "./crypto";
import { AgreementError } from "./errors";

/**
 * Who gets in. A link names one person and can't be guessed, but it can be forwarded, so it opens
 * nothing by itself: they also need the code sent to the email address on the agreement.
 */

const LINK_MAC = 22; // 132 bits
const CODE_MINUTES = 10;
const CODE_TRIES = 5;
const CODE_GAP_MS = 60_000;
const CODES_A_DAY = 8;
const DAY_MS = 86_400_000;
export const SESSION_SECONDS = 12 * 60 * 60;

/** Never taken from the request: a forged Host header would put someone else's site in our emails. */
export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL || "https://grwtee.com").replace(/\/$/, "");

const tokenOf = (partyId: string) => `${partyId}.${mac("link", partyId).slice(0, LINK_MAC)}`;
export const linkFor = (partyId: string) => `${siteUrl()}/agreement/${tokenOf(partyId)}`;

/** The person a link belongs to. Replacing a witness kills the old one's link. */
export async function partyFromToken(token: string): Promise<AgreementParty> {
  const [partyId, signature = ""] = token.split(".");
  const gone = new AgreementError("This link doesn't work any more. Ask GRWTEE for a new one.", 404, "not_found");
  if (!/^[a-z0-9]{10,40}$/.test(partyId) || !same(signature, mac("link", partyId).slice(0, LINK_MAC))) throw gone;
  const party = await prisma.agreementParty.findFirst({
    where: { id: partyId, current: true },
    include: { agreement: { select: { status: true } } }
  });
  // The stylist signs from the admin area, never from a link.
  if (!party || party.role === "stylist") throw gone;
  if (party.agreement.status === "cancelled") throw new AgreementError("This agreement was cancelled.", 404, "not_found");
  return party;
}

export const cookieName = (partyId: string) => `agreement_${partyId}`;

// The email is part of what is signed, so correcting it signs the previous address out.
const sessionMac = (party: Pick<AgreementParty, "id" | "email">, expires: string) =>
  mac("session", JSON.stringify([party.id, party.email, expires]));

export function sessionCookie(party: Pick<AgreementParty, "id" | "email">, now = Date.now()): string {
  const expires = String(now + SESSION_SECONDS * 1000);
  return `${expires}.${sessionMac(party, expires)}`;
}

export function hasSession(party: Pick<AgreementParty, "id" | "email">, cookie: string | undefined, now = Date.now()): boolean {
  const [expires, signature = ""] = (cookie ?? "").split(".");
  return Number(expires) > now && same(signature, sessionMac(party, expires));
}

// The email is in here too: a code sent to an address that was then corrected opens nothing.
const codeMac = (party: Pick<AgreementParty, "id" | "email">, code: string) => mac("code", JSON.stringify([party.id, party.email, code]));

/** Emails a fresh code. `deliver` returns whether the email went out. */
export async function sendCode(party: AgreementParty, deliver: (code: string) => Promise<boolean>): Promise<void> {
  const now = new Date();
  const rested = { OR: [{ codeSentAt: null }, { codeSentAt: { lt: new Date(now.getTime() - CODE_GAP_MS) } }] };
  const windowStart = new Date(now.getTime() - DAY_MS);
  const code = String(randomInt(1_000_000)).padStart(6, "0");
  const codeHash = codeMac(party, code);
  const fresh = { codeHash, codeAttempts: 0, codeSentAt: now, codeExpiresAt: new Date(now.getTime() + CODE_MINUTES * 60_000) };

  // Conditional updates, so two taps at once can't both send.
  const first = await prisma.agreementParty.updateMany({
    where: { id: party.id, current: true, AND: [rested, { OR: [{ codeWindowStart: null }, { codeWindowStart: { lt: windowStart } }] }] },
    data: { ...fresh, codeWindowStart: now, codeSends: 1 }
  });
  const claimed =
    first.count ||
    (
      await prisma.agreementParty.updateMany({
        where: { id: party.id, current: true, codeSends: { lt: CODES_A_DAY }, ...rested },
        data: { ...fresh, codeSends: { increment: 1 } }
      })
    ).count;

  if (!claimed) {
    const latest = await prisma.agreementParty.findUnique({ where: { id: party.id }, select: { codeSentAt: true } });
    const justSent = latest?.codeSentAt && now.getTime() - latest.codeSentAt.getTime() < CODE_GAP_MS;
    throw justSent
      ? new AgreementError("We've just sent one. Wait a minute before asking for another.", 429, "code")
      : new AgreementError("That's all the codes we can send today. Try again tomorrow, or write to GRWTEE.", 429, "code");
  }

  if (!(await deliver(code))) {
    // Let them press the button again straight away, and don't count a code they never got.
    await prisma.agreementParty.updateMany({
      where: { id: party.id, codeHash },
      data: { codeHash: null, codeSentAt: null, codeSends: { decrement: 1 } }
    });
    throw new AgreementError("The email didn't go out. Try again.", 502, "email");
  }
}

export async function checkCode(party: AgreementParty, code: string, ip: string | null): Promise<void> {
  // The try is counted before the code is compared, so parallel guesses can't share one.
  const counted = await prisma.agreementParty.updateMany({
    where: { id: party.id, current: true, codeHash: { not: null }, codeExpiresAt: { gt: new Date() }, codeAttempts: { lt: CODE_TRIES } },
    data: { codeAttempts: { increment: 1 } }
  });
  if (!counted.count) throw new AgreementError("That code has run out. Send a new one.", 403, "code");
  const codeHash = codeMac(party, code);
  const matched = await prisma.agreementParty.updateMany({
    where: { id: party.id, codeHash },
    data: { codeHash: null, verifiedAt: new Date() }
  });
  if (!matched.count) throw new AgreementError("That isn't the code we sent. Check the latest email.", 403, "code");
  await prisma.agreementEvent.create({ data: { agreementId: party.agreementId, kind: "opened", role: party.role, ip } });
}

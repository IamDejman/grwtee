import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { open, seal, sha256 } from "./crypto";
import { templateProblem } from "./document";
import { AgreementError } from "./errors";
import type { Mark, TemplateView } from "./flow";
import { cannotDraw } from "./pdf-text";
import { checkMark } from "./signature-image";

/** The wording new agreements start from, and the rate card (Schedule 1) sent with them. */

const KEY = "agreement_template";
export const MAX_BODY = 100_000;
export const MAX_RATE_CARD = 4 * 1024 * 1024; // Vercel refuses bigger requests than 4.5 MB

/** `signature` is sealed, like every other signature. */
type Template = { body: string; rateCardId: string | null; signature?: string };
const SIGNATURE = "template:signature";

export async function getTemplate(db: Prisma.TransactionClient = prisma): Promise<Template> {
  const row = await db.siteSettings.findUnique({ where: { key: KEY } });
  return row ? (JSON.parse(row.value) as Template) : { body: "", rateCardId: null };
}

/** One change at a time, so saving the wording and replacing the rate card can't undo each other. */
const locked = (task: (tx: Prisma.TransactionClient, now: Template) => Promise<Template | null>) =>
  prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${KEY}))`;
      const now = await getTemplate(tx);
      const next = await task(tx, now);
      if (next) {
        const value = JSON.stringify(next);
        await tx.siteSettings.upsert({ where: { key: KEY }, create: { key: KEY, value }, update: { value } });
      }
      // Agreements already sent keep the rate card they were sent with.
      const { rateCardId } = next ?? now;
      await tx.agreementFile.deleteMany({
        where: { kind: "rate_card", usedBy: { none: {} }, ...(rateCardId && { id: { not: rateCardId } }) }
      });
    },
    { timeout: 20_000 }
  );

export const dropUnusedRateCards = () => locked(async () => null);

export async function templateView(): Promise<TemplateView> {
  const { body, rateCardId, signature } = await getTemplate();
  const rateCard = rateCardId
    ? await prisma.agreementFile.findUnique({ where: { id: rateCardId }, select: { name: true } })
    : null;
  return { body, rateCard: rateCard?.name ?? null, signature: signature ? open<Mark>(signature, SIGNATURE) : null };
}

export async function templateRateCard() {
  const { rateCardId } = await getTemplate();
  const card = rateCardId && (await prisma.agreementFile.findUnique({ where: { id: rateCardId }, select: { name: true, bytes: true } }));
  if (!card) throw new AgreementError("There's no rate card yet.", 404, "not_found");
  return card;
}

export async function saveTemplateBody(body: string) {
  const problem = templateProblem(body);
  if (problem) throw new AgreementError(problem, 400, "invalid");
  const char = cannotDraw(body);
  if (char) throw new AgreementError(`The signed PDF can't show ${char}. Replace it.`, 400, "invalid");
  await locked(async (_tx, now) => ({ ...now, body }));
}

/** Only saves drawing it again each time: signing still takes the owner's password. */
export async function saveSignature(mark: Mark | null) {
  const signature = mark ? seal(await checkMark(mark), SIGNATURE) : undefined;
  await locked(async (_tx, now) => ({ ...now, signature }));
}

export async function saveRateCard(name: string, bytes: Uint8Array<ArrayBuffer>) {
  if (bytes.length > MAX_RATE_CARD) throw new AgreementError("That PDF is over 4 MB. Save a smaller copy.", 400, "invalid");
  if (Buffer.from(bytes.subarray(0, 5)).toString("latin1") !== "%PDF-") {
    throw new AgreementError("That file isn't a PDF.", 400, "invalid");
  }
  await locked(async (tx, now) => {
    const { id } = await tx.agreementFile.create({
      data: { kind: "rate_card", name, sha256: sha256(bytes), bytes },
      select: { id: true }
    });
    return { ...now, rateCardId: id };
  });
}

export const removeRateCard = () => locked(async (_tx, now) => ({ ...now, rateCardId: null }));

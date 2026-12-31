import { siteUrl } from "@/lib/agreement/access";
import { mac, same } from "@/lib/agreement/crypto";
import { AgreementError } from "@/lib/agreement/errors";
import { prisma } from "@/lib/prisma";
import { gone } from "./errors";

/**
 * The client's private page of looks. Its link carries a number that only the newest link has, so
 * turning a link off kills it for good: the next one is different.
 */

type LinkState = { id: string; linkOn: boolean; linkNumber: number };

const signature = (id: string, number: number) => mac("link", `client:${id}:${number}`).slice(0, 22);

export const linkOf = ({ id, linkOn, linkNumber }: LinkState): string | null =>
  linkOn ? `${siteUrl()}/looks/${id}.${linkNumber}.${signature(id, linkNumber)}` : null;

export async function turnLinkOn(id: string): Promise<string | null> {
  await prisma.clientRecord.updateMany({ where: { id, linkOn: false }, data: { linkOn: true, linkNumber: { increment: 1 } } });
  const record = await prisma.clientRecord.findUnique({ where: { id }, select: { id: true, linkOn: true, linkNumber: true } });
  if (!record) throw gone();
  return linkOf(record);
}

export async function turnLinkOff(id: string): Promise<void> {
  await prisma.clientRecord.updateMany({ where: { id }, data: { linkOn: false } });
}

/** Whose looks a link opens. Every dead link gets the same answer, whatever killed it. */
export async function fromLink(token: string): Promise<{ id: string; name: string; sealed: string }> {
  const [, id, number, sent] = /^([a-z0-9]{10,40})\.([1-9]\d{0,8})\.([\w-]{22})$/.exec(token) ?? [];
  const record =
    id && same(sent, signature(id, Number(number)))
      ? await prisma.clientRecord.findFirst({ where: { id, linkOn: true, linkNumber: Number(number) }, select: { id: true, name: true, sealed: true } })
      : null;
  if (!record) throw new AgreementError("This link doesn't work any more. Ask GRWTEE for a new one.", 404, "not_found");
  return record;
}

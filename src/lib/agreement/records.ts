import type { Agreement, AgreementParty, AgreementSignature, AgreementVersion, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { linkFor } from "./access";
import { open, seal, sha256 } from "./crypto";
import { changesBetween, parseDocument, titleOf, type Role, type Values } from "./document";
import { AgreementError } from "./errors";
import type { AdminRow, AdminView, ClientView, Mark, PartyView, SignatureView, Status, WitnessView } from "./flow";
import { nextRoles, principalOf } from "./flow";
import { templateView } from "./template";
import { stylistInbox } from "@/lib/december/emails";
import { dayOf } from "@/lib/due/rules";

/** Reading agreements: opening what is sealed, and what each person may see of it. */

export type Doc = { body: string; values: Values };

/** Everything kept as evidence of one signature. */
export type SignatureRecord = {
  name: string;
  email: string;
  mark: Mark;
  statement: string;
  ticks: string[];
  address?: string;
  occupation?: string;
  verifiedAt: string | null;
  ip: string | null;
  userAgent: string | null;
  /** The admin who gave their password, for the stylist's signature. */
  adminId?: string;
  hash: string;
};

const versionContext = (agreementId: string, number: number) => `version:${agreementId}:${number}`;
const signatureContext = (agreementId: string, version: number, role: string) => `signature:${agreementId}:${version}:${role}`;

export const sealDoc = (agreementId: string, number: number, doc: Doc) => seal(doc, versionContext(agreementId, number));
export const openDoc = (v: Pick<AgreementVersion, "agreementId" | "number" | "sealed">) =>
  open<Doc>(v.sealed, versionContext(v.agreementId, v.number));

export const sealSignature = (agreementId: string, version: number, role: Role, record: SignatureRecord) =>
  seal(record, signatureContext(agreementId, version, role));
export const openSignature = (s: Pick<AgreementSignature, "agreementId" | "version" | "role" | "sealed">) =>
  open<SignatureRecord>(s.sealed, signatureContext(s.agreementId, s.version, s.role));

/** The fingerprint printed on the signed PDF: the same terms always give the same one. */
export function hashDoc(agreementId: string, number: number, doc: Doc, rateCardSha: string | null): string {
  const values = Object.entries(doc.values).sort(([a], [b]) => (a < b ? -1 : 1));
  return sha256(JSON.stringify([agreementId, number, doc.body, values, rateCardSha]));
}

/** Never selects file bytes. */
const FULL = {
  versions: true,
  parties: { where: { current: true } },
  signatures: true,
  rateCard: { select: { name: true, sha256: true } }
} satisfies Prisma.AgreementInclude;

export type FullAgreement = Prisma.AgreementGetPayload<{ include: typeof FULL }>;

export async function findAgreement(id: string): Promise<FullAgreement> {
  const agreement = await prisma.agreement.findUnique({ where: { id }, include: FULL });
  if (!agreement) throw new AgreementError("This agreement was deleted.", 404, "not_found");
  return agreement;
}

/** The rate card this agreement was sent with. */
export async function rateCardOf(agreementId: string) {
  const agreement = await prisma.agreement.findUnique({
    where: { id: agreementId },
    select: { rateCard: { select: { name: true, bytes: true } } }
  });
  if (!agreement?.rateCard) throw new AgreementError("There's no rate card on this agreement.", 404, "not_found");
  return agreement.rateCard;
}

export const rolesIn = (agreement: Pick<Agreement, "roles">) => agreement.roles as Role[];
export const partyIn = (agreement: { parties: AgreementParty[] }, role: Role) => agreement.parties.find((p) => p.role === role);

export function versionOf(agreement: FullAgreement, number = agreement.version): Doc & { hash: string } {
  const version = agreement.versions.find((v) => v.number === number);
  if (!version) throw new Error(`Agreement ${agreement.id} has no version ${number}`);
  return { ...openDoc(version), hash: version.hash };
}

/** Signatures on the version everyone is looking at; older ones no longer count. */
export const liveSignatures = (agreement: FullAgreement) =>
  agreement.signatures
    .filter((s) => s.version === agreement.version)
    .sort((a, b) => a.signedAt.getTime() - b.signedAt.getTime());

function toView(s: AgreementSignature): SignatureView {
  const { name, mark, address, occupation } = openSignature(s);
  return { role: s.role as Role, name, mark, signedAt: s.signedAt.toISOString(), address, occupation };
}

export async function viewFor(party: AgreementParty): Promise<PartyView> {
  const agreement = await findAgreement(party.agreementId);
  const doc = versionOf(agreement);
  const status = agreement.status as Status;
  const signatures = liveSignatures(agreement).map(toView);
  const role = party.role as Role;
  const me = { id: party.id, role, name: party.name };
  const base = { me, status, version: agreement.version };

  if (role !== "client") {
    const principal = principalOf(role);
    const view: WitnessView = {
      ...base,
      kind: "witness",
      title: titleOf(parseDocument(doc.body)),
      principal: partyIn(agreement, principal)?.name ?? "",
      principalSignature: signatures.find((s) => s.role === principal) ?? null,
      signature: signatures.find((s) => s.role === role) ?? null
    };
    return view;
  }

  const seen = Math.max(party.fromVersion, ...agreement.signatures.filter((s) => s.partyId === party.id).map((s) => s.version));
  const witness = partyIn(agreement, "client_witness");
  const view: ClientView = {
    ...base,
    kind: "client",
    body: doc.body,
    values: doc.values,
    changes: seen === agreement.version ? null : changesBetween(versionOf(agreement, seen), doc),
    // How a witness can be reached is for the certificate, not for the other side's screen.
    signatures: signatures.map(({ address: _address, ...s }) => s),
    roles: rolesIn(agreement),
    witness: witness ? { id: witness.id, name: witness.name, email: witness.email, link: linkFor(witness.id) } : null,
    rateCard: agreement.rateCard?.name ?? null,
    contact: await stylistInbox()
  };
  return view;
}

export async function adminView(id: string, adminId: string): Promise<AdminView> {
  const [agreement, events, admin] = await Promise.all([
    findAgreement(id),
    prisma.agreementEvent.findMany({ where: { agreementId: id }, orderBy: { createdAt: "desc" }, take: 100 }),
    prisma.admin.findUnique({ where: { id: adminId }, select: { mfaEnabled: true } })
  ]);
  const { body, values } = versionOf(agreement);
  return {
    id,
    status: agreement.status as Status,
    version: agreement.version,
    rev: agreement.rev,
    clientName: agreement.clientName,
    body,
    values,
    roles: rolesIn(agreement),
    parties: agreement.parties.map((p) => ({
      id: p.id,
      role: p.role as Role,
      name: p.name,
      email: p.email,
      link: p.role === "stylist" ? "" : linkFor(p.id),
      opened: p.verifiedAt !== null
    })),
    signatures: liveSignatures(agreement).map(toView),
    events: events.map((e) => ({
      id: e.id,
      kind: e.kind,
      role: e.role as Role | null,
      version: e.version,
      note: e.note,
      ip: e.ip,
      at: e.createdAt.toISOString()
    })),
    // A draft hasn't been given its rate card yet: this is the one it would go out with.
    rateCard: agreement.status === "draft" ? (await templateView()).rateCard : (agreement.rateCard?.name ?? null),
    bookingId: agreement.bookingId,
    endsOn: agreement.endsOn && dayOf(agreement.endsOn),
    mfa: admin?.mfaEnabled ?? false
  };
}

export async function listAgreements(): Promise<AdminRow[]> {
  const rows = await prisma.agreement.findMany({
    select: {
      id: true,
      clientName: true,
      status: true,
      roles: true,
      version: true,
      updatedAt: true,
      signatures: { select: { role: true, version: true } }
    },
    orderBy: { createdAt: "desc" },
    take: 500
  });
  return rows.map((row) => {
    const roles = rolesIn(row);
    const signed = row.signatures.filter((s) => s.version === row.version).map((s) => s.role as Role);
    return {
      id: row.id,
      clientName: row.clientName,
      status: row.status as Status,
      waitingFor: row.status === "sent" ? nextRoles(roles, signed) : [],
      signed: signed.length,
      signers: roles.length,
      updatedAt: row.updatedAt.toISOString()
    };
  });
}

import type { Prisma } from "@prisma/client";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import { stylistInbox } from "@/lib/december/emails";
import { prisma } from "@/lib/prisma";
import { parseEmail } from "@/lib/security/email-validation";
import { addMonths, dateOf, dayOf } from "@/lib/due/rules";
import { decryptPaymentAccount } from "@/lib/security/payment-account-crypto";
import { acksOf, canWait, clientFills, detailOf, fieldsOf, parseDocument, rolesOf, templateProblem, type Field, type Role, type Values } from "./document";
import { AgreementError } from "./errors";
import { isWitness, mayStart, nextRoles, principalOf, statementFor, type SignInput } from "./flow";
import {
  findAgreement,
  hashDoc,
  liveSignatures,
  openDoc,
  partyIn,
  rolesIn,
  sealDoc,
  sealSignature,
  versionOf,
  type Doc
} from "./records";
import { cannotDraw } from "./pdf-text";
import { checkMark } from "./signature-image";
import { dropUnusedRateCards, getTemplate } from "./template";

/**
 * Everything that changes an agreement. Each change first takes the agreement's row with a
 * conditional update, so signing, editing and cancelling at the same moment happen one at a time.
 * Inside a transaction use only `tx`: the production pool has a single connection.
 */

type Tx = Prisma.TransactionClient;
type Meta = { ip: string | null; userAgent: string | null };

const MAX_VALUE = 500;
const MAX_WITNESSES = 6; // the first and five replacements

const lagosDay = () => dayOf(new Date());
const closed = () => new AgreementError("This agreement can't be changed any more.", 409, "closed");

const log = (tx: Tx, agreementId: string, kind: string, extra: { role?: Role; version?: number; note?: string; ip?: string | null } = {}) =>
  tx.agreementEvent.create({ data: { agreementId, kind, ...extra } });

/** "a.b+shop@x.com" and "A.b@x.com" reach the same person, who can't sign for two people. */
export function inbox(email: string): string {
  const [name, domain] = email.toLowerCase().replace(/\+[^@]*@/, "@").split("@");
  // Gmail ignores the dots in a name.
  return /^(gmail|googlemail)\.com$/.test(domain) ? `${name.replaceAll(".", "")}@gmail.com` : `${name}@${domain}`;
}

/** Keeps the blanks the text has, trimmed; anything else sent is dropped, as is an answer that isn't one of the choices. */
function cleanValues(body: string, values: Values): Values {
  return Object.fromEntries(
    fieldsOf(body).map(({ key, choices }) => {
      const value = (values[key] ?? "").trim().slice(0, MAX_VALUE);
      return [key, choices.length && !choices.includes(value) ? "" : value];
    })
  );
}

function clientOf(values: Values): { name: string; email: string } {
  const email = parseEmail(values.client_email);
  if (!email.ok) throw new AgreementError("Check the client's email address.", 400, "invalid");
  return { name: values.client_name, email: email.email };
}

/** Stops anything unfinished from reaching a client. */
function assertReady({ body, values }: Doc) {
  const problem = templateProblem(body);
  if (problem) throw new AgreementError(problem, 400, "invalid");
  const empty = fieldsOf(body).filter(({ key }) => !values[key] && !canWait(key));
  if (empty.length) throw new AgreementError(`Still empty: ${empty.map((f) => f.label).join(", ")}.`, 400, "invalid");
  // What people read and what the signed PDF says must be the same, letter for letter.
  for (const line of [...body.split("\n"), ...Object.values(values)]) {
    const char = cannotDraw(line);
    if (char) throw new AgreementError(`The signed PDF can't show ${char}. Replace it in "${around(line, char)}".`, 400, "invalid");
  }
}

const listed = (fields: Field[]) => new Intl.ListFormat("en-GB").format(fields.map(detailOf));

/** What the client wrote about themselves, in place of what the owner had put. */
function withDetails({ body, values }: Doc, details: Values): { values: Values; filled: Field[] } {
  const own = fieldsOf(body).filter(({ key }) => clientFills(key));
  const given = cleanValues(body, { ...values, ...Object.fromEntries(own.flatMap(({ key }) => (key in details ? [[key, details[key]]] : []))) });
  const empty = own.filter(({ key }) => !given[key]);
  if (empty.length) throw new AgreementError(`Fill in your ${listed(empty)} first.`, 400, "invalid");
  const char = cannotDraw(own.map(({ key }) => given[key]).join(""));
  if (char) throw new AgreementError(`We can't print ${char} on the signed copy. Write it another way.`, 400, "invalid");
  return { values: given, filled: own.filter(({ key }) => given[key] !== values[key]) };
}

const around = (line: string, char: string) => {
  const at = line.indexOf(char);
  return line.slice(Math.max(0, at - 20), at + 20).trim();
};

async function prefill(body: string, bookingId?: string): Promise<Values> {
  const [booking, accounts] = await Promise.all([
    bookingId ? prisma.bookingRequest.findUnique({ where: { id: bookingId } }) : null,
    prisma.paymentAccount.findMany({ where: { active: true, type: "bank", currency: "NGN" }, orderBy: { order: "asc" }, take: 1 })
  ]);
  if (bookingId && !booking) throw new AgreementError("That booking was deleted.", 404, "not_found");
  const bank = accounts[0] && decryptPaymentAccount(accounts[0]);
  const country = booking?.country && /^[A-Z]{2}$/.test(booking.country)
    ? new Intl.DisplayNames(["en"], { type: "region" }).of(booking.country)
    : booking?.country;
  const known: Record<string, string | null | undefined> = {
    effective_date: lagosDay(),
    client_name: booking?.name,
    client_address: booking && [booking.addressLine, booking.city, booking.region, booking.postcode, country].filter(Boolean).join(", "),
    client_email: booking?.email,
    client_whatsapp: booking && (parsePhoneNumberFromString(booking.phone, "NG")?.formatInternational() ?? booking.phone),
    bank_name: bank?.bankName,
    account_name: bank?.accountName,
    account_number: bank?.accountNumber
  };
  // What the owner wrote on the agreement itself comes before what the site knows.
  return Object.fromEntries(fieldsOf(body).map(({ key, fallback }) => [key, fallback || known[key] || ""]));
}

export async function createAgreement({ bookingId, copyOf }: { bookingId?: string; copyOf?: string }): Promise<string> {
  let doc: Doc;
  if (copyOf) {
    const source = await findAgreement(copyOf);
    const { body, values } = versionOf(source);
    doc = { body, values };
    bookingId = source.bookingId ?? undefined;
  } else {
    const { body } = await getTemplate();
    if (!body) throw new AgreementError("Add your agreement wording first.", 409, "invalid");
    doc = { body, values: await prefill(body, bookingId) };
  }
  doc.values = cleanValues(doc.body, doc.values);
  return prisma.$transaction(async (tx) => {
    const { id } = await tx.agreement.create({
      data: { clientName: doc.values.client_name || "New client", bookingId, roles: rolesOf(parseDocument(doc.body)) }
    });
    await tx.agreementVersion.create({ data: { agreementId: id, number: 1, sealed: sealDoc(id, 1, doc), hash: "" } });
    await log(tx, id, "created");
    return id;
  });
}

/**
 * Saves a draft, or puts out a new version of a sent agreement. A new version clears every
 * signature, so the owner has to say how many they were told about (`clearSignatures`).
 */
export async function saveAgreement(
  id: string,
  input: { rev: number; body: string; values: Values; clearSignatures?: number }
): Promise<{ rev: number; resent: false | "changed" | "sent" }> {
  const doc: Doc = { body: input.body, values: cleanValues(input.body, input.values) };
  const roles = rolesOf(parseDocument(doc.body));

  return prisma.$transaction(async (tx) => {
    const taken = await tx.agreement.updateMany({
      where: { id, rev: input.rev, status: { in: ["draft", "sent"] } },
      data: { rev: { increment: 1 } }
    });
    const agreement = await tx.agreement.findUnique({
      where: { id },
      include: { parties: { where: { current: true } }, rateCard: { select: { sha256: true } } }
    });
    if (!agreement) throw new AgreementError("This agreement was deleted.", 404, "not_found");
    if (!taken.count) {
      if (agreement.status !== "draft" && agreement.status !== "sent") throw closed();
      throw new AgreementError("This was changed in another tab. Reload to see it.", 409, "changed");
    }
    const { rev, version } = agreement;
    const clientName = doc.values.client_name || "New client";

    if (agreement.status === "draft") {
      await tx.agreementVersion.update({
        where: { agreementId_number: { agreementId: id, number: 1 } },
        data: { sealed: sealDoc(id, 1, doc) }
      });
      await tx.agreement.update({ where: { id }, data: { clientName, roles } });
      return { rev, resent: false };
    }

    const current = await tx.agreementVersion.findUniqueOrThrow({
      where: { agreementId_number: { agreementId: id, number: version } }
    });
    if (JSON.stringify(openDoc(current)) === JSON.stringify(doc)) return { rev, resent: false };

    assertReady(doc);
    const client = clientOf(doc.values);
    // A new address is a new link: whatever went to the old one stops working, and the witness
    // named from there goes too.
    const moved = agreement.parties.some((p) => p.role === "client" && p.email !== client.email);
    const leaves = (role: Role) => !roles.includes(role) || (moved && (role === "client" || role === "client_witness"));
    const others = agreement.parties.filter((p) => p.role !== "client" && !leaves(p.role as Role));
    if (others.some((p) => inbox(p.email) === inbox(client.email))) {
      throw new AgreementError("Someone else on this agreement already uses that email.", 400, "invalid");
    }
    const signed = await tx.agreementSignature.findMany({ where: { agreementId: id, version }, include: { party: { select: { name: true } } } });
    if (signed.length > (input.clearSignatures ?? 0)) {
      const names = new Intl.ListFormat("en-GB").format(signed.map((s) => s.party.name));
      throw new AgreementError(`${names} already signed and will have to sign again.`, 409, "signed");
    }

    const number = version + 1;
    await tx.agreementVersion.create({
      data: {
        agreementId: id,
        number,
        sealed: sealDoc(id, number, doc),
        hash: hashDoc(id, number, doc, agreement.rateCard?.sha256 ?? null)
      }
    });
    await tx.agreement.update({ where: { id }, data: { version: number, clientName, roles } });
    for (const party of agreement.parties) {
      const role = party.role as Role;
      if (leaves(role)) {
        await tx.agreementParty.update({ where: { id: party.id }, data: { current: null, codeHash: null } });
        if (role === "client") await tx.agreementParty.create({ data: { agreementId: id, role, ...client, fromVersion: number } });
      } else if (role === "client") {
        await tx.agreementParty.update({ where: { id: party.id }, data: client });
      } else if (role === "stylist") {
        await tx.agreementParty.update({ where: { id: party.id }, data: { name: doc.values.stylist_name || party.name } });
      }
    }
    await log(tx, id, "changed", { version: number });
    return { rev, resent: moved ? "sent" : "changed" };
  });
}

export async function sendAgreement(id: string, rev: number): Promise<void> {
  const [{ rateCardId }, stylistEmail] = await Promise.all([getTemplate(), stylistInbox()]);
  await prisma.$transaction(async (tx) => {
    const taken = await tx.agreement.updateMany({
      where: { id, rev, status: "draft" },
      data: { status: "sent", sentAt: new Date(), rev: { increment: 1 }, rateCardId }
    });
    if (!taken.count) throw new AgreementError("This was changed in another tab. Reload to see it.", 409, "changed");
    const agreement = await tx.agreement.findUniqueOrThrow({
      where: { id },
      include: { versions: { where: { number: 1 } }, rateCard: { select: { sha256: true } } }
    });
    const doc = openDoc(agreement.versions[0]);
    assertReady(doc);
    const client = clientOf(doc.values);
    if (inbox(client.email) === inbox(stylistEmail)) {
      throw new AgreementError("The client's email is your own. Use theirs.", 400, "invalid");
    }
    await tx.agreementVersion.update({
      where: { id: agreement.versions[0].id },
      data: { hash: hashDoc(id, 1, doc, agreement.rateCard?.sha256 ?? null) }
    });
    await tx.agreementParty.createMany({
      data: [
        { agreementId: id, role: "client", ...client },
        { agreementId: id, role: "stylist", name: doc.values.stylist_name || "GRWTEE", email: stylistEmail }
      ]
    });
    await log(tx, id, "sent", { version: 1 });
  });
}

/** Names a witness, or replaces them. Returns whether it is already their turn. Only the client is `limited`. */
export async function setWitness(
  agreementId: string,
  role: "client_witness" | "stylist_witness",
  input: { name: string; email: string },
  limited: boolean
): Promise<{ ready: boolean }> {
  const parsed = parseEmail(input.email);
  if (!parsed.ok) throw new AgreementError(parsed.message, 400, "invalid");
  const { email } = parsed;
  const name = input.name.trim();

  return prisma.$transaction(async (tx) => {
    const taken = await tx.agreement.updateMany({ where: { id: agreementId, status: "sent" }, data: { updatedAt: new Date() } });
    if (!taken.count) throw closed();
    const agreement = await tx.agreement.findUniqueOrThrow({ where: { id: agreementId }, include: { parties: true } });
    if (!rolesIn(agreement).includes(role)) throw new AgreementError("This agreement doesn't need that witness.", 400, "invalid");
    const signatures = await tx.agreementSignature.findMany({
      where: { agreementId, version: agreement.version },
      select: { role: true }
    });
    const signed = signatures.map((s) => s.role as Role);
    if (signed.includes(role)) throw new AgreementError("The witness has already signed.", 409, "signed");

    const people = agreement.parties.filter((p) => p.current);
    if (people.some((p) => p.role !== role && inbox(p.email) === inbox(email))) {
      throw new AgreementError("A witness can't be someone who is already on the agreement.", 400, "invalid");
    }
    const existing = people.find((p) => p.role === role);
    const ready = signed.includes(principalOf(role));
    if (limited && (await tx.agreementEvent.count({ where: { agreementId, kind: "witness", role } })) >= MAX_WITNESSES) {
      throw new AgreementError("The witness has been changed too many times. Write to GRWTEE.", 429, "invalid");
    }
    // Naming the same person again emails them again.
    if (existing?.email === email) await tx.agreementParty.update({ where: { id: existing.id }, data: { name } });
    else {
      if (existing) await tx.agreementParty.update({ where: { id: existing.id }, data: { current: null, codeHash: null } });
      await tx.agreementParty.create({ data: { agreementId, role, name, email } });
    }
    await log(tx, agreementId, "witness", { role, note: name });
    return { ready };
  });
}

/**
 * Signs for one person. `adminId` is set when the stylist has just given their password; everyone
 * else gets here through their own link and code. Pressing Sign twice changes nothing.
 */
export async function signAgreement(
  who: { partyId: string } | { agreementId: string; adminId: string },
  input: SignInput,
  meta: Meta
): Promise<{ agreementId: string; role: Role; repeated: boolean; completed: boolean }> {
  const mark = await checkMark(input.mark);
  return prisma.$transaction(async (tx) => {
    const find = () =>
      tx.agreementParty.findFirst({
        where: "partyId" in who ? { id: who.partyId, current: true } : { agreementId: who.agreementId, role: "stylist", current: true }
      });
    const before = await find();
    if (!before) throw new AgreementError("You're not on this agreement any more.", 403, "locked_out");
    const { agreementId } = before;
    const role = before.role as Role;

    const taken = await tx.agreement.updateMany({
      where: { id: agreementId, status: "sent", version: input.version },
      data: { updatedAt: new Date() }
    });
    // Read again now the row is ours: they may have been replaced while we waited for it.
    const party = await find();
    const agreement = await tx.agreement.findUniqueOrThrow({
      where: { id: agreementId },
      include: { parties: { where: { current: true } }, rateCard: { select: { sha256: true } } }
    });
    const signatures = await tx.agreementSignature.findMany({ where: { agreementId, version: input.version }, select: { role: true, partyId: true } });
    const signed = signatures.map((s) => s.role as Role);
    if (party && agreement.version === input.version && signatures.some((s) => s.partyId === party.id)) {
      return { agreementId, role, repeated: true, completed: false };
    }
    if (!taken.count) {
      if (agreement.status !== "sent") throw closed();
      throw new AgreementError("The agreement changed while you were reading. Check what's new, then sign.", 409, "changed");
    }
    const roles = rolesIn(agreement);
    if (!party || !roles.includes(role)) throw new AgreementError("You're not on this agreement any more.", 403, "locked_out");
    if (!mayStart(role, signed)) throw new AgreementError("It isn't your turn to sign yet.", 409, "not_yet");

    const version = await tx.agreementVersion.findUniqueOrThrow({
      where: { agreementId_number: { agreementId, number: input.version } }
    });
    const doc = openDoc(version);
    const acks = role === "client" ? acksOf(parseDocument(doc.body)) : [];
    const missed = acks.filter((n) => !input.ticks.includes(n));
    if (missed.length) throw new AgreementError(`Tick clause ${missed.join(" and ")} first.`, 400, "invalid");

    const witness = isWitness(role);
    const { address, occupation } = input;
    if (witness && !(address && occupation)) throw new AgreementError("Add your address and occupation.", 400, "invalid");
    const typed = input.mark.kind === "typed" && cannotDraw(input.mark.text, ["script"]);
    if (typed) throw new AgreementError(`We can't print ${typed} in a typed signature. Draw it instead.`, 400, "invalid");
    const char = witness && cannotDraw(`${input.name ?? ""}${address}${occupation}`);
    if (char) throw new AgreementError(`We can't print ${char} on the signed copy. Write it another way.`, 400, "invalid");
    let { hash } = version;
    let name = (witness && input.name) || party.name;
    if (role === "client") {
      const { values, filled } = withDetails(doc, input.details ?? {});
      if (filled.length) {
        // The client signs first, so nobody has put their name to this version without these in it.
        const now = { body: doc.body, values };
        name = values.client_name || name;
        hash = hashDoc(agreementId, input.version, now, agreement.rateCard?.sha256 ?? null);
        await tx.agreementVersion.update({ where: { id: version.id }, data: { sealed: sealDoc(agreementId, input.version, now), hash } });
        await tx.agreement.update({ where: { id: agreementId }, data: { clientName: name } });
        await log(tx, agreementId, "filled", { role, version: input.version, note: listed(filled) });
      }
    }
    if (name !== party.name) await tx.agreementParty.update({ where: { id: party.id }, data: { name } });
    const principal = partyIn(agreement, principalOf(role))?.name ?? "";

    await tx.agreementSignature.create({
      data: {
        agreementId,
        partyId: party.id,
        role,
        version: input.version,
        sealed: sealSignature(agreementId, input.version, role, {
          name,
          email: party.email,
          mark,
          statement: statementFor(role, principal),
          ticks: acks,
          ...(witness && { address, occupation }),
          verifiedAt: party.verifiedAt?.toISOString() ?? null,
          ip: meta.ip,
          userAgent: meta.userAgent,
          ...("adminId" in who && { adminId: who.adminId }),
          hash
        })
      }
    });
    await log(tx, agreementId, "signed", { role, version: input.version, ip: meta.ip });
    const completed = roles.every((r) => r === role || signed.includes(r));
    if (completed) {
      await tx.agreement.update({ where: { id: agreementId }, data: { status: "completed", completedAt: new Date() } });
      await log(tx, agreementId, "completed", { version: input.version });
    }
    return { agreementId, role, repeated: false, completed };
  });
}

export async function cancelAgreement(id: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const taken = await tx.agreement.updateMany({
      where: { id, status: "sent" },
      data: { status: "cancelled", cancelledAt: new Date(), rev: { increment: 1 } }
    });
    if (!taken.count) throw closed();
    await log(tx, id, "cancelled");
  });
}

/** The day a signed agreement ends, or null to clear it. The client's details are kept for a set time after it. */
export async function setEndDate(id: string, endsOn: string | null): Promise<void> {
  const agreement = await prisma.agreement.findUnique({ where: { id }, select: { completedAt: true } });
  if (!agreement?.completedAt) throw closed();
  if (endsOn && (endsOn < dayOf(agreement.completedAt) || endsOn > addMonths(lagosDay(), 60))) {
    throw new AgreementError("Pick a day from when it was signed to 5 years from now.", 400, "invalid");
  }
  await prisma.$transaction(async (tx) => {
    const taken = await tx.agreement.updateMany({ where: { id, status: "completed" }, data: { endsOn: endsOn && dateOf(endsOn) } });
    if (!taken.count) throw closed();
    await log(tx, id, "ends", endsOn ? { note: endsOn } : {});
  });
}

/** `confirmed` means the owner has just given their password, which a signed agreement needs. */
export async function deleteAgreement(id: string, confirmed: boolean): Promise<void> {
  const deleted = await prisma.agreement.deleteMany({
    where: { id, status: { in: confirmed ? ["draft", "cancelled", "completed"] : ["draft", "cancelled"] } }
  });
  if (deleted.count) return dropUnusedRateCards();
  const { status } = await findAgreement(id);
  if (status === "sent") throw new AgreementError("Cancel it before you delete it.", 409, "closed");
  throw new AgreementError("Deleting a signed agreement needs your password.", 403, "locked_out");
}

/** Everyone who has been sent a link so far, and whether it's their turn. */
export async function invitedParties(id: string) {
  const agreement = await findAgreement(id);
  if (agreement.status !== "sent") return [];
  const signed = liveSignatures(agreement).map((s) => s.role as Role);
  // Someone whose turn had come before a new version cleared the signatures still has our email.
  const ever = agreement.signatures.map((s) => s.role as Role);
  return agreement.parties
    .filter((p) => p.role !== "stylist" && mayStart(p.role as Role, ever))
    .map((party) => ({ party, waiting: nextRoles(rolesIn(agreement), signed).includes(party.role as Role) }));
}

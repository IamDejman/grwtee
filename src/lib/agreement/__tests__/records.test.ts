/** @jest-environment node */
import type { AgreementParty } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { hashDoc, sealDoc, sealSignature, viewFor, type SignatureRecord } from "../records";
import type { Role } from "../document";

jest.mock("@/lib/prisma", () => ({ prisma: { agreement: { findUnique: jest.fn() } } }));
jest.mock("@/lib/december/emails", () => ({ stylistInbox: async () => "stylist@example.com" }));

const SECRET = "SECRET-TERM";
const body = [
  "# SAMPLE AGREEMENT",
  `1.1\tThe fee is ${SECRET} and {{fee}}.`,
  "{{client_name}} {{client_email}}",
  "[sign:stylist]",
  "[sign:client]",
  "[sign:client_witness]"
].join("\n");
const values = { fee: `${SECRET}-VALUE`, client_name: "Ada", client_email: `${SECRET}@example.com` };

const party = (id: string, role: Role, name: string) =>
  ({ id, role, name, email: `${name.toLowerCase()}@example.com`, agreementId: "a1", current: true, fromVersion: 1 }) as AgreementParty;
const client = party("p1", "client", "Ada");
const witness = party("p2", "client_witness", "Bola");

const record = (name: string): SignatureRecord => ({
  name,
  email: `${name}@example.com`,
  mark: { kind: "typed", text: name },
  statement: "",
  ticks: [],
  address: "1 Hidden Street",
  occupation: "Tailor",
  verifiedAt: null,
  ip: "203.0.113.9",
  userAgent: null,
  hash: ""
});
const signature = (p: AgreementParty, version: number) => ({
  id: `s-${p.id}`,
  agreementId: "a1",
  partyId: p.id,
  role: p.role,
  version,
  signedAt: new Date(0),
  sealed: sealSignature("a1", version, p.role as Role, record(p.name))
});

function stored(over: Record<string, unknown> = {}) {
  (prisma.agreement.findUnique as jest.Mock).mockResolvedValue({
    id: "a1",
    status: "sent",
    version: 1,
    roles: ["stylist", "client", "client_witness"],
    parties: [client, witness],
    versions: [{ agreementId: "a1", number: 1, hash: "h", sealed: sealDoc("a1", 1, { body, values }) }],
    signatures: [signature(client, 1)],
    rateCard: { name: `${SECRET}.pdf`, sha256: "s" },
    ...over
  });
}

beforeAll(() => void (process.env.DATA_ENCRYPTION_KEY = "test key"));

describe("viewFor", () => {
  it("never sends a witness the terms, the values, the rate card or anyone's email", async () => {
    stored();
    const view = await viewFor(witness);
    expect(view).toMatchObject({ kind: "witness", title: "SAMPLE AGREEMENT", principal: "Ada", principalSignature: { name: "Ada" } });
    const sent = JSON.stringify(view);
    for (const secret of [SECRET, "@example.com", "203.0.113.9"]) expect(sent).not.toContain(secret);
  });

  it("shows the client the agreement, but not where a witness lives", async () => {
    stored({ signatures: [signature(client, 1), signature(witness, 1)] });
    const view = await viewFor(client);
    expect(view).toMatchObject({ kind: "client", body, values, changes: null });
    expect(JSON.stringify(view)).not.toContain("Hidden Street");
  });

  it("drops signatures made on an earlier version, and marks what changed since", async () => {
    stored({
      version: 2,
      versions: [
        { agreementId: "a1", number: 1, hash: "h", sealed: sealDoc("a1", 1, { body, values }) },
        { agreementId: "a1", number: 2, hash: "h", sealed: sealDoc("a1", 2, { body, values: { ...values, fee: "5" } }) }
      ]
    });
    expect(await viewFor(client)).toMatchObject({ signatures: [], changes: { added: [1], removed: [{ at: 1 }] } });
    expect(await viewFor(witness)).toMatchObject({ principalSignature: null });
  });

  it("doesn't mark changes for someone who was first sent the current version", async () => {
    const moved = { ...client, id: "p3", fromVersion: 2 };
    stored({
      version: 2,
      parties: [moved, witness],
      versions: [1, 2].map((number) => ({
        agreementId: "a1",
        number,
        hash: "h",
        sealed: sealDoc("a1", number, { body, values: { ...values, fee: String(number) } })
      }))
    });
    expect(await viewFor(moved)).toMatchObject({ changes: null });
  });
});

describe("hashDoc", () => {
  it("doesn't depend on the order of the values, and changes with any of them", () => {
    const hash = hashDoc("a", 1, { body: "b", values: { x: "1", y: "2" } }, null);
    expect(hashDoc("a", 1, { body: "b", values: { y: "2", x: "1" } }, null)).toBe(hash);
    expect(hashDoc("a", 1, { body: "b", values: { x: "1", y: "3" } }, null)).not.toBe(hash);
    expect(hashDoc("a", 1, { body: "b", values: { x: "1", y: "2" } }, "card")).not.toBe(hash);
  });
});

/** @jest-environment node */
import { prisma } from "@/lib/prisma";
import { findAgreement, hashDoc, openDoc, openSignature, sealDoc } from "../records";
import { inbox, invitedParties, saveAgreement, signAgreement } from "../service";

jest.mock("@/lib/prisma", () => ({ prisma: { $transaction: jest.fn() } }));
jest.mock("../records", () => ({ ...jest.requireActual("../records"), findAgreement: jest.fn() }));

describe("inbox", () => {
  it.each([
    ["A.da+shop@Gmail.com", "ada@googlemail.com"],
    ["ada+one@example.com", "ADA@example.com"]
  ])("knows %s and %s are the same person", (one, other) => expect(inbox(one)).toBe(inbox(other)));

  it("keeps dots apart where they matter", () => expect(inbox("a.da@example.com")).not.toBe(inbox("ada@example.com")));
});

describe("invitedParties", () => {
  const roles = ["client", "client_witness", "stylist", "stylist_witness"];
  const agreement = (version: number, signatures: { role: string; version: number }[], status = "sent") =>
    (findAgreement as jest.Mock).mockResolvedValue({ status, version, roles, signatures, parties: roles.map((role) => ({ role })) });
  const invited = async () => (await invitedParties("a1")).map(({ party, waiting }) => [party.role, waiting]);

  it("starts with the client alone", async () => {
    agreement(1, []);
    expect(await invited()).toEqual([["client", true]]);
  });

  it("adds the witness once the client has signed", async () => {
    agreement(1, [{ role: "client", version: 1 }]);
    expect(await invited()).toEqual([["client", false], ["client_witness", true]]);
  });

  it("still lists a witness who was told to sign before the text changed", async () => {
    agreement(2, [{ role: "client", version: 1 }]);
    expect(await invited()).toEqual([["client", true], ["client_witness", false]]);
  });

  it("invites nobody to an agreement that isn't out", async () => {
    agreement(1, [], "completed");
    expect(await invited()).toEqual([]);
  });
});

describe("the client's own details", () => {
  const body = "# Test\n\n1.1\tFor {{client_name}} of {{client_address}}, {{client_email}}, for {{fee}}.\n\n[sign:client]\n\n[sign:stylist]";
  const values = { client_name: "Ada Test", client_address: "", client_email: "ada@example.com", fee: "100" };
  const party = { id: "p1", agreementId: "a1", role: "client", name: "Ada Test", email: "ada@example.com", verifiedAt: null };
  const tx = {
    agreementParty: { findFirst: async () => party, update: jest.fn() },
    agreement: {
      updateMany: async () => ({ count: 1 }),
      findUniqueOrThrow: async () => ({ id: "a1", status: "sent", version: 1, roles: ["client", "stylist"], parties: [party], rateCard: { sha256: "card" } }),
      update: jest.fn()
    },
    agreementVersion: { findUniqueOrThrow: async () => ({ id: "v1", agreementId: "a1", number: 1, hash: "sent", sealed: sealDoc("a1", 1, { body, values }) }), update: jest.fn() },
    agreementSignature: { findMany: async () => [], create: jest.fn() },
    agreementEvent: { create: jest.fn() }
  };
  const sign = (details?: Record<string, string>) =>
    signAgreement({ partyId: "p1" }, { version: 1, mark: { kind: "typed", text: "Ada" }, ticks: [], details }, { ip: null, userAgent: null });

  beforeEach(() => {
    process.env.DATA_ENCRYPTION_KEY = "test-key";
    jest.clearAllMocks();
    (prisma.$transaction as jest.Mock).mockImplementation((work: (t: typeof tx) => unknown) => work(tx));
  });

  it("go into the version they sign, and into what the signature is for", async () => {
    await sign({ client_name: "Ada B Test", client_address: " 1 Test Road ", client_email: "other@example.com", fee: "1" });
    const { data } = tx.agreementVersion.update.mock.calls[0][0];
    const now = { body, values: { ...values, client_name: "Ada B Test", client_address: "1 Test Road" } };
    // Neither the email nor the fee is theirs to change.
    expect(openDoc({ agreementId: "a1", number: 1, sealed: data.sealed })).toEqual(now);
    expect(data.hash).toBe(hashDoc("a1", 1, now, "card"));
    const signed = tx.agreementSignature.create.mock.calls[0][0].data;
    expect(openSignature(signed)).toMatchObject({ name: "Ada B Test", email: "ada@example.com", hash: data.hash });
    expect(tx.agreementParty.update).toHaveBeenCalledWith({ where: { id: "p1" }, data: { name: "Ada B Test" } });
    // The history says what they filled in, never what they wrote.
    expect(tx.agreementEvent.create.mock.calls[0][0].data).toMatchObject({ kind: "filled", note: "full name and address" });
  });

  it.each<Record<string, string> | undefined>([undefined, {}, { client_address: "  " }, { client_address: "1 Road", client_name: "" }])("can't be left out: %j", async (details) => {
    await expect(sign(details)).rejects.toThrow(/^Fill in your (address|full name) first\.$/);
    expect(tx.agreementVersion.update).not.toHaveBeenCalled();
    expect(tx.agreementSignature.create).not.toHaveBeenCalled();
  });

  it("must be something the signed copy can print", async () => {
    await expect(sign({ client_address: "1 Road \u{1F600}" })).rejects.toThrow(/can't print/);
    expect(tx.agreementSignature.create).not.toHaveBeenCalled();
  });
});

describe("a blank with choices", () => {
  const body = "# Test\n\n1.1\tFor {{client_name}}, {{client_email}}, {{first_package:10 Looks|20 Looks}}.\n\n[sign:client]\n\n[sign:stylist]";
  const update = jest.fn();
  const tx = {
    agreement: { updateMany: async () => ({ count: 1 }), findUnique: async () => ({ status: "draft", rev: 2, version: 1, parties: [] }), update: jest.fn() },
    agreementVersion: { update }
  };

  it.each([["20 Looks", "20 Looks"], ["30 Looks", ""]])("saves %s as '%s'", async (picked, kept) => {
    process.env.DATA_ENCRYPTION_KEY = "test-key";
    update.mockClear();
    (prisma.$transaction as jest.Mock).mockImplementation((work: (t: typeof tx) => unknown) => work(tx));
    await saveAgreement("a1", { rev: 1, body, values: { client_name: "Ada", client_email: "ada@example.com", first_package: picked } });
    const { sealed } = update.mock.calls[0][0].data;
    expect(openDoc({ agreementId: "a1", number: 1, sealed }).values.first_package).toBe(kept);
  });
});

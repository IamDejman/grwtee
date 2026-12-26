/** @jest-environment node */
import type { AgreementParty } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { checkCode, hasSession, linkFor, partyFromToken, sendCode, sessionCookie, SESSION_SECONDS } from "../access";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    agreementParty: { findFirst: jest.fn(), findUnique: jest.fn(), updateMany: jest.fn() },
    agreementEvent: { create: jest.fn() }
  }
}));

const table = prisma.agreementParty as unknown as Record<"findFirst" | "findUnique" | "updateMany", jest.Mock>;
const party = { id: "party0000001", email: "ada@example.com", role: "client", agreementId: "a1" } as AgreementParty;
const found = { ...party, agreement: { status: "sent" } };
const tokenOf = (id: string) => linkFor(id).split("/agreement/")[1];

beforeEach(() => {
  process.env.DATA_ENCRYPTION_KEY = "test key";
  jest.resetAllMocks();
});

describe("links", () => {
  it("finds the person the link belongs to", async () => {
    table.findFirst.mockResolvedValue(found);
    await expect(partyFromToken(tokenOf(party.id))).resolves.toBe(found);
    expect(table.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: party.id, current: true } }));
  });

  it.each(["", "party0000001", "party0000001.", "party0000001.AAAAAAAAAAAAAAAAAAAAAA"])(
    "refuses %j without asking the database",
    async (token) => {
      await expect(partyFromToken(token)).rejects.toMatchObject({ status: 404 });
      expect(table.findFirst).not.toHaveBeenCalled();
    }
  );

  it("doesn't open another person's page with this one's signature", async () => {
    const signature = tokenOf(party.id).split(".")[1];
    await expect(partyFromToken(`party0000002.${signature}`)).rejects.toMatchObject({ status: 404 });
  });

  it("says a cancelled agreement was cancelled, and opens nothing", async () => {
    table.findFirst.mockResolvedValue({ ...party, agreement: { status: "cancelled" } });
    await expect(partyFromToken(tokenOf(party.id))).rejects.toMatchObject({ status: 404, message: "This agreement was cancelled." });
  });

  it("never opens the stylist's side", async () => {
    table.findFirst.mockResolvedValue({ ...found, role: "stylist" });
    await expect(partyFromToken(tokenOf(party.id))).rejects.toMatchObject({ status: 404 });
  });
});

describe("sessions", () => {
  const cookie = () => sessionCookie(party, 0);

  it("lasts until it expires", () => {
    expect(hasSession(party, cookie(), 1000)).toBe(true);
    expect(hasSession(party, cookie(), SESSION_SECONDS * 1000)).toBe(false);
  });

  it("belongs to one person at one address", () => {
    expect(hasSession({ ...party, id: "party0000002" }, cookie(), 1000)).toBe(false);
    expect(hasSession({ ...party, email: "new@example.com" }, cookie(), 1000)).toBe(false);
  });

  it("can't be extended by hand", () => {
    const [, signature] = cookie().split(".");
    expect(hasSession(party, `${Date.now() * 2}.${signature}`)).toBe(false);
    expect(hasSession(party, undefined)).toBe(false);
    expect(hasSession(party, "NaN.")).toBe(false);
  });
});

describe("codes", () => {
  it("stores only a fingerprint of the code it sends", async () => {
    table.updateMany.mockResolvedValue({ count: 1 });
    let sent = "";
    await sendCode(party, async (code) => ((sent = code), true));
    expect(sent).toMatch(/^\d{6}$/);
    const { codeHash } = table.updateMany.mock.calls[0][0].data;
    expect(codeHash).toBeTruthy();
    expect(codeHash).not.toContain(sent);
  });

  it("makes people wait between codes", async () => {
    table.updateMany.mockResolvedValue({ count: 0 });
    table.findUnique.mockResolvedValue({ codeSentAt: new Date() });
    const deliver = jest.fn();
    await expect(sendCode(party, deliver)).rejects.toMatchObject({ status: 429 });
    expect(deliver).not.toHaveBeenCalled();
  });

  it("lets them try again at once when the email fails", async () => {
    table.updateMany.mockResolvedValue({ count: 1 });
    await expect(sendCode(party, async () => false)).rejects.toMatchObject({ code: "email" });
    expect(table.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({ data: { codeHash: null, codeSentAt: null, codeSends: { decrement: 1 } } }));
  });

  it("counts a try before comparing, and stops when they run out", async () => {
    table.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(checkCode(party, "123456", null)).rejects.toMatchObject({ code: "code" });
    expect(table.updateMany).toHaveBeenCalledTimes(1);
    expect(table.updateMany.mock.calls[0][0]).toMatchObject({
      where: { codeAttempts: { lt: 5 } },
      data: { codeAttempts: { increment: 1 } }
    });
  });

  it("refuses the wrong code", async () => {
    table.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    await expect(checkCode(party, "123456", null)).rejects.toMatchObject({ code: "code" });
  });

  it("notes when and from where someone got in", async () => {
    table.updateMany.mockResolvedValue({ count: 1 });
    await checkCode(party, "123456", "203.0.113.9");
    expect(prisma.agreementEvent.create).toHaveBeenCalledWith({
      data: { agreementId: "a1", kind: "opened", role: "client", ip: "203.0.113.9" }
    });
  });

  it("won't take a code that went to an address since corrected", async () => {
    table.updateMany.mockResolvedValue({ count: 1 });
    let code = "";
    await sendCode(party, async (sent) => ((code = sent), true));
    const { codeHash } = table.updateMany.mock.calls[0][0].data;
    await checkCode(party, code, null);
    expect(table.updateMany.mock.lastCall[0].where.codeHash).toBe(codeHash);
    await checkCode({ ...party, email: "new@example.com" }, code, null);
    expect(table.updateMany.mock.lastCall[0].where.codeHash).not.toBe(codeHash);
  });
});

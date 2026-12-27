/** @jest-environment node */
import { findAgreement } from "../records";
import { inbox, invitedParties } from "../service";

jest.mock("@/lib/prisma", () => ({ prisma: {} }));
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

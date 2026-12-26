/** @jest-environment node */
import type { NextRequest } from "next/server";
import { GET as adminFile } from "@/app/api/admin/agreements/[id]/[file]/route";
import { GET as clientFile } from "@/app/api/agreements/[token]/[file]/route";
import { requireAdminFromRequest } from "@/lib/security/session-auth";
import { hasSession, partyFromToken } from "../access";
import { AgreementError } from "../errors";
import { ensureFinalPdf } from "../pdf";
import { findAgreement } from "../records";

jest.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
jest.mock("@/lib/security/session-auth", () => ({ requireAdminFromRequest: jest.fn() }));
jest.mock("../access", () => ({ cookieName: () => "c", hasSession: jest.fn(), partyFromToken: jest.fn() }));
jest.mock("../pdf", () => ({ ensureFinalPdf: jest.fn() }));
jest.mock("../records", () => ({ findAgreement: jest.fn(), rateCardOf: jest.fn() }));
jest.mock("../template", () => ({ templateRateCard: jest.fn() }));

const party = (role: string) => (partyFromToken as jest.Mock).mockResolvedValue({ id: "p1", role, agreementId: "a1" });
const asClient = (file = "signed.pdf") =>
  clientFile(new Request("https://example.com"), { params: Promise.resolve({ token: "t", file }) });
const asOwner = () =>
  adminFile(new Request("https://example.com") as NextRequest, { params: Promise.resolve({ id: "a1", file: "signed.pdf" }) });

beforeEach(() => {
  jest.resetAllMocks();
  party("client");
  (hasSession as jest.Mock).mockReturnValue(true);
  (requireAdminFromRequest as jest.Mock).mockResolvedValue({ id: "admin" });
  (findAgreement as jest.Mock).mockResolvedValue({ status: "completed" });
  (ensureFinalPdf as jest.Mock).mockResolvedValue({ bytes: new Uint8Array([1]) });
});

it("gives a signed-in client the finished copy", async () => {
  const res = await asClient();
  expect(res.status).toBe(200);
  expect(res.headers.get("Content-Type")).toBe("application/pdf");
});

it.each([
  ["is signed out", () => (hasSession as jest.Mock).mockReturnValue(false)],
  ["is a witness", () => party("client_witness")],
  ["has a dead link", () => (partyFromToken as jest.Mock).mockRejectedValue(new AgreementError("Gone.", 404, "not_found"))],
  ["is early", () => (findAgreement as jest.Mock).mockResolvedValue({ status: "sent" })]
])("takes someone who %s back to their page, with no file", async (_who, arrange) => {
  arrange();
  const res = await asClient();
  expect([res.status, res.headers.get("Location")]).toEqual([303, "/agreement/t"]);
  expect(ensureFinalPdf).not.toHaveBeenCalled();
});

it("takes a signed-out owner to the login, with no file", async () => {
  (requireAdminFromRequest as jest.Mock).mockResolvedValue(null);
  const res = await asOwner();
  expect([res.status, res.headers.get("Location")]).toEqual([303, "/admin/login?reason=session_expired"]);
  expect(findAgreement).not.toHaveBeenCalled();
});

it("says in words, not JSON, that a file couldn't be made", async () => {
  jest.spyOn(console, "error").mockImplementation(() => undefined);
  (ensureFinalPdf as jest.Mock).mockRejectedValue(new Error("boom"));
  for (const res of [await asClient(), await asOwner()]) {
    expect(res.status).toBe(500);
    expect(await res.text()).toBe("Something went wrong. Try again.");
  }
});

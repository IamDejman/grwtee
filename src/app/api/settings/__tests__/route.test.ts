/**
 * @jest-environment node
 */
import { GET, PUT } from "../route";
import { prisma } from "@/lib/prisma";

jest.mock("@/lib/prisma", () => ({ prisma: { siteSettings: { findMany: jest.fn(), upsert: jest.fn() } } }));
jest.mock("@/lib/auth", () => ({ getAuthOptions: jest.fn() }));
jest.mock("@/lib/config", () => ({ getConfig: jest.fn(async (_key: string, fallback: string) => fallback) }));
jest.mock("next/cache", () => ({ revalidateTag: jest.fn() }));
jest.mock("@/lib/security/session-auth", () => ({
  requireAdminSession: jest.fn(async () => ({ user: { email: "book@grwtee.test", id: "admin-1" } }))
}));
jest.mock("@/lib/security/audit-log", () => ({
  writeAuditLog: jest.fn(),
  requestMeta: () => ({ ip: null, userAgent: null })
}));

const settings = prisma.siteSettings as unknown as Record<string, jest.Mock>;
const put = (body: unknown) =>
  PUT(new Request("https://grwtee.com/api/settings", { method: "PUT", body: JSON.stringify(body) }));
const addVat = async (rows: { key: string; value: string }[]) => {
  settings.findMany.mockResolvedValue(rows);
  return (await (await GET()).json()).data.invoiceAddVat;
};

it("remembers whether new invoices add VAT, and starts with it off", async () => {
  expect(await addVat([])).toBe(false);

  for (const on of [true, false]) {
    expect((await put({ invoiceAddVat: on })).status).toBe(200);
    const saved = settings.upsert.mock.lastCall![0].create;
    expect(saved).toEqual({ key: "invoiceAddVat", value: String(on) });
    expect(await addVat([saved])).toBe(on);
  }

  expect((await put({ invoiceAddVat: "yes" })).status).toBe(400);
});

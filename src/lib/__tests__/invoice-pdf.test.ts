/** @jest-environment node */
import { GET } from "@/app/api/invoices/[id]/pdf/route";

jest.mock("@/lib/security/session-auth", () => ({ requireAdminSession: async () => ({ user: {} }) }));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    invoice: {
      findUnique: async () => ({
        invoiceNumber: "INV-0001",
        currency: "GBP",
        clientName: "Ada",
        items: [{ description: "Virtual styling", quantity: 1, unitPrice: 200, vat: false }],
        createdAt: new Date("2026-12-31"),
        dueDate: new Date("2027-01-14")
      })
    },
    paymentAccount: { findMany: async () => [] },
    siteSettings: { findUnique: async () => null }
  }
}));

it("makes an invoice small enough to send", async () => {
  const res = await GET(new Request("http://localhost/"), { params: Promise.resolve({ id: "invoice001" }) });
  const pdf = Buffer.from(await res.arrayBuffer());
  expect(res.status).toBe(200);
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  expect(pdf.length).toBeLessThan(100_000);
});

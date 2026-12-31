import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { decryptPaymentAccounts } from "@/lib/security/payment-account-crypto";

export const listInvoices = (where: Prisma.InvoiceWhereInput = {}, take = 200) =>
  prisma.invoice.findMany({ where, orderBy: { createdAt: "desc" }, take });

export const listPaymentAccounts = async () =>
  decryptPaymentAccounts(await prisma.paymentAccount.findMany({ orderBy: [{ order: "asc" }, { createdAt: "asc" }] }));

/** The list, and what the new invoice form starts from. */
export async function invoicesScreen() {
  const [invoices, accounts, vat] = await Promise.all([
    listInvoices(),
    listPaymentAccounts(),
    prisma.siteSettings.findUnique({ where: { key: "invoiceAddVat" } })
  ]);
  return {
    invoices,
    // Only what the form shows.
    accounts: accounts.map(({ id, label, type, currency, bankName, accountNumber, email, notes, active }) => ({
      id,
      label,
      type,
      currency,
      bankName,
      accountNumber,
      email,
      notes,
      active
    })),
    addVat: vat?.value === "true"
  };
}

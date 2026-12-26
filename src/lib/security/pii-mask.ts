import type { BookingRequest, Invoice } from "@prisma/client";

export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) return "****";
  return `${local.slice(0, 1)}***@${domain}`;
}

export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length <= 4) return "****";
  return `***${digits.slice(-4)}`;
}

/** The hash behind the client's manage link never leaves the server, so every booking response goes through this. */
export function withoutTokenHash(booking: BookingRequest): Omit<BookingRequest, "manageTokenHash"> {
  const { manageTokenHash: _hash, ...rest } = booking;
  return rest;
}

/** Only what is listed here is sent: date of birth, address and the rest of the brief need ?full=1. */
export function maskBookingListItem(booking: BookingRequest) {
  return {
    id: booking.id,
    name: booking.name,
    email: maskEmail(booking.email),
    phone: maskPhone(booking.phone),
    service: booking.service,
    services: booking.services,
    status: booking.status,
    createdAt: booking.createdAt,
    updatedAt: booking.updatedAt
  };
}

export function maskInvoiceListItem(invoice: Invoice) {
  return {
    id: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    clientName: invoice.clientName,
    clientAddress: invoice.clientAddress ? "[redacted]" : null,
    currency: invoice.currency,
    dueDate: invoice.dueDate,
    status: invoice.status,
    reference: invoice.reference,
    createdAt: invoice.createdAt,
    updatedAt: invoice.updatedAt
  };
}

import type { BookingRequest } from "@prisma/client";
import { maskBookingListItem, withoutTokenHash } from "../pii-mask";

const booking: BookingRequest = {
  id: "b1",
  name: "Ada Obi",
  email: "ada@example.com",
  phone: "+2348031234567",
  service: "personal-shopping",
  services: ["personal-shopping"],
  stylingPackage: null,
  occupation: "Private Occupation",
  callVia: "meet",
  heardFrom: [],
  message: "private-notes",
  status: "confirmed",
  createdAt: new Date("2026-12-20T09:00:00Z"),
  updatedAt: new Date("2026-12-20T09:00:00Z"),
  clientRef: "private-ref",
  styleWords: ["Classic"],
  heightCm: 168,
  sizeSystem: "UK",
  topSize: "12",
  bottomSize: "14",
  shoeSize: "6",
  birthday: "03-12",
  dateOfBirth: new Date("1994-03-12"),
  addressLine: "5 Secret Street",
  city: "Private City",
  region: "Private Region",
  postcode: "101233",
  country: "NG",
  neededBy: null,
  budget: "private-budget",
  inspirationLink: "https://example.com/private",
  consentAt: new Date("2026-12-20T09:00:00Z"),
  timezone: "Africa/Lagos",
  slotStart: new Date("2027-01-04T12:00:00Z"),
  slotEnd: new Date("2027-01-04T12:30:00Z"),
  heldSlot: new Date("2027-01-04T12:00:00Z"),
  googleEventId: "event-1",
  meetUrl: "https://meet.google.com/private",
  manageTokenHash: "token-hash",
  reminderSentAt: null,
  keepUntil: null,
  cancelledAt: null
};

it("masks the list: no birthday, address, brief or token hash", () => {
  const masked = maskBookingListItem(booking);
  expect(masked).toMatchObject({ name: "Ada Obi", email: "a***@example.com", phone: "***4567" });
  for (const field of ["birthday", "dateOfBirth", "addressLine", "city", "region", "postcode", "country", "manageTokenHash"]) {
    expect(masked).not.toHaveProperty(field);
  }
  expect(JSON.stringify(masked)).not.toMatch(/1994|secret|private|101233|token-hash/i);
});

it("keeps everything but the token hash for the full view", () => {
  const { manageTokenHash, ...rest } = booking;
  expect(withoutTokenHash(booking)).toEqual(rest);
  expect(JSON.stringify(withoutTokenHash(booking))).not.toContain(manageTokenHash);
});

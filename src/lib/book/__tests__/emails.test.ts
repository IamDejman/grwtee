/**
 * @jest-environment node
 */
import type { BookingRequest } from "@prisma/client";
import { consultationIcs } from "@/lib/december/ics";
import { confirmationEmail, reminderEmail, stylistEmail } from "../emails";

jest.mock("@/lib/prisma", () => ({ prisma: {} }));

const SITE = "https://grwtee.com";
const MANAGE = `${SITE}/book/manage/tok`;
const slotStart = new Date("2027-03-02T10:00:00Z");

const booking = {
  id: "b1",
  name: "Ada <Obi>",
  email: "ada@example.com",
  phone: "+2348031234567",
  service: "virtual-event-styling",
  services: ["virtual-event-styling", "contract-styling"],
  stylingPackage: "sourced-20",
  occupation: "Architect",
  callVia: "meet",
  heardFrom: ["Instagram", "Referral"],
  message: "",
  status: "confirmed",
  styleWords: ["Classic"],
  sizeSystem: null,
  topSize: null,
  bottomSize: null,
  shoeSize: null,
  birthday: "03-14",
  dateOfBirth: new Date("1994-03-14"),
  addressLine: "12 Palm Close",
  city: "Lekki",
  region: null,
  postcode: "105102",
  country: "NG",
  neededBy: null,
  budget: null,
  inspirationLink: null,
  timezone: "Europe/London",
  slotStart,
  slotEnd: new Date("2027-03-02T10:30:00Z"),
  meetUrl: "https://meet.google.com/abc"
} as unknown as BookingRequest & { slotStart: Date };
const request = { ...booking, slotStart: null, slotEnd: null, meetUrl: null };

const whatsapp = { ...booking, callVia: "whatsapp", meetUrl: null };

const all = {
  confirmation: confirmationEmail(booking, MANAGE),
  request: confirmationEmail(request, MANAGE),
  booked: stylistEmail(booking, { kind: "booked" }, SITE),
  requested: stylistEmail(request, { kind: "booked" }, SITE),
  rescheduled: stylistEmail(booking, { kind: "rescheduled", previousStart: new Date("2027-03-01T10:00:00Z") }, SITE),
  cancelled: stylistEmail(booking, { kind: "cancelled" }, SITE),
  reminder: reminderEmail(booking),
  whatsappConfirmation: confirmationEmail(whatsapp, MANAGE),
  whatsappRequest: confirmationEmail({ ...request, callVia: "whatsapp" }, MANAGE),
  whatsappBooked: stylistEmail(whatsapp, { kind: "booked" }, SITE),
  whatsappReminder: reminderEmail(whatsapp)
};

it.each(Object.entries(all))("%s: no birthday, address, December or em dash, and names are escaped", (_name, email) => {
  const content = `${email.subject}\n${email.html}\n${email.text}`;
  expect(content).not.toMatch(/1994|03-14|14 March|Palm Close|Lekki|105102/);
  expect(content).not.toMatch(/December|\u2014/);
  expect(email.html).not.toContain("<Obi>");
});

it("tells the client they're booked, or that we have their request", () => {
  expect(all.confirmation.text).toContain("You're booked, Ada.");
  expect(all.confirmation.text).toContain("https://meet.google.com/abc");
  expect(all.confirmation.text).toContain(`Change time or cancel: ${MANAGE}`);
  expect(all.request.subject).toBe("We have your request");
  expect(all.request.text).not.toContain("You're booked");
  expect(all.request.text).toContain(`Choose a time or cancel: ${MANAGE}`);
});

it("tells the stylist what happened, with a link to the admin page and never the client's manage link", () => {
  expect(all.booked.subject).toBe("New booking: Ada <Obi>");
  expect(all.requested.subject).toBe("New request: Ada <Obi>");
  expect(all.rescheduled.subject).toBe("Ada <Obi> moved their consultation");
  expect(all.cancelled.subject).toBe("Ada <Obi> cancelled");
  for (const email of [all.booked, all.requested, all.rescheduled, all.cancelled]) {
    expect(email.text).toContain(`${SITE}/admin/bookings`);
    expect(email.text).not.toContain(MANAGE);
  }
});

it("says we'll ring on WhatsApp, and never mentions Meet, when that's what they chose", () => {
  for (const email of [all.whatsappConfirmation, all.whatsappRequest, all.whatsappBooked, all.whatsappReminder]) {
    expect(`${email.html}${email.text}`).toContain("WhatsApp");
    expect(`${email.html}${email.text}`).not.toMatch(/Meet\b/);
  }
  for (const email of [all.whatsappConfirmation, all.whatsappReminder]) {
    expect(email.text).toContain("We'll call you on WhatsApp: +234 803 123 4567.");
  }
});

it("tells only the stylist, once, how they heard about GRWTEE", () => {
  expect(all.booked.text).toContain("Heard from: Instagram, Referral");
  for (const email of [all.confirmation, all.request, all.rescheduled, all.cancelled, all.reminder]) expect(email.text).not.toContain("Heard from");
  expect(stylistEmail({ ...booking, heardFrom: [] }, { kind: "booked" }, SITE).text).not.toContain("Heard from");
});

it("lists every service, the package and the occupation", () => {
  expect(all.booked.text).toContain("Services: Virtual Event Styling, Contract Styling");
  expect(all.booked.text).toContain("Package: 20 newly sourced looks");
  expect(all.booked.text).toContain("Occupation: Architect");
});

it("names the calendar file after the flow, and leaves December's as it was", () => {
  const start = slotStart.toISOString();
  const ours = consultationIcs(start, 30, { title: "GRWTEE consultation", uid: "book" });
  expect(ours).toContain("SUMMARY:GRWTEE consultation");
  expect(ours).toContain("UID:20270302T100000Z-book@grwtee.com");
  expect(ours).toContain("DESCRIPTION:Your Google Meet link is in the invite from book@grwtee.com.");
  expect(consultationIcs(start, 30, { description: "We'll call you" })).toContain("DESCRIPTION:We'll call you");
  const december = consultationIcs(start);
  expect(december).toContain("SUMMARY:GRWTEE December consultation");
  expect(december).toContain("UID:20270302T100000Z-december@grwtee.com");
});

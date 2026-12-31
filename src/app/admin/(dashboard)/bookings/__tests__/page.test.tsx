import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { BookingsScreen } from "../BookingsScreen";
import { ToastProvider } from "@/components/admin/Toast";
import { adminFetch } from "@/lib/adminFetch";

const push = jest.fn();
jest.mock("@/lib/adminFetch", () => ({ adminFetch: jest.fn() }));
jest.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const api = adminFetch as jest.Mock;
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

const old = {
  id: "old", createdAt: inDays(-3), name: "Old Client", email: "old@example.com", phone: "08031234567", service: "wardrobe-revamp",
  message: JSON.stringify({ city: "Abuja", additionalNotes: "Navy please" }), status: "pending", clientRef: null, services: [], stylingPackage: null, occupation: null, callVia: "meet", heardFrom: [], styleWords: [],
  heightCm: null, sizeSystem: null, topSize: null, bottomSize: null, shoeSize: null, birthday: null, dateOfBirth: null, addressLine: null, city: null,
  region: null, postcode: null, country: null, neededBy: null, budget: null, inspirationLink: null, timezone: null, slotStart: null,
  heldSlot: null, meetUrl: null
};
const later = {
  ...old, id: "later", name: "Later Client", phone: "+2348031234567", callVia: "whatsapp", message: "", status: "confirmed", clientRef: "ref-2", city: "Lagos",
  slotStart: inDays(6), heldSlot: inDays(6), timezone: "Africa/Lagos"
};
const sooner = {
  ...later, id: "sooner", name: "Sooner Client", callVia: "meet", clientRef: "ref-1", slotStart: inDays(2), heldSlot: inDays(2),
  meetUrl: "https://meet.google.com/abc", styleWords: ["Classic", "Sexy"], services: ["personal-shopping", "contract-styling"], stylingPackage: "sourced-10", occupation: "Architect", heardFrom: ["Instagram", "Event"], heightCm: 168, birthday: inDays(5).slice(5, 10),
  addressLine: "5 Example Street", country: "NG", inspirationLink: "javascript:alert(1)"
};
const all = [old, later, sooner];

const reply = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body });
let onChange: (method: string) => ReturnType<typeof reply>;

beforeEach(() => {
  api.mockReset();
  api.mockImplementation(async (url: string, init?: RequestInit) => {
    if (init?.method) return onChange(init.method);
    if (url.startsWith("/api/bookings?")) return reply({ data: all });
    return reply({ data: all.find((b) => url.endsWith(b.id)) });
  });
});

// Phones and desktops each get their own list, so every name is on the page twice.
const names = () => within(screen.getByRole("table")).getAllByRole("button").map((b) => b.textContent);
const changes = () => api.mock.calls.filter(([, init]) => init?.method);

async function open(name?: string) {
  render(<ToastProvider><BookingsScreen first={null} /></ToastProvider>);
  await screen.findByRole("table");
  if (!name) return;
  fireEvent.click(within(screen.getByRole("table")).getByRole("button", { name }));
  await screen.findByRole("dialog");
}

it("lists upcoming consultations soonest first, and finds bookings by city", async () => {
  await open();
  fireEvent.click(screen.getByRole("button", { name: /^Upcoming/ }));
  expect(names()).toEqual(["Sooner Client", "Later Client"]);
  fireEvent.click(screen.getByRole("button", { name: /^All/ }));
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "abuja" } });
  expect(names()).toEqual(["Old Client"]);
});

it("shows the brief, and leaves out what is empty or unsafe", async () => {
  await open("Sooner Client");
  const dialog = within(screen.getByRole("dialog"));
  expect(dialog.getByRole("link", { name: "https://meet.google.com/abc" })).toHaveAttribute("rel", "noreferrer");
  for (const text of ["Personal Shopping, Contract Styling", "10 newly sourced looks", "Architect", "Classic, Sexy", "168 cm (5 ft 6 in)", /^Birthday in \d days$/, /5 Example Street/]) {
    expect(dialog.getByText(text)).toBeInTheDocument();
  }
  for (const label of ["Inspiration", "Budget", "Needed by", "Sizes", "Notes", "Message"]) {
    expect(dialog.queryByText(label)).not.toBeInTheDocument();
  }
});

it("links to the client's WhatsApp when that's where the call is", async () => {
  await open("Later Client");
  expect(within(screen.getByRole("dialog")).getByRole("link", { name: "Call on WhatsApp" })).toHaveAttribute("href", "https://wa.me/2348031234567");
});

it("has no link to a WhatsApp call that was cancelled", async () => {
  onChange = () => reply({ data: { ...later, status: "cancelled", heldSlot: null } });
  await open("Later Client");
  fireEvent.change(screen.getByLabelText("Status"), { target: { value: "cancelled" } });
  fireEvent.click(await screen.findByRole("button", { name: "Cancel consultation" }));
  await screen.findByText("Marked cancelled.");
  expect(screen.queryByRole("link", { name: "Call on WhatsApp" })).not.toBeInTheDocument();
});

it("still shows the message on an older request, without the new rows", async () => {
  await open("Old Client");
  const dialog = within(screen.getByRole("dialog"));
  expect(dialog.getByText(/City: Abuja/)).toHaveTextContent("Additional notes: Navy please");
  for (const label of ["Consultation", "Birthday", "Address"]) expect(dialog.queryByText(label)).not.toBeInTheDocument();
});

it("asks before cancelling a consultation, then locks its status", async () => {
  onChange = () => reply({ data: { ...sooner, status: "cancelled", heldSlot: null } });
  await open("Sooner Client");
  fireEvent.change(screen.getByLabelText("Status"), { target: { value: "cancelled" } });
  const confirm = await screen.findByRole("button", { name: "Cancel consultation" });
  expect(changes()).toHaveLength(0);
  fireEvent.click(confirm);
  await screen.findByText("Marked cancelled.");
  expect(changes()).toEqual([["/api/bookings/sooner", expect.objectContaining({ body: '{"status":"cancelled"}' })]]);
  await waitFor(() => expect(screen.getByLabelText("Status")).toBeDisabled());
  expect(screen.queryByRole("link", { name: "https://meet.google.com/abc" })).not.toBeInTheDocument();
});

it("keeps the booking and says why when the calendar blocks a delete", async () => {
  onChange = () => reply({ error: "We couldn't reach the calendar. Try again in a moment." }, 502);
  await open("Sooner Client");
  fireEvent.click(screen.getByRole("button", { name: "Delete booking" }));
  expect(await screen.findByText(/Google emails Sooner a cancellation/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Delete" }));
  expect(await screen.findByText("We couldn't reach the calendar. Try again in a moment.")).toBeInTheDocument();
  expect(screen.getAllByText("Sooner Client").length).toBeGreaterThan(0);
});

it("starts an agreement from a booking and opens it", async () => {
  onChange = () => reply({ success: true, data: { id: "agreement-1" } });
  await open("Sooner Client");
  fireEvent.click(screen.getByRole("button", { name: "Create agreement" }));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/admin/agreements/agreement-1"));
  expect(changes()).toEqual([["/api/admin/agreements", expect.objectContaining({ body: '{"bookingId":"sooner"}' })]]);
});

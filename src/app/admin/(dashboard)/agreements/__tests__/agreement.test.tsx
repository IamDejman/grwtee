import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ToastProvider } from "@/components/admin/Toast";
import { adminFetch } from "@/lib/adminFetch";
import type { AdminView } from "@/lib/agreement/flow";
import { AgreementScreen } from "../[id]/AgreementScreen";
import { statusLabel } from "../admin";

const push = jest.fn();
jest.mock("@/lib/adminFetch", () => ({ adminFetch: jest.fn() }));
jest.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: jest.fn() }) }));

const api = adminFetch as jest.Mock;
const values = { client_name: "Ada Test", client_email: "ada@example.com" };
const draft: AdminView = {
  id: "a1", status: "draft", version: 1, rev: 1, clientName: "Ada Test",
  body: "# Test agreement\n\n1.1\tFor {{client_name}} at {{client_email}}.\n\n[sign:client]", values,
  roles: ["client"], parties: [], signatures: [], events: [], rateCard: null, bookingId: null, endsOn: null, mfa: false
};
const party = { id: "p1", role: "client" as const, name: "Ada Test", email: "ada@example.com", link: "https://example.com/agreement/t", opened: false };
const sent: AdminView = { ...draft, status: "sent", rev: 2, parties: [party] };
const signature: AdminView["signatures"][number] = {
  role: "client", name: "Ada Test", mark: { kind: "typed", text: "Ada" }, signedAt: "2026-12-26T10:00:00.000Z"
};

const reply = (json: object, status = 200) => ({ ok: status < 400, status, json: async () => json });
const ok = (data: AdminView, emailed = true) => reply({ success: true, data, emailed });
let now: AdminView;
let onPost: (body: Record<string, unknown>) => object;
const posted = () => api.mock.calls.filter(([, init]) => init?.method === "POST").map(([, init]) => JSON.parse(init.body));

beforeEach(() => {
  push.mockReset();
  api.mockReset();
  api.mockImplementation(async (_url: string, init?: RequestInit) => (init?.method ? onPost(JSON.parse(String(init.body))) : ok(now)));
  Element.prototype.scrollIntoView = jest.fn();
  window.matchMedia = jest.fn().mockReturnValue({ matches: true, addListener: jest.fn(), addEventListener: jest.fn(), removeEventListener: jest.fn() });
});

const open = async (view: AdminView) => {
  now = view;
  const page = render(<ToastProvider><AgreementScreen id="a1" first={null} /></ToastProvider>);
  await screen.findByRole("heading", { level: 1, name: "Ada Test" });
  return page;
};
const press = (name: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));
const answerDialog = async (name: string) => {
  const dialog = await screen.findByRole("dialog");
  await act(async () => void fireEvent.click(within(dialog).getByRole("button", { name })));
};
const blank = (name: string) => screen.getByRole("textbox", { name });

it("takes the owner to a wrong client email instead of asking to send", async () => {
  await open({ ...draft, values: { ...values, client_email: "ada@" } });
  await press("Send to client");
  expect(await screen.findByText("Check the client's email address.")).toBeInTheDocument();
  expect(blank("Client's email")).toHaveFocus();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(posted()).toEqual([]);
});

it("says when the agreement was sent but the email wasn't", async () => {
  await open(draft);
  onPost = () => ok(sent, false);
  await press("Send to client");
  await answerDialog("Send");
  expect(await screen.findByText("Saved, but the email didn't go out. Share the link instead.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Copy link" })).toBeInTheDocument();
});

it("asks again, by name, when someone signs while the owner is editing", async () => {
  await open(sent);
  await press("Edit");
  fireEvent.change(blank("Client's full name"), { target: { value: "Ada B Test" } });
  onPost = ({ clearSignatures }) => {
    if (clearSignatures) return ok({ ...sent, version: 2, rev: 3 });
    now = { ...sent, signatures: [signature] };
    return reply({ success: false, error: "Ada Test already signed.", code: "signed" }, 409);
  };
  await press("Send changes");
  await answerDialog("Send changes");
  expect(await screen.findByText("Ada Test already signed and will have to sign again.")).toBeInTheDocument();
  await answerDialog("Send changes");
  await waitFor(() => expect(posted().map((p) => p.clearSignatures)).toEqual([0, 1]));
  expect(posted()[1]).toMatchObject({ action: "save", rev: 2, values: { client_name: "Ada B Test" } });
});

const asks = { body: "# Test agreement\n\n1.1\tFor {{client_name}} of {{client_address}} at {{client_email}}, by {{bank_name}}.\n\n[sign:client]" };

it("sends with the client's own details blank, saying they'll fill them in", async () => {
  await open({ ...draft, ...asks });
  expect(screen.getByRole("button", { name: "Fill in the next blank (1 left)" })).toBeInTheDocument();
  onPost = ({ action }) => ok(action === "save" ? { ...draft, ...asks, values: { ...values, bank_name: "Test Bank" } } : { ...sent, ...asks });
  fireEvent.change(blank("Bank name"), { target: { value: "Test Bank" } });
  await press("Send to client");
  expect(await screen.findByText(/^They'll get the link at ada@example\.com, and fill in their address\./)).toBeInTheDocument();
  await answerDialog("Send");
  expect(await screen.findByText("[Client's address]")).toBeInTheDocument();
});

it("lets the owner pick from the choices in the wording", async () => {
  const body = "# Test agreement\n\n1.1\tFor {{client_name}} at {{client_email}}, {{first_package:10 Looks|20 Looks}}.\n\n[sign:client]";
  await open({ ...draft, body });
  const menu = screen.getByRole("combobox", { name: "First package" });
  expect(within(menu).getAllByRole("option").map((o) => o.textContent)).toEqual(["First package", "10 Looks", "20 Looks"]);
  await press("Fill in the next blank (1 left)");
  expect(menu).toHaveFocus();
  onPost = ({ action }) => ok(action === "save" ? { ...draft, body } : { ...sent, body, values: { ...values, first_package: "20 Looks" } });
  fireEvent.change(menu, { target: { value: "20 Looks" } });
  await press("Send to client");
  await answerDialog("Send");
  expect(posted()[0]).toMatchObject({ action: "save", values: { first_package: "20 Looks" } });
  expect(await screen.findByText("20 Looks")).toBeInTheDocument();
  expect(screen.queryByRole("combobox")).toBeNull();
});

it("keeps what the client filled in as they signed while the owner was editing", async () => {
  const out = { ...sent, ...asks, values: { ...values, client_address: "", bank_name: "Test Bank" } };
  await open(out);
  await press("Edit");
  fireEvent.change(blank("Bank name"), { target: { value: "Other Bank" } });
  onPost = ({ clearSignatures }) => {
    if (clearSignatures) return ok({ ...out, version: 2, rev: 3 });
    now = { ...out, values: { ...out.values, client_address: "1 Test Road" }, signatures: [signature] };
    return reply({ success: false, error: "Ada Test already signed.", code: "signed" }, 409);
  };
  await press("Send changes");
  await answerDialog("Send changes");
  await screen.findByText("Ada Test already signed and will have to sign again.");
  expect(screen.getByLabelText("Client's address")).toHaveValue("1 Test Road");
  await answerDialog("Send changes");
  await waitFor(() => expect(posted()).toHaveLength(2));
  expect(posted()[1].values).toMatchObject({ client_address: "1 Test Road", bank_name: "Other Bank" });
});

it("saves what was typed when the owner leaves before the timer", async () => {
  onPost = () => ok(draft);
  const page = await open(draft);
  fireEvent.change(blank("Client's full name"), { target: { value: "Ada C Test" } });
  expect(posted()).toEqual([]);
  await act(async () => page.unmount());
  expect(posted()).toMatchObject([{ action: "save", values: { client_name: "Ada C Test" } }]);
});

it("warns about leaving by a link only when the changes wouldn't be saved", async () => {
  const warn = jest.spyOn(window, "confirm").mockReturnValue(false);
  const link = document.body.appendChild(Object.assign(document.createElement("a"), { href: "/admin/bookings" }));
  // jsdom can't follow links.
  link.addEventListener("click", (e) => e.preventDefault());
  onPost = () => ok(draft);
  const page = await open(draft);
  fireEvent.change(blank("Client's full name"), { target: { value: "Ada C Test" } });
  fireEvent.click(link);
  expect(warn).not.toHaveBeenCalled();
  await act(async () => page.unmount());

  await open(sent);
  await press("Edit");
  fireEvent.change(blank("Client's full name"), { target: { value: "Ada C Test" } });
  fireEvent.click(link);
  expect(warn).toHaveBeenCalledTimes(1);
  link.remove();
  warn.mockRestore();
});

it("asks before copying a sent agreement drops unsaved changes", async () => {
  await open(sent);
  await press("Edit");
  fireEvent.change(blank("Client's full name"), { target: { value: "Someone Else" } });
  await press("Copy to a new agreement");
  await answerDialog("Cancel");
  expect(posted()).toEqual([]);
  expect(push).not.toHaveBeenCalled();
});

it("resends the finished copy, and shows where each signature came from", async () => {
  await open({
    ...sent, status: "completed", signatures: [signature],
    events: [{ id: "e1", kind: "signed", role: "client", version: 1, note: null, ip: "192.0.2.1", at: "2026-12-26T10:00:00.000Z" }]
  });
  expect(screen.getByRole("heading", { name: "Who signed" })).toBeInTheDocument();
  expect(screen.getByText(/Client signed, 26 December 2026.*Lagos.*from 192\.0\.2\.1/)).toBeInTheDocument();
  onPost = () => ok(now);
  await press("Email their copy");
  expect(await screen.findByText("Copy sent")).toBeInTheDocument();
  expect(posted()).toEqual([{ action: "remind", partyId: "p1" }]);
});

it("opens an agreement whose history names a witness and what the client filled in", async () => {
  const event = { version: null, ip: null, at: "2026-12-26T10:00:00.000Z" };
  await open({
    ...sent,
    events: [
      { ...event, id: "e1", kind: "filled", role: "client", note: "address and WhatsApp" },
      { ...event, id: "e2", kind: "witness", role: "client_witness", note: "Bola Test" }
    ]
  });
  expect(screen.getByText(/^Client filled in their address and WhatsApp/)).toBeInTheDocument();
  expect(screen.getByText(/^Bola Test named as client's witness/)).toBeInTheDocument();
});

it("names one person being waited for, and counts more", () => {
  const label = (...waitingFor: AdminView["roles"]) => statusLabel({ status: "sent", waitingFor });
  expect(label("client")).toBe("Waiting for client");
  expect(label("client_witness", "stylist")).toBe("Waiting for 2 people");
  expect(label("client_witness", "stylist_witness")).toBe("Waiting for 2 witnesses");
});

it("sets, shows and removes the day a signed agreement ends", async () => {
  const done: AdminView = { ...sent, status: "completed", signatures: [signature] };
  await open(done);
  onPost = ({ endsOn }) => ok({ ...done, endsOn: endsOn as string | null, events: [{ id: "e1", kind: "ends", role: null, version: null, note: endsOn as string | null, ip: null, at: "2026-12-27T10:00:00.000Z" }] });

  await press("Set end date");
  fireEvent.change(await screen.findByLabelText(/End date/), { target: { value: "2027-03-04" } });
  await answerDialog("Save");
  expect(posted()).toEqual([{ action: "end", endsOn: "2027-03-04" }]);
  expect(screen.getByText(/End date set to 4 March 2027/)).toBeInTheDocument();

  await press("End date: 4 March 2027");
  await answerDialog("Remove date");
  expect(posted()[1]).toEqual({ action: "end", endsOn: null });
  expect(screen.getByText(/End date removed/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Set end date" })).toBeInTheDocument();
});

it("doesn't ask when an unsigned agreement ends", async () => {
  await open(sent);
  expect(screen.queryByRole("button", { name: "Set end date" })).toBeNull();
});

it("opens the owner's signing box with her saved signature, still asking for the password", async () => {
  const mine: AdminView = {
    ...sent, body: `${draft.body}\n[sign:stylist]`, roles: ["client", "stylist"], signatures: [signature],
    parties: [party, { id: "p2", role: "stylist", name: "Owner Test", email: "owner@example.com", link: "", opened: false }]
  };
  await open(mine);
  api.mockImplementation(async (url: string) =>
    url.endsWith("/template") ? reply({ success: true, data: { body: "", rateCard: null, signature: { kind: "typed", text: "Owner T" } } }) : ok(mine)
  );
  await press("Sign here");
  const dialog = await screen.findByRole("dialog");
  expect(within(dialog).getByDisplayValue("Owner T")).toBeInTheDocument();
  expect(within(dialog).getByLabelText(/password/)).toHaveValue("");
});

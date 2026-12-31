import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ClientView, SignatureView, WitnessView } from "@/lib/agreement/flow";
import { AgreementPage } from "../AgreementPage";

const body = "# Test agreement\n\n1.1\tThe fee is due now.\n\n[ack] 1.2\tNo refunds.\n\n[sign:client]\n\n[sign:client_witness]";
const client: ClientView = {
  kind: "client",
  me: { id: "p1", role: "client", name: "Ada Test" },
  status: "sent",
  version: 1,
  body,
  values: {},
  changes: null,
  signatures: [],
  roles: ["client", "client_witness"],
  witness: null,
  rateCard: null,
  contact: "hello@example.com"
};
const signature = (role: SignatureView["role"], name: string): SignatureView => ({
  role, name, mark: { kind: "typed", text: name }, signedAt: "2026-12-26T10:00:00.000Z"
});
const witness: WitnessView = {
  kind: "witness", me: { id: "p2", role: "client_witness", name: "Wale Test" }, status: "sent", version: 1, title: "Test agreement",
  principal: "Ada Test", principalSignature: signature("client", "Ada Test"), signature: null
};

const reply = (json: object, status = 200) => ({ ok: status < 400, status, json: async () => json });
const refuse = (error: string, code: string, status = 409) => reply({ success: false, error, code }, status);
const show = (view: object) => reply({ success: true, view });

/** Answers in order; the last GET answer repeats, as the page keeps checking. */
let gets: (() => unknown)[];
let posts: (() => unknown)[];
const sent = () => (fetch as jest.Mock).mock.calls.filter(([, init]) => init?.method === "POST").map(([, init]) => JSON.parse(init.body));

beforeEach(() => {
  gets = [];
  posts = [];
  window.scrollTo = jest.fn();
  Element.prototype.scrollIntoView = jest.fn();
  window.matchMedia = jest.fn().mockReturnValue({ matches: true, addListener: jest.fn(), addEventListener: jest.fn(), removeEventListener: jest.fn() });
  global.fetch = jest.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === "POST") return posts.shift()?.();
    return (gets.length > 1 ? gets.shift() : gets[0])?.();
  }) as jest.Mock;
});

const open = async (...answers: object[]) => {
  gets = answers.map((a) => () => a);
  render(<AgreementPage token="t" />);
  await screen.findByRole("heading", { level: 1 });
};
// The last two words are held together by a hard space.
const heading = () => screen.getByRole("heading", { level: 1 }).textContent?.replace(/\s/g, " ");
/** What the bar at the foot says. The wordmark splits a sentence that names GRWTEE, so this reads all of it. */
const says = (start: string) => (_: string, el: Element | null) => !!el?.matches("[aria-live]") && !!el.textContent?.startsWith(start);
const checkAgain = () => act(async () => void document.dispatchEvent(new Event("visibilitychange")));
const typeSignature = (name: string) => {
  fireEvent.click(screen.getByRole("button", { name: "Type" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Type your name to sign" }), { target: { value: name } });
};

it("says what happened to a link that's gone, with nothing to press", async () => {
  await open(refuse("This agreement was cancelled.", "not_found", 404));
  expect(heading()).toBe("This agreement was cancelled.");
  expect(screen.queryByRole("button")).toBeNull();
});

it("tries again when the agreement couldn't be reached", async () => {
  gets = [() => Promise.reject(new Error("offline")), () => reply({ success: true, email: "a***@example.com" })];
  render(<AgreementPage token="t" />);
  fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
  expect(await screen.findByText(/a\*\*\*@example\.com/)).toBeInTheDocument();
  expect(heading()).toBe("Open the agreement");
});

it("walks a client through the ticks and the signature, then signs that version", async () => {
  await open(show(client));
  expect(screen.getByText("1 clause to agree to, then your signature.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("checkbox"));
  expect(screen.getByText("Add your signature.")).toBeInTheDocument();
  typeSignature("Ada Test");
  posts = [() => show({ ...client, signatures: [signature("client", "Ada Test")] })];
  fireEvent.click(screen.getByRole("button", { name: "Sign the agreement" }));
  await waitFor(() => expect(heading()).toBe("You've signed"));
  expect(sent()).toEqual([{ action: "sign", version: 1, mark: { kind: "typed", text: "Ada Test" }, ticks: ["1.2"], details: {} }]);
  expect(screen.getByLabelText(/^Witness.s full name/)).not.toHaveFocus();
});

it("has the client fill in their own details, and sends them with the signature", async () => {
  const asks = {
    ...client,
    body: "# Test agreement\n\n1.1\tFor {{client_name}} of {{client_address}}, {{client_email}}, by {{stylist_name}}.\n\n[ack] 1.2\tNo refunds.\n\n1.3\tWe write to {{client_whatsapp}}.\n\n[sign:client]",
    values: { client_name: "Ada Test", client_address: "", client_email: "ada@example.com", client_whatsapp: "", stylist_name: "Owner Test" }
  };
  await open(show(asks));
  // Their email is where the link went, and the rest isn't theirs to change.
  expect(screen.getAllByRole("textbox").map((el) => el.getAttribute("aria-label"))).toEqual(["Your full name", "Your address", "Your WhatsApp"]);
  expect(screen.getByText("2 blanks to fill in, 1 clause to agree to, then your signature.")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Go to your address" }));
  const address = screen.getByRole("textbox", { name: "Your address" });
  expect(address).toHaveFocus();
  fireEvent.change(address, { target: { value: "1 Test Road " } });
  fireEvent.keyDown(address, { key: "Enter" });
  expect(screen.getByRole("checkbox")).toHaveFocus();
  fireEvent.click(screen.getByRole("checkbox"));
  typeSignature("Ada B Test");
  expect(screen.queryByRole("button", { name: "Sign the agreement" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Go to your WhatsApp" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Your WhatsApp" }), { target: { value: "0800 000 0000" } });
  fireEvent.change(screen.getByRole("textbox", { name: "Your full name" }), { target: { value: "Ada B Test" } });

  const details = { client_name: "Ada B Test", client_address: "1 Test Road", client_whatsapp: "0800 000 0000" };
  posts = [() => show({ ...asks, values: { ...asks.values, ...details }, signatures: [signature("client", "Ada B Test")] })];
  fireEvent.click(screen.getByRole("button", { name: "Sign the agreement" }));
  await waitFor(() => expect(heading()).toBe("You've signed"));
  expect(sent()[0].details).toEqual(details);
  expect(screen.queryByRole("textbox", { name: "Your address" })).toBeNull();
  expect(screen.getByText("1 Test Road")).toBeInTheDocument();
});

it("lets the client download the copy everyone signed", async () => {
  await open(show({ ...client, status: "completed", signatures: [signature("client", "Ada Test"), signature("client_witness", "Wale Test")] }));
  expect(screen.getByRole("link", { name: "Download your copy" })).toHaveAttribute("href", "/api/agreements/t/signed.pdf");
});

it("shows the old and new wording after a change, and drops the signature made for the old one", async () => {
  const changed = { ...client, version: 2, body: body.replace("due now", "due later"), changes: { added: [1], removed: [{ at: 1, text: "1.1 The fee is due now." }, { at: 5, text: "1.3 Gone for good." }] } };
  await open(show(client), show(changed));
  fireEvent.click(screen.getByRole("checkbox"));
  typeSignature("Ada Test");
  await checkAgain();
  await waitFor(() => expect(heading()).toBe("Your agreement has changed"));
  expect(screen.getByText(says("GRWTEE changed the agreement. Check what's new, then sign."))).toBeInTheDocument();
  expect(screen.getByText("1.1 The fee is due now.").tagName).toBe("DEL");
  expect(screen.getByText("Changed")).toBeInTheDocument();
  expect(screen.getByText("Removed")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "See change 1 of 2" }));
  fireEvent.click(screen.getByRole("button", { name: "See change 2 of 2" }));
  // The clause they ticked reads the same, so the tick stands. The signature doesn't.
  expect(screen.getByText("Add your signature.")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Sign the agreement" })).toBeNull();
});

it("explains a change that lands while the client signs, until they move on", async () => {
  const changed = { ...client, version: 2, changes: { added: [1], removed: [] } };
  await open(show(client));
  fireEvent.click(screen.getByRole("checkbox"));
  typeSignature("Ada Test");
  posts = [() => refuse("The agreement changed.", "changed")];
  gets = [() => show(changed)];
  fireEvent.click(screen.getByRole("button", { name: "Sign the agreement" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("GRWTEE just changed the agreement.");
  fireEvent.click(await screen.findByRole("button", { name: "See the change" }));
  expect(screen.queryByRole("alert")).toBeNull();
});

it("clears each of a witness's mistakes as they put it right", async () => {
  await open(show(witness));
  fireEvent.click(screen.getByRole("button", { name: "Sign as witness" }));
  expect(await screen.findByText("Add your address.")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Your address"), { target: { value: "1 Test Road" } });
  expect(screen.queryByText("Add your address.")).toBeNull();
  expect(screen.getByText("Add your occupation.")).toBeInTheDocument();
  expect(sent()).toEqual([]);
});

it("keeps what a witness agrees to on screen beside an error", async () => {
  await open(show(witness));
  fireEvent.change(screen.getByLabelText("Your address"), { target: { value: "1 Test Road" } });
  fireEvent.change(screen.getByLabelText("Your occupation"), { target: { value: "Tester" } });
  typeSignature("Wale Test");
  posts = [() => refuse("Something went wrong.", "error", 500)];
  fireEvent.click(screen.getByRole("button", { name: "Sign as witness" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong.");
  expect(screen.getByText(/I saw Ada Test sign it/)).toBeInTheDocument();
});

it("moves to the title once a witness has signed, so a screen reader says so", async () => {
  await open(show(witness));
  fireEvent.change(screen.getByLabelText("Your address"), { target: { value: "1 Test Road" } });
  fireEvent.change(screen.getByLabelText("Your occupation"), { target: { value: "Tester" } });
  typeSignature("Wale Test");
  posts = [() => show({ ...witness, signature: signature("client_witness", "Wale Test") })];
  fireEvent.click(screen.getByRole("button", { name: "Sign as witness" }));
  await waitFor(() => expect(heading()).toBe("Thank you, you've signed"));
  await waitFor(() => expect(screen.getByRole("heading", { level: 1 })).toHaveFocus());
});

it("moves to the witness's name once the client has named them", async () => {
  const signedByClient = { ...client, signatures: [signature("client", "Ada Test")] };
  await open(show(signedByClient));
  fireEvent.change(screen.getByLabelText(/name/i), { target: { value: "Wale Test" } });
  fireEvent.change(screen.getByLabelText(/email/i), { target: { value: "wale@example.com" } });
  posts = [() => show({ ...signedByClient, witness: { name: "Wale Test", email: "wale@example.com", link: "https://example.com/agreement/x" } })];
  fireEvent.click(screen.getByRole("button", { name: "Send to witness" }));
  await waitFor(() => expect(screen.getByText("Your witness is Wale Test, wale@example.com.")).toHaveFocus());
  expect(sent()).toEqual([{ action: "witness", name: "Wale Test", email: "wale@example.com" }]);
});

it("says who the client is waiting for", async () => {
  const done = [signature("client", "Ada Test"), signature("client_witness", "Wale Test")];
  const roles: ClientView["roles"] = ["client", "client_witness", "stylist", "stylist_witness"];
  await open(show({ ...client, roles, signatures: done }), show({ ...client, roles, signatures: [...done, signature("stylist", "Titi Test")] }));
  expect(screen.getByText(says("Waiting for GRWTEE to sign."))).toBeInTheDocument();
  await checkAgain();
  expect(await screen.findByText(says("Waiting for GRWTEE's witness to sign."))).toBeInTheDocument();
});

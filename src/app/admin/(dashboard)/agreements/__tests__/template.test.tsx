import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { ToastProvider } from "@/components/admin/Toast";
import { adminFetch } from "@/lib/adminFetch";
import type { TemplateView } from "@/lib/agreement/flow";
import { TemplateScreen } from "../template/TemplateScreen";

jest.mock("@/lib/adminFetch", () => ({ adminFetch: jest.fn() }));
jest.mock("next/navigation", () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn() }) }));

const api = adminFetch as jest.Mock;
const first: TemplateView = {
  body: "# Test agreement\n\n1.1\tFor {{client_name}}, paid into {{bank_name=Old Bank}}.\n\n[ack] 1.2\tPhotos.\n\n[sign:client]\n[sign:stylist]",
  rateCard: null,
  signature: null
};
let now: TemplateView;
const sent = () => api.mock.calls.filter(([, init]) => init?.method === "PUT").map(([, init]) => JSON.parse(init.body));
const press = (name: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));

beforeEach(() => {
  now = first;
  api.mockReset();
  api.mockImplementation(async (_url: string, init?: RequestInit) => {
    if (init?.method === "PUT") now = { ...now, ...JSON.parse(String(init.body)) };
    return { ok: true, status: 200, json: async () => ({ success: true, data: now }) };
  });
  window.matchMedia = jest.fn().mockReturnValue({ matches: true, addListener: jest.fn(), addEventListener: jest.fn(), removeEventListener: jest.fn() });
});
const open = async () => {
  render(<ToastProvider><TemplateScreen first={null} /></ToastProvider>);
  await screen.findByText("Test agreement");
};

it("fills in the shared details on the agreement, with no markup in sight", async () => {
  await open();
  expect(document.body).not.toHaveTextContent(/\{\{|\[sign|\[ack|#/);
  expect(screen.queryByRole("textbox", { name: "Client's full name" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Save" })).toBeNull();

  fireEvent.change(screen.getByRole("textbox", { name: /bank/i }), { target: { value: "New Bank" } });
  await press("Save");
  expect(sent()).toEqual([{ body: first.body.replace("Old Bank", "New Bank") }]);
  expect(screen.getByRole("textbox", { name: /bank/i })).toHaveValue("New Bank");
  expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
});

it("leaves the choices for each client's agreement", async () => {
  now = { ...first, body: first.body.replace("Photos.", "Photos of {{first_package:10 Looks|20 Looks}}.") };
  await open();
  expect(screen.getByText("[First package]")).toBeInTheDocument();
  expect(screen.queryByRole("combobox")).toBeNull();
});

it("saves the owner's signature, and keeps details still being typed", async () => {
  await open();
  fireEvent.change(screen.getByRole("textbox", { name: /bank/i }), { target: { value: "New Bank" } });
  await press("Add your signature");
  const dialog = await screen.findByRole("dialog");
  fireEvent.click(within(dialog).getByRole("button", { name: "Type" }));
  fireEvent.change(within(dialog).getByRole("textbox"), { target: { value: "Owner T" } });
  await act(async () => void fireEvent.click(within(dialog).getByRole("button", { name: "Save" })));
  expect(sent()).toEqual([{ signature: { kind: "typed", text: "Owner T" } }]);
  expect(await screen.findByRole("button", { name: "Change your signature" })).toBeInTheDocument();
  expect(screen.getByRole("textbox", { name: /bank/i })).toHaveValue("New Bank");
});

it("asks before removing the saved signature", async () => {
  now = { ...first, signature: { kind: "typed", text: "Owner T" } };
  await open();
  await press("Remove");
  const dialog = await screen.findByRole("dialog");
  expect(sent()).toEqual([]);
  await act(async () => void fireEvent.click(within(dialog).getByRole("button", { name: "Remove" })));
  expect(sent()).toEqual([{ signature: null }]);
  expect(await screen.findByRole("button", { name: "Add your signature" })).toBeInTheDocument();
});

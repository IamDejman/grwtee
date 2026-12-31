import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { InvoicesScreen } from "../InvoicesScreen";
import { ToastProvider } from "@/components/admin/Toast";
import { adminFetch } from "@/lib/adminFetch";

jest.mock("@/lib/adminFetch", () => ({ adminFetch: jest.fn() }));

const api = adminFetch as jest.Mock;
const reply = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body });
let settings: () => ReturnType<typeof reply>;
let accounts: unknown[];
let sent: Record<string, unknown>;

beforeEach(() => {
  settings = () => reply({ data: { invoiceAddVat: true } });
  accounts = [];
  api.mockReset();
  api.mockImplementation(async (url: string, init?: RequestInit) => {
    if (url === "/api/settings") return settings();
    if (url === "/api/payment-accounts") return reply({ data: accounts });
    return reply({ data: init?.method ? {} : [] });
  });
});

const vat = () => screen.getByRole("checkbox", { name: /Apply VAT/ });

async function open() {
  render(
    <ToastProvider>
      <InvoicesScreen first={null} />
    </ToastProvider>
  );
  await waitFor(() => expect(api).toHaveBeenCalledWith("/api/settings"));
  await openForm();
}

async function openForm() {
  fireEvent.click(screen.getAllByRole("button", { name: "New invoice" })[0]);
  await screen.findByRole("checkbox", { name: /Apply VAT/ });
}

async function create() {
  api.mock.calls.length = 0;
  fireEvent.change(screen.getByLabelText(/^Client name/), { target: { value: "Test Client" } });
  // Phones and desktops each get their own row of fields for the same line.
  fireEvent.change(screen.getAllByPlaceholderText("Description")[0], { target: { value: "Styling" } });
  fireEvent.change(screen.getAllByPlaceholderText("0.00")[0], { target: { value: "100,000" } });
  fireEvent.click(screen.getByRole("button", { name: "Create invoice" }));
  await waitFor(() => expect(screen.queryByRole("checkbox", { name: /Apply VAT/ })).not.toBeInTheDocument());
  const [, init] = api.mock.calls.find(([, options]) => options?.method === "POST")!;
  sent = JSON.parse(init.body);
  return sent.items as { vat: boolean }[];
}

it("adds VAT to every new invoice when Settings says so", async () => {
  await open();
  await waitFor(() => expect(vat()).toBeChecked());
  expect(await create()).toEqual([{ description: "Styling", quantity: 1, unitPrice: 100000, vat: true }]);
});

it("leaves VAT off one invoice, then adds it to the next", async () => {
  await open();
  await waitFor(() => expect(vat()).toBeChecked());
  fireEvent.click(vat());
  expect((await create())[0].vat).toBe(false);
  await openForm();
  expect(vat()).toBeChecked();
});

it("starts without VAT when the setting is off", async () => {
  settings = () => reply({ data: { invoiceAddVat: false } });
  await open();
  expect(vat()).not.toBeChecked();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("makes an invoice in pounds, without the accounts ticked for naira", async () => {
  accounts = [
    { id: "ngn-1", label: "Naira one", type: "bank", currency: "NGN", active: true },
    { id: "ngn-2", label: "Naira two", type: "bank", currency: "NGN", active: true },
    { id: "gbp-1", label: "Pounds", type: "wise", currency: "GBP", active: true }
  ];
  await open();
  fireEvent.click(await screen.findByRole("checkbox", { name: /Naira one/ }));
  fireEvent.change(screen.getByLabelText("Currency"), { target: { value: "GBP" } });
  expect(screen.getByRole("checkbox", { name: /Pounds/ })).toBeChecked();
  await create();
  expect(sent).toMatchObject({ currency: "GBP" });
  expect(sent).not.toHaveProperty("paymentAccountIds");
});

it("says so when it can't check the setting", async () => {
  settings = () => reply({}, 500);
  await open();
  expect(await screen.findByText(/Couldn't check your VAT setting/)).toBeInTheDocument();
  fireEvent.click(vat());
  expect(screen.queryByText(/Couldn't check your VAT setting/)).not.toBeInTheDocument();
});

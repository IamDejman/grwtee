import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { ToastProvider } from "@/components/admin/Toast";
import { adminFetch } from "@/lib/adminFetch";
import type { DueRow } from "@/lib/due/rules";
import { DueScreen } from "../DueScreen";

jest.mock("@/lib/adminFetch", () => ({ adminFetch: jest.fn() }));

const api = adminFetch as jest.Mock;
const booking: DueRow = {
  kind: "booking", id: "b1", name: "Ada Test", what: "Contract Styling", lastDay: "2026-03-01", dueOn: "2026-09-01", group: "now", signed: false
};
const agreement: DueRow = { ...booking, kind: "agreement", id: "a1", name: "Bisi Test", what: "Signed agreement", signed: true };

const reply = (json: object, status = 200) => ({ ok: status < 400, status, json: async () => json });
let rows: DueRow[];
let onPost: (url: string, body: Record<string, unknown>) => object;
const posted = () => api.mock.calls.filter(([, init]) => init?.method === "POST").map(([url, init]) => [url, JSON.parse(init.body)]);

beforeEach(() => {
  api.mockReset();
  api.mockImplementation(async (url: string, init?: RequestInit) =>
    init?.method ? onPost(url, JSON.parse(String(init.body))) : reply({ success: true, data: { rows, mfa: false } })
  );
});

const open = async (all: DueRow[]) => {
  rows = all;
  await act(async () => void render(<ToastProvider><DueScreen first={null} /></ToastProvider>));
};
/** The phone list and the desktop table are both in the page; the list comes first. */
const press = (name: string) => act(async () => void fireEvent.click(screen.getAllByRole("button", { name })[0]));
const inDialog = async () => within(await screen.findByRole("dialog"));

it("asks before deleting, then takes the row off the list", async () => {
  await open([booking]);
  onPost = () => reply({ success: true, data: { rows: [] } });
  await press("Delete");
  const dialog = await inDialog();
  expect(dialog.getByText("Ada Test, Contract Styling. Any calendar event goes too. You can't undo this.")).toBeInTheDocument();
  expect(posted()).toEqual([]);
  await act(async () => void fireEvent.click(dialog.getByRole("button", { name: "Delete" })));
  expect(posted()).toEqual([["/api/admin/due", { kind: "booking", id: "b1", action: "delete" }]]);
  expect(screen.getByText("Nothing is due.")).toBeInTheDocument();
});

it("deletes nothing when the owner cancels", async () => {
  await open([booking]);
  await press("Delete");
  const dialog = await inDialog();
  await act(async () => void fireEvent.click(dialog.getByRole("button", { name: "Cancel" })));
  expect(posted()).toEqual([]);
});

it("keeps a row and puts it back", async () => {
  await open([booking]);
  onPost = (_url, { action }) =>
    reply({ success: true, data: { rows: [action === "keep" ? { ...booking, group: "kept", dueOn: "2027-06-27" } : booking] } });
  await press("Keep 6 months");
  await press("Kept 1");
  expect(screen.getAllByText(/27 June 2027/).length).toBeGreaterThan(0);
  expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
  await press("Put back");
  expect(posted().map(([, body]) => body.action)).toEqual(["keep", "put_back"]);
  expect(screen.getByText("Nothing is being kept.")).toBeInTheDocument();
});

it("asks for the password before deleting a signed agreement", async () => {
  await open([agreement]);
  onPost = (_url, { password }) =>
    password === "right" ? reply({ success: true, data: { rows: [] } }) : reply({ success: false, error: "That password isn't right.", code: "wrong" }, 403);
  await press("Delete");
  const dialog = await inDialog();
  expect(dialog.getByText("Delete Bisi Test's signed agreement?")).toBeInTheDocument();
  const enter = async (password: string) => {
    fireEvent.change(dialog.getByLabelText(/Your password/), { target: { value: password } });
    await act(async () => void fireEvent.click(dialog.getByRole("button", { name: "Delete" })));
  };
  await enter("wrong");
  expect(dialog.getByText("That password isn't right.")).toBeInTheDocument();
  await enter("right");
  expect(posted()[1]).toEqual(["/api/admin/due", { kind: "agreement", id: "a1", action: "delete", password: "right" }]);
  expect(screen.getByText("Nothing is due.")).toBeInTheDocument();
});

it("takes only that row off when the list can't be read again", async () => {
  await open([booking, { ...booking, id: "b2", name: "Cora Test" }]);
  onPost = () => reply({ success: true, data: { rows: null } });
  await press("Keep 6 months");
  expect(screen.queryByText("Ada Test")).toBeNull();
  expect(screen.getAllByText("Cora Test").length).toBeGreaterThan(0);
});

it("shows the latest list when a row has changed since", async () => {
  await open([booking]);
  onPost = () => {
    rows = [];
    return reply({ success: false, error: "This has changed since the list loaded. Check it again.", code: "changed" }, 409);
  };
  await press("Keep 6 months");
  expect(screen.getByText("This has changed since the list loaded. Check it again.")).toBeInTheDocument();
  expect(screen.getByText("Nothing is due.")).toBeInTheDocument();
});

it("says when the list can't load", async () => {
  api.mockResolvedValue(reply({ success: false, error: "Something went wrong. Try again." }, 500));
  rows = [];
  await act(async () => void render(<ToastProvider><DueScreen first={null} /></ToastProvider>));
  expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong. Try again.");
  expect(screen.queryByText("Nothing is due.")).toBeNull();
});

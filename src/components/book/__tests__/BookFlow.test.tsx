import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { randomUUID } from "crypto";
import { TextDecoder, TextEncoder } from "util";
import { emptyBrief, type BookBrief } from "@/lib/book/types";
import { BookFlow } from "../BookFlow";

// The flow and the server renderer need these, and jsdom has none of them.
Object.assign(globalThis, { TextEncoder, TextDecoder });
Object.defineProperty(globalThis.crypto, "randomUUID", { value: randomUUID });
Object.assign(SVGElement.prototype, { getComputedTextLength: () => 100, getTotalLength: () => 100, getPointAtLength: () => ({ x: 0, y: 0 }) });
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
const { renderToString } = jest.requireActual<typeof import("react-dom/server")>("react-dom/server.node");

const KEY = "grwtee-book-v2";
const BRIEF: BookBrief = {
  ...emptyBrief("NG"),
  name: "Ada Obi",
  email: "ada@example.com",
  phone: "8031234567",
  services: ["virtual-personal-styling"],
  styles: ["Classic"],
  birthday: { day: "4", month: "5" },
  over18: true,
  addressLine: "12 Marina Road",
  city: "Lagos"
};

const start = (step: string, brief: Partial<BookBrief> = {}) => {
  window.sessionStorage.setItem(KEY, JSON.stringify({ brief: { ...BRIEF, ...brief }, step, clientRef: "ref-1" }));
  return render(<BookFlow initialCountry="NG" minutes={30} />);
};
const saved = () => JSON.parse(window.sessionStorage.getItem(KEY) ?? "null") as { step: string; brief: BookBrief };

beforeEach(() => {
  window.sessionStorage.clear();
  window.scrollTo = jest.fn();
  window.matchMedia = jest.fn(() => ({ matches: false, addListener: jest.fn(), addEventListener: jest.fn(), removeEventListener: jest.fn() })) as unknown as typeof window.matchMedia;
  global.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ success: true, days: [] }) })) as unknown as typeof fetch;
});

describe("BookFlow", () => {
  it("stops a date with too many year digits instead of crashing on it", async () => {
    start("details", { neededBy: "20277-01-05" });
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Check the year.")).toBeInTheDocument();
    expect(saved().step).toBe("details");
  });

  it("shows the review when a stored date can't be read", () => {
    start("review", { neededBy: "20277-01-05" });
    expect(screen.getByRole("heading", { name: "Does this all look right?" })).toBeInTheDocument();
  });

  it("puts an answer back when an edit is left with Back", async () => {
    start("review");
    fireEvent.click(screen.getByRole("button", { name: "Edit address" }));
    const street = await screen.findByDisplayValue("12 Marina Road");
    fireEvent.change(street, { target: { value: "" } });
    expect(saved().brief.addressLine).toBe("");
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    await waitFor(() => expect(saved()).toMatchObject({ step: "review", brief: { addressLine: "12 Marina Road" } }));
  });

  it("takes several services, and asks for a package only with contract styling", async () => {
    start("service", { services: [] });
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Choose at least one service.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: "Personal Shopping" }));
    expect(screen.queryByRole("radio")).toBeNull();
    fireEvent.click(screen.getByRole("checkbox", { name: "Contract Styling" }));
    expect(screen.getAllByRole("radio")).toHaveLength(7);
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Choose a package.")).toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: "Contract Styling, each month" })).toHaveAccessibleDescription("Choose a package.");
    fireEvent.click(screen.getByRole("radio", { name: "10 newly sourced looks" }));
    expect(saved().brief).toMatchObject({ services: ["personal-shopping", "contract-styling"], stylingPackage: "sourced-10" });
    // Unticking the service takes its package with it.
    fireEvent.click(screen.getByRole("checkbox", { name: "Contract Styling" }));
    expect(saved().brief).toMatchObject({ services: ["personal-shopping"], stylingPackage: "" });
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(saved().step).toBe("style"));
  });

  it("asks for a birthday without a year, and stops anyone who isn't 18", async () => {
    start("birthday", { birthday: { day: "29", month: "2" }, over18: false });
    expect(screen.queryByLabelText("Year")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("You need to be 18 or over. Ask a parent or guardian to book for you.")).toBeInTheDocument();
    expect(saved().step).toBe("birthday");
    fireEvent.click(screen.getByRole("checkbox", { name: "I'm 18 or over" }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(saved().step).toBe("address"));
  });

  it("shows the birthday as a day and month on the review", () => {
    start("review");
    expect(screen.getByText("4 May")).toBeInTheDocument();
  });

  it("lists every service on the review, with the package under contract styling", () => {
    start("review", { services: ["personal-shopping", "contract-styling"], stylingPackage: "sourced-10" });
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual(["Personal Shopping", "Contract Styling10 newly sourced looks"]);
  });

  it("offers WhatsApp instead of Google Meet, even when no times are open", async () => {
    start("time");
    expect(screen.getByRole("radio", { name: "Google Meet" })).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: "WhatsApp" }));
    expect(saved().brief.callVia).toBe("whatsapp");
  });

  it("can go back from editing the name", async () => {
    start("review");
    fireEvent.click(screen.getByRole("button", { name: "Edit name" }));
    await waitFor(() => expect(saved().step).toBe("name"));
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    await waitFor(() => expect(saved().step).toBe("review"));
  });

  it.each([
    ["personal-shopping", ["Classic"], "birthday", ["Classic"]],
    ["personal-shopping", ["Classic", "Edgy"], "style", ["Classic"]],
    ["contract-styling", ["Edgy"], "service", []]
  ])("carries over a draft from before several services: %s in %j goes to %s", async (service, styles, step, kept) => {
    const { services: _services, stylingPackage: _package, callVia: _call, birthday, over18: _over18, ...old } = BRIEF;
    window.sessionStorage.setItem("grwtee-book-v1", JSON.stringify({ brief: { ...old, service, styles, birth: { ...birthday, year: "1990" } }, step: "review", clientRef: "ref-1" }));
    render(<BookFlow initialCountry="NG" minutes={30} />);
    await waitFor(() => expect(saved()).toMatchObject({ step, brief: { name: "Ada Obi", services: [service], styles: kept, callVia: "meet", birthday, over18: false } }));
    expect(saved().brief).not.toHaveProperty("service");
    expect(JSON.stringify(saved())).not.toContain("1990");
    expect(window.sessionStorage.getItem("grwtee-book-v1")).toBeNull();
  });

  it("keeps a name typed before the page is running, and can't be submitted until then", async () => {
    const page = <BookFlow initialCountry="NG" minutes={30} />;
    const host = document.createElement("div");
    document.body.append(host);
    host.innerHTML = renderToString(page);
    const name = host.querySelector<HTMLInputElement>("#name")!;
    const button = host.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(button.disabled).toBe(true);
    name.value = "Ada Obi";
    let root: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(host, page);
    });
    expect(button.disabled).toBe(false);
    expect(name.value).toBe("Ada Obi");
    expect(saved().brief.name).toBe("Ada Obi");
    await act(async () => root.unmount());
    host.remove();
  });
});

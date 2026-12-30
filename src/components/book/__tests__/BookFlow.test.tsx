import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { randomUUID } from "crypto";
import { TextDecoder, TextEncoder } from "util";
import { emptyBrief, type BookBrief } from "@/lib/book/types";
import { BookFlow } from "../BookFlow";

jest.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(window.location.search) }));

// The flow and the server renderer need these, and jsdom has none of them.
Object.assign(globalThis, { TextEncoder, TextDecoder });
// Next.js polyfills this one in browsers that lack it.
URL.canParse ??= (url) => {
  try {
    return Boolean(new URL(url));
  } catch {
    return false;
  }
};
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
  city: "Lagos",
  heardFrom: ["Instagram"]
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

  it("takes several services, and asks for a package and occupation only with contract styling", async () => {
    start("service", { services: [] });
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Choose at least one service.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: "Personal Shopping" }));
    expect(screen.queryByRole("radio")).toBeNull();
    expect(screen.queryByLabelText("Occupation")).toBeNull();
    fireEvent.click(screen.getByRole("checkbox", { name: "Contract Styling" }));
    expect(screen.getAllByRole("radio")).toHaveLength(7);
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Choose a package.")).toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: "Contract Styling, each month" })).toHaveAccessibleDescription("Choose a package.");
    fireEvent.click(screen.getByRole("radio", { name: "10 newly sourced looks" }));
    expect(screen.getByLabelText("Occupation")).toHaveAccessibleDescription("Enter your occupation.");
    fireEvent.change(screen.getByLabelText("Occupation"), { target: { value: "Architect" } });
    expect(saved().brief).toMatchObject({ services: ["personal-shopping", "contract-styling"], stylingPackage: "sourced-10", occupation: "Architect" });
    // Unticking the service takes its answers with it.
    fireEvent.click(screen.getByRole("checkbox", { name: "Contract Styling" }));
    expect(saved().brief).toMatchObject({ services: ["personal-shopping"], stylingPackage: "", occupation: "" });
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(saved().step).toBe("style"));
  });

  describe("arriving from a service's Book link", () => {
    const arrive = (service = "wardrobe-revamp") => {
      window.history.replaceState(null, "", `/book?service=${service}&utm_source=ig`);
      return render(<BookFlow initialCountry="NG" minutes={30} />);
    };
    const store = (step: string, brief: Partial<BookBrief> = {}) =>
      window.sessionStorage.setItem(KEY, JSON.stringify({ brief: { ...BRIEF, ...brief }, step, clientRef: "ref-1" }));

    afterEach(() => window.history.replaceState(null, "", "/"));

    it("starts a new brief with the service picked", async () => {
      arrive();
      // Nothing is saved before there's a name, so the address still has to carry it.
      expect(window.location.search).toBe("?service=wardrobe-revamp&utm_source=ig");
      fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Ada Obi" } });
      expect(saved().brief.services).toEqual(["wardrobe-revamp"]);
      expect(window.location.search).toBe("?utm_source=ig");
      fireEvent.click(screen.getByRole("button", { name: "Start" }));
      expect(await screen.findByRole("checkbox", { name: "Wardrobe Revamp (In-person)" })).toBeChecked();
    });

    it("adds it to a saved draft, and shows the review again before a time is picked", () => {
      store("time");
      arrive();
      expect(saved()).toMatchObject({ step: "review", brief: { services: ["virtual-personal-styling", "wardrobe-revamp"] } });
      expect(screen.getByRole("heading", { name: "Does this all look right?" })).toBeInTheDocument();
    });

    it("leaves a draft that already has it alone", () => {
      store("time", { services: ["wardrobe-revamp"] });
      arrive();
      expect(saved()).toMatchObject({ step: "time", brief: { services: ["wardrobe-revamp"] } });
    });

    it("goes back for a package when it's contract styling", () => {
      store("review");
      arrive("contract-styling");
      expect(saved()).toMatchObject({ step: "service", brief: { services: ["virtual-personal-styling", "contract-styling"] } });
      expect(screen.getAllByRole("radio")).toHaveLength(7);
    });

    it("leaves it out when it's unticked and the page is opened again", async () => {
      const { unmount } = arrive();
      fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Ada Obi" } });
      fireEvent.click(screen.getByRole("button", { name: "Start" }));
      fireEvent.click(await screen.findByRole("checkbox", { name: "Wardrobe Revamp (In-person)" }));
      unmount();
      render(<BookFlow initialCountry="NG" minutes={30} />);
      expect(screen.getByRole("checkbox", { name: "Wardrobe Revamp (In-person)" })).not.toBeChecked();
      expect(saved()).toMatchObject({ step: "service", brief: { services: [] } });
    });

    it("ignores a service there isn't", () => {
      store("style");
      arrive("hats");
      expect(saved()).toMatchObject({ step: "style", brief: { services: ["virtual-personal-styling"] } });
    });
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

  it("lists every service on the review, with the package under contract styling and the occupation", () => {
    start("review", { services: ["personal-shopping", "contract-styling"], stylingPackage: "sourced-10", occupation: "Architect" });
    expect(screen.getByText("Architect")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual(["Personal Shopping", "Contract Styling10 newly sourced looks"]);
  });

  it("offers a WhatsApp call on the number they give, even when no times are open", async () => {
    start("time");
    expect(screen.getByRole("radio", { name: "Google Meet" })).toBeChecked();
    expect(screen.queryByLabelText("WhatsApp number")).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "WhatsApp call" }));
    expect(saved().brief.callVia).toBe("whatsapp");
    const number = screen.getByLabelText("WhatsApp number");
    expect(number).toHaveValue(BRIEF.phone);
    fireEvent.change(number, { target: { value: "123" } });
    fireEvent.click(await screen.findByRole("button", { name: "Send request" }));
    expect(await screen.findByText("Check your number and country code.")).toBeInTheDocument();
    expect(global.fetch).not.toHaveBeenCalledWith("/api/book", expect.anything());
    // Google Meet doesn't need the number, so the one from the contact step comes back.
    fireEvent.click(screen.getByRole("radio", { name: "Google Meet" }));
    expect(saved().brief).toMatchObject({ callVia: "meet", phone: BRIEF.phone });
  });

  it("keeps a wrong number they arrive with in sight, even for Google Meet", async () => {
    start("time", { phone: "123" });
    fireEvent.click(await screen.findByRole("button", { name: "Send request" }));
    expect(await screen.findByText("Check your number and country code.")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Google Meet" })).toBeChecked();
    expect(screen.getByLabelText("WhatsApp number")).toHaveValue("123");
    expect(global.fetch).not.toHaveBeenCalledWith("/api/book", expect.anything());
  });

  it("asks how they heard about GRWTEE, and takes more than one answer", async () => {
    start("heard", { heardFrom: [] });
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Choose at least one.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: "Instagram" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Event" }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(saved().step).not.toBe("heard"));
    expect(saved().brief.heardFrom).toEqual(["Instagram", "Event"]);
  });

  it("asks a saved draft that never answered it", async () => {
    const { heardFrom: _heard, ...old } = BRIEF;
    window.sessionStorage.setItem(KEY, JSON.stringify({ brief: old, step: "review", clientRef: "ref-1" }));
    render(<BookFlow initialCountry="NG" minutes={30} />);
    await waitFor(() => expect(saved().step).toBe("heard"));
  });

  it("asks a saved contract styling draft for its occupation, and leaves other drafts where they were", async () => {
    const { occupation: _occupation, ...old } = BRIEF;
    const restore = (brief: object) => {
      window.sessionStorage.setItem(KEY, JSON.stringify({ brief: { ...old, ...brief }, step: "review", clientRef: "ref-1" }));
      return render(<BookFlow initialCountry="NG" minutes={30} />);
    };
    const other = restore({});
    expect(screen.getByRole("heading", { name: "Does this all look right?" })).toBeInTheDocument();
    expect(screen.queryByText("Occupation")).toBeNull();
    other.unmount();
    restore({ services: ["contract-styling"], stylingPackage: "sourced-10" });
    await waitFor(() => expect(saved()).toMatchObject({ step: "service", brief: { stylingPackage: "sourced-10", occupation: "" } }));
  });

  it("asks for naira or dollars with a budget, and shows it on the review", async () => {
    start("details");
    fireEvent.change(screen.getByLabelText("Budget"), { target: { value: "lots" } });
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Choose naira or dollars.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "$ Dollars" }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Enter the amount in numbers, like 500,000.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Budget"), { target: { value: "2500" } });
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(saved().step).toBe("review"));
    expect(await screen.findByText("$2,500")).toBeInTheDocument();
  });

  it.each([
    ["Instagram", "https://www.instagram.com/Aeluwande"],
    ["Pinterest", "https://www.pinterest.com/Aeluwande"]
  ])("takes a username for %s", async (site, link) => {
    start("details", { inspirationLink: "@Aeluwande" });
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Choose Instagram or Pinterest.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: site }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(saved()).toMatchObject({ step: "review", brief: { inspirationLink: link } }));
  });

  it.each(["Aeluwande", "@", "my board"])("says how to write a link or username: %j", async (inspirationLink) => {
    start("details", { inspirationLink });
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Enter a full link, or a username like @yourname.")).toBeInTheDocument();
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

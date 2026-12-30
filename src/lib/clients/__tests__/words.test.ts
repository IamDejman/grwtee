import { addDays, clockOf, isSoon, momentOf, namedDay, reminderAt, timeOf } from "../days";
import { lookSchema, recordSchema, sessionSchema } from "../input";
import { callName, sessionMessage } from "../messages";
import { detailsFrom } from "../prefill";
import { emptyDetails, looksForPdf, looksText } from "../types";

describe("callName", () => {
  it.each([
    ["Ada Obi", "Ada"],
    ["  Folákẹ́   Sample ", "Folákẹ́"],
    ["Mrs Obi", "Mrs Obi"],
    ["Dr. Ada Obi", "Dr. Ada Obi"],
    ["Chief", "Chief"],
    ["", ""]
  ])("greets %j as %j", (name, called) => expect(callName(name)).toBe(called));
});

describe("detailsFrom", () => {
  const blank = {
    phone: "+2348030000001", service: "contract-styling", services: [], stylingPackage: null, occupation: null, styleWords: [], heightCm: null, sizeSystem: null,
    topSize: null, bottomSize: null, shoeSize: null, addressLine: null, city: null, region: null, postcode: null, country: null
  };

  it("carries over what the client filled in on the booking form", () => {
    const details = detailsFrom({
      ...blank, services: ["contract-styling", "wardrobe-revamp"], styleWords: ["classic", "bold"], heightCm: 170, sizeSystem: "UK",
      topSize: "12", shoeSize: "40", addressLine: "1 Example Close", city: "Lagos", country: "NG"
    });
    expect(details).toMatchObject({ likes: "classic, bold", services: ["contract-styling", "wardrobe-revamp"], sizes: { top: "UK 12", bottom: "", shoe: "UK 40" } });
    expect(details.phone).toMatch(/803 000 0001/);
    expect(details.address).toContain("1 Example Close");
    expect(details.sizes.height).toContain("170");
  });

  it("puts the package and occupation in the notes", () => {
    expect(detailsFrom({ ...blank, stylingPackage: "sourced-10", occupation: "Architect" }).notes).toBe("10 newly sourced looks\nOccupation: Architect");
    expect(detailsFrom({ ...blank, stylingPackage: "sourced-10" }).notes).toBe("10 newly sourced looks");
  });

  it("copes with a booking that has only the basics", () => {
    expect(detailsFrom(blank)).toEqual({ ...emptyDetails(), phone: expect.any(String), services: ["contract-styling"] });
  });
});

describe("recordSchema", () => {
  const body = { rev: 1, name: "  Ada   Testwell ", email: "", details: emptyDetails() };

  it("tidies the name and takes a client with no email", () => {
    expect(recordSchema.parse(body)).toMatchObject({ name: "Ada Testwell", email: null });
  });

  it("keeps the services in the form's order, each once, without any the site has dropped", () => {
    const services = ["physical-styling", "gone", "wardrobe-revamp", "physical-styling"];
    expect(recordSchema.parse({ ...body, details: { ...body.details, services } }).details.services).toEqual(["wardrobe-revamp", "physical-styling"]);
  });

  it.each([
    ["a blank name", { name: " " }],
    ["half an email", { email: "ada@" }],
    ["no looks at all as a number", { details: { ...emptyDetails(), looks: 0 } }]
  ])("refuses %s", (_what, over) => expect(recordSchema.safeParse({ ...body, ...over }).success).toBe(false));
});

describe("lookSchema", () => {
  it.each(["2026-02-30", "27/12/2026", "0202-12-27", ""])("refuses %j as a day", (day) =>
    expect(lookSchema.safeParse({ day, title: "", note: "" }).success).toBe(false)
  );
  it("takes a look with no words yet", () => expect(lookSchema.parse({ day: "2026-12-27", title: " ", note: "" }).title).toBe(""));
});

describe("looks in words and in the PDF", () => {
  it.each([
    [{ looks: 20, monthly: true }, "20 looks a month"],
    [{ looks: 1, monthly: false }, "1 look"],
    [{ looks: null, monthly: true }, ""]
  ])("says %j as %j", (agreed, said) => expect(looksText(agreed)).toBe(said));

  it("leaves out the oldest looks, whole, when there are too many photos for one file", () => {
    const look = (photos: number) => ({ photos: Array.from({ length: photos }, (_, i) => ({ id: String(i), width: 1, height: 1 })) });
    const looks = [...Array.from({ length: 19 }, () => look(6)), look(5), look(4)];
    expect(looksForPdf(looks)).toHaveLength(20);
    expect(looksForPdf(looks.slice(0, 20))).toHaveLength(20);
  });
});

describe("sessionSchema", () => {
  const session = { kind: "physical-styling", day: "2026-12-28", time: "10:00", place: " Palms Mall,  Lekki " };

  it("takes a session, tidying the place", () => expect(sessionSchema.parse(session)).toEqual({ ...session, place: "Palms Mall, Lekki" }));

  it.each([{ kind: "consultation" }, { day: "2026-02-30" }, { time: "24:00" }, { time: "9:00" }, { time: "" }])("refuses %j", (wrong) =>
    expect(sessionSchema.safeParse({ ...session, ...wrong }).success).toBe(false)
  );
});

describe("days and times in Lagos", () => {
  const at = (iso: string) => new Date(iso);

  it.each([
    ["00:00", "12 AM"],
    ["09:05", "9:05 AM"],
    ["10:00", "10 AM"],
    ["12:00", "12 PM"],
    ["14:30", "2:30 PM"],
    ["23:59", "11:59 PM"]
  ])("reads %s as %s, and back again for the form", (time, said) => {
    const moment = momentOf("2026-12-28", time);
    expect(timeOf(moment)).toBe(said);
    expect(clockOf(moment)).toBe(time);
  });

  it("is an hour ahead of UTC", () => expect(momentOf("2026-12-28", "00:30")).toEqual(at("2026-12-27T23:30:00Z")));

  it("counts over the end of a month and a year", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });

  it("gives the year only when it isn't this one there", () => {
    expect(namedDay("2026-12-28", at("2026-12-27T12:00:00Z"))).toBe("Monday 28 December");
    expect(namedDay("2027-01-01", at("2026-12-31T22:59:00Z"))).toBe("Friday 1 January 2027");
    expect(namedDay("2027-01-01", at("2026-12-31T23:00:00Z"))).toBe("Friday 1 January");
  });

  it("reminds at 8 in the morning the day before", () => {
    const session = momentOf("2026-12-28", "00:30");
    expect(reminderAt(session)).toEqual(at("2026-12-27T07:00:00Z"));
    expect(isSoon(session, at("2026-12-27T06:59:59Z"))).toBe(false);
    expect(isSoon(session, at("2026-12-27T07:00:00Z"))).toBe(true);
    expect(isSoon(session, session)).toBe(false);
  });
});

describe("sessionMessage", () => {
  const now = new Date("2026-12-27T12:00:00Z");
  const told = (day: string) => ({ kind: "wardrobe-revamp" as const, startsAt: momentOf(day, "10:00"), place: "" });

  it.each([
    ["2026-12-27", "Hi Ada, Tee is going to be with you today at 10 AM for your wardrobe revamp, as discussed."],
    ["2026-12-28", "Hi Ada, Tee is going to be with you tomorrow, Monday 28 December, at 10 AM for your wardrobe revamp, as discussed."],
    ["2027-01-08", "Hi Ada, Tee is going to be with you on Friday 8 January 2027 at 10 AM for your wardrobe revamp, as discussed."]
  ])("names the day, %s", (day, message) => expect(sessionMessage("Ada Obi", told(day), now)).toBe(message));

  it("keeps a title, and says where when it isn't their home", () => {
    const message = sessionMessage("Mrs Obi", { ...told("2026-12-28"), kind: "physical-styling", place: "Palms Mall, Lekki" }, now);
    expect(message).toMatch(/^Hi Mrs Obi, .* for your styling session, as discussed\.\nPlace: Palms Mall, Lekki$/);
  });
});

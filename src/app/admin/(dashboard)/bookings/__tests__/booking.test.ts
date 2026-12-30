import {
  birthdayLabel,
  bookingBirthday,
  bookingCity,
  csvCell,
  daysToBirthday,
  formatAddress,
  heightLabel,
  isUpcoming,
  sizesLabel,
  servicesLabel,
  toCsv,
  webLink,
  type Booking
} from "../booking";

const booking: Booking = {
  id: "b1",
  createdAt: "2026-12-20T09:00:00.000Z",
  name: "Ada Obi",
  email: "ada@example.com",
  phone: "+2348031234567",
  service: "personal-shopping",
  message: "Something for a wedding",
  status: "confirmed",
  clientRef: "ref-1",
  services: ["personal-shopping", "contract-styling"],
  stylingPackage: "sourced-10",
  occupation: "Architect",
  callVia: "whatsapp",
  heardFrom: ["Instagram", "Referral"],
  styleWords: ["Classic", "Sexy"],
  heightCm: 168,
  sizeSystem: "UK",
  topSize: "12",
  bottomSize: "14",
  shoeSize: "6",
  birthday: "03-12",
  dateOfBirth: null,
  addressLine: "5 Secret Street",
  city: "Lagos",
  region: "Lagos State",
  postcode: "101233",
  country: "NG",
  neededBy: "2027-02-01T00:00:00.000Z",
  budget: "=1+1",
  inspirationLink: "https://example.com/look",
  timezone: "Europe/London",
  slotStart: "2027-01-04T12:00:00.000Z",
  heldSlot: "2027-01-04T12:00:00.000Z",
  meetUrl: "https://meet.google.com/abc"
};

/** What a request from before the /book flow looks like. */
const old: Booking = {
  ...booking,
  message: JSON.stringify({ city: "Abuja", additionalNotes: "" }),
  clientRef: null,
  services: [],
  stylingPackage: null,
  occupation: null,
  callVia: "meet",
  styleWords: [],
  heightCm: null,
  sizeSystem: null,
  topSize: null,
  bottomSize: null,
  shoeSize: null,
  birthday: null,
  dateOfBirth: null,
  addressLine: null,
  city: null,
  region: null,
  postcode: null,
  country: null,
  neededBy: null,
  budget: null,
  inspirationLink: null,
  timezone: null,
  slotStart: null,
  heldSlot: null,
  meetUrl: null
};

describe("birthday countdown", () => {
  const on = (iso: string) => new Date(`${iso}T12:00:00Z`);

  it.each([
    ["today", "03-12", "2026-03-12", 0],
    ["later this month", "03-12", "2026-03-01", 11],
    ["yesterday, so next year", "03-12", "2026-03-13", 364],
    ["over the new year", "01-05", "2026-12-26", 10],
    ["29 February in a leap year", "02-29", "2028-02-20", 9],
    ["29 February in another year, on the 28th", "02-29", "2027-02-20", 8],
    ["29 February once the 28th has gone, into a leap year", "02-29", "2027-03-01", 365]
  ])("counts a birthday %s", (_label, birthday, today, days) => {
    expect(daysToBirthday(birthday, on(today))).toBe(days);
  });

  it("reads the day and month of an older booking's date of birth", () => {
    expect(bookingBirthday(booking)).toBe("03-12");
    expect(bookingBirthday({ birthday: null, dateOfBirth: "1996-02-29T00:00:00.000Z" })).toBe("02-29");
    expect(bookingBirthday(old)).toBeNull();
  });

  it("goes by the day in Lagos, not UTC", () => {
    // 23:30 UTC on the 11th is already the 12th in Lagos.
    expect(daysToBirthday("03-12", new Date("2026-03-11T23:30:00Z"))).toBe(0);
  });

  it("only speaks up within 30 days", () => {
    expect(birthdayLabel("01-25", on("2026-12-26"))).toBe("Birthday in 30 days");
    expect(birthdayLabel("01-26", on("2026-12-26"))).toBeNull();
    expect(birthdayLabel("12-27", on("2026-12-26"))).toBe("Birthday in 1 day");
    expect(birthdayLabel("12-26", on("2026-12-26"))).toBe("Birthday today");
  });
});

describe("CSV export", () => {
  it.each(["=HYPERLINK(1)", "+234", "-1", "@SUM(A1)", " =1+1", "\t=1", "\rx"])("defuses %j", (value) => {
    expect(csvCell(value)).toBe(`"'${value}"`);
  });

  it("leaves ordinary values alone and escapes quotes", () => {
    expect(csvCell("Ada Obi-Smith")).toBe('"Ada Obi-Smith"');
    expect(csvCell('5\'6" tall')).toBe('"5\'6"" tall"');
    expect(csvCell(168)).toBe('"168"');
    expect(csvCell(null)).toBe('""');
  });

  it("adds the brief and the Lagos consultation time, without birthday or street address", () => {
    const [header, row] = toCsv([booking]).split("\n");
    const cells = Object.fromEntries(header.split(",").map((name, i) => [name, row.slice(1, -1).split('","')[i]]));
    expect(cells).toMatchObject({
      phone: "'+2348031234567",
      consultationLagos: "2027-01-04 13:00",
      service: "personal-shopping, contract-styling",
      package: "10 newly sourced looks",
      occupation: "Architect",
      call: "WhatsApp",
      heardFrom: "Instagram, Referral",
      styles: "Classic, Sexy",
      heightCm: "168",
      neededBy: "2027-02-01",
      budget: "'=1+1",
      city: "Lagos",
      timezone: "Europe/London"
    });
    for (const secret of ["1994", "Secret Street", "101233"]) expect(row).not.toContain(secret);
  });

  it("copes with a request from before the /book flow", () => {
    const [header, row] = toCsv([{ ...old, message: "Hello" }]).split("\n");
    expect(row.split('","')).toHaveLength(header.split(",").length);
    expect(toCsv([old])).toContain(',"Abuja",');
  });
});

describe("details", () => {
  it("words the brief", () => {
    expect(servicesLabel(booking)).toBe("Personal Shopping, Contract Styling");
    expect(servicesLabel(old)).toBe("Personal Shopping");
    expect(heightLabel(168)).toBe("168 cm (5 ft 6 in)");
    expect(heightLabel(182)).toBe("182 cm (6 ft 0 in)");
    expect(sizesLabel(booking)).toBe("Top 12, bottom 14, shoe 6 (UK)");
    expect(sizesLabel({ ...booking, topSize: null, bottomSize: null })).toBe("Shoe 6 (UK)");
    expect(formatAddress(booking)).toBe("5 Secret Street\nLagos\nLagos State 101233\nNigeria");
  });

  it("is empty for a request from before the /book flow", () => {
    expect(sizesLabel(old)).toBe("");
    expect(sizesLabel({ ...old, sizeSystem: "UK" })).toBe("");
    expect(formatAddress(old)).toBe("");
    expect(bookingCity(old)).toBe("Abuja");
  });

  it("only links to web addresses", () => {
    expect(webLink("https://example.com/look")).toBe("https://example.com/look");
    expect(webLink("javascript:alert(1)")).toBeNull();
    expect(webLink(" https://example.com")).toBeNull();
    expect(webLink(null)).toBeNull();
  });

  it("counts a live consultation as upcoming until it is 30 minutes in", () => {
    const start = Date.parse("2027-01-04T12:00:00.000Z");
    expect(isUpcoming(booking, start + 29 * 60_000)).toBe(true);
    expect(isUpcoming(booking, start + 31 * 60_000)).toBe(false);
    expect(isUpcoming({ ...booking, status: "cancelled" }, start - 60_000)).toBe(false);
    expect(isUpcoming({ ...booking, status: "completed" }, start - 60_000)).toBe(false);
    expect(isUpcoming(old, start)).toBe(false);
  });
});

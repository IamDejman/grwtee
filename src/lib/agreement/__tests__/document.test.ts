import {
  acksOf, changesBetween, fieldsOf, isPerClient, parseDocument, parseInline, rolesOf, showValue, templateProblem, withDefaults
} from "../document";

const BODY = [
  "# SAMPLE AGREEMENT",
  "= **{{client_name}}**",
  "---",
  "Made this {{effective_date}} (the **Effective Date**)",
  "## 1. TERMS",
  "1.1\tUp to {{hours=4}} hours.",
  "[ack] 1.2\t**Photos.** The client agrees.",
  "A.\tWrite to {{client_email}}.",
  "[sign:stylist]",
  "[sign:client]",
  "[sign:client_witness]"
].join("\n");

describe("agreement markup", () => {
  it("reads each kind of line", () => {
    expect(parseDocument(BODY).map((b) => b.type)).toEqual([
      "title", "center", "break", "text", "heading", "clause", "clause", "clause", "sign", "sign", "sign"
    ]);
  });

  it("keeps clause numbers apart from their text, and marks the ones to tick", () => {
    const clause = parseDocument(BODY).find((b) => b.type === "clause" && b.ack);
    expect(clause).toEqual({
      type: "clause",
      number: "1.2",
      ack: true,
      content: [{ text: "Photos.", bold: true }, { text: " The client agrees.", bold: false }]
    });
    expect(acksOf(parseDocument(BODY))).toEqual(["1.2"]);
  });

  it("splits blanks and bold out of a line", () => {
    expect(parseInline("a **b {{c}}** d")).toEqual([
      { text: "a ", bold: false },
      { text: "b ", bold: true },
      { key: "c", bold: true },
      { text: " d", bold: false }
    ]);
  });

  it("treats an unpaired ** as text", () => {
    expect(parseInline("5 ** 3")).toEqual([{ text: "5 ", bold: false }, { text: "** 3", bold: false }]);
  });

  it("lists each blank once, with its default", () => {
    expect(fieldsOf(BODY + "\n{{hours}}")).toEqual([
      { key: "client_name", label: "Client's full name", fallback: "", choices: [] },
      { key: "effective_date", label: "Effective date", fallback: "", choices: [] },
      { key: "hours", label: "Hours", fallback: "4", choices: [] },
      { key: "client_email", label: "Client's email", fallback: "", choices: [] }
    ]);
  });

  it("reads the answers a blank can have", () => {
    const line = "For {{first_package:10 Looks | 5 + 5 Looks|}}.";
    expect(fieldsOf(line)).toEqual([{ key: "first_package", label: "First package", fallback: "", choices: ["10 Looks", "5 + 5 Looks"] }]);
    expect(parseInline(line)).toEqual([{ text: "For ", bold: false }, { key: "first_package", bold: false }, { text: ".", bold: false }]);
    expect(templateProblem(`${BODY}\n${line}`)).toBeNull();
  });

  it("takes the signers from the signature blocks", () => {
    expect(rolesOf(parseDocument(BODY))).toEqual(["stylist", "client", "client_witness"]);
  });
});

describe("templateProblem", () => {
  it("accepts a complete template", () => expect(templateProblem(BODY)).toBeNull());

  it.each([
    [BODY.replace("[sign:client]", ""), "Add a [sign:client] line"],
    [BODY + "\n[sign:stylist]", "[sign:stylist] is there twice"],
    [BODY + "\n[sign:lawyer]", "[sign:lawyer] isn't a signer"],
    [BODY.replace("{{client_email}}", "us"), "Add {{client_email}}"],
    [BODY + "\nA fee of [10] percent", "This gap still needs"],
    [BODY + "\nSigned ______", "This gap still needs"],
    [BODY + "\n[ack] 1.2\tAgain", "numbered 1.2"],
    [BODY + "\n{{Bad Key}}", "isn't written correctly"],
    [BODY + "\n{{open", "isn't written correctly"]
  ])("explains what is wrong", (body, message) => {
    expect(templateProblem(body)).toContain(message);
  });
});

describe("showValue", () => {
  it.each([
    ["2026-12-01", "1st day of December 2026"],
    ["2026-12-12", "12th day of December 2026"],
    ["2026-12-23", "23rd day of December 2026"]
  ])("writes %s out in full", (value, text) => expect(showValue("effective_date", value)).toBe(text));

  it("leaves everything else alone", () => expect(showValue("hours", "2026-12-01")).toBe("2026-12-01"));
});

describe("changesBetween", () => {
  const values = { client_name: "Ada", hours: "4", effective_date: "", client_email: "ada@example.com" };
  const before = { body: BODY, values };
  const after = (body: string, now = values) => {
    const { added, removed } = changesBetween(before, { body, values: now });
    const blocks = parseDocument(body);
    return { added: added.map((i) => blocks[i]), removed, blocks };
  };

  it("says nothing about the same text", () => {
    expect(changesBetween(before, before)).toEqual({ added: [], removed: [] });
  });

  it("shows a new value beside the old one", () => {
    const { added, removed, blocks } = after(BODY, { ...values, hours: "6" });
    expect(added).toEqual([expect.objectContaining({ number: "1.1" })]);
    expect(removed).toEqual([{ at: blocks.indexOf(added[0]), text: expect.stringContaining("Up to 4 hours.") }]);
  });

  it("marks only the paragraph that was added, not the ones it pushed down", () => {
    const { added, removed } = after(BODY.replace("A.\t", "1.3\tA new clause.\nA.\t"));
    expect(added).toEqual([expect.objectContaining({ number: "1.3" })]);
    expect(removed).toEqual([]);
  });

  it("shows a paragraph that was taken out, where it used to be", () => {
    const { added, removed, blocks } = after(BODY.replace("1.1\tUp to {{hours=4}} hours.\n", ""));
    expect(added).toEqual([]);
    expect(removed).toEqual([{ at: expect.any(Number), text: expect.stringContaining("Up to 4 hours.") }]);
    expect(blocks[removed[0].at]).toMatchObject({ number: "1.2" });
  });

  it("shows a clause that moved under another one", () => {
    const { added, removed } = after(
      BODY.replace("A.\tWrite to {{client_email}}.\n", "").replace("1.1\t", "A.\tWrite to {{client_email}}.\n1.1\t")
    );
    expect(added).toHaveLength(1);
    expect(removed).toHaveLength(1);
  });

  it("shows that a clause no longer needs its own tick", () => {
    const { added, removed } = after(BODY.replace("[ack] ", ""));
    expect(added).toEqual([expect.objectContaining({ number: "1.2" })]);
    expect(removed).toHaveLength(1);
  });

  it("names a signer who was dropped, after the last paragraph too", () => {
    const { removed, blocks } = after(BODY.replace("\n[sign:client_witness]", ""));
    expect(removed).toEqual([{ at: blocks.length, text: "Signature: Client's witness" }]);
  });

  it("mentions new numbers only when nothing else changed", () => {
    expect(after(BODY.replace("1.2\t", "1.3\t")).added).toEqual([expect.objectContaining({ number: "1.3" })]);
    const both = after(BODY.replace("1.2\t", "1.3\t").replace("A.\t", "1.4\tNew.\nA.\t"));
    expect(both.added).toEqual([expect.objectContaining({ number: "1.4" })]);
  });
});

describe("filling in the template", () => {
  it("changes only the blanks it's given", () => {
    const filled = withDefaults(BODY, { hours: " 6 ", client_name: "" });
    expect(filled).toBe(BODY.replace("{{hours=4}}", "{{hours=6}}"));
    expect(withDefaults(BODY, { hours: "" })).toContain("{{hours}}");
  });

  it("can't break the text around a blank", () => {
    const filled = withDefaults(BODY, { hours: "**{{6}}** $& $1" });
    expect(filled).toContain("{{hours=6 $& $1}}");
    expect(templateProblem(filled)).toBeNull();
  });

  it("keeps the answers a blank can have", () => {
    const body = "{{first_package:10 Looks|20 Looks}}";
    expect(withDefaults(body, { first_package: "10 Looks" })).toBe(body);
  });

  it("leaves names, dates and choices to each client's own agreement", () => {
    const fields = fieldsOf("{{client_name}} {{effective_date}} {{first_package:10 Looks|20 Looks}} {{bank_name}} {{stylist_name=T}}");
    expect(fields.map(isPerClient)).toEqual([true, true, true, false, false]);
  });
});

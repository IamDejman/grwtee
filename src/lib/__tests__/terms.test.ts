/** @jest-environment node */
import { GET } from "@/app/api/terms/pdf/route";
import { TERMS } from "@/lib/terms";

const text = TERMS.flatMap(({ title, blocks }) => [title, ...blocks.flat()]).join("\n");

describe("terms", () => {
  it("points to the right sections", () => {
    expect(TERMS[4].title).toBe("Sourcing");
    expect(TERMS[8].title).toBe("Moving or missing a session");
    expect(new Set(text.match(/section \d+/g))).toEqual(new Set(["section 5", "section 9"]));
  });

  it("only uses characters the PDF font has", () => {
    expect(text).toMatch(/^[\x20-\x7E\n]*$/);
  });

  it("makes the PDF", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(Buffer.from(await res.arrayBuffer()).subarray(0, 5).toString()).toBe("%PDF-");
  });
});

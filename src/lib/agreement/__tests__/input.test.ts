/** @jest-environment node */
import { markSchema } from "../input";

const drawn = (lines: number[][]) => ({ kind: "drawn", w: 600, h: 200, lines });
const accepts = (mark: unknown) => markSchema.safeParse(mark).success;

describe("signatures", () => {
  it("takes a drawn or a typed one", () => {
    expect(accepts(drawn([[10, 10, 60, 40, 120, 12]]))).toBe(true);
    expect(accepts({ kind: "typed", text: "Ada Obi" })).toBe(true);
  });

  it.each([
    ["nothing", []],
    ["a dot", [[10, 10, 11, 11]]],
    ["half a point", [[10, 10, 60]]],
    ["a point outside the box", [[10, 10, 700, 40]]],
    ["something that isn't a number", [[10, 10, Number.NaN, 40]]],
    ["far too many points", [Array.from({ length: 9000 }, (_, i) => i % 200)]]
  ])("refuses %s", (_, lines) => expect(accepts(drawn(lines))).toBe(false));

  it("refuses a blank name", () => expect(accepts({ kind: "typed", text: "  " })).toBe(false));

  it("takes an uploaded one, as a small PNG only", () => {
    const image = { kind: "image", w: 300, h: 120, data: "data:image/png;base64,iVBORw0KGgo=" };
    expect(accepts(image)).toBe(true);
    expect(accepts({ ...image, w: 601 })).toBe(false);
    expect(accepts({ ...image, data: "https://example.com/a.png" })).toBe(false);
    expect(accepts({ ...image, data: "data:image/svg+xml;base64,PHN2Zz4=" })).toBe(false);
    expect(accepts({ ...image, data: `data:image/png;base64,${"A".repeat(400_000)}` })).toBe(false);
  });
});

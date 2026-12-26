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
});

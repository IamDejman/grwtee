/** @jest-environment node */
import { keepInk } from "../ink";

const [width, height] = [400, 200];

/** Paper lit by `paper`, with a pen line from x 100 to 300 around y 100 when `pen` is set. */
const photo = (paper: (x: number) => number, pen: boolean) => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const ink = pen && x >= 100 && x <= 300 && Math.abs(y - 100) <= 2;
      const light = paper(x) * (ink ? 0.3 : 1);
      data.set([light, light, light, 255], (y * width + x) * 4);
    }
  }
  return { data, width, height };
};
const alpha = ({ data }: { data: Uint8ClampedArray }, x: number, y: number) => data[(y * width + x) * 4 + 3];

it("keeps the pen and clears the paper, even where a shadow falls", () => {
  const picture = photo((x) => 240 - x * 0.35, true);
  expect(keepInk(picture)).toEqual({ x: 94, y: 92, w: 213, h: 17 });
  expect(alpha(picture, 200, 100)).toBe(255);
  expect([alpha(picture, 10, 10), alpha(picture, 390, 190)]).toEqual([0, 0]);
});

it("finds nothing on a blank page", () => {
  expect(keepInk(photo(() => 230, false))).toBeNull();
  expect(keepInk(photo((x) => 240 - x * 0.35, false))).toBeNull();
});

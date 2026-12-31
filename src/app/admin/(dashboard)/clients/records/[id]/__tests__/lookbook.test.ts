import type { LookView } from "@/lib/clients/types";
import { firstPick, pagesIn, titleFor, titleSize, toBlob, toggle } from "../lookbook";

const look = (id: string, day: string, photos = 1): LookView => ({
  id, day, title: "", note: "", links: [], photos: Array.from({ length: photos }, (_, i) => ({ id: `${id}${i}`, width: 3, height: 4 }))
});

it("starts with the newest month, as far as a lookbook goes", () => {
  expect(firstPick([look("a", "2026-12-20"), look("b", "2026-12-02"), look("c", "2026-11-30")])).toEqual(["a", "b"]);
  const many = Array.from({ length: 12 }, (_, i) => look(`l${i}`, "2026-12-01", 6));
  expect(pagesIn(many, firstPick(many))).toBe(60);
  expect(firstPick([])).toEqual([]);
});

it("puts looks in the order they're chosen, and takes them out again", () => {
  expect(toggle(["b"], ["a"])).toEqual(["b", "a"]);
  expect(toggle(["b", "a"], ["b"])).toEqual(["a"]);
  expect(toggle(["b"], ["a", "b", "c"])).toEqual(["b", "a", "c"]);
  expect(toggle(["c", "b", "a"], ["a", "b"])).toEqual(["c"]);
});

it("names the lookbook after the place, smaller when the name is long", () => {
  expect([titleFor(" Singapore "), titleFor(" ")]).toEqual(["Singapore Lookbook", "Lookbook"]);
  expect(titleSize("Llanfairpwllgwyngyll Lookbook")).toBeLessThan(titleSize("Rome Lookbook"));
});

it("turns a found cover back into a file", async () => {
  const blob = toBlob(`data:image/jpeg;base64,${btoa("a photo")}`);
  expect([blob.type, blob.size]).toEqual(["image/jpeg", 7]);
});

import { linksIn, webAddress, withLinks } from "../links";

const [dress, bag, shoes] = ["dress", "bag", "shoes"].map((name) => `https://shop.example/${name}?id=1&ref=a_b`);

describe("linksIn", () => {
  it.each([
    ["a name, then its link", `DRESS: ${dress} Shop the long dress\nBAG: ${bag}`, [["DRESS", dress], ["BAG", bag]], ""],
    ["a heading above the list", `ADA LOOK LINKS\n\nDress - ${dress}`, [["Dress", dress]], ""],
    ["a name on the line above", `Dress:\n${dress}\n\nBag\n${bag}`, [["Dress", dress], ["Bag", bag]], ""],
    ["a name after the link", `${dress} long dress`, [["long dress", dress]], ""],
    ["a numbered list", `1. *Dress* - ${dress}\n2) Bag ${bag}`, [["Dress", dress], ["Bag", bag]], ""],
    ["messages copied from WhatsApp", `[31/12/2026, 07:17] Tee: Dress ${dress}`, [["Dress", dress]], ""],
    ["two choices on a line", `Shoes: ${shoes} or ${bag}.`, [["Shoes", shoes], ["Shoes", bag]], ""],
    ["a piece without a link", `Dress: ${dress}\nBelt: her own`, [["Dress", dress]], "Belt: her own"]
  ])("reads %s", (_what, text, links, rest) => {
    expect(linksIn(text)).toEqual({ links: links.map(([name, url]) => ({ name, url })), rest });
  });

  it("leaves words without any link as they were", () => {
    expect(linksIn("Belt: her own\nHat")).toEqual({ links: [], rest: "Belt: her own\nHat" });
  });
});

it("only takes web addresses, so a link can't run anything", () => {
  expect(webAddress("www.shop.example/a")).toBe("https://www.shop.example/a");
  for (const bad of ["javascript:alert(1)", "data:text/html,hi", "https://ada@shop.example", "https://localhost/a", "dress"]) expect(webAddress(bad)).toBe("");
});

it("adds each address once", () => {
  const has = [{ name: "Dress", url: dress }];
  expect(withLinks(has, [{ name: "The dress", url: dress }, { name: "Bag", url: bag }])).toEqual([...has, { name: "Bag", url: bag }]);
});

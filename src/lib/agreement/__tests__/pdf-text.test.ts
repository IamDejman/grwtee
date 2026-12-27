import { cannotDraw, runsOf } from "../pdf-text";

const drawnText = (text: string) =>
  runsOf({ text, face: "regular" })
    .map((run) => run.text)
    .join("");

describe("what the PDF can show", () => {
  it.each(["Titilọpẹ Adébọ̀wálé", "₦5,000", "“Quoted” – it’s fine…", "a\u200Bb\u00ADc", "re\u2011sign", "10\u00A0%"])("draws %j", (text) => {
    expect(cannotDraw(text)).toBeNull();
    expect(drawnText(text)).not.toContain("?");
  });

  it("finds the first character it has no letter for", () => {
    expect(cannotDraw("Ada 李 😀")).toBe("李");
    expect(cannotDraw("Ada 😀")).toBe("😀");
  });

  it("draws a non-breaking hyphen as a hyphen and leaves invisible characters out", () => {
    expect(drawnText("re\u2011sign\u200B")).toBe("re-sign");
  });
});

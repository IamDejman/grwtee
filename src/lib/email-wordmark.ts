/** Email apps can't draw the wordmark themselves, so emails carry it as a picture. */

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://grwtee.com").replace(/\/+$/, "");
/** How wide the pictures in public/email are for their height. */
const RATIO = 5.08;

type Tone = "white" | "purple";

/** The name takes the picture's place when pictures are off, small enough to fit in it. */
export function emailWordmark(height: number, tone: Tone, site = SITE): string {
  const type = `font-size:${Math.max(10, Math.round(height * 0.8))}px;line-height:${height}px;letter-spacing:0;`;
  return `<img src="${site}/email/wordmark-${tone}.png" alt="GRWTEE" width="${Math.round(height * RATIO)}" height="${height}" style="border:0;vertical-align:-1px;${type}">`;
}

/** The same HTML, with the wordmark wherever its text names GRWTEE. */
export const emailBranded = (html: string, height: number, tone: Tone, site?: string) =>
  html.split("GRWTEE").join(emailWordmark(height, tone, site));

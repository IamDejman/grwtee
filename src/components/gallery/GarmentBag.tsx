import type { ReactNode } from "react";
import { SIZE, WORDMARK } from "@/lib/wordmark";

/** The bag is drawn in 112ths of its width, which globals.css calls --u. */
const CLOTH =
  "M56 16.5Q58.5 16.5 61 17.6L103 34Q112 37.6 112 47V209Q112 214 107 214H5Q0 214 0 209V47Q0 37.6 9 34L51 17.6Q53.5 16.5 56 16.5Z";
const TOPSTITCH = "M3 54V48Q3 40.4 10.2 37.4L52 20.4M109 54V48Q109 40.4 101.8 37.4L60 20.4M3 55H109";

/** The left edge of the opening while the slider runs down: from the top corner to the slider, 90 below it. */
const EDGE = [
  [6, 0],
  [7, 50],
  [50, 44],
  [56, 90]
] as const;
const HALF = `M${EDGE[0]}C${EDGE[1]} ${EDGE[2]} ${EDGE[3]}`;

/** The front of the bag with that opening cut out of it, 112 wide and 240 long. */
const CUT = (() => {
  const steps = 18;
  const left = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const at = (axis: 0 | 1) =>
      EDGE[0][axis] * (1 - t) ** 3 + 3 * EDGE[1][axis] * t * (1 - t) ** 2 + 3 * EDGE[2][axis] * t * t * (1 - t) + EDGE[3][axis] * t ** 3;
    return [at(0), at(1)];
  });
  const right = left.slice(0, -1).reverse().map(([x, y]) => [112 - x, y]);
  const outline = [[0, 0], ...left, ...right, [112, 0], [112, 240], [0, 240]];
  return `polygon(${outline.map(([x, y]) => `${((x / 112) * 100).toFixed(2)}% ${((y / 240) * 100).toFixed(2)}%`).join(",")})`;
})();

const Zip = ({ d }: { d: string }) => (
  <>
    <path d={d} stroke="#2A1242" strokeWidth="4.6" />
    <path d={d} stroke="#F5CE47" strokeWidth="1.7" strokeDasharray=".8 .8" />
  </>
);

/** Both sides of the bag: the same drawing, mirrored. */
const Mirrored = ({ children }: { children: ReactNode }) => (
  <>
    {children}
    <g transform="matrix(-1 0 0 1 112 0)">{children}</g>
  </>
);

/** A garment bag that unzips over what is in it when the page opens. With nothing in it, it stays closed. */
export function GarmentBag({ children }: { children?: ReactNode }) {
  return (
    <div className={`bag ${children ? "" : "bag-closed"}`}>
      <svg viewBox="0 0 112 214" fill="none" className="bag-layer" aria-hidden="true">
        <path d="M56 18V12C56 7 62.4 6.6 62.4 0.4A6.4 6.4 0 0 0 49.8-1.4" stroke="#2A1242" strokeWidth="1.5" strokeLinecap="round" />
        <path d={CLOTH} fill="#3B1D59" />
        <path d={TOPSTITCH} stroke="#F5CE47" strokeWidth=".7" strokeDasharray="2.2 1.6" />
      </svg>
      <div className="bag-window">{children}</div>
      <svg viewBox="0 0 112 214" fill="none" className="bag-layer" aria-hidden="true">
        <Mirrored>
          <Zip d="M6 58V205Q6 208 9 208H56" />
        </Mirrored>
      </svg>
      <div className="bag-front" aria-hidden="true">
        <div className="bag-fall">
          <div className="absolute inset-0" style={{ clipPath: CUT }}>
            <svg viewBox="0 0 112 150" fill="none" className="bag-print">
              <path d="M0 0H112V150H0Z" fill="#3B1D59" />
              <path d="M51 0V150M61 0V150" stroke="#F5CE47" strokeWidth=".7" strokeDasharray="2.2 1.6" />
              <Zip d="M56 0V150" />
              <path
                d={WORDMARK}
                fill="#F5F3E7"
                transform={`translate(97 10) rotate(90) scale(${(130 / SIZE.width).toFixed(4)})`}
              />
            </svg>
          </div>
          <svg viewBox="0 0 112 240" fill="none" className="absolute inset-0 h-full w-full">
            <Mirrored>
              <Zip d={HALF} />
            </Mirrored>
          </svg>
        </div>
      </div>
      <svg viewBox="-8 -5 16 26" className="bag-slider" aria-hidden="true">
        <path d="M-1.7 5.5H1.7L2.3 17.5Q2.3 19 .8 19H-.8Q-2.3 19-2.3 17.5Z" fill="#F5CE47" stroke="#2A1242" strokeWidth=".7" />
        <path d="M-3.6-3.6H3.6L2.6 4.2Q2.4 5.4 1.2 5.4H-1.2Q-2.4 5.4-2.6 4.2Z" fill="#F5CE47" stroke="#2A1242" strokeWidth=".7" />
        <path d="M0-1.8V6.6" stroke="#2A1242" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    </div>
  );
}

import type { StyleWord } from "@/lib/book/types";

export interface Fabric {
  id: string;
  /** Colour under the weave, also used for the pressed edges. */
  base: string;
  /** Top-stitching that shows on this cloth. */
  stitch: string;
}

export const FABRICS: Record<StyleWord, Fabric> = {
  Classic: { id: "cloth-herringbone", base: "#34415A", stitch: "#A9B6CE" },
  Chic: { id: "cloth-tweed", base: "#E8D2D8", stitch: "#2B2430" },
  Minimalist: { id: "cloth-poplin", base: "#EAE6DD", stitch: "#A79F8F" },
  Bohemian: { id: "cloth-paisley", base: "#8F3B24", stitch: "#F2C879" },
  Eclectic: { id: "cloth-ankara", base: "#E4581F", stitch: "#FFE08A" },
  Sexy: { id: "cloth-lace", base: "#A3123A", stitch: "#F6B8C6" },
  Dramatic: { id: "cloth-sequins", base: "#B78422", stitch: "#FFF0BD" }
};

const petals = [0, 72, 144, 216, 288];

/** One paisley drop, its tip curling to the right. */
const DROP = "M-2 17C-13 17-15 3-7-4C-1-9 6-10 4-18C13-13 14 0 10 9C7 15 3 17-2 17Z";

/** Every cloth as an SVG pattern. Rendered once; anything on the page can fill with url(#id). */
export function FabricDefs() {
  return (
    <svg aria-hidden="true" width="0" height="0" className="absolute">
      <defs>
        <pattern id="cloth-herringbone" width="16" height="8" patternUnits="userSpaceOnUse">
          <rect width="16" height="8" fill="#34415A" />
          <path
            d="M0 4 8-4M0 8 8 0M0 12 8 4M8 0l8 8M8-4l8 8M8 4l8 8"
            stroke="#66758F"
            strokeWidth="1.5"
            fill="none"
          />
        </pattern>

        <pattern id="cloth-tweed" width="22" height="22" patternUnits="userSpaceOnUse">
          <rect width="22" height="22" fill="#E8D2D8" />
          <path d="M0 3h7M11 3h8M4 14h9M16 14h6M3 0v5M3 9v8M14 5v7M14 16v6" stroke="#FFF9F5" strokeWidth="3" strokeLinecap="round" />
          <path d="M0 8.500h5M9 8.500h9M0 19.500h9M14 19.500h5M8.500 0v5M8.500 11v7M19.500 2v8M19.500 15v5" stroke="#C4738A" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M5 5.500h4M16 11h4M1 16.500h3M11 17h3M11 1v3M6 11v3M17 6v2" stroke="#2B2430" strokeWidth="1.8" strokeLinecap="round" />
        </pattern>

        <pattern id="cloth-poplin" width="5" height="5" patternUnits="userSpaceOnUse">
          <rect width="5" height="5" fill="#EAE6DD" />
          <path d="M0 .5h5M.5 0v5" stroke="#DAD4C7" strokeWidth=".6" />
        </pattern>

        <radialGradient id="sequin" cx=".35" cy=".3" r=".8">
          <stop offset="0" stopColor="#FFF3C4" />
          <stop offset=".35" stopColor="#E9BC4E" />
          <stop offset="1" stopColor="#8F5F10" />
        </radialGradient>
        <pattern id="cloth-sequins" width="12" height="16" patternUnits="userSpaceOnUse">
          <rect width="12" height="16" fill="#8F5F10" />
          {[
            [6, 0],
            [0, 8],
            [12, 8],
            [6, 16]
          ].map(([cx, cy]) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="6.4" fill="url(#sequin)" stroke="#7A4F0B" strokeWidth=".5" />
          ))}
          <circle cx="4.4" cy="-1.6" r="1" fill="#FFFFFF" />
          <circle cx="4.4" cy="14.4" r="1" fill="#FFFFFF" />
        </pattern>

        <pattern id="cloth-paisley" width="56" height="64" patternUnits="userSpaceOnUse">
          <rect width="56" height="64" fill="#8F3B24" />
          {[
            [15, 18, 1],
            [43, 50, -1]
          ].map(([x, y, flip]) => (
            <g key={x} transform={`translate(${x} ${y}) scale(${flip} 1)`}>
              <path d={DROP} fill="none" stroke="#F2C879" strokeWidth="2.2" strokeDasharray=".1 4.2" strokeLinecap="round" transform="scale(1.22)" />
              <path d={DROP} fill="#F2C879" />
              <path d={DROP} fill="#1F6A6A" transform="translate(-.4 1.6) scale(.74)" />
              <path d={DROP} fill="#F7EBD3" transform="translate(-.8 3) scale(.46)" />
              <circle cx="-1.5" cy="7" r="3" fill="#8F3B24" />
            </g>
          ))}
          {[
            [43, 16],
            [15, 50]
          ].map(([x, y]) => (
            <g key={x} transform={`translate(${x} ${y})`}>
              {petals.map((a) => (
                <ellipse key={a} cx="0" cy="-4.5" rx="2.4" ry="3.6" transform={`rotate(${a})`} fill="#E58E4E" />
              ))}
              <circle r="1.8" fill="#F7EBD3" />
            </g>
          ))}
        </pattern>

        <pattern id="cloth-lace" width="40" height="40" patternUnits="userSpaceOnUse">
          <rect width="40" height="40" fill="#A3123A" />
          <path d="M0 20h40M20 0v40M0 0l40 40M40 0 0 40" stroke="#3A0A1C" strokeWidth=".9" />
          {[
            [20, 20, 1],
            [0, 0, 0.7],
            [40, 0, 0.7],
            [0, 40, 0.7],
            [40, 40, 0.7]
          ].map(([x, y, s]) => (
            <g key={`${x}-${y}`} transform={`translate(${x} ${y}) scale(${s})`}>
              {petals.map((a) => (
                <ellipse key={a} cx="0" cy="-7" rx="4.2" ry="6" transform={`rotate(${a})`} fill="#1C0A12" />
              ))}
              <circle r="2.6" fill="#F6B8C6" />
            </g>
          ))}
        </pattern>

        <pattern id="cloth-ankara" width="72" height="72" patternUnits="userSpaceOnUse">
          <rect width="72" height="72" fill="#E4581F" />
          <path d="M36 0v72M0 36h72" stroke="#FFC93C" strokeWidth="3" strokeDasharray="4 5" />
          {[
            [36, 36],
            [0, 0],
            [72, 0],
            [0, 72],
            [72, 72]
          ].map(([cx, cy]) => (
            <g key={`${cx}-${cy}`}>
              <circle cx={cx} cy={cy} r="24" fill="#0C5A6B" />
              <circle cx={cx} cy={cy} r="18.5" fill="#FFC93C" />
              <circle cx={cx} cy={cy} r="13" fill="#B01E48" />
              <circle cx={cx} cy={cy} r="7.5" fill="#FFF4DA" />
              <circle cx={cx} cy={cy} r="3.4" fill="#0C5A6B" />
              <circle cx={cx} cy={cy} r="21.2" fill="none" stroke="#FFF4DA" strokeWidth="2.6" strokeDasharray="1 5.66" strokeLinecap="round" />
            </g>
          ))}
        </pattern>
      </defs>
    </svg>
  );
}

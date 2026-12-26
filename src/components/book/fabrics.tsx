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
  Minimal: { id: "cloth-poplin", base: "#EAE6DD", stitch: "#A79F8F" },
  Glamorous: { id: "cloth-sequins", base: "#B78422", stitch: "#FFF0BD" },
  Edgy: { id: "cloth-leather", base: "#1B1720", stitch: "#7C728A" },
  Romantic: { id: "cloth-lace", base: "#EDB4C0", stitch: "#FFFFFF" },
  Streetwear: { id: "cloth-denim", base: "#30538F", stitch: "#EE9F3E" },
  Relaxed: { id: "cloth-gingham", base: "#F3F0E6", stitch: "#0D674E" },
  "Bold colour": { id: "cloth-ankara", base: "#E4581F", stitch: "#FFE08A" }
};

const petals = [0, 72, 144, 216, 288];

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

        <pattern id="cloth-leather" width="34" height="34" patternUnits="userSpaceOnUse">
          <rect width="34" height="34" fill="#1B1720" />
          <path d="M0 0 34 34M34 0 0 34" stroke="#0A080D" strokeWidth="2.4" />
          <path d="M1.5 0 34 32.5M34 1.5 1.5 34" stroke="#4B4356" strokeWidth=".9" />
        </pattern>

        <pattern id="cloth-lace" width="40" height="40" patternUnits="userSpaceOnUse">
          <rect width="40" height="40" fill="#EDB4C0" />
          <path d="M0 20h40M20 0v40M0 0l40 40M40 0 0 40" stroke="#F7D6DC" strokeWidth=".8" />
          {[
            [20, 20, 1],
            [0, 0, 0.7],
            [40, 0, 0.7],
            [0, 40, 0.7],
            [40, 40, 0.7]
          ].map(([x, y, s]) => (
            <g key={`${x}-${y}`} transform={`translate(${x} ${y}) scale(${s})`}>
              {petals.map((a) => (
                <ellipse key={a} cx="0" cy="-7" rx="4.2" ry="6" transform={`rotate(${a})`} fill="#FFF7F8" />
              ))}
              <circle r="2.6" fill="#D9758B" />
            </g>
          ))}
        </pattern>

        <pattern id="cloth-denim" width="6" height="6" patternUnits="userSpaceOnUse">
          <rect width="6" height="6" fill="#30538F" />
          <path d="M-1 5 5-1M1 7 7 1" stroke="#6F93CB" strokeWidth="1" />
          <path d="M-1 2 2-1M4 7 7 4" stroke="#234072" strokeWidth=".8" />
        </pattern>

        <pattern id="cloth-gingham" width="24" height="24" patternUnits="userSpaceOnUse">
          <rect width="24" height="24" fill="#F3F0E6" />
          <rect width="12" height="24" fill="#0D674E" opacity=".45" />
          <rect width="24" height="12" fill="#0D674E" opacity=".45" />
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

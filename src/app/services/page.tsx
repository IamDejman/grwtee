import type { CSSProperties } from "react";
import Link from "next/link";
import { darkLabelClass, labelClass } from "@/components/ui/sewn";
import { branded } from "@/components/ui/Wordmark";
import { SERVICES } from "@/lib/book/types";
import { getServicesCached } from "@/lib/cached";
import { GARMENTS, GRID, type Garment } from "./garments";

export const metadata = {
  title: "Styling Services",
  description:
    "Explore premium styling services: virtual personal styling, wardrobe revamp, event styling, vacation styling, photoshoot styling, and more."
};

/** A pattern sheet prints every size in its own line. Here each service has one: on the cover and in its garment's seams. */
const LINES = [undefined, "14 8", "5 7", "0.1 7", "14 7 0.1 7", "14 7 0.1 7 0.1 7", "26 7 7 7"];

/** The garment changes sides down the sheet: every panel on a narrow one, every other pair where two sit side by side. */
const NARROW = ["flex-row", "flex-row-reverse"];
const WIDE = ["xl:flex-row", "xl:flex-row-reverse"];
/** On a phone a long description runs round the garment instead of down a thin column. */
const WRAPPED = ["float-left mr-4", "float-right ml-4"];

const isLong = (s: { description: string }) => s.description.length > 200;

const tidy = (text: string) => branded(text.replace(/\s*—\s*/g, "\u00a0- ").replace(/\bgrwtee\b/gi, "GRWTEE"));

/** Keeps "(In-person)" on one line. */
const unbroken = (name: string) => tidy(name.replace(/\([^)]*\)/g, (aside) => aside.replace(/-/g, "\u2011")));

const bookLink = (slug: string) => (SERVICES.some((s) => s.value === slug) ? `/book?service=${slug}` : "/book");

const CLOTH = { deep: "#2A1242", regal: "#422064", medium: "#5B3D8A", lilac: "#B3A6C6" };

/** The pieces come together as the panel opens. What shows between them is the panel. */
function CutGarment({ garment: { long, pieces }, line }: { garment: Garment; line?: string }) {
  return (
    <svg
      viewBox={`0 0 ${GRID.width} ${GRID.height}`}
      preserveAspectRatio={long ? "xMidYMax" : "xMidYMid"}
      className="absolute inset-0 h-full w-full"
      aria-hidden="true"
    >
      {pieces.map(({ d, cloth, flip, seams, from }, i) => (
        <g key={i} transform={flip && `matrix(-1 0 0 1 ${GRID.width} 0)`}>
          <g
            className={from && "sheet-cut"}
            style={from && ({ "--from": `translate(${from[0]}px, ${from[1]}px) rotate(${from[2]}deg)` } as CSSProperties)}
          >
            <path d={d} fill={CLOTH[cloth]} stroke="var(--ground)" strokeWidth="5" strokeLinejoin="round" paintOrder="stroke" />
            {seams ? (
              <path
                d={seams}
                fill="none"
                stroke={cloth === "lilac" ? "#2A1242" : "#E9E1F2"}
                strokeLinecap="round"
                strokeDasharray={line}
                vectorEffect="non-scaling-stroke"
                className="[stroke-width:1.25] sm:[stroke-width:1.75]"
              />
            ) : null}
          </g>
        </g>
      ))}
    </svg>
  );
}

export default async function ServicesPage() {
  const services = await getServicesCached();

  return (
    <div className="workroom mat-grid bg-[#422064] px-3 pb-20 pt-6 sm:px-6 sm:pt-10 lg:px-8 lg:pb-28">
      <div className="mx-auto max-w-[77.5rem]">
        <div className="sheet grid grid-cols-1 xl:grid-cols-2">
          <div className="sheet-cover px-6 pb-7 pt-8 sm:px-10 sm:py-12 xl:only:col-span-2">
            <h1 className="font-heading text-[min(19vw,7rem)] font-medium leading-[0.95] [-webkit-text-size-adjust:100%] text-mat-deep xl:text-[clamp(5.5rem,8.6vw,7.75rem)]">
              Styling Services
            </h1>
            <p className="mt-5 font-body text-base text-mat-deep">Rates are available on request.</p>
            {services.length ? (
              <nav aria-label="Services" className="mt-6">
                <ul className="md:columns-2 md:gap-10 xl:columns-1">
                  {services.map((s, i) => (
                    <li key={s.id} className="break-inside-avoid">
                      <a href={`#${s.slug}`} className="flex min-h-11 items-center gap-4 py-1.5 font-body text-[1.05rem] leading-snug text-mat-deep underline-offset-4 hover:underline xl:[@media(pointer:fine)]:min-h-9">
                        <svg viewBox="0 0 56 4" width="56" height="4" preserveAspectRatio="xMinYMid slice" className="min-w-0" aria-hidden="true">
                          <path d="M2 2H54" stroke="#5B2A86" strokeWidth="2" strokeLinecap="round" strokeDasharray={LINES[i % LINES.length]} />
                        </svg>
                        {/* Enlarged, a long word takes its room from the thread before it is split. */}
                        <span className="max-w-[calc(100%-1rem)] shrink-[999] [overflow-wrap:break-word]">{unbroken(s.name)}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            ) : null}
          </div>

          {services.map((s, i) => {
            const garment = GARMENTS[s.slug];
            const wrapped = garment && isLong(s);
            /* Running round the garment, the text has one margin for all of it, so the heading starts where the lines do. */
            const inset = wrapped ? "sm:px-8" : "px-4 sm:px-8";
            const side = Math.floor(i / 2) % 2;
            const alone = i === services.length - 1 && i % 2 === 1;
            return (
              <div key={s.id} id={s.slug} className={`sheet-fold ${alone ? "xl:col-span-2" : ""}`}>
                {/* With text enlarged so far that its longest word has no room beside the garment, it goes underneath. */}
                <div
                  className={`sheet-panel flex-wrap justify-center ${NARROW[i % 2]} ${WIDE[side]} ${
                    wrapped ? "flow-root sm:flex" : "flex"
                  }`}
                >
                  {garment ? (
                    <div
                      className={`relative grow-[9] basis-0 sm:min-h-[27rem] sm:min-w-28 sm:max-w-[min(50%,24rem)] sm:grow ${
                        wrapped
                          ? `mb-2 aspect-[10/13] w-[45%] sm:m-0 sm:aspect-auto sm:w-auto ${WRAPPED[i % 2]}`
                          : "min-h-[18rem] min-w-28"
                      } ${alone ? "xl:max-w-[25%]" : ""}`}
                    >
                      <CutGarment garment={garment} line={LINES[i % LINES.length]} />
                    </div>
                  ) : null}
                  <div
                    className={`max-w-full grow-[11] basis-0 flex-col [overflow-wrap:break-word] sm:grow ${
                      wrapped ? "px-4 sm:flex sm:px-0" : "flex"
                    }`}
                  >
                    <h2
                      className={`text-balance ${inset} pt-5 font-heading text-[clamp(1.35rem,6.6vw,1.75rem)] font-medium leading-[1.12] text-mat-deep sm:pt-9 sm:text-[2rem] lg:text-[2.75rem] xl:text-[2rem] ${
                        wrapped ? "flow-root w-min min-w-[calc(55%-1.025rem)] max-w-full sm:w-auto" : ""
                      }`}
                    >
                      {unbroken(s.name)}
                    </h2>
                    <p className={`max-w-prose grow text-pretty ${inset} pt-3 font-body text-base leading-relaxed text-mat-deep sm:py-4`}>
                      {tidy(s.description)}
                    </p>
                    <div className={`${inset} pb-6 pt-5 sm:pb-9 sm:pt-0`}>
                      {/* Not loaded ahead: seven addresses of one page that the server makes anew for each visit. */}
                      <Link
                        href={bookLink(s.slug)}
                        prefetch={false}
                        className={darkLabelClass}
                        aria-label={`Book ${s.name}`}
                        data-track={`services_${s.slug}`}
                      >
                        Book
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-16 text-center lg:mt-24">
          <h2 className="text-balance font-heading text-4xl font-medium text-cream lg:text-5xl">Ready to Get Started?</h2>
          <Link href="/book" className={`${labelClass} mt-8`} data-track="services_book">
            Book Now
          </Link>
        </div>
      </div>
    </div>
  );
}

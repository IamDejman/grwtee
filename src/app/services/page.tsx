import Image from "next/image";
import Link from "next/link";
import { darkLabelClass, labelClass } from "@/components/ui/sewn";
import { branded } from "@/components/ui/Wordmark";
import { SERVICES } from "@/lib/book/types";
import { getServicesCached } from "@/lib/cached";

export const metadata = {
  title: "Styling Services",
  description:
    "Explore premium styling services: virtual personal styling, wardrobe revamp, event styling, vacation styling, photoshoot styling, and more."
};

/** By slug, so a service keeps its photo when the list is reordered. One without a photo is all text. */
const PHOTOS: Record<string, { src: string; alt: string; pale?: true }> = {
  "virtual-personal-styling": {
    src: "/slideshow/524B424F-2713-4F70-8B6F-3B24632AD5EB.jpeg",
    alt: "A denim mini dress under a black coat with brown leather sleeves, worn with yellow aviator glasses"
  },
  "virtual-wardrobe-styling": {
    src: "/slideshow/IMG_9925.jpeg",
    alt: "A denim blazer and wide-leg trousers with a black handbag"
  },
  "wardrobe-revamp": {
    src: "/hero-poster.jpg",
    alt: "Choosing clothes from an open wardrobe"
  },
  "virtual-event-styling": {
    src: "/slideshow/d2de7734-13a0-4251-ba0c-c21b08124766.jpeg",
    alt: "A long black gown",
    pale: true
  },
  "photoshoot-styling": {
    src: "/slideshow/1AC2776A-9030-4C8C-BB57-FDABFAA2B2AA.jpeg",
    alt: "A long denim dress worn with tortoiseshell heels"
  },
  "virtual-vacation-styling": {
    src: "/slideshow/B8050626-4171-445C-AB78-BB522BBE1DD2.jpeg",
    alt: "A long denim dress in a red-tiled courtyard with a palm and a fountain"
  },
  "contract-styling": {
    src: "/slideshow/768DE20C-075C-4C39-BC0D-B5DBE5BDF695.jpeg",
    alt: "A navy mini dress with gold buttons over a white shirt, with a blue handbag",
    pale: true
  }
};

/** A pattern sheet prints every size in its own line. Here each service has one: on the cover and round its photo. */
const LINES = [undefined, "14 8", "5 7", "0.1 7", "14 7 0.1 7", "14 7 0.1 7 0.1 7", "26 7 7 7"];

/** The photo changes sides down the sheet: every panel on a narrow one, every other pair where two sit side by side. */
const NARROW = [
  "grid-cols-[9fr_11fr] sm:grid-cols-[min(50%,24rem)_1fr] [grid-template-areas:'photo_name'_'photo_text'_'photo_book']",
  "grid-cols-[11fr_9fr] sm:grid-cols-[1fr_min(50%,24rem)] [grid-template-areas:'name_photo'_'text_photo'_'book_photo']"
];
const WIDE = [
  "xl:[grid-template-areas:'photo_name'_'photo_text'_'photo_book']",
  "xl:[grid-template-areas:'name_photo'_'text_photo'_'book_photo']"
];
/** The last panel, when it has a row to itself: the photo stays the size of the others. */
const ALONE = ["xl:grid-cols-[1fr_3fr]", "xl:grid-cols-[3fr_1fr]"];
/** On a phone a long description runs round the photo instead of down a thin column. */
const WRAPPED = ["float-left mr-4", "float-right ml-4"];

const isLong = (s: { description: string }) => s.description.length > 200;

const tidy = (text: string) => branded(text.replace(/\s*—\s*/g, "\u00a0- ").replace(/\bgrwtee\b/gi, "GRWTEE"));

/** Keeps "(In-person)" on one line. */
const unbroken = (name: string) => tidy(name.replace(/\([^)]*\)/g, (aside) => aside.replace(/-/g, "\u2011")));

const bookLink = (slug: string) => (SERVICES.some((s) => s.value === slug) ? `/book?service=${slug}` : "/book");

/** The cover takes the first half of the first row. */
const rowOf = (i: number) => Math.ceil(i / 2);

/**
 * How wide each photo is drawn, for the browser to pick a file by. On a phone the panels are tall, so a photo is drawn
 * wider than the part that shows. Two sit side by side from 1280px, and a long text there makes both panels tall.
 */
function sizesOf(i: number, services: { description: string }[]) {
  const tall = services.some((s, j) => rowOf(j) === rowOf(i) && isLong(s));
  const paired = i === 0 ? 440 : tall ? 370 : 320;
  return `(min-width: 1280px) ${paired}px, (min-width: 768px) 384px, (min-width: 480px) 47vw, 210px`;
}

export default async function ServicesPage() {
  const services = await getServicesCached();

  return (
    <div className="workroom mat-grid bg-[#422064] px-3 pb-20 pt-6 sm:px-6 sm:pt-10 lg:px-8 lg:pb-28">
      <div className="mx-auto max-w-[77.5rem]">
        <div className="sheet grid xl:grid-cols-2">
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
                        <svg viewBox="0 0 56 4" width="56" height="4" className="shrink-0" aria-hidden="true">
                          <path d="M2 2H54" stroke="#5B2A86" strokeWidth="2" strokeLinecap="round" strokeDasharray={LINES[i % LINES.length]} />
                        </svg>
                        <span className="[overflow-wrap:anywhere]">{unbroken(s.name)}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            ) : null}
          </div>

          {services.map((s, i) => {
            const photo = PHOTOS[s.slug];
            const wrapped = photo && isLong(s);
            const side = Math.floor(i / 2) % 2;
            const alone = i === services.length - 1 && i % 2 === 1;
            return (
              <div key={s.id} id={s.slug} className={`sheet-fold ${alone ? "xl:col-span-2" : ""}`}>
                <div
                  className={`sheet-panel grid-rows-[auto_1fr_auto] ${wrapped ? "flow-root sm:grid" : "grid"} ${
                    photo
                      ? `${NARROW[i % 2]} ${WIDE[side]} ${alone ? ALONE[side] : "xl:grid-cols-2"}`
                      : "[grid-template-areas:'name'_'text'_'book']"
                  }`}
                >
                  {photo ? (
                    <div
                      className={`relative [grid-area:photo] sm:min-h-[27rem] ${
                        wrapped
                          ? `mb-2 aspect-[9/16] w-[45%] sm:m-0 sm:aspect-auto sm:w-auto ${WRAPPED[i % 2]}`
                          : "min-h-[18rem]"
                      }`}
                    >
                      <Image
                        src={photo.src}
                        alt={photo.alt}
                        fill
                        sizes={sizesOf(i, services)}
                        loading={i ? "lazy" : "eager"}
                        fetchPriority={i ? "auto" : "high"}
                        className="object-cover"
                      />
                      <svg className="pointer-events-none absolute left-2.5 top-2.5 h-[calc(100%-1.25rem)] w-[calc(100%-1.25rem)] overflow-visible" aria-hidden="true">
                        <rect
                          width="100%"
                          height="100%"
                          fill="none"
                          stroke={photo.pale ? "#5B2A86" : "#FBF6E9"}
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeDasharray={LINES[i % LINES.length]}
                        />
                      </svg>
                    </div>
                  ) : null}
                  <h2 className="text-balance [overflow-wrap:anywhere] px-4 pt-5 font-heading text-[clamp(1.35rem,6.6vw,1.75rem)] font-medium leading-[1.12] text-mat-deep [grid-area:name] sm:px-8 sm:pt-9 sm:text-[2rem] lg:text-[2.75rem] xl:text-[2rem]">
                    {unbroken(s.name)}
                  </h2>
                  <p className="max-w-prose text-pretty [overflow-wrap:anywhere] px-4 pt-3 font-body text-base leading-relaxed text-mat-deep [grid-area:text] sm:px-8 sm:py-4">
                    {tidy(s.description)}
                  </p>
                  <div className="px-4 pb-6 pt-5 [grid-area:book] sm:px-8 sm:pb-9 sm:pt-0">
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

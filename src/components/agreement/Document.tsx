import type { ReactNode } from "react";
import { showValue, textOf, type Block, type Changes, type Inline, type Role, type Values } from "@/lib/agreement/document";

type Placed = { block: Exclude<Block, { type: "break" }>; at: number };

/** Paper starts afresh at each page break, keeping every block's place in the text. */
function pagesOf(blocks: Block[]): Placed[][] {
  const pages: Placed[][] = [[]];
  blocks.forEach((block, at) => {
    if (block.type === "break") pages.push([]);
    else pages[pages.length - 1].push({ block, at });
  });
  return pages.filter((page) => page.length > 0);
}

export const paperClass =
  "rounded-[3px] bg-[#FBF6E9] px-5 py-10 font-body text-base leading-relaxed text-atelier-ink sm:px-14 sm:py-16";

/** A field's edge on that paper, where the site's usual grey can't be seen. */
export const edgeClass = "border-mat/60";

/** Room for the bars at the top and bottom of the screen when the page scrolls here. */
const landing = "scroll-mb-44 scroll-mt-28 outline-none";
const BARS = 288; // the two margins above, in px

export const blockId = (at: number) => `part-${at}`;
export const signId = (role: Role) => `sign-${role}`;
export const tickId = (number: string) => `tick-${number}`;

/** The agreement on paper. What can be filled in, ticked or signed is up to whoever is showing it. */
export function Document({
  blocks,
  values,
  changes,
  blank,
  tick,
  sign
}: {
  blocks: Block[];
  values: Values;
  /** What to mark as changed, with the wording that went. */
  changes?: Changes | null;
  /** Draws a fill-in; without it the value is printed. */
  blank?: (key: string, at: number) => ReactNode;
  tick?: (clause: { number: string; text: string }) => ReactNode;
  sign: (role: Role) => ReactNode;
}) {
  const write = (content: Inline[], at: number) =>
    content.map((piece, i) => {
      const inside = "key" in piece ? (blank?.(piece.key, at) ?? (showValue(piece.key, values[piece.key] ?? "") || "-")) : piece.text;
      return piece.bold ? (
        <strong key={i} className="font-semibold">
          {inside}
        </strong>
      ) : (
        <span key={i}>{inside}</span>
      );
    });

  const draw = ({ block, at }: Placed) => {
    if (block.type === "sign") {
      return (
        <div id={signId(block.role)} tabIndex={-1} className={landing}>
          {sign(block.role)}
        </div>
      );
    }
    const content = write(block.content, at);
    if (block.type === "clause") {
      return (
        <div className={`flex gap-3 ${block.number.startsWith("(") ? "pl-6 sm:pl-14" : ""}`}>
          <span className="w-9 shrink-0 tabular-nums sm:w-11">{block.number}</span>
          <div className="min-w-0 flex-1">
            <p>{content}</p>
            {block.ack ? tick?.({ number: block.number, text: textOf(block.content, values) }) : null}
          </div>
        </div>
      );
    }
    if (block.type === "title") {
      return <h2 className="text-balance pb-4 text-center font-heading text-[1.7rem] font-medium leading-tight text-mat sm:text-4xl">{content}</h2>;
    }
    if (block.type === "heading") return <h3 className="pt-5 font-heading text-xl font-medium leading-snug text-mat">{content}</h3>;
    return <p className={block.type === "center" ? "text-center" : undefined}>{content}</p>;
  };

  /** The old wording, struck through, and the new one below it if there is one. */
  const marked = (at: number, now: ReactNode) => (
    <div className="-mx-3 space-y-2 rounded-[3px] bg-thread/30 px-3 py-2">
      <p className="text-sm font-semibold text-mat">{now ? "Changed" : "Removed"}</p>
      {changes?.removed.map((gone, i) =>
        gone.at === at ? (
          <p key={i}>
            <del>{gone.text}</del>
          </p>
        ) : null
      )}
      {now}
    </div>
  );
  const isNew = (at: number) => changes?.added.includes(at) ?? false;
  const isGone = (at: number) => changes?.removed.some((gone) => gone.at === at) ?? false;

  const pages = pagesOf(blocks);
  return (
    <div className="space-y-4 sm:space-y-6">
      {pages.map((page, i) => (
        <section key={page[0].at} className={`${paperClass} space-y-4 break-words`}>
          {page.map((placed) => (
            <div key={placed.at} id={blockId(placed.at)} tabIndex={-1} className={`${landing} space-y-4`}>
              {isNew(placed.at) ? (
                marked(placed.at, draw(placed))
              ) : (
                <>
                  {isGone(placed.at) ? marked(placed.at, null) : null}
                  {draw(placed)}
                </>
              )}
            </div>
          ))}
          {i === pages.length - 1 && isGone(blocks.length) ? (
            <div id={blockId(blocks.length)} tabIndex={-1} className={landing}>
              {marked(blocks.length, null)}
            </div>
          ) : null}
        </section>
      ))}
    </div>
  );
}

/** Where there is something to see in a set of changes, from top to bottom. */
export const placesOf = (changes: Changes | null): number[] =>
  changes ? [...new Set([...changes.added, ...changes.removed.map((gone) => gone.at)])].sort((a, b) => a - b) : [];

const CONTROLS = "input, textarea, button";

/** Brings a part of the page into view and puts the keyboard there. */
export function goTo(place: string | HTMLElement | null) {
  const target = typeof place === "string" ? document.getElementById(place) : place;
  if (!target) return;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // A tick makes no sense without its clause, so the clause comes into view from its first line.
  const frame = (target.matches('input[type="checkbox"]') && target.closest('[id^="part-"]')) || target;
  const fits = frame.getBoundingClientRect().height <= window.innerHeight - BARS;
  frame.scrollIntoView({ behavior: still ? "auto" : "smooth", block: fits ? "center" : "start" });
  const control = target.matches(CONTROLS) ? target : target.querySelector<HTMLElement>(CONTROLS);
  (control ?? target).focus({ preventScroll: true });
}

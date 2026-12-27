import { Fragment } from "react";
import { SIZE, WORDMARK } from "@/lib/wordmark";

/** GRWTEE as it is drawn in the logo, as tall as the capitals around it and in their colour. */
export function Wordmark() {
  return (
    <span translate="no" className="whitespace-nowrap">
      <span className="sr-only">GRWTEE</span>
      <svg
        viewBox={`0 0 ${SIZE.width} ${SIZE.height}`}
        fill="currentColor"
        aria-hidden="true"
        className="inline-block overflow-visible h-[0.76em] w-auto align-[-0.024em]"
      >
        <path d={WORDMARK} />
      </svg>
    </span>
  );
}

/** The same text, with the wordmark wherever it names GRWTEE. */
export function branded(text: string) {
  return text.split("GRWTEE").map((part, i) => (
    <Fragment key={i}>
      {i > 0 && <Wordmark />}
      {part}
    </Fragment>
  ));
}

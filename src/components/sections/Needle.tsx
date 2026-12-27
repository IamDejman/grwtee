import type { Ref } from "react";

/** A threaded needle pointing right, its eye at (0, 0). Hidden until whoever holds the ref shows it. */
export function Needle({ ref }: { ref: Ref<SVGGElement> }) {
  return (
    <g ref={ref} className="transition-opacity duration-300" style={{ opacity: 0 }}>
      <path d="M-6 0C-6 -1.7 -4 -2.2 0 -2.1L36 0 0 2.1C-4 2.2 -6 1.7 -6 0Z" fill="#E6E8EE" />
      <path d="M-2.5 0H2" stroke="#F5CE47" strokeWidth="1.5" strokeLinecap="round" />
    </g>
  );
}

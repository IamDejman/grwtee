"use client";

import { motion } from "framer-motion";
import { EASE } from "@/components/december/primitives";

/** Progress as a thread drawn across the top of the page, with the needle at its tip. `at` runs from 0 to 1. */
export function Progress({ at }: { at: number }) {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-30 overflow-hidden">
      <motion.div
        className="flex h-4 items-center"
        initial={false}
        animate={{ x: `${at * 100 - 100}%` }}
        transition={{ duration: 0.9, ease: EASE }}
      >
        <span className="-mr-2 h-0.5 flex-1 bg-thread" />
        <svg viewBox="0 0 44 8" className="h-2 w-11 shrink-0">
          <path d="M1 4C1 2.3 3 1.8 7 1.9L43 4 7 6.1C3 6.2 1 5.7 1 4Z" fill="#E6E8EE" />
          <path d="M4.5 4H9" stroke="#F5CE47" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </motion.div>
    </div>
  );
}

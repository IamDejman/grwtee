"use client";

import { AnimatePresence, MotionConfig, PresenceContext, motion, useReducedMotion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { EASE } from "@/components/december/primitives";
import { FabricDefs } from "./fabrics";
import { Progress } from "./Progress";
import { Stage, type Focus } from "./Stage";

const variants = {
  enter: (dir: number) => ({ opacity: 0, y: dir * 56 }),
  center: { opacity: 1, y: 0 },
  exit: (dir: number) => ({ opacity: 0, y: dir * -40, transition: { duration: 0.28, ease: EASE } })
};

/** The cutting mat with the coat on it, and one screen of content at a time beside it. */
export function Shell({
  focus,
  coat,
  screen,
  dir = 1,
  at,
  onBack,
  onShown,
  children
}: {
  focus: Focus;
  coat: ReactNode;
  /** Changing it slides the old content out and the new content in. */
  screen: string;
  dir?: 1 | -1;
  /** Progress from 1 to 10. Left out, there's no thread. */
  at?: number;
  onBack?: () => void;
  onShown?: () => void;
  children: ReactNode;
}) {
  // With reduced motion, screens fade in place.
  const slide = useReducedMotion() ? 0 : dir;
  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-svh overflow-x-clip bg-mat text-cream">
        <FabricDefs />
        <header className="relative z-20 flex h-16 items-center gap-7 px-5 sm:px-8 lg:absolute lg:inset-x-0 lg:top-0 lg:h-24 lg:px-24">
          <Link href="/" aria-label="GRWTEE home" className="flex h-11 items-center">
            <Image src="/logo.svg" alt="GRWTEE" width={110} height={20} className="brightness-0 invert" style={{ width: 110, height: "auto" }} priority />
          </Link>
          <AnimatePresence initial={false}>
            {onBack ? (
              <motion.button
                type="button"
                onClick={onBack}
                className="min-h-11 px-1 font-body text-base text-chalk hover:text-thread"
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
              >
                Back
              </motion.button>
            ) : null}
          </AnimatePresence>
        </header>
        {at === undefined ? null : <Progress at={at} />}
        <Stage focus={focus}>{coat}</Stage>
        <div className="relative z-10 px-5 pb-16 pt-5 sm:px-8 lg:flex lg:min-h-svh lg:w-[56%] lg:items-center lg:py-28 lg:pl-24 lg:pr-10">
          <AnimatePresence mode="wait" custom={slide} initial={false}>
            <motion.div
              key={screen}
              className="w-full max-w-xl"
              custom={slide}
              variants={variants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.5, ease: EASE }}
              onAnimationComplete={(name) => name === "center" && onShown?.()}
            >
              {/* Only this wrapper animates out, so nothing inside a screen can hold its exit open. */}
              <PresenceContext.Provider value={null}>{children}</PresenceContext.Provider>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </MotionConfig>
  );
}

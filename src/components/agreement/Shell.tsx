"use client";

import { MotionConfig } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode, Ref } from "react";
import { RevealText } from "@/components/december/primitives";
import { textLinkClass } from "@/components/book/ui";
import { branded } from "@/components/ui/Wordmark";

/** The focus ring for anything on the purple; the paper keeps the site's own. */
export const onMat = "[&_:focus-visible]:outline-thread [&_[tabindex='-1']:focus-visible]:outline-none";

/** The cutting mat with one sheet's width of room on it. */
export function Shell({
  title,
  headingRef,
  contact,
  wide,
  children
}: {
  title: string;
  headingRef?: Ref<HTMLHeadingElement>;
  /** Where questions go, once we know who is asking. */
  contact?: string;
  /** Room for rows of photos. */
  wide?: boolean;
  children?: ReactNode;
}) {
  const across = wide ? "max-w-6xl xl:px-0" : "max-w-[46rem] md:px-0";
  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-svh overflow-x-clip bg-mat text-cream">
        <header className={`mx-auto flex h-16 items-center justify-between gap-6 px-5 ${across} ${onMat}`}>
          <Link href="/" aria-label="GRWTEE home" className="flex h-11 items-center">
            <Image src="/logo.svg" alt="GRWTEE" width={110} height={20} className="brightness-0 invert" style={{ width: 110, height: "auto" }} priority />
          </Link>
          {contact ? (
            <a href={`mailto:${contact}?subject=${encodeURIComponent("My agreement")}`} className={textLinkClass}>
              Ask for a change
            </a>
          ) : null}
        </header>
        {/* The keyboard never lands on something behind the bar. */}
        <div className={`mx-auto px-3 pb-44 pt-8 sm:px-6 sm:pt-14 ${across} [&_:is(a,button,input)]:scroll-mb-56 [@media(max-height:20rem)]:pb-4`}>
          <RevealText
            key={title}
            text={title}
            headingRef={headingRef}
            className="px-2 font-heading text-[2rem] font-medium focus-visible:outline-none leading-[1.12] text-cream sm:px-0 sm:text-5xl"
          />
          {children}
        </div>
      </div>
    </MotionConfig>
  );
}

/** The one thing to do next, always within reach unless it would fill the window. */
export function NextBar({ says, error, children }: { says?: ReactNode; error?: string | null; children?: ReactNode }) {
  return (
    <div className={`fixed inset-x-0 bottom-0 z-30 bg-mat-deep [@media(max-height:20rem)]:static [@media(max-height:20rem)]:mt-4 px-5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] pt-3.5 sm:px-8 ${onMat}`}>
      <div className="mx-auto flex max-w-[46rem] flex-col gap-3 sm:min-h-14 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
        <div className="font-body text-base text-cream">
          {error ? (
            <p role="alert" className="text-coral">
              {branded(error)}
            </p>
          ) : null}
          <div aria-live="polite">{says}</div>
        </div>
        {children ? <div className="flex shrink-0 flex-col sm:flex-row [&>*]:justify-center">{children}</div> : null}
      </div>
    </div>
  );
}

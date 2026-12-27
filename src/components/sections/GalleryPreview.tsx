"use client";

import { motion, useMotionValue, useReducedMotion, useSpring, useTransform, useVelocity, type MotionValue } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";

/** `w` and `h` size each print against the tallest one (--tall in globals.css); `at` is what a crop keeps. */
const LOOKS = [
  {
    photo: "/slideshow/8E80C382-A5CB-40E8-849E-53E60E78E247.jpeg",
    alt: "A long denim dress with gold buttons and a red clutch",
    w: 0.667,
    h: 1,
    at: "50% 50%"
  },
  {
    photo: "/slideshow/58EC7F53-EC7B-4852-B11B-7EFAD73428EB.jpeg",
    alt: "A navy mini dress with gold buttons over a white shirt, with a blue handbag",
    w: 0.5,
    h: 0.82,
    at: "68% 60%"
  },
  {
    photo: "/slideshow/005353F3-B82C-464A-AFE3-8AB9F61E57DB.jpeg",
    alt: "A denim mini dress and knee boots under a black coat with brown leather sleeves",
    w: 0.62,
    h: 0.93,
    at: "50% 50%"
  },
  {
    photo: "/slideshow/IMG_9925.jpeg",
    alt: "A denim blazer and wide-leg trousers with a black handbag",
    w: 0.45,
    h: 0.78,
    at: "50% 50%"
  },
  {
    photo: "/slideshow/F43DC580-D67E-4AE2-B6A5-732EBEB1289E.jpeg",
    alt: "A black coat with leather sleeves, knee boots and a black handbag",
    w: 0.66,
    h: 0.88,
    at: "50% 62%"
  },
  {
    photo: "/slideshow/d2de7734-13a0-4251-ba0c-c21b08124766.jpeg",
    alt: "A long black gown",
    w: 0.725,
    h: 0.98,
    at: "50% 50%"
  },
  {
    photo: "/slideshow/1AC2776A-9030-4C8C-BB57-FDABFAA2B2AA.jpeg",
    alt: "A long denim dress worn with tortoiseshell heels",
    w: 0.6,
    h: 0.84,
    at: "50% 60%"
  }
] as const;

/** A print held by one clip, so it swings as the rail moves. */
function Print({ photo, alt, w, h, at, lean }: (typeof LOOKS)[number] & { lean: MotionValue<number> }) {
  // The longer the print, the slower it swings.
  const swing = useSpring(lean, { stiffness: 42 / h, damping: 4.5 });
  return (
    <li className="flex-none snap-start">
      <motion.div className="origin-[50%_15px]" style={{ rotate: swing }}>
        <svg viewBox="0 0 44 58" className="relative z-10 mx-auto block w-11 text-mat-deep" fill="none" aria-hidden="true">
          <rect x="16" y="3" width="12" height="27" rx="6" stroke="currentColor" strokeWidth="2.5" />
          <path d="M17.5 29h9L34 47H10z" fill="currentColor" />
          <rect x="4" y="46" width="36" height="11" rx="2.5" fill="currentColor" />
        </svg>
        <div
          className="relative -mt-1.5 overflow-hidden bg-lilac"
          style={{ width: `calc(var(--tall) * ${w})`, height: `calc(var(--tall) * ${h})` }}
        >
          <Image
            src={photo}
            alt={alt}
            fill
            sizes={`(min-width: 1024px) ${Math.round(w * 66)}vh, ${Math.round(w * 118)}vw`}
            className="object-cover"
            style={{ objectPosition: at }}
          />
        </div>
      </motion.div>
    </li>
  );
}

/**
 * Looks clipped to a clothes rail. With a mouse the page's own scroll pushes them along while the
 * rail stays put (globals.css makes the section taller by that distance); elsewhere they are swiped.
 */
export function GalleryPreview() {
  const sectionRef = useRef<HTMLElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [pinned, setPinned] = useState(false);
  const reduce = useReducedMotion();
  const x = useMotionValue(0);
  /** How far along the rail the prints are, pushed or swiped. */
  const along = useMotionValue(0);
  const lean = useTransform(useVelocity(along), (speed) => (reduce ? 0 : Math.max(-7, Math.min(7, speed / 200))));

  useEffect(() => {
    const section = sectionRef.current;
    const pin = pinRef.current;
    const scroller = scrollerRef.current;
    if (!section || !pin || !scroller) return;

    const push = () => {
      const travel = section.offsetHeight - pin.offsetHeight;
      const pushed = Math.min(travel, Math.max(0, pin.getBoundingClientRect().top - section.getBoundingClientRect().top));
      x.set(-pushed);
      along.set(-pushed - scroller.scrollLeft);
    };
    const resized = new ResizeObserver(() => {
      setPinned(section.offsetHeight > pin.offsetHeight);
      push();
    });
    resized.observe(section);
    window.addEventListener("scroll", push, { passive: true });
    scroller.addEventListener("scroll", push, { passive: true });
    return () => {
      resized.disconnect();
      window.removeEventListener("scroll", push);
      scroller.removeEventListener("scroll", push);
    };
  }, [x, along]);

  return (
    <section
      ref={sectionRef}
      className="home-rail relative bg-chalk"
      style={{ "--widths": LOOKS.reduce((sum, { w }) => sum + w, 0).toFixed(3), "--gaps": LOOKS.length - 1 } as CSSProperties}
    >
      <div ref={pinRef} className="home-rail-pin flex flex-col justify-center py-16 lg:py-10">
        <div className="container-shell flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2">
          <h2 className="font-heading text-[2rem] font-medium leading-[1.12] text-mat-deep lg:text-[2.75rem]">Our styled looks</h2>
          <Link
            href="/portfolio"
            className="inline-flex min-h-11 items-center font-body text-base text-mat-deep underline decoration-mat-deep/50 decoration-dashed underline-offset-[6px] transition-colors hover:text-purple-medium hover:decoration-purple-medium"
          >
            See the portfolio
          </Link>
        </div>
        <div className="relative mt-8 lg:mt-10">
          <div className="absolute inset-x-0 top-[10px] h-[10px] bg-mat-deep" aria-hidden="true" />
          <div
            ref={scrollerRef}
            className="home-rail-scroller relative focus-visible:-outline-offset-2"
            {...(pinned ? {} : { tabIndex: 0, role: "region", "aria-label": "Styled looks" })}
          >
            <motion.ul className="home-rail-track" style={{ x }}>
              {LOOKS.map((look) => (
                <Print key={look.photo} {...look} lean={lean} />
              ))}
            </motion.ul>
          </div>
        </div>
      </div>
    </section>
  );
}

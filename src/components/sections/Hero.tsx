"use client";

import { labelClass, textLinkClass } from "@/components/book/ui";
import { RevealText } from "@/components/december/primitives";
import { animate, useReducedMotion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, type CSSProperties } from "react";
import { Needle } from "./Needle";
import { LOOK, OUTLINE, PIECES, SEAM } from "./pieces";

const viewBox = `0 0 ${LOOK.width} ${LOOK.height}`;
const seam = SEAM.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join("");

/** Where the seam is at `t`, and the way it is heading. */
function seamAt(t: number) {
  const top = SEAM[0][1];
  const y = top + (SEAM[SEAM.length - 1][1] - top) * t;
  const i = Math.max(1, SEAM.findIndex((p) => p[1] >= y));
  const [ax, ay] = SEAM[i - 1];
  const [bx, by] = SEAM[i];
  return { x: ax + ((bx - ax) * (y - ay)) / (by - ay), y, angle: (Math.atan2(by - ay, bx - ax) * 180) / Math.PI };
}

/**
 * A look, put together: the garments glide in as paper pattern pieces, the finished look is laid
 * over them, and its coat is stitched. The pieces are CSS (globals.css), so they move from the
 * first paint; only the stitching waits for the scripts.
 */
function Look() {
  const photoRef = useRef<HTMLDivElement>(null);
  const stitchRef = useRef<SVGSVGElement>(null);
  const needleRef = useRef<SVGGElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const photo = photoRef.current;
    const stitch = stitchRef.current;
    const needle = needleRef.current;
    if (!photo || !stitch || !needle) return;
    if (reduce) {
      stitch.style.clipPath = "none";
      return;
    }

    let gone = false;
    let sewing: ReturnType<typeof animate> | undefined;
    const sew = (t: number) => {
      const { x, y, angle } = seamAt(t);
      stitch.style.clipPath = `inset(0 0 ${(100 - (y / LOOK.height) * 100).toFixed(2)}% 0)`;
      needle.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${angle.toFixed(1)}) scale(3.4)`);
    };

    const run = async () => {
      const image = photo.querySelector("img");
      const wipe = photo.getAnimations()[0];
      if (image && !image.complete) {
        await new Promise((done) => {
          image.addEventListener("load", done, { once: true });
          image.addEventListener("error", done, { once: true });
        });
        // On a slow connection the wipe would have passed over an empty frame.
        const delay = Number(wipe?.effect?.getTiming().delay ?? 0);
        if (wipe && Number(wipe.currentTime) > delay) wipe.currentTime = delay;
      }
      await wipe?.finished;
      if (gone) return;
      needle.style.opacity = "1";
      sewing = animate(0, 1, { duration: 1.7, ease: [0.45, 0, 0.3, 1], onUpdate: sew });
      await sewing;
      if (!gone) needle.style.opacity = "0";
    };
    // The wipe's promise rejects if the page is left before it ends.
    run().catch(() => {});

    return () => {
      gone = true;
      sewing?.stop();
    };
  }, [reduce]);

  return (
    <div className="home-look" style={{ aspectRatio: `${LOOK.width} / ${LOOK.height}` }}>
      <svg viewBox={viewBox} className="absolute inset-0 h-full w-full overflow-visible" fill="none" aria-hidden="true">
        <path d={OUTLINE} stroke="#E9E1F2" strokeWidth="3" strokeDasharray="16 11" opacity=".75" />
      </svg>
      {PIECES.map(({ id, d, from: [x, y, turn], origin, delay, grain: [x1, y1, x2, y2] }) => (
        <div
          key={id}
          className="home-piece absolute inset-0"
          style={
            {
              "--from": `translate(${x}%, ${y}%) rotate(${turn}deg)`,
              transformOrigin: origin,
              animationDelay: `${delay}s`
            } as CSSProperties
          }
        >
          <svg viewBox={viewBox} className="h-full w-full overflow-visible" fill="none" aria-hidden="true">
            <path d={d} fill="#5A3580" stroke="#E9E1F2" strokeWidth="3" strokeDasharray="14 10" />
            <path d={`M${x1} ${y1}L${x2} ${y2}`} stroke="#E9E1F2" strokeWidth="3" opacity=".7" />
          </svg>
        </div>
      ))}
      <div ref={photoRef} className="home-photo absolute inset-0">
        <Image
          src="/home/look.webp"
          alt="A styled look: a belted denim mini dress under a black trench coat with brown leather sleeves, yellow aviator glasses and a navy croc bag"
          fill
          loading="eager"
          fetchPriority="high"
          sizes="(min-width: 1024px) 620px, (min-width: 524px) 440px, 84vw"
          className="object-contain"
        />
      </div>
      <svg
        ref={stitchRef}
        viewBox={viewBox}
        className="absolute inset-0 h-full w-full"
        style={{ clipPath: "inset(0 0 100% 0)" }}
        fill="none"
        aria-hidden="true"
      >
        <path d={seam} stroke="#F5CE47" strokeWidth="5" strokeDasharray="20 11" strokeLinecap="round" />
      </svg>
      <svg viewBox={viewBox} className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" fill="none" aria-hidden="true">
        <Needle ref={needleRef} />
      </svg>
    </div>
  );
}

/** `december`: show the Lagos in December tag (only while bookings are open). */
export function Hero({ december = false }: { december?: boolean }) {
  return (
    <section className="home-dark mat-grid relative overflow-clip bg-[#422064]">
      <div className="container-shell relative z-10 flex flex-col items-start justify-center pt-12 sm:pt-16 lg:min-h-[min(calc(100svh-4rem),1000px)] lg:py-10">
        {/* Each line holds together, so it breaks after "styling," and "Lagos" at any size. */}
        <RevealText
          text={"Personal\u00a0styling, in\u00a0Lagos and\u00a0worldwide"}
          className="max-w-[9em] font-heading text-[clamp(2.25rem,11.5vw,2.75rem)] font-medium leading-[1.06] text-cream sm:text-6xl sm:leading-[1.06] lg:text-[clamp(3.25rem,5.2vw,4.9rem)] lg:leading-[1.06]"
        />
        <div
          className="reveal-fade-up mt-8 flex flex-wrap items-center gap-x-8 gap-y-4 lg:mt-12"
          style={{ animationDelay: "0.35s" }}
        >
          <Link href="/book" className={labelClass} data-track="hero_book">
            Book Now
          </Link>
          <Link href="/services" className={textLinkClass} data-track="hero_services">
            Explore Services
          </Link>
        </div>
        {december ? (
          // Loaded in full while the tag is on screen, so a tap opens it straight away.
          <Link
            href="/december"
            prefetch
            data-track="hero_december"
            className="home-tag reveal-fade-up"
            style={{ animationDelay: "0.5s" }}
          >
            <span className="block font-heading text-xl font-medium">Lagos in December</span>
            <span className="mt-1 block font-body text-base">Book your styling consultation</span>
          </Link>
        ) : null}
      </div>
      <Look />
    </section>
  );
}

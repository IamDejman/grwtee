"use client";

import { SewnButton, textLinkClass } from "@/components/book/ui";
import { EASE } from "@/components/december/primitives";
import { animate, useReducedMotion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { Needle } from "./Needle";
import { piece, type Point } from "./pieces";

/** `frame`: the photo's width, left and top, in % of the window it shows through. */
const SERVICES = [
  {
    name: "Virtual Personal Styling",
    text: "Curated looks for your body type, lifestyle and personal style.",
    photo: "/slideshow/A8C8323D-7DA8-488E-9C9E-B90CD8AB7CBC.jpeg",
    size: [1290, 1935],
    frame: [175, -37.5, -65.5],
    shape: piece([38, 4, 0], [82, 13, -1], [83, 34, -4], [96, 54, 0], [97, 121, 1.5], [7, 121, 0], [7, 62, 0], [9, 34, 4])
  },
  {
    name: "Virtual Wardrobe Styling",
    text: "New outfits from the clothes you already own.",
    photo: "/slideshow/IMG_9925.jpeg",
    size: [1047, 1812],
    frame: [100, 0, 0],
    shape: piece([32, 5, -8], [68, 5, 0], [93, 13, -6], [91, 56, 2], [84, 121, 2], [16, 121, 2], [9, 56, -6], [7, 13, 0])
  },
  {
    name: "Wardrobe Revamp (In-person)",
    text: "A full review and refresh of your closet, in person.",
    photo: "/hero-poster.jpg",
    size: [720, 1280],
    frame: [115, -1.8, -18.7],
    shape: piece([30, 5, 0], [70, 5, 0], [94, 5, 0], [94, 56, 1], [90, 104, 13], [10, 104, 1], [6, 56, 0], [6, 5, 0])
  },
  {
    name: "Virtual Event Styling",
    text: "Custom looks for birthdays, launches, red carpets and private events.",
    photo: "/slideshow/d2de7734-13a0-4251-ba0c-c21b08124766.jpeg",
    size: [948, 1281],
    frame: [100, 0, 0],
    shape: piece([32, 3, -1.5], [68, 3, 0], [82, 7, -2], [81, 50, -4], [99, 114, 8], [1, 114, -4], [19, 50, -2], [18, 7, 0])
  },
  {
    name: "Photoshoot Styling",
    text: "Looks for birthday, brand and pre-wedding shoots, to your creative direction.",
    photo: "/slideshow/1AC2776A-9030-4C8C-BB57-FDABFAA2B2AA.jpeg",
    size: [1290, 1935],
    frame: [115, -5.2, -26.6],
    shape: piece([38, 5, 1.5], [62, 5, 3], [84, 21, -2], [98, 48, 1], [82, 121, 1.5], [18, 121, 1], [2, 48, -2], [16, 21, 3])
  },
  {
    name: "Virtual Vacation Styling",
    text: "Head-to-toe looks for travel days, excursions, dinners and the beach.",
    photo: "/slideshow/B8050626-4171-445C-AB78-BB522BBE1DD2.jpeg",
    size: [1290, 1935],
    frame: [135, -20.2, -39.1],
    shape: piece([36, 4, -4], [64, 4, 2], [85, 14, 3], [96, 60, 5], [76, 113, 6], [24, 113, 5], [4, 60, 3], [15, 14, 2])
  },
  {
    name: "Contract Styling",
    text: "Weekly or monthly styling, with your outfits planned for you.",
    photo: "/slideshow/768DE20C-075C-4C39-BC0D-B5DBE5BDF695.jpeg",
    size: [646, 968],
    frame: [135, -26.9, -30.9],
    shape: piece([34, 6, -3], [66, 6, 0], [95, 14, -6], [89, 56, 0], [95, 100, 19], [5, 100, 0], [11, 56, -6], [5, 14, 0])
  }
] as const;

const cut = (shape: readonly Point[]) =>
  `polygon(${shape.map(([x, y]) => `${x.toFixed(2)}% ${(y / 1.25).toFixed(2)}%`).join(",")})`;

/** The chalk line runs just outside the piece. */
const chalk = (shape: readonly Point[]) =>
  `M${shape.map(([x, y]) => `${(50 + (x - 50) * 1.055).toFixed(2)} ${(62.5 + (y - 62.5) * 1.045).toFixed(2)}`).join("L")}Z`;

/** A pattern piece showing the current service's photo, recut as the service changes. */
function PatternWindow({ active, className = "" }: { active: number; className?: string }) {
  const photosRef = useRef<HTMLDivElement>(null);
  const chalkRef = useRef<SVGPathElement>(null);
  const shapeRef = useRef<readonly Point[]>(SERVICES[0].shape);
  // Photos load one ahead of the thread and then stay.
  const [reached, setReached] = useState(0);
  const reduce = useReducedMotion();
  if (active > reached) setReached(active);

  useEffect(() => {
    const from = shapeRef.current;
    const to = SERVICES[active].shape;
    if (from === to) return;
    const recut = (t: number) => {
      const shape = t === 1 ? to : from.map(([x, y], i): Point => [x + (to[i][0] - x) * t, y + (to[i][1] - y) * t]);
      shapeRef.current = shape;
      if (photosRef.current) photosRef.current.style.clipPath = cut(shape);
      chalkRef.current?.setAttribute("d", chalk(shape));
    };
    if (reduce) {
      recut(1);
      return;
    }
    const morph = animate(0, 1, { duration: 0.75, ease: EASE, onUpdate: recut });
    return () => morph.stop();
  }, [active, reduce]);

  return (
    <div className={`relative aspect-[4/5] ${className}`} aria-hidden="true">
      <svg viewBox="0 0 100 125" className="absolute inset-0 h-full w-full overflow-visible" fill="none">
        <path
          ref={chalkRef}
          d={chalk(SERVICES[0].shape)}
          stroke="#E9E1F2"
          strokeOpacity=".8"
          strokeWidth="1.5"
          strokeDasharray="8 6"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div ref={photosRef} className="absolute inset-0 bg-[#5A3580]" style={{ clipPath: cut(SERVICES[0].shape) }}>
        {SERVICES.slice(0, reached + 2).map(({ photo, size: [width, height], frame: [w, left, top] }, i) => (
          <Image
            key={photo}
            src={photo}
            alt=""
            width={width}
            height={height}
            sizes={`(min-width: 768px) ${Math.round(4.4 * w)}px, ${Math.round(0.28 * w)}vh`}
            // The last photo stays until the new one has covered it.
            className={`absolute h-auto max-w-none transition-opacity ${
              i === active ? "z-10 opacity-100 duration-500 motion-reduce:duration-0" : "opacity-0 delay-500 duration-0 motion-reduce:delay-0"
            }`}
            style={{ width: `${w}%`, left: `${left}%`, top: `${top}%` }}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * The thread from the hero's coat, sewn down the list by a needle that keeps its place on screen
 * while the page is fed through. `onSew` gets how far down the section it has reached.
 */
function Thread({ lineRef, onSew }: { lineRef: RefObject<HTMLElement | null>; onSew: (y: number) => void }) {
  const layerRef = useRef<HTMLDivElement>(null);
  const startRef = useRef<HTMLSpanElement>(null);
  const guideRef = useRef<SVGPathElement>(null);
  const sewnRef = useRef<SVGSVGElement>(null);
  const holdRef = useRef<HTMLDivElement>(null);
  const needleRef = useRef<SVGGElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const layer = layerRef.current;
    const start = startRef.current;
    const guide = guideRef.current;
    const sewn = sewnRef.current;
    const hold = holdRef.current;
    const needle = needleRef.current;
    const line = lineRef.current;
    if (!layer || !start || !guide || !sewn || !hold || !needle || !line) return;

    // The thread comes in at (x0, 0), swings over to x1 by `bend`, then runs straight down.
    let x0 = 0;
    let x1 = 0;
    let bend = 1;
    let height = 0;
    let last = -1;
    const curve = (a: number, b: number, c: number, d: number, t: number) => {
      const u = 1 - t;
      return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
    };
    const down = (t: number) => curve(0, 0.54 * bend, 0.38 * bend, bend, t);
    const across = (t: number) => curve(x0, x0, x1, x1, t);

    const sew = () => {
      const top = layer.getBoundingClientRect().top;
      const y = Math.min(height, Math.max(0, hold.getBoundingClientRect().top - top));
      // Waiting just below the screen, its eye would show at the hero's bottom edge.
      needle.style.opacity = reduce || top > window.innerHeight - 24 ? "0" : "1";
      if (y === last) return;
      last = y;
      // It measures the page, so it goes before the needle is moved.
      onSew(y);
      let x = x1;
      let angle = 90;
      if (y < bend) {
        let low = 0;
        let high = 1;
        for (let i = 0; i < 12; i++) {
          const mid = (low + high) / 2;
          if (down(mid) < y) low = mid;
          else high = mid;
        }
        x = across(low);
        const ahead = Math.min(1, low + 0.02);
        angle = (Math.atan2(down(ahead) - down(ahead - 0.02), across(ahead) - across(ahead - 0.02)) * 180) / Math.PI;
      }
      needle.setAttribute("transform", `translate(${x.toFixed(1)} 0) rotate(${angle.toFixed(1)}) scale(2)`);
      if (!reduce) sewn.style.clipPath = `inset(0 0 ${(height - y).toFixed(1)}px 0)`;
    };

    const measure = () => {
      const box = layer.getBoundingClientRect();
      const from = start.getBoundingClientRect();
      const to = line.getBoundingClientRect();
      height = box.height;
      x0 = from.left - box.left;
      bend = from.height;
      x1 = to.left + to.width / 2 - box.left;
      const d = `M${x0} 0C${x0} ${0.54 * bend} ${x1} ${0.38 * bend} ${x1} ${bend}V${height}`;
      guide.setAttribute("d", d);
      sewn.firstElementChild?.setAttribute("d", d);
      sewn.style.clipPath = reduce ? "none" : sewn.style.clipPath;
      last = -1;
      sew();
    };

    const resized = new ResizeObserver(measure);
    resized.observe(layer);
    window.addEventListener("scroll", sew, { passive: true });
    return () => {
      resized.disconnect();
      window.removeEventListener("scroll", sew);
    };
  }, [lineRef, onSew, reduce]);

  return (
    <div ref={layerRef} className="pointer-events-none absolute inset-0" aria-hidden="true">
      {/* Where the hero's thread leaves its coat; as tall as the bend. */}
      <span
        ref={startRef}
        className="absolute top-0 h-24 w-0 md:h-60"
        style={{ right: "calc(var(--look-r) + var(--look-w) * 0.719)" }}
      />
      <svg className="absolute inset-0 h-full w-full" fill="none">
        <path ref={guideRef} stroke="#E9E1F2" strokeOpacity=".3" strokeWidth="1.5" />
      </svg>
      <svg ref={sewnRef} className="absolute inset-0 h-full w-full" fill="none" style={{ clipPath: "inset(0 0 100% 0)" }}>
        <path stroke="#F5CE47" strokeWidth="2.5" strokeDasharray="10 6" strokeLinecap="round" />
      </svg>
      <div ref={holdRef} className="sticky top-[72svh] h-0 md:top-[55svh]">
        <svg width="1" height="1" className="block overflow-visible" fill="none">
          <Needle ref={needleRef} />
        </svg>
      </div>
    </div>
  );
}

export function FeaturedServices() {
  const sectionRef = useRef<HTMLElement>(null);
  const lineRef = useRef<HTMLSpanElement>(null);
  /** How many services the needle has reached. */
  const [sewn, setSewn] = useState(0);
  const active = Math.max(0, sewn - 1);

  const onSew = useCallback((y: number) => {
    const section = sectionRef.current;
    if (!section) return;
    const top = section.getBoundingClientRect().top;
    const buttons = Array.from(section.querySelectorAll("[data-button]"), (b) => {
      const box = b.getBoundingClientRect();
      return box.top + box.height / 2 - top;
    });
    setSewn(buttons.filter((button) => button <= y).length);
  }, []);

  return (
    <section ref={sectionRef} className="home-dark relative isolate overflow-x-clip bg-mat-deep">
      <Thread lineRef={lineRef} onSew={onSew} />
      <div className="container-shell relative pt-28 md:grid md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-x-12 md:pt-0 lg:grid-cols-[minmax(0,27.5rem)_minmax(0,1fr)] lg:gap-x-16">
        <div className="contents md:sticky md:top-16 md:flex md:h-[calc(100svh-4rem)] md:flex-col md:justify-center md:gap-8">
          <h2 className="text-balance pl-11 font-heading text-[2rem] font-medium leading-[1.12] text-cream md:pl-0 lg:text-[2.75rem]">
            Ways to work with <span translate="no">Tee</span>
          </h2>
          <div className="sticky top-16 z-10 -mx-4 h-[38svh] bg-mat-deep py-4 pl-[3.75rem] sm:-mx-6 sm:pl-[4.25rem] md:static md:mx-0 md:h-auto md:p-0">
            <PatternWindow active={active} className="h-full md:h-auto md:max-w-[min(27.5rem,calc((100svh-15rem)*0.8))]" />
          </div>
        </div>
        <div className="pb-[26svh] md:pb-[40svh] md:pt-60">
          <ul>
            {SERVICES.map(({ name, text }, i) => (
              <li key={name} className="relative flex min-h-[26svh] items-center pl-11 md:min-h-[31svh] lg:pl-[3.75rem]">
                <span
                  ref={i === 0 ? lineRef : undefined}
                  data-button
                  className="absolute left-0 top-1/2 -translate-y-1/2 rounded-full bg-mat-deep text-chalk"
                >
                  <SewnButton on={i < sewn} />
                </span>
                <div>
                  <h3
                    className={`text-balance font-heading text-[1.75rem] font-medium leading-tight transition-colors duration-300 lg:text-[clamp(2.25rem,3.2vw,2.875rem)] ${
                      i === active ? "text-cream" : "text-lilac"
                    }`}
                  >
                    {name}
                  </h3>
                  <p
                    className={`mt-2 max-w-[34ch] text-pretty font-body text-base leading-relaxed transition-colors duration-300 lg:mt-3 lg:text-lg ${
                      i === active ? "text-chalk" : "text-lilac"
                    }`}
                  >
                    {text}
                  </p>
                </div>
              </li>
            ))}
          </ul>
          <Link href="/services" className={`${textLinkClass} ml-11 scroll-mt-[50svh] md:scroll-mt-24 lg:ml-[3.75rem]`}>
            Explore Services
          </Link>
        </div>
      </div>
    </section>
  );
}

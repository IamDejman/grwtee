"use client";

import { labelClass } from "@/components/book/ui";
import { LETTERS, SIZE } from "@/lib/wordmark";
import { animate, cubicBezier, inView, transform, useInView, useReducedMotion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";

const ease = cubicBezier(0.65, 0, 0.2, 1);

/** Letters of the wordmark, and the rest of their word, which is pulled out from behind them. */
function Part({ letters, from, to, children }: { letters: string; from: number; to: number; children?: ReactNode }) {
  return (
    <span data-from={from} className="inline-block">
      <svg
        viewBox={`${from} 0 ${to - from} ${SIZE.height}`}
        className="inline-block h-[0.7313em] w-auto overflow-visible align-[-0.0234em] text-cream"
        fill="currentColor"
      >
        <path d={letters} />
      </svg>
      {children ? (
        <span className="inline-block [clip-path:inset(-0.3em_-0.1em_-0.3em_0)]">
          <span data-rest className="inline-block">
            {children}
          </span>
        </span>
      ) : null}
    </span>
  );
}

/** Closes the heading up into the wordmark, and opens it out once it has been scrolled to. */
function openOnSight(heading: HTMLElement) {
  const box = heading.getBoundingClientRect();
  // It is open as rendered: leave it that way if it is already on screen.
  if (box.top < window.innerHeight) return () => {};

  const em = parseFloat(getComputedStyle(heading).fontSize);
  const parts = Array.from(heading.querySelectorAll<HTMLElement>("[data-from]"), (part) => {
    const letters = part.children[0].getBoundingClientRect();
    const rest = part.querySelector<HTMLElement>("[data-rest]");
    return {
      part,
      rest,
      // From where the letters are to their place in the wordmark, halfway down the heading.
      x: (box.left + (Number(part.dataset.from) * letters.height) / SIZE.height - letters.left) / em,
      y: (box.top + (box.height - letters.height) / 2 - letters.top) / em,
      width: (rest?.offsetWidth ?? 0) / em + 0.05
    };
  });
  const open = (t: number) => {
    const upright = transform(t, [0, 0.55], [1, 0], { ease });
    const sideways = transform(t, [0.3, 1], [1, 0], { ease });
    for (const { part, rest, x, y, width } of parts) {
      part.style.transform = `translate(${x * sideways}em, ${y * upright}em)`;
      if (rest) rest.style.transform = `translateX(${-width * sideways}em)`;
    }
  };
  open(0);

  let opening: { stop: () => void } | undefined;
  const unwatch = inView(
    heading,
    () => {
      opening = animate(0, 1, { duration: 1.7, delay: 0.35, ease: "linear", onUpdate: open });
    },
    { amount: 0.8 }
  );
  return () => {
    unwatch();
    opening?.stop();
    open(1);
  };
}

/** The GRWTEE wordmark, opening out into the words it stands for. */
function OpeningName() {
  const ref = useRef<HTMLHeadingElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (reduce) return;
    let left = false;
    let close = () => {};
    // Where the letters go depends on the font.
    void document.fonts.ready.then(() => {
      if (ref.current && !left) close = openOnSight(ref.current);
    });
    return () => {
      left = true;
      close();
    };
  }, [reduce]);

  return (
    <h2
      ref={ref}
      translate="no"
      aria-label="Get Ready With Tee"
      className="whitespace-nowrap font-heading text-[19.5vw] font-bold leading-[1.02] text-lilac md:text-[min(10.6vw,8rem)]"
    >
      <span className="block" aria-hidden="true">
        <Part letters={LETTERS.G} from={0} to={112}>
          et&nbsp;
        </Part>
        <Part letters={LETTERS.R} from={120.28} to={234.74}>
          eady
        </Part>
      </span>
      <span className="block" aria-hidden="true">
        <Part letters={LETTERS.W} from={215.73} to={405.46}>
          ith&nbsp;
        </Part>
        <Part letters={LETTERS.T + LETTERS.E + LETTERS.lastE} from={406.87} to={SIZE.width} />
      </span>
    </h2>
  );
}

/** Plays while it is on screen, until it is paused. */
function WardrobeVideo() {
  const ref = useRef<HTMLVideoElement>(null);
  const visible = useInView(ref, { amount: 0.25 });
  const reduce = useReducedMotion();
  const [choice, setChoice] = useState<"play" | "pause" | null>(null);
  const [playing, setPlaying] = useState(false);
  const wanted = choice ? choice === "play" : !reduce;

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (!visible || !wanted) {
      video.pause();
      return;
    }
    // Phones only autoplay video they can see is muted.
    video.muted = true;
    video.setAttribute("muted", "");
    // Low Power Mode can still refuse; the button then starts it.
    video.play().catch(() => {});
  }, [visible, wanted]);

  const toggle = () => {
    const video = ref.current;
    if (!video) return;
    setChoice(video.paused ? "play" : "pause");
    if (video.paused) video.play().catch(() => {});
    else video.pause();
  };

  return (
    <div className="relative mx-auto mt-16 aspect-[5/8] w-[min(72vw,20rem)] md:mx-0 md:mt-0 md:w-[min(40vw,27.5rem,calc((100svh-9rem)*0.625))]">
      <svg viewBox="0 0 100 160" className="absolute inset-0 h-full w-full overflow-visible" fill="none" aria-hidden="true">
        <path
          d="M-4 160V50A54 54 0 0 1 104 50V160"
          stroke="#E9E1F2"
          strokeOpacity=".8"
          strokeWidth="1.5"
          strokeDasharray="8 6"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div className="relative h-full overflow-hidden rounded-t-full bg-[#5A3580]">
        <Image
          src="/hero-poster.jpg"
          alt="Choosing clothes from an open wardrobe"
          fill
          sizes="(min-width: 768px) 440px, 72vw"
          className="object-cover"
        />
        <video
          ref={ref}
          src="/hero-loop.mp4"
          // Browsers paint their own controls over it when scripts are off; the photo stands in.
          className="absolute inset-0 h-full w-full object-cover [@media(scripting:none)]:hidden"
          muted
          loop
          playsInline
          preload="none"
          aria-hidden="true"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
        />
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? "Pause video" : "Play video"}
          className="absolute bottom-4 right-4 flex h-11 w-11 items-center justify-center rounded-full bg-mat-deep text-chalk transition-colors hover:text-thread focus-visible:rounded-full focus-visible:shadow-[0_0_0_8px_#2A1242] [@media(scripting:none)]:hidden"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
            <path d={playing ? "M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" : "M8 5v14l11-7z"} />
          </svg>
        </button>
      </div>
    </div>
  );
}

export function CallToAction() {
  return (
    <section className="home-dark relative overflow-clip bg-mat-deep">
      <div className="container-shell flex flex-col pt-24 md:flex-row md:items-end md:justify-between md:gap-10">
        <div className="md:self-center md:pb-24">
          <OpeningName />
          <Link href="/book" className={`${labelClass} mt-10 lg:mt-14`} data-track="home_footer_book">
            Book Now
          </Link>
        </div>
        <WardrobeVideo />
      </div>
    </section>
  );
}

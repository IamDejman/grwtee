"use client";

import { Dialog, DialogPanel, DialogTitle } from "@headlessui/react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { PlayMark } from "@/components/gallery/PlayMark";
import type { Slide } from "@/lib/slideshow-data";

const prefersStill = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const controlClass =
  "absolute flex h-12 w-12 touch-manipulation items-center justify-center rounded-full bg-mat text-cream-light transition-colors focus-visible:rounded-full active:bg-purple-medium aria-disabled:cursor-default aria-disabled:bg-mat aria-disabled:opacity-40 [@media(hover:hover)]:hover:[&:not([aria-disabled=true])]:bg-purple-medium";

function Film({ slide, current }: { slide: Extract<Slide, { type: "video" }>; current: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  const play = () => {
    // A phone that is saving power can refuse. The play mark is still there to press.
    ref.current?.play().catch(() => setPlaying(false));
  };

  useEffect(() => {
    const video = ref.current;
    if (!video || !current) return;
    video.muted = true;
    video.currentTime = 0;
    if (!prefersStill()) play();
    return () => video.pause();
  }, [current]);

  return (
    <button
      type="button"
      aria-label={playing ? "Pause video" : "Play video"}
      onClick={() => (playing ? ref.current?.pause() : play())}
      className="absolute inset-0"
    >
      <video
        ref={ref}
        src={slide.src}
        poster={slide.poster}
        muted
        playsInline
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        className="h-full w-full object-cover"
      />
      {!playing && <PlayMark className="absolute left-1/2 top-1/2 w-20 -translate-x-1/2 -translate-y-1/2" />}
    </button>
  );
}

/** One photo at a time, carried up from its place on the page and back to it. Swiped, or moved with the arrows. */
export default function PortfolioLightbox({
  slides,
  start,
  thumbs,
  tileOf,
  onClose
}: {
  slides: Slide[];
  start: number;
  /** What the page already shows of each photo, until the large one is here. */
  thumbs: string[];
  tileOf: (index: number) => HTMLElement | null | undefined;
  onClose: (last: number) => void;
}) {
  const [index, setIndex] = useState(start);
  /** Photos loaded so far. It only grows, so nothing goes blank while it slides away. */
  const [ready, setReady] = useState({ from: start - 1, to: start + 1 });
  const at = useRef(start);
  const panelRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const opened = useRef(0);
  const still = useRef(0);
  /** While an arrow moves the row, where it is says nothing about where it will stop. */
  const driven = useRef(false);
  const closing = useRef(false);

  const show = useCallback((next: number) => {
    window.clearTimeout(still.current);
    if (next === at.current) return;
    // The photo being left can't keep the focus, which a video may have.
    if (trackRef.current?.contains(document.activeElement)) trackRef.current.focus({ preventScroll: true });
    at.current = next;
    setIndex(next);
    setReady(({ from, to }) => ({ from: Math.min(from, next - 1), to: Math.max(to, next + 1) }));
  }, []);

  /** A swipe only counts once it has come to rest. What is pressed before that goes by the photo on the screen. */
  const catchUp = useCallback(() => {
    const track = trackRef.current;
    if (!track || driven.current) return;
    // Pulled past either end, the row is on its way back.
    show(Math.min(slides.length - 1, Math.max(0, Math.round(track.scrollLeft / track.clientWidth))));
  }, [show, slides.length]);

  const go = useCallback(
    (step: number) => {
      if (closing.current) return;
      catchUp();
      const next = Math.min(slides.length - 1, Math.max(0, at.current + step));
      if (next === at.current) return;
      show(next);
      const track = trackRef.current;
      driven.current = true;
      track?.scrollTo({ left: next * track.clientWidth, behavior: prefersStill() ? "instant" : "smooth" });
    },
    [catchUp, show, slides.length]
  );

  /** Moves the photo between its place on the page and the screen while the rest fades. */
  const carry = useCallback(
    (direction: "normal" | "reverse") => {
      const panel = panelRef.current;
      const frame = trackRef.current?.children[at.current]?.firstElementChild;
      const tile = tileOf(at.current);
      if (!panel || !frame || !tile || prefersStill()) return Promise.resolve();
      const timing = { duration: 340, easing: "cubic-bezier(0.3, 0.7, 0.2, 1)", direction, fill: "both" } as const;
      const shuts = direction === "reverse";
      // Closed while it is still opening, it turns back from where it is.
      const transform = shuts ? getComputedStyle(frame).transform : "none";
      frame.getAnimations().forEach((move) => move.cancel());
      const from = tile.getBoundingClientRect();
      const to = frame.getBoundingClientRect();
      const x = from.left + from.width / 2 - to.left - to.width / 2;
      const y = from.top + from.height / 2 - to.top - to.height / 2;
      const moves = [
        frame.animate([{ transform: `translate(${x}px, ${y}px) scale(${from.width / to.width})` }, { transform }], timing),
        ...Array.from(panel.querySelectorAll("[data-fades]"), (part) =>
          part.animate([{ opacity: 0 }, { opacity: shuts ? getComputedStyle(part).opacity : 1 }], timing)
        )
      ];
      return Promise.all(moves.map((move) => move.finished)).then(() => {});
    },
    [tileOf]
  );

  const close = () => {
    if (closing.current) return;
    catchUp();
    closing.current = true;
    const track = trackRef.current;
    track?.scrollTo({ left: at.current * track.clientWidth, behavior: "instant" });
    const reveal = () => tileOf(at.current)?.scrollIntoView({ block: "nearest", behavior: "instant" });
    const done = () => onClose(at.current);
    reveal();
    // The photos on the page grow as it scrolls, and need a frame to get to their size there.
    requestAnimationFrame(() => {
      reveal();
      carry("reverse").then(done, done);
    });
  };

  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const stay = () => track.scrollTo({ left: at.current * track.clientWidth, behavior: "instant" });
    opened.current = performance.now();
    stay();
    carry("normal").catch(() => {});
    // Turning the phone changes how wide a photo's place is.
    const turned = new ResizeObserver(stay);
    turned.observe(track);
    // Zoomed in, the row holds still so one finger can move over the photo in every direction.
    const lens = window.visualViewport;
    const zoomed = () => track.toggleAttribute("data-zoomed", (lens?.scale ?? 1) > 1.01);
    zoomed();
    lens?.addEventListener("resize", zoomed);
    return () => {
      turned.disconnect();
      lens?.removeEventListener("resize", zoomed);
      window.clearTimeout(still.current);
    };
    // Only when the viewer opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      // With one of these it is the browser's own, such as going back.
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      go(event.key === "ArrowRight" ? 1 : -1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  const onScroll = () => {
    window.clearTimeout(still.current);
    still.current = window.setTimeout(() => {
      const track = trackRef.current;
      if (!track || closing.current) return;
      const place = track.scrollLeft / track.clientWidth;
      const nearest = Math.round(place);
      // Held between two photos, it hasn't arrived yet.
      if (Math.abs(place - nearest) > 0.02) return;
      driven.current = false;
      show(nearest);
    }, 100);
  };

  return (
    <Dialog open onClose={close} className="relative z-[60]">
      <DialogPanel ref={panelRef} className="workroom fixed inset-0">
        <div data-fades className="absolute inset-0 bg-mat-deep" />
        <DialogTitle className="sr-only" aria-live="polite">
          {slides[index].alt}, {index + 1} of {slides.length}
        </DialogTitle>
        <div
          ref={trackRef}
          tabIndex={-1}
          onScroll={onScroll}
          className="absolute inset-0 flex touch-pan-x touch-pinch-zoom snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-contain outline-none [scrollbar-width:none] data-[zoomed]:touch-auto data-[zoomed]:overflow-hidden data-[zoomed]:overscroll-auto [&::-webkit-scrollbar]:hidden"
        >
          {slides.map((slide, i) => (
            <div
              key={slide.src}
              inert={i !== index}
              onClick={(event) => {
                // The second tap of a double tap that opened the photo can land here.
                if (event.target === event.currentTarget && performance.now() - opened.current > 500) close();
              }}
              className="flex h-full w-full flex-none snap-center snap-always items-center justify-center"
            >
              <div
                className="relative w-[min(100vw,(100svh-8rem)*var(--ratio))] bg-cover landscape:w-[min(100vw-9rem,(100svh-2rem)*var(--ratio))]"
                style={
                  {
                    "--ratio": slide.width / slide.height,
                    aspectRatio: `${slide.width} / ${slide.height}`,
                    backgroundImage: thumbs[i] ? `url("${thumbs[i]}")` : undefined
                  } as CSSProperties
                }
              >
                {i < ready.from || i > ready.to ? null : slide.type === "video" ? (
                  <Film slide={slide} current={i === index} />
                ) : (
                  <Image
                    src={slide.src}
                    alt={slide.alt}
                    fill
                    sizes="(orientation: portrait) 100vw, 67vh"
                    loading="eager"
                    draggable={false}
                  />
                )}
              </div>
            </div>
          ))}
        </div>
        <div data-fades>
          <button type="button" onClick={close} aria-label="Close" className={`${controlClass} right-2 top-2 lg:right-4 lg:top-4`}>
            <X aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => go(-1)}
            aria-label="Previous"
            aria-disabled={index === 0}
            className={`${controlClass} bottom-2 left-2 landscape:bottom-auto landscape:top-1/2 landscape:-translate-y-1/2 lg:left-4`}
          >
            <ChevronLeft aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => go(1)}
            aria-label="Next"
            aria-disabled={index === slides.length - 1}
            className={`${controlClass} bottom-2 right-2 landscape:bottom-auto landscape:top-1/2 landscape:-translate-y-1/2 lg:right-4`}
          >
            <ChevronRight aria-hidden="true" />
          </button>
        </div>
      </DialogPanel>
    </Dialog>
  );
}

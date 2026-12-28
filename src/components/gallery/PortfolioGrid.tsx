"use client";

import Image from "next/image";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { GarmentBag } from "@/components/gallery/GarmentBag";
import { PlayMark } from "@/components/gallery/PlayMark";
import type { Slide } from "@/lib/slideshow-data";

const loadLightbox = () => import("@/components/gallery/PortfolioLightbox");
type Lightbox = Awaited<ReturnType<typeof loadLightbox>>["default"];

/** Have the viewer ready by the time a photo is pressed. If this fails, pressing it tries again. */
const warmUp = () => {
  loadLightbox().catch(() => {});
};

/** How many photos stand side by side in each row, on phones, tablets and wider. The last number repeats. */
const ROWS = { s: [1, 1, 1, 2, 1, 2, 2], m: [1, 2, 2, 2, 3], l: [3, 3, 4] };
/** The least width a row makes room for, in photo heights, so that a photo left alone isn't blown up. */
const LEAST = { s: 0, m: 1.2, l: 1.9 };
type Size = keyof typeof ROWS;

/** Photos in a row are equally tall and fill its width. `side` runs from -1 to 1 across the row. */
function hang(slides: Slide[], size: Size) {
  const places: { share: number; gaps: number; side: number }[] = [];
  for (let row = 0; places.length < slides.length; row++) {
    const inRow = ROWS[size][Math.min(row, ROWS[size].length - 1)];
    const photos = slides.slice(places.length, places.length + inRow);
    const across = photos.reduce((sum, { width, height }) => sum + width / height, 0);
    photos.forEach(({ width, height }, i) =>
      places.push({
        share: width / height / Math.max(across, LEAST[size]),
        gaps: photos.length - 1,
        side: photos.length > 1 ? (2 * i) / (photos.length - 1) - 1 : 0
      })
    );
  }
  return places;
}

const widthOf = ({ share, gaps }: { share: number; gaps: number }) =>
  `calc((100% - ${gaps} * var(--gap)) * ${share.toFixed(4)} - 0.5px)`;

/** How wide each photo is drawn, for the browser to pick a file by. From 1024px the bag hangs between the next two. */
function sizesOf(i: number, s: number, m: number, l: number) {
  if (i === 0) return "(min-width: 1600px) 540px, (min-width: 1024px) 28vw, (min-width: 640px) 60vw, 88vw";
  const wide = i < 3 ? { px: 486, vw: 26 } : { px: Math.round(l * 1536), vw: Math.round(l * 96) };
  return `(min-width: 1600px) ${wide.px}px, (min-width: 1024px) ${wide.vw}vw, (min-width: 640px) ${Math.round(m * 96)}vw, ${Math.round(s * 96)}vw`;
}

export function PortfolioGrid({ slides }: { slides: Slide[] }) {
  const tiles = useRef<(HTMLButtonElement | null)[]>([]);
  const last = useRef<number | null>(null);
  const [opened, setOpened] = useState<{ Lightbox: Lightbox; start: number; thumbs: string[] } | null>(null);
  const s = hang(slides, "s");
  const m = hang(slides, "m");
  const l = hang(slides, "l");

  const open = (start: number) => {
    loadLightbox().then(
      ({ default: Lightbox }) =>
        setOpened({ Lightbox, start, thumbs: tiles.current.map((tile) => tile?.querySelector("img")?.currentSrc ?? "") }),
      // Without the viewer, the photo itself.
      () => window.location.assign(slides[start].src)
    );
  };

  // A closed viewer gives focus back to the photo it was opened from and, on an iPhone, puts the page back there too.
  // Move both on to the last one seen: the page before it is drawn again, focus right after the viewer lets go of it.
  useLayoutEffect(() => {
    if (opened || last.current === null) return;
    tiles.current[last.current]?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [opened]);
  useEffect(() => {
    if (opened || last.current === null) return;
    const seen = tiles.current[last.current];
    // The viewer lets go in a microtask of its own, queued before this one.
    queueMicrotask(() => seen?.focus({ preventScroll: true }));
  }, [opened]);

  const photos = slides.map((slide, i) => (
    <button
      key={slide.src}
      ref={(tile) => {
        tiles.current[i] = tile;
      }}
      type="button"
      aria-haspopup="dialog"
      onClick={() => open(i)}
      onPointerEnter={warmUp}
      onFocus={warmUp}
      className="look-photo"
    >
      <Image
        src={slide.type === "video" ? slide.poster : slide.src}
        alt={slide.alt}
        width={slide.width}
        height={slide.height}
        sizes={sizesOf(i, s[i].share, m[i].share, l[i].share)}
        loading={i < 3 ? "eager" : "lazy"}
        fetchPriority={i === 0 ? "high" : undefined}
        className="h-auto w-full"
      />
      {slide.type === "video" && <PlayMark className="absolute bottom-3 left-3 w-12 lg:bottom-4 lg:left-4 lg:w-14" />}
    </button>
  ));

  return (
    <>
      <ul className="look-list">
        <li className="look-bag">
          <GarmentBag>{photos[0]}</GarmentBag>
        </li>
        {photos.slice(1).map((photo, i) => (
          <li
            key={photo.key}
            className="look"
            style={
              {
                "--s": widthOf(s[i + 1]),
                "--m": widthOf(m[i + 1]),
                "--l": widthOf(l[i + 1]),
                "--s-side": s[i + 1].side,
                "--m-side": m[i + 1].side,
                "--l-side": l[i + 1].side
              } as CSSProperties
            }
          >
            {photo}
          </li>
        ))}
      </ul>
      {opened && (
        <opened.Lightbox
          slides={slides}
          start={opened.start}
          thumbs={opened.thumbs}
          tileOf={(i) => tiles.current[i]}
          onClose={(index) => {
            last.current = index;
            setOpened(null);
          }}
        />
      )}
    </>
  );
}

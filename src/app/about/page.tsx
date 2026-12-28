import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { darkLabelClass } from "@/components/ui/sewn";
import { Wordmark } from "@/components/ui/Wordmark";

export const metadata = {
  title: "About GRWTEE",
  description:
    "Get Ready With Tee - professional styling partner. Virtual styling first, physical styling on request."
};

const PILLARS = [
  {
    name: "Non-Conformity",
    text: (
      <>
        <Wordmark /> exists outside the pressure of trends. We believe personal style should be intentional and
        independent. Our approach is rooted in curating looks that reflect individuality, pieces and styling choices that
        feel authentic rather than dictated by the moment.
      </>
    ),
    photos: [
      {
        src: "/slideshow/524B424F-2713-4F70-8B6F-3B24632AD5EB.jpeg",
        alt: "Yellow aviator glasses with a denim mini dress and a black coat with brown leather sleeves",
        ratio: "2 / 3"
      }
    ]
  },
  {
    name: "Versatility",
    text: (
      <>
        Versatility at <Wordmark /> is about depth within identity. Rather than redefining someone&apos;s style, we expand
        it. If your aesthetic is chic, we explore every dimension of chic, from understated elegance to bold expression.{" "}
        <Wordmark /> reveals the range within a style, allowing it to evolve while remaining unmistakably yours.
      </>
    ),
    photos: [
      {
        src: "/slideshow/BAE85DBB-6551-4236-8DEE-87A13D1D4CA0.jpeg",
        alt: "A denim mini dress with gold buttons and black knee boots",
        ratio: "2 / 3"
      },
      {
        src: "/slideshow/C7AEB60E-1E99-4A64-B0EF-4C5158C358C9.jpeg",
        alt: "The same dress and boots under a black coat with brown leather sleeves",
        ratio: "2 / 3"
      }
    ]
  },
  {
    name: "Timeless",
    text: (
      <>
        To be of the moment while remaining beyond it. <Wordmark /> looks are designed with longevity in mind, curated
        looks that can return years later and still feel relevant, admired, and true. Fashion may evolve, but true style
        holds its value across time.
      </>
    ),
    photos: [
      {
        src: "/slideshow/d2de7734-13a0-4251-ba0c-c21b08124766.jpeg",
        alt: "A long black gown between white columns",
        ratio: "948 / 1281"
      }
    ]
  }
];

/** How wide the photos are shown, alone and side by side. */
const SINGLE = "(min-width: 1240px) 490px, (min-width: 640px) 42vw, 100vw";
const PAIR = "(min-width: 1240px) 343px, (min-width: 640px) 28vw, 50vw";

const headingClass = "text-balance font-heading text-[2rem] font-medium leading-tight lg:text-[2.5rem]";
const textClass = "mt-4 max-w-[36rem] text-pretty font-body text-lg leading-relaxed lg:text-xl lg:leading-relaxed";

/** A ribbon of woven label. Past the twist it shows its back, where the colours swap. */
function Ribbon({ className, front, back }: { className: string; front: ReactNode; back: ReactNode }) {
  return (
    <div className={`ribbon ${className} font-heading font-medium leading-none`}>
      <div className="ribbon-front">
        <div className="ribbon-face">{front}</div>
      </div>
      <div className="ribbon-back">
        <div className="ribbon-face">{back}</div>
      </div>
    </div>
  );
}

export default function AboutPage() {
  return (
    <div className="workroom lining bg-thread pb-20 pt-10 text-mat-deep lg:pb-28 lg:pt-16">
      <Ribbon
        className="ribbon-title"
        front={
          <h1 className="ribbon-words">
            <span className="text-[clamp(2.75rem,7vw,7rem)]">About </span>
            <span className="ribbon-name">
              <Wordmark />
            </span>
          </h1>
        }
        back={
          <p translate="no" className="ribbon-words ribbon-meaning">
            <span>Get Ready </span>
            <span>With Tee</span>
          </p>
        }
      />

      <div className="mx-auto grid max-w-[77.5rem] gap-10 px-6 pt-10 sm:px-8 lg:grid-cols-2 lg:gap-20 lg:pt-16">
        <section>
          <h2 className={headingClass}>
            What is <Wordmark />?
          </h2>
          <p className={textClass}>
            <Wordmark /> stands for Get Ready With Tee. We are a professional styling service that primarily offers virtual
            styling for convenience, but we also provide physical styling on request.
          </p>
        </section>
        <section>
          <h2 className={headingClass}>Our Mission</h2>
          <p className={textClass}>
            Our mission is to help you discover and express your personal style through curated looks tailored to your body
            type, lifestyle, and preferences.
          </p>
        </section>
      </div>

      <section aria-labelledby="dna-heading" className="pillars mt-20 lg:mt-32">
        <div className="relative z-10 mx-auto w-full max-w-[77.5rem] px-6 sm:px-8">
          <div className="sm:w-7/12 sm:pr-8">
            <h2 id="dna-heading" className={headingClass}>
              <Wordmark /> DNA
            </h2>
            <p className={textClass}>
              At <Wordmark />, our styling philosophy is built on three defining pillars:{" "}
              <span className="whitespace-nowrap">Non-Conformity</span>, Versatility, and Timelessness. These values shape
              how we approach style, identity, and expression.
            </p>
          </div>
        </div>
        <ul className="mt-12 grid gap-20 sm:gap-16 lg:gap-24">
          {PILLARS.map((pillar, i) => (
            <li key={pillar.name} className={`pillar ${i % 2 ? "pillar-turned" : ""}`}>
              <div className={`pillar-photos ${pillar.photos.length > 1 ? "grid grid-cols-2" : ""}`}>
                {pillar.photos.map((photo) => (
                  <div key={photo.src} className="relative" style={{ aspectRatio: photo.ratio }}>
                    <Image
                      src={photo.src}
                      alt={photo.alt}
                      fill
                      loading={i === 0 ? "eager" : "lazy"}
                      sizes={pillar.photos.length > 1 ? PAIR : SINGLE}
                      className="object-cover"
                    />
                  </div>
                ))}
              </div>
              <Ribbon
                className="ribbon-pillar"
                front={<h3 className="ribbon-words">{pillar.name}</h3>}
                back={
                  <div aria-hidden className="ribbon-words">
                    {pillar.name}
                  </div>
                }
              />
              <p className="pillar-text max-w-[34rem] text-pretty font-body text-lg leading-relaxed lg:text-xl lg:leading-relaxed">
                {pillar.text}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <div className="mx-auto mt-20 flex max-w-[77.5rem] flex-wrap items-center gap-x-8 gap-y-4 px-6 sm:px-8 lg:mt-24">
        <Link href="/book" className={darkLabelClass}>
          Book Now
        </Link>
        <Link
          href="/services"
          className="inline-flex min-h-11 items-center font-body text-base underline decoration-mat-deep/50 decoration-dashed underline-offset-[6px] transition-colors hover:decoration-mat-deep"
        >
          View Our Services
        </Link>
      </div>
    </div>
  );
}

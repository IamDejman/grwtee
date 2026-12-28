import type { ReactNode } from "react";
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
    )
  },
  {
    name: "Versatility",
    text: (
      <>
        Versatility at <Wordmark /> is about depth within identity. Rather than redefining someone&apos;s style, we expand
        it. If your aesthetic is chic, we explore every dimension of chic, from understated elegance to bold expression.{" "}
        <Wordmark /> reveals the range within a style, allowing it to evolve while remaining unmistakably yours.
      </>
    )
  },
  {
    name: "Timeless",
    text: (
      <>
        To be of the moment while remaining beyond it. <Wordmark /> looks are designed with longevity in mind, curated
        looks that can return years later and still feel relevant, admired, and true. Fashion may evolve, but true style
        holds its value across time.
      </>
    )
  }
];

const headingClass = "text-balance font-heading text-[2rem] font-medium leading-tight lg:text-[2.5rem]";
const textClass = "mt-4 max-w-[36rem] text-pretty font-body text-lg leading-relaxed lg:text-xl lg:leading-relaxed";

/** A woven ribbon. Past the twist it shows its back, in paler cloth. */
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
    <div className="workroom ribbons bg-white pb-20 pt-10 text-mat-deep lg:pb-28 lg:pt-16">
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

      <section aria-labelledby="dna-heading" className="mt-16 lg:mt-28">
        <div className="mx-auto max-w-[77.5rem] px-6 sm:px-8 lg:grid lg:grid-cols-2 lg:gap-20">
          <h2 id="dna-heading" className={headingClass}>
            <Wordmark /> DNA
          </h2>
          <p className={`${textClass} lg:mt-0`}>
            At <Wordmark />, our styling philosophy is built on three defining pillars:{" "}
            <span className="whitespace-nowrap">Non-Conformity</span>, Versatility, and Timelessness. These values shape
            how we approach style, identity, and expression.
          </p>
        </div>
        <ul className="mt-10 grid gap-12 lg:mt-14 lg:gap-5">
          {PILLARS.map((pillar) => (
            <li key={pillar.name} className="pillar">
              <Ribbon
                className="ribbon-pillar"
                front={<h3 className="ribbon-words">{pillar.name}</h3>}
                back={
                  <div aria-hidden className="ribbon-words lg:hidden">
                    {pillar.name}
                  </div>
                }
              />
              <p className="pillar-text max-w-[34rem] text-pretty font-body text-lg leading-relaxed xl:text-xl xl:leading-relaxed">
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

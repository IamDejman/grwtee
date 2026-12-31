"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { NewsletterForm } from "@/components/NewsletterForm";

function InstagramIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="M7.5 2.5h9A5 5 0 0 1 21.5 7.5v9a5 5 0 0 1-5 5h-9a5 5 0 0 1-5-5v-9a5 5 0 0 1 5-5Z"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path
        d="M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path
        d="M17.5 6.75h.01"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

// Only the pages the header and phone menu leave out.
const quickLinks = [
  { href: "/inner-circle", label: "Inner Circle" },
  { href: "/faq", label: "FAQ" },
  { href: "/contact", label: "Contact" }
];

const legalLinks = [
  { href: "/terms", label: "Terms & Conditions" },
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/payment", label: "Payment Policies" }
];

export function Footer() {
  const pathname = usePathname();
  const instagramUrl =
    process.env.NEXT_PUBLIC_INSTAGRAM_URL || "https://instagram.com/grwtee";

  // Hide the public footer on admin routes.
  if (pathname && /^\/(admin|december|book|agreement|looks)(\/|$)/.test(pathname)) return null;

  return (
    <footer className="pattern-dark">
      <div className="container-shell pb-6 pt-12">
        <div className="grid grid-cols-1 gap-9 md:grid-cols-[minmax(0,1fr)_20rem] md:items-end md:gap-12">
          <blockquote>
            <p className="max-w-[36rem] text-balance font-heading text-xl leading-snug text-cream lg:text-2xl lg:leading-snug">
              &ldquo;The least of you will become a thousand, the smallest a mighty nation. I&nbsp;am&nbsp;the&nbsp;Lord; in its time I will do this swiftly.&rdquo;
            </p>
            <cite className="mt-3 block text-sm not-italic text-gold-light">
              Isaiah 60:22 NIV
            </cite>
          </blockquote>
          <NewsletterForm />
        </div>

        <div className="mt-8 flex flex-wrap items-center gap-x-10 text-sm text-cream/90">
          <nav aria-label="Footer">
            <ul className="flex flex-wrap gap-x-7">
              {[...quickLinks, ...legalLinks].map((l) => (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    className="-mx-2.5 flex min-h-11 items-center px-2.5 transition hover:text-gold-light"
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="flex items-center gap-2 lg:ml-auto">
            <a
              href="mailto:book@grwtee.com"
              className="flex min-h-11 items-center transition hover:text-gold-light"
            >
              book@grwtee.com
            </a>
            <motion.a
              href={instagramUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full text-cream transition hover:bg-cream/10 hover:text-gold-light"
              aria-label="Visit GRWTEE on Instagram"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.98 }}
            >
              <InstagramIcon className="h-5 w-5" />
            </motion.a>
          </div>
          <p className="flex min-h-11 w-full items-center gap-2 lg:order-first lg:w-auto">
            © {new Date().getFullYear()}
            <Image src="/logo.svg" alt="GRWTEE" width={84} height={16} className="brightness-0 invert" style={{ width: 84, height: "auto" }} />
          </p>
        </div>
      </div>
    </footer>
  );
}

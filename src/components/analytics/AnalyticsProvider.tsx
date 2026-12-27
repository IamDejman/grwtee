"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { gtag, isGALoaded, trackEvent } from "@/lib/analytics";

/**
 * Pages Google never hears about: a manage link's token is the only key to that booking, as a looks
 * link's is to those photos, an account deletion link deletes an app account, and even being a client
 * is confidential under the agreement.
 */
const PRIVATE = /\/manage(\/|$)|^\/(agreement|looks|admin|delete-account\/confirm)(\/|$)/;

export function AnalyticsProvider({ gaId }: { gaId: string | undefined }) {
  const pathname = usePathname();
  const privatePage = PRIVATE.test(pathname);
  const prevPathRef = useRef<string | null>(null);

  useEffect(() => {
    if (!gaId || privatePage || !isGALoaded()) return;
    // Only send page_view on client-side navigation (skip initial load; GA config handles that)
    if (prevPathRef.current !== null && prevPathRef.current !== pathname) {
      gtag("event", "page_view", { page_path: pathname });
    }
    prevPathRef.current = pathname;
  }, [gaId, pathname, privatePage]);

  // One listener for every link or button marked data-track="name", so server components can be
  // tracked without becoming client components.
  useEffect(() => {
    if (!gaId || privatePage) return;
    const onClick = (e: MouseEvent) => {
      const el = e.target instanceof Element ? e.target.closest("[data-track]") : null;
      const cta = el?.getAttribute("data-track");
      if (cta) trackEvent("cta_click", { cta, page_path: window.location.pathname });
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [gaId, privatePage]);

  if (!gaId || privatePage) return null;

  const debug = process.env.NODE_ENV === "development" ? ", { debug_mode: true }" : "";
  // The few lines that define gtag() run as soon as the page is interactive, so events fired before
  // Google's script arrives wait in the queue instead of being lost. The script itself loads once
  // the page has finished loading and the browser is idle: it is the largest on every page
  // (177 KB) and was preloaded ahead of the page's own on slow phones.
  // Once loaded it stays through in-app navigation and watches for new pages and link clicks by
  // itself, so its own off switch reads the address each time it wants to send something.
  return (
    <>
      <Script id="ga-init" strategy="afterInteractive">
        {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
Object.defineProperty(window, ${JSON.stringify(`ga-disable-${gaId}`)}, { configurable: true, get: function(){ return ${PRIVATE}.test(location.pathname); } });
gtag('js', new Date());
gtag('config', ${JSON.stringify(gaId)}${debug});`}
      </Script>
      <Script
        id="ga"
        strategy="lazyOnload"
        src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`}
      />
    </>
  );
}

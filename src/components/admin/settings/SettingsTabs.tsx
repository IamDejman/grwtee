"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

export function SettingsTabs({ tabs, active }: { tabs: readonly { id: string; label: string }[]; active: string }) {
  const open = useRef<HTMLAnchorElement>(null);

  // The tabs are wider than a phone, so the open one can start out of sight.
  useEffect(() => {
    open.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [active]);

  return (
    <nav aria-label="Settings sections" className="-mx-4 mb-6 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
      <ul className="flex w-max gap-1 border-b border-atelier-border sm:w-auto">
        {tabs.map((t) => (
          <li key={t.id}>
            <Link
              ref={t.id === active ? open : undefined}
              href={t.id === "business" ? "/admin/settings" : `/admin/settings?tab=${t.id}`}
              aria-current={t.id === active ? "page" : undefined}
              className={`-mb-px block whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition max-lg:py-3 ${
                t.id === active ? "border-purple-dark text-atelier-ink" : "border-transparent text-atelier-muted hover:text-atelier-ink"
              }`}
            >
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

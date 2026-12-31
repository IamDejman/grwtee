import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Shell } from "@/components/agreement/Shell";
import { AgreementError } from "@/lib/agreement/errors";
import { byMonth, dayInMonth, monthOf } from "@/lib/clients/days";
import { fromLink } from "@/lib/clients/link";
import { shopOf } from "@/lib/clients/links";
import { listLooks } from "@/lib/clients/looks";
import { callName } from "@/lib/clients/messages";
import { smallWidth } from "@/lib/clients/photos";
import { openDetails } from "@/lib/clients/service";
import type { LookView } from "@/lib/clients/types";

const title = "Your looks";

export const metadata: Metadata = {
  title,
  robots: { index: false, follow: false },
  // The link is all it takes to see these photos; never leak it to other sites.
  referrer: "no-referrer",
  // What a chat shows under the link.
  openGraph: { title, siteName: "GRWTEE", images: ["/og-image.png"] },
  twitter: { card: "summary_large_image", title, images: ["/og-image.png"] }
};

// A link that is turned off stops working at once.
export const dynamic = "force-dynamic";

/** A look takes a column for each photo, up to a whole row, so every photo on the page is the same width. */
const ACROSS = [
  { look: "", photos: "" },
  { look: "sm:col-span-2", photos: "sm:grid-cols-2" },
  { look: "sm:col-span-2 lg:col-span-3", photos: "sm:grid-cols-2 lg:grid-cols-3" }
];

function Look({ look, token, first }: { look: LookView; token: string; first: boolean }) {
  const { photos, note, links } = look;
  const day = dayInMonth(look.day);
  const across = ACROSS[Math.min(photos.length, ACROSS.length) - 1] ?? ACROSS[0];
  return (
    <li className={across.look}>
      {/* On a phone, more than one photo is a row to swipe through, with the next one showing at the edge. */}
      <ul className={`-mx-3 flex snap-x snap-mandatory scroll-px-3 gap-3 overflow-x-auto px-3 sm:mx-0 sm:grid sm:gap-6 sm:overflow-visible sm:px-0 ${across.photos}`}>
        {photos.map((photo, i) => {
          const src = `/api/looks/${token}/${photo.id}`;
          return (
            <li key={photo.id} className={`shrink-0 snap-start sm:w-auto ${photos.length > 1 ? "w-[85%]" : "w-full"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={src}
                srcSet={`${src}?small ${smallWidth(photo)}w, ${src} ${photo.width}w`}
                sizes="(min-width: 1024px) 23rem, (min-width: 640px) 50vw, 100vw"
                width={photo.width}
                height={photo.height}
                alt={`${look.title || day}, photo ${i + 1}`}
                loading={first && !i ? "eager" : "lazy"}
                fetchPriority={first && !i ? "high" : undefined}
                className="h-auto w-full rounded-lg bg-mat-deep"
              />
            </li>
          );
        })}
      </ul>
      <div className="mt-4 max-w-prose px-2 sm:px-0">
        <h3 className="font-heading text-xl font-medium text-cream [overflow-wrap:anywhere]">{look.title || day}</h3>
        {look.title ? <p className="mt-1 font-body text-base text-lilac">{day}</p> : null}
        {note ? <p className="mt-2 whitespace-pre-line font-body text-base text-chalk [overflow-wrap:anywhere]">{note}</p> : null}
        {links.length ? (
          <ul className="mt-2">
            {links.map(({ name, url }) => (
              <li key={url}>
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex min-h-11 flex-wrap items-center gap-x-2 py-2 font-body text-base text-lilac [overflow-wrap:anywhere]"
                >
                  <span className="text-cream underline decoration-thread underline-offset-4 group-hover:decoration-2">{name || shopOf(url)}</span>
                  {name ? <span>{shopOf(url)}</span> : null}
                </a>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </li>
  );
}

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const client = await fromLink(token).catch((err) => {
    if (err instanceof AgreementError) return null;
    throw err;
  });
  if (!client) notFound();
  const { shopLinks } = openDetails(client);
  const looks = (await listLooks(client.id)).map((look) => (shopLinks ? look : { ...look, links: [] }));
  return (
    <Shell wide title={`${callName(client.name)}'s looks`}>
      {looks.length ? (
        byMonth(looks).map(([month, group], i) => (
          <section key={month} aria-labelledby={`looks-${month}`} className="mt-12 sm:mt-16">
            <h2 id={`looks-${month}`} className="mx-2 border-b-2 border-dashed border-thread pb-3 font-heading text-2xl font-medium text-cream sm:mx-0">
              {monthOf(month)}
            </h2>
            <ul className="mt-6 grid grid-cols-1 gap-x-6 gap-y-12 sm:mt-8 sm:grid-flow-row-dense sm:grid-cols-2 lg:grid-cols-3">
              {group.map((look, j) => (
                <Look key={look.id} look={look} token={token} first={!i && !j} />
              ))}
            </ul>
          </section>
        ))
      ) : (
        <p className="mt-8 px-2 font-body text-lg text-chalk sm:px-0">No looks yet.</p>
      )}
    </Shell>
  );
}

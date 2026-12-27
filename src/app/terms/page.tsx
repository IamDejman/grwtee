import { branded } from "@/components/ui/Wordmark";
import { TERMS, TERMS_TITLE, TERMS_UPDATED } from "@/lib/terms";
import { formatDate } from "@/lib/utils";

export const metadata = {
  title: TERMS_TITLE,
  description: "Terms for GRWTEE styling, sourcing, payment, refunds and client information."
};

export default function TermsPage() {
  return (
    <div className="pattern-light">
      <div className="container-shell py-16">
        <h1 className="font-heading text-[28px] font-semibold leading-[36px] text-purple-dark md:text-[40px] md:leading-[48px]">
          {TERMS_TITLE}
        </h1>

        <div className="mt-8 max-w-3xl space-y-8 text-[16px] leading-8 text-gray-dark/90">
          {TERMS.map(({ title, blocks }, index) => (
            <section key={title}>
              <h2 className="font-accent text-lg font-semibold text-purple-medium">
                {index + 1}. {title}
              </h2>
              {blocks.map((block) =>
                typeof block === "string" ? (
                  <p key={block} className="mt-2">
                    {branded(block)}
                  </p>
                ) : (
                  <ul key={block[0]} className="mt-2 list-disc space-y-2 pl-6">
                    {block.map((item) => (
                      <li key={item}>{branded(item)}</li>
                    ))}
                  </ul>
                )
              )}
            </section>
          ))}

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <a
              href="/api/terms/pdf"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full border border-gray-medium/60 px-6 py-2 font-accent font-semibold text-gray-dark hover:border-green-dark hover:text-green-dark transition"
            >
              Download PDF Version
            </a>
            <p className="text-sm text-gray-dark/70">
              Last Updated: {formatDate(TERMS_UPDATED)}
            </p>
            <p className="text-sm text-gray-dark/70">
              Contact for Questions:{" "}
              <a className="font-semibold text-green-dark" href="mailto:book@grwtee.com">
                book@grwtee.com
              </a>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}



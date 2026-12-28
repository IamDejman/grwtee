import Link from "next/link";
import { PortfolioGrid } from "@/components/gallery/PortfolioGrid";
import { darkLabelClass } from "@/components/ui/sewn";
import { slides } from "@/lib/slideshow-data";

export const metadata = {
  title: "Portfolio",
  description:
    "A curated showcase of our styling work.",
};

export default function PortfolioPage() {
  return (
    <div className="workroom looks relative bg-chalk pb-16 lg:pb-24">
      <h1 className="bag-name font-heading font-medium text-cream-light">Portfolio</h1>
      <PortfolioGrid slides={slides} />
      <div className="mt-12 text-center lg:mt-16">
        <Link href="/book" data-track="portfolio_book" className={darkLabelClass}>
          Book Now
        </Link>
      </div>
    </div>
  );
}

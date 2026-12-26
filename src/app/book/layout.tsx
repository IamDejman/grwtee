import type { Metadata, Viewport } from "next";
import "@fontsource-variable/playfair-display/wght-italic.css";

export const metadata: Metadata = {
  title: "Book a Consultation",
  description: "Book your styling consultation with GRWTEE."
};

export const viewport: Viewport = {
  themeColor: "#3B1D59"
};

export default function BookLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="touch-manipulation bg-mat [color-scheme:dark] [&_:focus-visible]:outline-thread [&_[tabindex='-1']:focus-visible]:outline-none">
      {children}
    </div>
  );
}

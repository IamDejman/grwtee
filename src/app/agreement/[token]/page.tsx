import "@fontsource-variable/cormorant-garamond/wght-italic.css";
import type { Metadata } from "next";
import { AgreementPage } from "@/components/agreement/AgreementPage";

export const metadata: Metadata = {
  title: "Agreement",
  robots: { index: false, follow: false },
  // The link is half of what opens this; never leak it to other sites.
  referrer: "no-referrer"
};

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  return <AgreementPage token={(await params).token} />;
}

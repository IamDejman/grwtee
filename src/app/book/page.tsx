import { isSupportedCountry } from "libphonenumber-js";
import { headers } from "next/headers";
import { BookFlow } from "@/components/book/BookFlow";
import { getBookingRules } from "@/lib/book/settings";
import { SERVICES } from "@/lib/book/types";

// Rendered per request, for the visitor's country and the length of a consultation.
export const dynamic = "force-dynamic";

export default async function BookPage({ searchParams }: { searchParams: Promise<{ service?: string | string[] }> }) {
  const [requestHeaders, rules, { service }] = await Promise.all([headers(), getBookingRules(), searchParams]);
  const country = requestHeaders.get("x-vercel-ip-country")?.toUpperCase() ?? "";
  return (
    <BookFlow
      initialCountry={isSupportedCountry(country) ? country : ""}
      minutes={rules.slotMinutes}
      service={SERVICES.find((s) => s.value === service)?.value}
    />
  );
}

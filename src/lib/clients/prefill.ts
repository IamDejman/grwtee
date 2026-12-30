import type { BookingRequest } from "@prisma/client";
import { formatAddress, heightLabel } from "@/app/admin/(dashboard)/bookings/booking";
import { phoneText } from "@/lib/book/phone";
import { packageLabel } from "@/lib/book/types";
import { CLIENT_SERVICES, emptyDetails, LIMITS, type Details } from "./types";

type Source = Pick<
  BookingRequest,
  | "phone"
  | "service"
  | "services"
  | "stylingPackage"
  | "occupation"
  | "styleWords"
  | "heightCm"
  | "sizeSystem"
  | "topSize"
  | "bottomSize"
  | "shoeSize"
  | "addressLine"
  | "city"
  | "region"
  | "postcode"
  | "country"
>;

/** The client record a booking starts off, from what the client filled in on the form. Cut to what the record can save. */
export function detailsFrom(b: Source): Details {
  const blank = emptyDetails();
  const size = (value: string | null) => (value ? [b.sizeSystem, value].filter(Boolean).join(" ").slice(0, LIMITS.size) : "");
  // Every package is a number of looks each month, some from the wardrobe and some newly sourced.
  const looks = (b.stylingPackage?.match(/\d+/g) ?? []).reduce((sum, n) => sum + Number(n), 0);
  return {
    ...blank,
    phone: phoneText(b.phone, b.country ?? "NG").slice(0, LIMITS.phone),
    address: formatAddress(b).slice(0, LIMITS.address),
    sizes: {
      ...blank.sizes,
      height: b.heightCm ? heightLabel(b.heightCm) : "",
      top: size(b.topSize),
      bottom: size(b.bottomSize),
      shoe: size(b.shoeSize)
    },
    likes: b.styleWords.join(", ").slice(0, LIMITS.text),
    services: (b.services.length ? b.services : [b.service]).filter((value) => CLIENT_SERVICES.some((s) => s.value === value)),
    looks: looks || null,
    notes: [b.stylingPackage && packageLabel(b.stylingPackage), b.occupation && `Occupation: ${b.occupation}`].filter(Boolean).join("\n")
  };
}

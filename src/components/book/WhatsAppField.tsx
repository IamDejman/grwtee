import { isValidPhoneNumber, type CountryCode } from "libphonenumber-js";
import { FieldError } from "@/components/december/primitives";
import { PhoneField } from "@/components/december/PhoneField";
import type { BookBrief } from "@/lib/book/types";
import { FieldLabel, fieldClass } from "./ui";

export type PhoneBrief = Pick<BookBrief, "phone" | "phoneCountry">;

/** What's wrong with the client's WhatsApp number, if anything. */
export function phoneError({ phone: typed, phoneCountry }: PhoneBrief): string | undefined {
  const phone = typed.trim();
  if (!phone) return "Enter your WhatsApp number.";
  if (phone.startsWith("+")) return isValidPhoneNumber(phone) ? undefined : "Check your number and country code.";
  if (!phoneCountry) return "Choose your country code.";
  return isValidPhoneNumber(phone, phoneCountry as CountryCode) ? undefined : "Check your number and country code.";
}

export function WhatsAppField({
  label,
  brief,
  onChange,
  error
}: {
  label: string;
  brief: PhoneBrief;
  onChange: (patch: Partial<PhoneBrief>) => void;
  error?: string;
}) {
  return (
    <div>
      <FieldLabel htmlFor="whatsapp">{label}</FieldLabel>
      <PhoneField
        country={brief.phoneCountry}
        value={brief.phone}
        onCountryChange={(phoneCountry) => onChange({ phoneCountry })}
        onChange={(phone) => onChange({ phone })}
        invalid={Boolean(error)}
        describedBy={error ? "whatsapp-error" : undefined}
        className={`${fieldClass} placeholder:text-transparent`}
      />
      <div id="whatsapp-error">
        <FieldError message={error} />
      </div>
    </div>
  );
}

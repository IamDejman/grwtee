import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";

/** A phone number spaced so it can be read and checked. `country` is for one typed without its code. */
export const phoneText = (phone: string, country?: string): string =>
  parsePhoneNumberFromString(phone, country as CountryCode | undefined)?.formatInternational() ?? phone.trim();

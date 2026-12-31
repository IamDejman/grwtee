/** Format: "Thu, 14 May 2026" */
const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Africa/Lagos",
});

/** Format: "03:24 PM" */
const timeFormatter = new Intl.DateTimeFormat("en-US", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
  timeZone: "Africa/Lagos",
});

export function formatDate(date: Date | string | number): string {
  return dateFormatter.format(new Date(date));
}

export function formatTime(date: Date | string | number): string {
  // Some browsers put a narrow space before AM and PM, the server another one: the page must match.
  return timeFormatter.format(new Date(date)).replace(/\u202f/g, " ");
}

/** Format: "Thu, 14 May 2026, 03:24 PM" */
export function formatDateTime(date: Date | string | number): string {
  return `${formatDate(date)}, ${formatTime(date)}`;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

/** Format a service slug for display in emails (e.g. "virtual-personal-styling" → "Virtual Personal Styling"). */
export function formatServiceLabel(service: string): string {
  return service
    .split(/[-_\s]+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

export function isAdminEmail(email: string | null | undefined): boolean {
  return !!email && email.toLowerCase() === "book@grwtee.com";
}

/** Format booking message for display. If message is JSON with city/additionalNotes, return readable text. */
export function formatBookingMessage(message: string): string {
  const trimmed = message.trim();
  if (!trimmed.startsWith("{")) return message;
  try {
    const obj = JSON.parse(trimmed) as Record<string, unknown>;
    const city = obj.city != null && String(obj.city).trim() !== "" ? String(obj.city).trim() : null;
    const notes = obj.additionalNotes != null && String(obj.additionalNotes).trim() !== "" ? String(obj.additionalNotes).trim() : null;
    const parts: string[] = [];
    if (city) parts.push(`City: ${city}`);
    parts.push(notes ? `Additional notes: ${notes}` : "Additional notes: -");
    return parts.join("\n");
  } catch {
    return message;
  }
}



/** A `?limit=` value as a whole number from 1 to `max`, or `fallback` when
 *  it's missing or not a number (WEB-22). */
export function clampLimit(value: string | null, fallback: number, max: number): number {
  const n = value === null ? NaN : Number.parseInt(value, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(1, n));
}

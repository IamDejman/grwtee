import { birthdayText } from "@/lib/book/birthday";
import { callLabel, packageLabel } from "@/lib/book/types";
import { whatsappLink } from "@/lib/december/format";
import { useToast } from "@/components/admin/Toast";
import { Badge, Field, RowAction } from "@/components/admin/ui";
import { formatBookingMessage, formatDateTime } from "@/lib/utils";
import { birthdayLabel, bookingBirthday, formatAddress, formatDay, heightLabel, lagosSlot, sizesLabel, webLink, type Booking } from "./booking";

const linkClass = "text-purple-dark underline-offset-2 hover:underline max-lg:-my-3 max-lg:inline-block max-lg:py-3";

/** The client's brief. Rows with nothing in them are left out, so older requests stay short. */
export function BookingDetail({ booking: b }: { booking: Booking }) {
  const toast = useToast();
  const sizes = sizesLabel(b);
  const inspiration = webLink(b.inspirationLink);
  const address = formatAddress(b);
  const birthday = bookingBirthday(b);
  const countdown = birthday && birthdayLabel(birthday);
  const message = formatBookingMessage(b.message).trim();

  const copyAddress = async () => {
    try {
      await navigator.clipboard.writeText(address);
      toast.success("Address copied.");
    } catch {
      toast.error("Couldn't copy the address. Select it and copy it by hand.");
    }
  };

  return (
    <>
      <dl className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
        {b.slotStart ? (
          <Field label="Consultation">
            <p>
              {lagosSlot(b.slotStart)} Lagos
              {b.timezone && b.timezone !== "Africa/Lagos" ? ` (client in ${b.timezone})` : null}
            </p>
            {!b.heldSlot ? null : b.callVia === "whatsapp" ? (
              <a className={linkClass} href={whatsappLink(b.phone)} target="_blank" rel="noreferrer">
                Call on WhatsApp
              </a>
            ) : b.meetUrl ? (
              <a className={linkClass} href={b.meetUrl} target="_blank" rel="noreferrer">
                {b.meetUrl}
              </a>
            ) : null}
          </Field>
        ) : b.clientRef ? (
          <Field label="Call on">{callLabel(b.callVia)}</Field>
        ) : null}
        <Field label="Email">
          <a className={linkClass} href={`mailto:${b.email}`}>
            {b.email}
          </a>
        </Field>
        <Field label="Phone">
          <a className={linkClass} href={`tel:${b.phone}`}>
            {b.phone}
          </a>
        </Field>
        {b.stylingPackage ? <Field label="Package">{packageLabel(b.stylingPackage)}</Field> : null}
        {b.occupation ? <Field label="Occupation">{b.occupation}</Field> : null}
        {b.neededBy ? <Field label="Needed by">{formatDay(b.neededBy)}</Field> : null}
        {b.styleWords.length ? <Field label="Styles">{b.styleWords.join(", ")}</Field> : null}
        {sizes ? <Field label="Sizes">{sizes}</Field> : null}
        {b.heightCm ? <Field label="Height">{heightLabel(b.heightCm)}</Field> : null}
        {b.budget ? <Field label="Budget">{b.budget}</Field> : null}
        {inspiration ? (
          <Field label="Inspiration">
            <a className={linkClass} href={inspiration} target="_blank" rel="noreferrer">
              {inspiration}
            </a>
          </Field>
        ) : null}
        {birthday ? (
          <Field label="Birthday">
            <span className="flex flex-wrap items-center gap-2">
              {birthdayText(birthday)}
              {countdown ? <Badge tone="gold">{countdown}</Badge> : null}
            </span>
          </Field>
        ) : null}
        {address ? (
          <Field label="Address">
            <p className="whitespace-pre-line">{address}</p>
            <RowAction className="-ml-2.5" aria-label="Copy address" onClick={() => void copyAddress()}>
              Copy
            </RowAction>
          </Field>
        ) : null}
        {b.heardFrom.length ? <Field label="Heard from">{b.heardFrom.join(", ")}</Field> : null}
        <Field label="Received">{formatDateTime(b.createdAt)}</Field>
      </dl>
      {message ? (
        <div className="mt-6 rounded-xl bg-atelier-canvas p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-atelier-faint">{b.clientRef ? "Notes" : "Message"}</p>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-atelier-ink [overflow-wrap:anywhere]">{message}</p>
        </div>
      ) : null}
    </>
  );
}

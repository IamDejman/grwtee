import { z } from "zod";
import { parseEmail } from "@/lib/security/email-validation";
import { FIRST_DAY, LAST_DAY } from "./days";
import { CLIENT_SERVICES, LIMITS, SESSION_KINDS, type Details } from "./types";

/** What the client record API accepts. The form keeps to the same limits, so a refusal here is rare. */

export const line = (max: number) =>
  z
    .string()
    .max(max)
    .transform((s) => s.trim().replace(/\s+/g, " "));

export const text = (max: number) =>
  z
    .string()
    .max(max)
    .transform((s) => s.trim());

/** Made in the browser, so sending something again after a lost answer never adds it twice. */
export const madeId = z.string().regex(/^[a-f0-9]{32}$/);

export const nameSchema = line(LIMITS.name).pipe(z.string().min(1));

/** "" becomes null: not every client has an email. */
const emailSchema = z.string().transform((value, ctx) => {
  if (!value.trim()) return null;
  const parsed = parseEmail(value);
  if (parsed.ok) return parsed.email;
  ctx.addIssue({ code: "custom", message: parsed.message });
  return z.NEVER;
});

const size = line(LIMITS.size);
const services = CLIENT_SERVICES.map((s) => s.value);

const detailsSchema = z.object({
  phone: line(LIMITS.phone),
  address: text(LIMITS.address),
  sizes: z.object({
    height: size,
    top: size,
    bottom: size,
    dress: size,
    shoe: size,
    bust: size,
    waist: size,
    hips: size,
    leg: size
  }),
  likes: text(LIMITS.text),
  dislikes: text(LIMITS.text),
  brands: text(LIMITS.text),
  // In the form's order, each once. One that has since been dropped from the site goes too.
  services: z
    .array(z.string().max(40))
    .max(40)
    .transform((chosen) => services.filter((s) => chosen.includes(s))),
  looks: z.number().int().min(1).max(LIMITS.looks).nullable(),
  monthly: z.boolean(),
  notes: text(LIMITS.text)
}) satisfies z.ZodType<Details, unknown>;

export const recordSchema = z.object({
  rev: z.number().int().positive(),
  name: nameSchema,
  email: emailSchema,
  details: detailsSchema
});
export type RecordInput = z.output<typeof recordSchema>;

export const daySchema = z.iso.date().refine((day) => day >= FIRST_DAY && day <= LAST_DAY);

export const lookSchema = z.object({
  day: daySchema,
  title: line(LIMITS.title),
  note: text(LIMITS.text)
});
export type LookInput = z.output<typeof lookSchema>;

export const sessionSchema = z.object({
  kind: z.enum(SESSION_KINDS.map((k) => k.value)),
  day: daySchema,
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  place: line(LIMITS.address)
});
export type SessionInput = z.output<typeof sessionSchema>;

/** The session as the page last had it. */
export const sessionWas = z.object({
  kind: z.string().max(40),
  startsAt: z.iso.datetime(),
  place: z.string().max(LIMITS.address)
});
export type SessionWas = z.output<typeof sessionWas>;

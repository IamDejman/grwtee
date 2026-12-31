import { z } from "zod";
import type { Mark } from "./flow";
import { MAX_BODY } from "./template";

/** What the agreement routes accept. */

const MAX_POINTS = 4000;

const drawn = z
  .object({
    kind: z.literal("drawn"),
    w: z.number().min(50).max(4000),
    h: z.number().min(50).max(4000),
    lines: z.array(z.array(z.number()).max(MAX_POINTS * 2)).min(1).max(400)
  })
  .refine(({ w, h, lines }) => {
    const numbers = lines.flat();
    if (numbers.length > MAX_POINTS * 2 || lines.some((l) => l.length < 4 || l.length % 2)) return false;
    if (lines.some((l) => l.some((n, i) => n < 0 || n > (i % 2 ? h : w)))) return false;
    // A dot or a slip of the finger isn't a signature.
    const xs = lines.flatMap((l) => l.filter((_, i) => i % 2 === 0));
    return Math.max(...xs) - Math.min(...xs) >= 20;
  }, "Draw your signature again.");

export const markSchema: z.ZodType<Mark> = z.union([
  drawn,
  z.object({ kind: z.literal("typed"), text: z.string().trim().min(1).max(80) }),
  z.object({
    kind: z.literal("image"),
    w: z.number().int().min(1).max(600),
    h: z.number().int().min(1).max(240),
    data: z.string().max(400_000).regex(/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/)
  })
]);

const line = (max: number) => z.string().trim().max(max).transform((s) => s.replace(/\s+/g, " "));

export const signSchema = z.object({
  version: z.number().int().positive(),
  mark: markSchema,
  ticks: z.array(z.string().max(20)).max(50),
  details: z.record(z.string().max(60), z.string().max(500)).optional(),
  name: line(120).optional(),
  address: line(300).optional(),
  occupation: line(120).optional()
});

export const witnessSchema = z.object({ name: line(120).pipe(z.string().min(2)), email: z.string().max(254) });

export const docSchema = z.object({
  rev: z.number().int().positive(),
  body: z.string().max(MAX_BODY),
  values: z.record(z.string(), z.string().max(2000)),
  clearSignatures: z.number().int().min(0).max(10).optional()
});

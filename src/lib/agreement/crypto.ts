import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";

/**
 * Agreements are never stored readable. Unlike lib/security/field-encryption, which falls back to
 * plain text without a key, everything here throws, so a missing key stops the feature instead.
 */
export class MissingKeyError extends Error {
  constructor() {
    super("DATA_ENCRYPTION_KEY is not set");
    this.name = "MissingKeyError";
  }
}

type Purpose = "seal" | "link" | "session" | "code";

function keyFor(purpose: Purpose): Buffer {
  const raw = process.env.DATA_ENCRYPTION_KEY;
  if (!raw) throw new MissingKeyError();
  return createHmac("sha256", raw).update(`grwtee:agreement:${purpose}`).digest();
}

/** `context` says what this is and whose, so a sealed value can't be moved to another row. */
export function sealBytes(data: Buffer, context: string): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFor("seal"), iv).setAAD(Buffer.from(context));
  const body = Buffer.concat([cipher.update(data), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]);
}

export function openBytes(sealed: Buffer, context: string): Buffer {
  const decipher = createDecipheriv("aes-256-gcm", keyFor("seal"), sealed.subarray(0, 12), { authTagLength: 16 })
    .setAAD(Buffer.from(context))
    .setAuthTag(sealed.subarray(12, 28));
  return Buffer.concat([decipher.update(sealed.subarray(28)), decipher.final()]);
}

export const seal = (value: unknown, context: string): string =>
  sealBytes(Buffer.from(JSON.stringify(value), "utf8"), context).toString("base64");

/** Only what `seal` wrote with the same key and context gets through, so its shape is known. */
export const open = <T>(sealed: string, context: string): T =>
  JSON.parse(openBytes(Buffer.from(sealed, "base64"), context).toString("utf8")) as T;

export const mac = (purpose: Exclude<Purpose, "seal">, value: string): string =>
  createHmac("sha256", keyFor(purpose)).update(value).digest("base64url");

export function same(a: string, b: string): boolean {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
}

export const sha256 = (data: string | Uint8Array): string => createHash("sha256").update(data).digest("hex");

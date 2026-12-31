import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { AgreementError } from "@/lib/agreement/errors";

/** The id is part of what a sealed value is tied to, so it has to exist before the row does. */
export const newId = () => randomUUID().replaceAll("-", "");

export const gone = () => new AgreementError("This client was deleted.", 404, "not_found");
export const lookGone = () => new AgreementError("This look was deleted.", 404, "not_found");

/** Which rule of the database turned something away, "" when it was something else. */
export const refusal = (err: unknown) => (err instanceof Prisma.PrismaClientKnownRequestError ? err.code : "");

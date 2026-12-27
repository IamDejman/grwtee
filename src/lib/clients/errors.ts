import { randomUUID } from "crypto";
import { AgreementError } from "@/lib/agreement/errors";

/** The id is part of what a sealed value is tied to, so it has to exist before the row does. */
export const newId = () => randomUUID().replaceAll("-", "");

export const gone = () => new AgreementError("This client was deleted.", 404, "not_found");

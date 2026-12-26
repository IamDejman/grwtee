/** A refusal from the agreement API, with the code that says which kind. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly code: string
  ) {
    super(message);
  }
}

const UNREACHABLE = "We couldn't reach GRWTEE. Check your connection and try again.";

/** What the API answered, or an ApiError with a message fit to show. */
export async function answer<T>(request: Promise<Response>): Promise<T> {
  const res = await request.catch(() => {
    throw new ApiError(UNREACHABLE, "offline");
  });
  const json: unknown = await res.json().catch(() => null);
  const body = (json && typeof json === "object" ? json : {}) as { success?: boolean; error?: unknown; code?: unknown };
  if (!res.ok || !body.success) {
    throw new ApiError(
      typeof body.error === "string" ? body.error : "Something went wrong. Try again.",
      typeof body.code === "string" ? body.code : "error"
    );
  }
  return body as T;
}

export const post = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body)
});

export const messageOf = (err: unknown): string => (err instanceof ApiError ? err.message : "Something went wrong. Try again.");
export const codeOf = (err: unknown): string => (err instanceof ApiError ? err.code : "error");

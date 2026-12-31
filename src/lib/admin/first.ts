import { requireAdminSession } from "@/lib/security/session-auth";

/**
 * What an admin screen shows first, read along with the page, so the browser doesn't have to ask for it
 * after loading the code. Null when nobody is signed in or it can't be read: the screen then asks its API
 * route itself, and shows what went wrong. Like an answer from that route, T is taken on trust.
 * `load` gets the admin's id as plain text: a loader that takes a filter first can't be passed as it is.
 */
export async function firstLoad<T>(screen: string, load: (adminId: string) => Promise<unknown>): Promise<T | null> {
  const session = await requireAdminSession();
  if (!session) return null;
  try {
    // As the API route would send it: dates and prices become text and numbers.
    return JSON.parse(JSON.stringify(await load(session.user.id))) as T;
  } catch (err) {
    // Only the kind of failure: a database error's message can quote client details.
    const { name, code } = err as { name?: string; code?: string };
    console.error("[Admin] %s not read with its page: %s %s", screen, name ?? "Error", code ?? "");
    return null;
  }
}

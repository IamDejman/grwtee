import { firstLoad } from "@/lib/admin/first";
import { requireAdminSession } from "@/lib/security/session-auth";

jest.mock("@/lib/security/session-auth", () => ({ requireAdminSession: jest.fn() }));

const signedIn = (yes: boolean) =>
  (requireAdminSession as jest.Mock).mockResolvedValue(yes ? { user: { id: "admin1", email: "a@example.com" } } : null);

describe("firstLoad", () => {
  it("reads nothing when nobody is signed in", async () => {
    signedIn(false);
    const load = jest.fn();
    expect(await firstLoad("bookings", load)).toBeNull();
    expect(load).not.toHaveBeenCalled();
  });

  it("answers as the API route would, with dates as text", async () => {
    signedIn(true);
    const load = jest.fn(async (adminId: string) => ({ by: adminId, at: new Date("2026-12-28T09:00:00Z") }));
    expect(await firstLoad("bookings", load)).toEqual({ by: "admin1", at: "2026-12-28T09:00:00.000Z" });
  });

  it("leaves the screen to ask for itself when reading fails, and logs no client details", async () => {
    signedIn(true);
    const log = jest.spyOn(console, "error").mockImplementation(() => undefined);
    const failed = Object.assign(new Error("bad row: ada@example.com"), { code: "P2002" });
    expect(await firstLoad("bookings", () => Promise.reject(failed))).toBeNull();
    expect(JSON.stringify(log.mock.calls)).not.toContain("ada@example.com");
    log.mockRestore();
  });
});

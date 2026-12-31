/**
 * @jest-environment node
 */
import { stylistProfileId } from "@/lib/stylist-auth";

type Admin = { id: string; email: string; supabaseProfileId: string | null };
type Profile = { id: string; email: string; role: string };

let admins: Admin[] = [];
let profiles: Profile[] = [];

jest.mock("@/lib/security/session-auth", () => ({ requireAdminFromRequest: jest.fn(), requireAdminSession: jest.fn() }));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    admin: {
      findUnique: async ({ where }: { where: { id: string } }) => admins.find((a) => a.id === where.id) ?? null,
      // Admins are listed oldest first.
      findFirst: async ({ where }: { where: { id: { not: string } } }) =>
        admins.find((a) => a.supabaseProfileId && a.id !== where.id.not) ?? null,
      update: async ({ where, data }: { where: { id: string }; data: Partial<Admin> }) =>
        Object.assign(admins.find((a) => a.id === where.id)!, data)
    }
  }
}));

jest.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => {
      let rows = profiles;
      const query = {
        select: () => query,
        eq: (column: keyof Profile, value: string) => {
          rows = rows.filter((p) => p[column] === value);
          return query;
        },
        in: (column: keyof Profile, values: string[]) => {
          rows = rows.filter((p) => values.includes(p[column]));
          return query;
        },
        maybeSingle: async () => ({ data: rows[0] ?? null, error: null })
      };
      return query;
    }
  })
}));

const tee = { id: "admin-1", email: "tee@example.com" };
const second = { id: "admin-2", email: "second@example.com" };

beforeEach(() => {
  admins = [
    { ...tee, supabaseProfileId: "stylist-1" },
    { ...second, supabaseProfileId: null }
  ];
  profiles = [{ id: "stylist-1", email: tee.email, role: "stylist" }];
});

describe("stylistProfileId", () => {
  it("gives an admin their own profile", async () => {
    expect(await stylistProfileId(tee)).toBe("stylist-1");
  });

  it("links an admin to the staff profile with their email", async () => {
    admins[0].supabaseProfileId = null;
    expect(await stylistProfileId(tee)).toBe("stylist-1");
    expect(admins[0].supabaseProfileId).toBe("stylist-1");
  });

  it("shares the first admin's profile with an admin who has none", async () => {
    expect(await stylistProfileId(second)).toBe("stylist-1");
    expect(admins[1].supabaseProfileId).toBeNull();
  });

  it("shares it with an admin who is a client in the app, and leaves that account alone", async () => {
    profiles.push({ id: "client-1", email: second.email, role: "client" });
    expect(await stylistProfileId(second)).toBe("stylist-1");
    expect(admins[1].supabaseProfileId).toBeNull();
  });

  it("gives nothing when the shared profile is no longer staff", async () => {
    profiles[0].role = "client";
    expect(await stylistProfileId(second)).toBeNull();
  });

  it("gives nothing when no admin has a profile", async () => {
    admins[0].supabaseProfileId = null;
    expect(await stylistProfileId(second)).toBeNull();
  });
});

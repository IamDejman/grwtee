/**
 * @jest-environment node
 */
import { validateAdminLogin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { POST } from "../route";

// otplib ships ES modules Jest can't load. Here one code is right, for time step 100.
jest.mock("otplib", () => ({
  generateSecret: jest.fn(),
  generateURI: jest.fn(),
  verifySync: ({ token, afterTimeStep = 0 }: { token: string; afterTimeStep?: number }) =>
    token === "123456" && afterTimeStep < 100 ? { valid: true, delta: 0, timeStep: 100 } : { valid: false }
}));
jest.mock("@/lib/prisma", () => ({
  prisma: { admin: { findUnique: jest.fn(), update: jest.fn(), updateMany: jest.fn() } }
}));
jest.mock("@/lib/security/password-hash", () => ({
  verifyPassword: jest.fn(async () => true),
  hashPassword: jest.fn(),
  needsRehash: jest.fn()
}));
jest.mock("@/lib/security/field-encryption", () => ({
  encryptField: (value: string) => value,
  decryptField: (value: string) => value
}));
jest.mock("@/lib/security/rate-limit", () => ({
  consumeRateLimit: jest.fn(),
  isRateLimited: jest.fn(async () => false),
  resetRateLimit: jest.fn()
}));
jest.mock("@/lib/security/security-events", () => ({ writeSecurityEvent: jest.fn() }));
jest.mock("@/lib/security/audit-log", () => ({
  requestMeta: () => ({ ip: "203.0.113.9", userAgent: "jest" }),
  writeAuditLog: jest.fn()
}));
jest.mock("@/lib/security/admin-sessions", () => ({
  createAdminSession: jest.fn(),
  isAdminSessionActive: jest.fn(),
  revokeAdminSession: jest.fn(),
  revokeAllAdminSessions: jest.fn()
}));
jest.mock("@/lib/config", () => ({ getConfig: jest.fn() }));

const login = { email: "book@grwtee.com", password: "password", totp: "123456" };
const check = (body: object) =>
  POST(new Request("https://grwtee.com/api/admin/login/check", { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => {
  const admin = {
    id: "admin-1",
    password: "stored-hash",
    failedLoginAttempts: 0,
    lockedUntil: null,
    mfaEnabled: true,
    mfaSecret: "secret",
    mfaLastTimeStep: null as number | null
  };
  (prisma.admin.findUnique as jest.Mock).mockImplementation(async () => ({ ...admin }));
  (prisma.admin.updateMany as jest.Mock).mockImplementation(async ({ data }: { data: { mfaLastTimeStep: number } }) => {
    if (admin.mfaLastTimeStep !== null && admin.mfaLastTimeStep >= data.mfaLastTimeStep) return { count: 0 };
    admin.mfaLastTimeStep = data.mfaLastTimeStep;
    return { count: 1 };
  });
});

describe("POST /api/admin/login/check", () => {
  it("leaves the code for the sign-in that follows, which uses it up", async () => {
    expect(await (await check(login)).json()).toEqual({ ok: true });
    expect(await validateAdminLogin(login)).toEqual({ ok: true, adminId: "admin-1" });
    expect(await validateAdminLogin(login)).toEqual({ ok: false, error: "mfa_invalid" });
  });

  it("refuses a wrong code, and one already used to sign in", async () => {
    expect((await check({ ...login, totp: "000000" })).status).toBe(401);
    await validateAdminLogin(login);
    expect(await (await check(login)).json()).toMatchObject({ ok: false, error: "mfa_invalid" });
  });
});

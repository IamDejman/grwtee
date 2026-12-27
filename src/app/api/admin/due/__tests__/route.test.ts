/**
 * @jest-environment node
 */
import { NextRequest } from "next/server";
import { POST } from "../route";
import { validateAdminLogin } from "@/lib/auth";
import { deleteDue, keepDue, listDue } from "@/lib/due/service";
import { prisma } from "@/lib/prisma";
import { requireAdminFromRequest } from "@/lib/security/session-auth";

jest.mock("@/lib/prisma", () => ({ prisma: { adminAuditLog: { create: jest.fn() } } }));
jest.mock("@/lib/auth", () => ({ validateAdminLogin: jest.fn() }));
jest.mock("@/lib/security/session-auth", () => ({ requireAdminFromRequest: jest.fn() }));
jest.mock("@/lib/due/service", () => ({ deleteDue: jest.fn(), keepDue: jest.fn(), listDue: jest.fn() }));

const audit = prisma.adminAuditLog.create as jest.Mock;
const post = (body: object) =>
  POST(new NextRequest("http://localhost/api/admin/due", { method: "POST", body: JSON.stringify({ kind: "agreement", id: "a1", ...body }) }));

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(requireAdminFromRequest).mockResolvedValue({ id: "admin-1", email: "owner@example.com" } as never);
  jest.mocked(listDue).mockResolvedValue([]);
  for (const level of ["info", "log", "error"] as const) jest.spyOn(console, level).mockImplementation(() => {});
});

it("needs a signed-in admin", async () => {
  jest.mocked(requireAdminFromRequest).mockResolvedValue(null);
  expect((await post({ action: "delete" })).status).toBe(401);
  expect(deleteDue).not.toHaveBeenCalled();
});

it("deletes nothing when the password is wrong", async () => {
  jest.mocked(validateAdminLogin).mockResolvedValue({ ok: false, error: "invalid_credentials" } as never);
  expect((await post({ action: "delete", password: "wrong" })).status).toBe(403);
  expect(deleteDue).not.toHaveBeenCalled();
  expect(audit).not.toHaveBeenCalled();
});

it("only counts as confirmed when a password was checked", async () => {
  jest.mocked(validateAdminLogin).mockResolvedValue({ ok: true, adminId: "admin-1" } as never);
  await post({ action: "delete" });
  expect(deleteDue).toHaveBeenLastCalledWith("agreement", "a1", false);
  await post({ action: "delete", password: "right" });
  expect(deleteDue).toHaveBeenLastCalledWith("agreement", "a1", true);
});

it("records a finished delete, and says so, when the list can't load again", async () => {
  jest.mocked(listDue).mockRejectedValue(new Error("timeout"));
  const res = await post({ action: "delete" });
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ data: { rows: null } });
  expect(audit).toHaveBeenCalledWith({ data: expect.objectContaining({ action: "due.delete", resource: "agreement:a1" }) });
});

it("keeps and puts back", async () => {
  await post({ action: "keep" });
  expect(keepDue).toHaveBeenLastCalledWith("agreement", "a1", true);
  await post({ action: "put_back" });
  expect(keepDue).toHaveBeenLastCalledWith("agreement", "a1", false);
});

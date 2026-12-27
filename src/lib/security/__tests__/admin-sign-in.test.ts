/** @jest-environment node */
import { readdirSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { middleware } from "../../../../middleware";

jest.mock("next-auth/jwt", () => ({ getToken: jest.fn() }));

const sections = readdirSync(path.join(process.cwd(), "src/app/admin/(dashboard)"), { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && !entry.name.startsWith("_"))
  .map((entry) => entry.name);

const visit = (section: string) => middleware(new NextRequest(`https://example.test/admin/${section}`));

it.each(sections)("sends a signed-out visitor from /admin/%s to sign in", async (section) => {
  jest.mocked(getToken).mockResolvedValue(null);
  const response = await visit(section);
  expect(response.status).toBe(307);
  expect(response.headers.get("location")).toContain("/admin/login");
});

it("lets a signed-in admin open the due list", async () => {
  jest.mocked(getToken).mockResolvedValue({ id: "admin" });
  expect((await visit("due")).status).toBe(200);
});

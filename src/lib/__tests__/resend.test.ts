/**
 * @jest-environment node
 */
import { getConfig } from "@/lib/config";
import { sendEmail } from "@/lib/resend";
import { Resend } from "resend";

const send = jest.fn();
jest.mock("resend", () => ({ Resend: jest.fn(() => ({ emails: { send: (...args: unknown[]) => send(...args) } })) }));
jest.mock("@/lib/config", () => ({ getConfig: jest.fn() }));

const email = { to: "ada@example.com", subject: "Hello", html: "<p>Hello</p>" };
const refused = (statusCode: number) => ({ data: null, error: { name: "validation_error", message: "API key is invalid", statusCode } });
const sent = { data: { id: "e1" }, error: null };
const keysUsed = () => (Resend as unknown as jest.Mock).mock.calls.map(([key]) => key);
const savedKey = (key: string) => (getConfig as jest.Mock).mockImplementation(async (name: string, fallback?: string) => (name === "RESEND_API_KEY" ? key : fallback));

const before = process.env.RESEND_API_KEY;
beforeEach(() => {
  jest.clearAllMocks();
  send.mockReset();
  for (const level of ["log", "warn", "error"] as const) jest.spyOn(console, level).mockImplementation(() => {});
  process.env.RESEND_API_KEY = "env-key";
  savedKey("saved-key");
});
afterAll(() => {
  if (before === undefined) delete process.env.RESEND_API_KEY;
  else process.env.RESEND_API_KEY = before;
});

it("sends once with the saved key when it works", async () => {
  send.mockResolvedValue(sent);
  await expect(sendEmail(email)).resolves.toEqual({});
  expect(keysUsed()).toEqual(["saved-key"]);
});

it.each([401, 403])("falls back to the environment's key when the saved one is refused with %s", async (status) => {
  send.mockResolvedValueOnce(refused(status)).mockResolvedValueOnce(sent);
  await expect(sendEmail(email)).resolves.toEqual({});
  expect(keysUsed()).toEqual(["saved-key", "env-key"]);
  expect(send.mock.calls[1]).toEqual(send.mock.calls[0]);
});

it("reports the failure when both keys are refused, without logging either", async () => {
  send.mockResolvedValue(refused(401));
  await expect(sendEmail(email)).resolves.toMatchObject({ error: { statusCode: 401 } });
  expect(send).toHaveBeenCalledTimes(2);
  expect(JSON.stringify([(console.warn as jest.Mock).mock.calls, (console.error as jest.Mock).mock.calls])).not.toMatch(/saved-key|env-key/);
});

it("doesn't send twice for other errors, or when there is only one key", async () => {
  send.mockResolvedValue(refused(429));
  await sendEmail(email);
  expect(send).toHaveBeenCalledTimes(1);
  savedKey("env-key");
  send.mockResolvedValue(refused(401));
  await sendEmail(email);
  expect(send).toHaveBeenCalledTimes(2);
});

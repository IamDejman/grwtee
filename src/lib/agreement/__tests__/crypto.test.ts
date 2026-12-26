/** @jest-environment node */
import { mac, MissingKeyError, open, seal } from "../crypto";

const key = process.env.DATA_ENCRYPTION_KEY;
beforeEach(() => void (process.env.DATA_ENCRYPTION_KEY = "test key"));
afterAll(() => {
  if (key === undefined) delete process.env.DATA_ENCRYPTION_KEY;
  else process.env.DATA_ENCRYPTION_KEY = key;
});

describe("agreement encryption", () => {
  it("opens what it sealed, and never stores it readable", () => {
    const sealed = seal({ name: "Ada" }, "version:a:1");
    expect(Buffer.from(sealed, "base64").toString("latin1")).not.toContain("Ada");
    expect(open(sealed, "version:a:1")).toEqual({ name: "Ada" });
  });

  it("refuses a value moved to another agreement", () => {
    expect(() => open(seal("x", "version:a:1"), "version:b:1")).toThrow();
  });

  it("refuses a value that was altered", () => {
    const bytes = Buffer.from(seal("hello", "c"), "base64");
    bytes[bytes.length - 1] ^= 1;
    expect(() => open(bytes.toString("base64"), "c")).toThrow();
  });

  it("gives a link and a session different signatures", () => expect(mac("link", "x")).not.toBe(mac("session", "x")));

  it("stops instead of storing plain text when there is no key", () => {
    delete process.env.DATA_ENCRYPTION_KEY;
    expect(() => seal("x", "c")).toThrow(MissingKeyError);
  });
});

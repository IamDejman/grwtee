/** @jest-environment node */
import { isPublicAddress, publicLookup, publicUrl } from "../fetch-public";

it.each(["127.0.0.1", "10.0.0.8", "172.20.1.1", "192.168.1.1", "169.254.169.254", "100.100.0.1", "0.0.0.0", "::1", "::ffff:127.0.0.1", "fd00::1", "fe80::1", "64:ff9b::7f00:1", "2002:7f00:1::", "nonsense"])(
  "never connects to %s",
  (ip) => expect(isPublicAddress(ip)).toBe(false)
);

it.each(["8.8.8.8", "172.32.0.1", "2606:4700::1111"])("connects to %s", (ip) => expect(isPublicAddress(ip)).toBe(true));

it("refuses a name that leads back to this server", async () => {
  const err = await new Promise((resolve) => publicLookup("localhost", {}, resolve));
  expect(err).toMatchObject({ message: "Not a public address" });
});

it("only asks for plain https addresses", () => {
  expect(publicUrl("http://travel.example/a")?.href).toBe("https://travel.example/a");
  expect(publicUrl("/b", "https://travel.example/a")?.href).toBe("https://travel.example/b");
  for (const bad of ["https://127.0.0.1/", "https://2130706433/", "https://[::1]/", "https://a:b@travel.example/", "https://travel.example:8443/", "file:///etc/passwd", "nonsense"]) expect(publicUrl(bad)).toBeNull();
});

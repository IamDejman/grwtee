import { lookup } from "node:dns";
import type { IncomingMessage } from "node:http";
import { get } from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { brotliDecompressSync, gunzipSync, inflateSync } from "node:zlib";

/**
 * Reads an address that came from somewhere else, such as a search result. It only ever connects to the
 * public internet over https, so a page can't point this server at itself or at anything private.
 */

const reserved = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3]
] as const)
  reserved.addSubnet(net, prefix, "ipv4");
// These carry an IPv4 address inside, or lead nowhere public.
for (const [net, prefix] of [
  ["2001::", 23],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["3fff::", 20]
] as const)
  reserved.addSubnet(net, prefix, "ipv6");

const publicV6 = new BlockList();
publicV6.addSubnet("2000::", 3, "ipv6");

export function isPublicAddress(ip: string): boolean {
  const version = isIP(ip);
  if (version === 4) return !reserved.check(ip, "ipv4");
  return version === 6 && publicV6.check(ip, "ipv6") && !reserved.check(ip, "ipv6");
}

/** Checked at the moment of connecting, so a name can't answer differently a second time. */
export const publicLookup: LookupFunction = (host, options, done) =>
  lookup(host, { ...options, all: true }, (err, found) => {
    if (err) return done(err, "");
    if (!found.length || !found.every((a) => isPublicAddress(a.address))) return done(new Error("Not a public address"), "");
    if (options.all) done(null, found);
    else done(null, found[0].address, found[0].family);
  });

/** The address made safe to ask for, or null. Written-out IP addresses skip the lookup, so they're refused here. */
export function publicUrl(address: string, base?: string): URL | null {
  if (!URL.canParse(address, base)) return null;
  const url = new URL(address, base);
  if (url.protocol === "http:") url.protocol = "https:";
  const plain = url.protocol === "https:" && !url.port && !url.username && !url.password;
  return plain && !isIP(url.hostname.replace(/^\[|\]$/g, "")) ? url : null;
}

type Limits = { accept: string; maxBytes: number; signal: AbortSignal };

const ask = (url: URL, { accept, signal }: Limits): Promise<IncomingMessage> =>
  new Promise((resolve, reject) => {
    const headers = { accept, "accept-encoding": "identity", "user-agent": "Mozilla/5.0 (compatible; LookbookCover/1.0)" };
    get(url, { agent: false, lookup: publicLookup, signal, headers }, resolve).on("error", reject);
  });

async function read(res: IncomingMessage, maxBytes: number): Promise<Buffer> {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of res as AsyncIterable<Buffer>) {
    size += part.length;
    if (size > maxBytes) throw new Error("Too big"); // Leaving the loop closes the connection.
    parts.push(part);
  }
  const body = Buffer.concat(parts);
  // Asked not to, but some servers squeeze it anyway.
  const options = { maxOutputLength: maxBytes };
  switch (res.headers["content-encoding"]) {
    case "gzip":
      return gunzipSync(body, options);
    case "br":
      return brotliDecompressSync(body, options);
    case "deflate":
      return inflateSync(body, options);
    default:
      return body;
  }
}

/** Throws on anything but a plain yes. A site that refuses is left alone. */
export async function fetchPublic(address: string, limits: Limits): Promise<{ url: string; body: Buffer }> {
  let url = publicUrl(address);
  for (let hop = 0; url && hop < 5; hop++) {
    const res = await ask(url, limits);
    const status = res.statusCode ?? 0;
    if (status === 200) return { url: url.href, body: await read(res, limits.maxBytes) };
    res.destroy();
    if (status < 300 || status > 399 || !res.headers.location) throw new Error(`Answered ${status}`);
    url = publicUrl(res.headers.location, url.href);
  }
  throw new Error("Not a public https address");
}

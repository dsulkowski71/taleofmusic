import { isIP } from "node:net";

/**
 * SSRF protection — pure checks, no I/O.
 *
 * Every outgoing request made on behalf of a user must:
 *  1. use https on the default port, with no credentials in the URL,
 *  2. go to a host on the adapter's allowlist (exact match, no suffix tricks),
 *  3. connect only to public IP addresses (checked after DNS, at connection time),
 *  4. re-check all of the above for every redirect.
 */

export class BlockedRequestError extends Error {
  constructor(
    readonly reason:
      | "invalid_url"
      | "protocol_not_allowed"
      | "credentials_in_url"
      | "port_not_allowed"
      | "host_not_allowed"
      | "private_address"
      | "too_many_redirects"
      | "response_too_large"
      | "timeout"
      | "bad_response",
    message: string,
  ) {
    super(message);
    this.name = "BlockedRequestError";
  }
}

/** Validates a URL before any request. Returns the parsed URL or throws BlockedRequestError. */
export function assertAllowedUrl(input: string | URL, allowedHosts: ReadonlySet<string>): URL {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new BlockedRequestError("invalid_url", "Not a valid URL.");
  }
  if (url.protocol !== "https:") {
    throw new BlockedRequestError(
      "protocol_not_allowed",
      `Protocol ${url.protocol} is not allowed.`,
    );
  }
  if (url.username || url.password) {
    throw new BlockedRequestError("credentials_in_url", "URLs with credentials are not allowed.");
  }
  if (url.port && url.port !== "443") {
    throw new BlockedRequestError("port_not_allowed", `Port ${url.port} is not allowed.`);
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (isIP(host.replace(/^\[|\]$/g, "")) !== 0) {
    throw new BlockedRequestError("host_not_allowed", "IP addresses are not allowed as hosts.");
  }
  if (!allowedHosts.has(host)) {
    throw new BlockedRequestError("host_not_allowed", `Host ${host} is not allowed.`);
  }
  return url;
}

function ipv4ToNumber(ip: string): number {
  return ip.split(".").reduce((acc, part) => acc * 256 + Number(part), 0);
}

const IPV4_BLOCKED_RANGES: ReadonlyArray<readonly [string, number]> = [
  ["0.0.0.0", 8], // "this" network
  ["10.0.0.0", 8], // private
  ["100.64.0.0", 10], // carrier-grade NAT
  ["127.0.0.0", 8], // loopback
  ["169.254.0.0", 16], // link-local, cloud metadata (169.254.169.254)
  ["172.16.0.0", 12], // private
  ["192.0.0.0", 24], // IETF protocol assignments
  ["192.0.2.0", 24], // documentation
  ["192.88.99.0", 24], // 6to4 relay
  ["192.168.0.0", 16], // private
  ["198.18.0.0", 15], // benchmarking
  ["198.51.100.0", 24], // documentation
  ["203.0.113.0", 24], // documentation
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved + broadcast
];

function isBlockedIpv4(ip: string): boolean {
  const value = ipv4ToNumber(ip);
  return IPV4_BLOCKED_RANGES.some(([base, bits]) => {
    const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
    return (value & mask) >>> 0 === (ipv4ToNumber(base) & mask) >>> 0;
  });
}

/** Expands an IPv6 address to 8 groups of 16-bit numbers (handles "::" and embedded IPv4). */
function expandIpv6(ip: string): number[] | null {
  let address = ip.toLowerCase().split("%")[0] ?? "";
  const embedded = /(\d+\.\d+\.\d+\.\d+)$/.exec(address);
  if (embedded?.[1]) {
    const v4 = ipv4ToNumber(embedded[1]);
    address = address.replace(
      embedded[1],
      `${((v4 >>> 16) & 0xffff).toString(16)}:${(v4 & 0xffff).toString(16)}`,
    );
  }
  const [head = "", tail] = address.split("::");
  const headGroups = head ? head.split(":") : [];
  const tailGroups = tail !== undefined && tail !== "" ? tail.split(":") : [];
  const missing = 8 - headGroups.length - tailGroups.length;
  if (tail === undefined && headGroups.length !== 8) return null;
  if (missing < 0) return null;
  const groups = [
    ...headGroups,
    ...Array<string>(tail === undefined ? 0 : missing).fill("0"),
    ...tailGroups,
  ];
  const numbers = groups.map((g) => Number.parseInt(g, 16));
  return numbers.length === 8 && numbers.every((n) => Number.isInteger(n) && n >= 0 && n <= 0xffff)
    ? numbers
    : null;
}

function isBlockedIpv6(ip: string): boolean {
  const g = expandIpv6(ip);
  if (!g) return true;
  const [a = 0, b = 0, , , , f = 0, g6 = 0, h = 0] = g;
  const allZeroPrefix = g.slice(0, 5).every((x) => x === 0);
  if (allZeroPrefix && f === 0xffff) {
    // IPv4-mapped (::ffff:a.b.c.d) — judge the IPv4 address.
    return isBlockedIpv4(`${g6 >>> 8}.${g6 & 0xff}.${h >>> 8}.${h & 0xff}`);
  }
  if (g.every((x) => x === 0)) return true; // ::
  if (g.slice(0, 7).every((x) => x === 0) && h === 1) return true; // ::1
  if ((a & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((a & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((a & 0xffc0) === 0xfec0) return true; // fec0::/10 site-local (deprecated)
  if ((a & 0xff00) === 0xff00) return true; // ff00::/8 multicast
  if (a === 0x2001 && b === 0x0db8) return true; // documentation
  if (a === 0x0064 && b === 0xff9b) return true; // NAT64 (can reach IPv4 private space)
  if (a === 0x2002) return true; // 6to4 (embeds arbitrary IPv4)
  if (allZeroPrefix && f === 0) return true; // IPv4-compatible (deprecated)
  return false;
}

/** True when the address must never be contacted (private, loopback, link-local, reserved…). */
export function isBlockedAddress(ip: string): boolean {
  const version = isIP(ip.split("%")[0] ?? "");
  if (version === 4) return isBlockedIpv4(ip);
  if (version === 6) return isBlockedIpv6(ip);
  return true;
}

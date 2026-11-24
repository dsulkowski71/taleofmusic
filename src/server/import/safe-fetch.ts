import "server-only";
import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import { request } from "node:https";
import type { LookupFunction } from "node:net";
import { assertAllowedUrl, BlockedRequestError, isBlockedAddress } from "./network-guard";

export type HttpResponse = {
  status: number;
  /** Lower-case header names. */
  headers: Record<string, string | undefined>;
  body: string;
};

export type TransportOptions = {
  timeoutMs: number;
  maxBytes: number;
  headers: Record<string, string>;
};

/** Performs ONE request without following redirects. Injectable for tests. */
export type Transport = (url: URL, options: TransportOptions) => Promise<HttpResponse>;

type LookupCallback = (
  error: NodeJS.ErrnoException | null,
  address: string | LookupAddress[],
  family?: number,
) => void;
type Resolver = (
  hostname: string,
  options: { all: true; family?: number },
  callback: (error: NodeJS.ErrnoException | null, addresses: LookupAddress[]) => void,
) => void;

/**
 * DNS lookup used for every outgoing connection: resolves the host and refuses to connect
 * if ANY resolved address is private or reserved. Because it runs at connection time,
 * a host that changes its DNS answer between checks (DNS rebinding) is still blocked.
 */
export function createGuardedLookup(resolver: Resolver = dnsLookup as unknown as Resolver) {
  return (
    hostname: string,
    options: { all?: boolean; family?: number },
    callback: LookupCallback,
  ) => {
    resolver(hostname, { all: true, family: options.family }, (error, addresses) => {
      if (error) return callback(error, "");
      if (addresses.length === 0 || addresses.some((entry) => isBlockedAddress(entry.address))) {
        const blocked = new BlockedRequestError(
          "private_address",
          `Refusing to connect to ${hostname}.`,
        );
        return callback(blocked as unknown as NodeJS.ErrnoException, "");
      }
      if (options.all) return callback(null, addresses);
      const [first] = addresses;
      return callback(null, first?.address ?? "", first?.family ?? 4);
    });
  };
}

const guardedLookup = createGuardedLookup() as unknown as LookupFunction;

/** Real transport: node:https with the guarded lookup, a hard timeout and a size limit. */
export const nodeTransport: Transport = (url, { timeoutMs, maxBytes, headers }) =>
  new Promise((resolve, reject) => {
    const req = request(
      url,
      { method: "GET", headers, lookup: guardedLookup, timeout: timeoutMs },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > maxBytes) {
            req.destroy(new BlockedRequestError("response_too_large", "Response is too large."));
            return;
          }
          chunks.push(chunk);
        });
        res.on("end", () => {
          const flat: Record<string, string | undefined> = {};
          for (const [key, value] of Object.entries(res.headers)) {
            flat[key.toLowerCase()] = Array.isArray(value) ? value.join(", ") : value;
          }
          resolve({
            status: res.statusCode ?? 0,
            headers: flat,
            body: Buffer.concat(chunks).toString("utf8"),
          });
        });
        res.on("error", reject);
      },
    );
    req.on("timeout", () =>
      req.destroy(new BlockedRequestError("timeout", "The request timed out.")),
    );
    req.on("error", reject);
    req.end();
  });

export type SafeFetchOptions = {
  allowedHosts: ReadonlySet<string>;
  transport?: Transport;
  maxRedirects?: number;
  timeoutMs?: number;
  maxBytes?: number;
};

const USER_AGENT = "TaleOfMusicBot/1.0 (+https://taleofmusic.com)";

/**
 * GET with SSRF protection. Redirects are followed manually (at most `maxRedirects`),
 * and every hop is validated again: protocol, credentials, port, host allowlist, IP range.
 */
export async function safeFetch(
  input: string,
  options: SafeFetchOptions,
): Promise<HttpResponse & { url: URL }> {
  const transport = options.transport ?? nodeTransport;
  const maxRedirects = options.maxRedirects ?? 3;
  let url = assertAllowedUrl(input, options.allowedHosts);

  for (let hop = 0; ; hop += 1) {
    const response = await transport(url, {
      timeoutMs: options.timeoutMs ?? 8_000,
      maxBytes: options.maxBytes ?? 1_000_000,
      headers: { "user-agent": USER_AGENT, accept: "application/json" },
    });
    if (response.status >= 300 && response.status < 400 && response.headers.location) {
      if (hop >= maxRedirects) {
        throw new BlockedRequestError("too_many_redirects", "Too many redirects.");
      }
      url = assertAllowedUrl(new URL(response.headers.location, url), options.allowedHosts);
      continue;
    }
    return { ...response, url };
  }
}

/** safeFetch + JSON parsing. Non-2xx statuses are returned, not thrown, so adapters decide. */
export async function safeFetchJson(
  input: string,
  options: SafeFetchOptions,
): Promise<{ status: number; json: unknown; url: URL }> {
  const response = await safeFetch(input, options);
  if (response.status < 200 || response.status >= 300) {
    return { status: response.status, json: null, url: response.url };
  }
  try {
    return {
      status: response.status,
      json: JSON.parse(response.body) as unknown,
      url: response.url,
    };
  } catch {
    throw new BlockedRequestError("bad_response", "The response was not valid JSON.");
  }
}

import { describe, expect, it, vi } from "vitest";
import { BlockedRequestError } from "@/server/import/network-guard";
import {
  createGuardedLookup,
  safeFetch,
  safeFetchJson,
  type Transport,
} from "@/server/import/safe-fetch";

const allowedHosts = new Set(["api.mixcloud.com", "www.mixcloud.com"]);

/** Fake network: maps URL → response. Records every URL that would have been contacted. */
function fakeTransport(
  routes: Record<string, { status: number; location?: string; body?: string }>,
) {
  const calls: string[] = [];
  const transport: Transport = async (url) => {
    calls.push(url.toString());
    const route = routes[url.toString()];
    if (!route) return { status: 404, headers: {}, body: "" };
    return {
      status: route.status,
      headers: route.location ? { location: route.location } : {},
      body: route.body ?? "",
    };
  };
  return { transport, calls };
}

async function reasonOf(promise: Promise<unknown>) {
  try {
    await promise;
    return null;
  } catch (error) {
    return error instanceof BlockedRequestError ? error.reason : String(error);
  }
}

describe("safeFetch redirects", () => {
  it("follows a redirect to another allowed https host", async () => {
    const { transport, calls } = fakeTransport({
      "https://api.mixcloud.com/a/": { status: 301, location: "https://www.mixcloud.com/a/" },
      "https://www.mixcloud.com/a/": { status: 200, body: '{"ok":true}' },
    });
    const result = await safeFetchJson("https://api.mixcloud.com/a/", { allowedHosts, transport });
    expect(result.json).toEqual({ ok: true });
    expect(calls).toEqual(["https://api.mixcloud.com/a/", "https://www.mixcloud.com/a/"]);
  });

  it.each([
    ["http://169.254.169.254/latest/meta-data/", "protocol_not_allowed"],
    ["https://169.254.169.254/latest/meta-data/", "host_not_allowed"],
    ["https://127.0.0.1/admin", "host_not_allowed"],
    ["https://localhost:3000/", "port_not_allowed"],
    ["https://internal.example/", "host_not_allowed"],
    ["file:///etc/passwd", "protocol_not_allowed"],
  ])("blocks a redirect to %s and never contacts it", async (location, reason) => {
    const { transport, calls } = fakeTransport({
      "https://api.mixcloud.com/a/": { status: 302, location },
    });
    expect(
      await reasonOf(safeFetch("https://api.mixcloud.com/a/", { allowedHosts, transport })),
    ).toBe(reason);
    expect(calls).toEqual(["https://api.mixcloud.com/a/"]);
  });

  it("stops after too many redirects", async () => {
    const { transport } = fakeTransport({
      "https://api.mixcloud.com/1": { status: 302, location: "/2" },
      "https://api.mixcloud.com/2": { status: 302, location: "/3" },
      "https://api.mixcloud.com/3": { status: 302, location: "/4" },
      "https://api.mixcloud.com/4": { status: 302, location: "/5" },
    });
    expect(
      await reasonOf(
        safeFetch("https://api.mixcloud.com/1", { allowedHosts, transport, maxRedirects: 3 }),
      ),
    ).toBe("too_many_redirects");
  });

  it("refuses a first request to a host outside the allowlist without any network call", async () => {
    const transport = vi.fn<Transport>();
    expect(await reasonOf(safeFetch("https://evil.example/", { allowedHosts, transport }))).toBe(
      "host_not_allowed",
    );
    expect(transport).not.toHaveBeenCalled();
  });

  it("reports invalid JSON as a bad response and returns non-2xx statuses", async () => {
    const { transport } = fakeTransport({
      "https://api.mixcloud.com/bad": { status: 200, body: "<html>" },
      "https://api.mixcloud.com/missing": { status: 404 },
    });
    expect(
      await reasonOf(safeFetchJson("https://api.mixcloud.com/bad", { allowedHosts, transport })),
    ).toBe("bad_response");
    expect(
      (await safeFetchJson("https://api.mixcloud.com/missing", { allowedHosts, transport })).status,
    ).toBe(404);
  });
});

describe("guarded DNS lookup (checked at connection time)", () => {
  const lookupWith = (addresses: { address: string; family: number }[]) =>
    new Promise<{ error: unknown; result: unknown }>((resolve) => {
      const lookup = createGuardedLookup((_host, _options, callback) => callback(null, addresses));
      lookup("api.mixcloud.com", {}, (error, address) => resolve({ error, result: address }));
    });

  it("connects when every address is public", async () => {
    const { error, result } = await lookupWith([{ address: "151.101.1.69", family: 4 }]);
    expect(error).toBeNull();
    expect(result).toBe("151.101.1.69");
  });

  it.each([
    [[{ address: "127.0.0.1", family: 4 }]],
    [[{ address: "169.254.169.254", family: 4 }]],
    [[{ address: "::1", family: 6 }]],
    [[{ address: "::ffff:10.0.0.5", family: 6 }]],
    // DNS rebinding / mixed answers: one private address is enough to refuse.
    [
      [
        { address: "151.101.1.69", family: 4 },
        { address: "10.0.0.5", family: 4 },
      ],
    ],
    [[]],
  ])("refuses to connect to %j", async (addresses) => {
    const { error } = await lookupWith(addresses);
    expect(error).toBeInstanceOf(BlockedRequestError);
    expect((error as BlockedRequestError).reason).toBe("private_address");
  });

  it("returns all addresses when asked for all of them", async () => {
    const addresses = [{ address: "151.101.1.69", family: 4 }];
    const result = await new Promise((resolve) => {
      createGuardedLookup((_h, _o, cb) => cb(null, addresses))(
        "api.mixcloud.com",
        { all: true },
        (_e, a) => resolve(a),
      );
    });
    expect(result).toEqual(addresses);
  });
});

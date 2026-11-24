import { describe, expect, it } from "vitest";
import {
  assertAllowedUrl,
  BlockedRequestError,
  isBlockedAddress,
} from "@/server/import/network-guard";

const hosts = new Set(["api.mixcloud.com"]);

function reasonOf(fn: () => unknown): string | null {
  try {
    fn();
    return null;
  } catch (error) {
    return error instanceof BlockedRequestError ? error.reason : "other";
  }
}

describe("assertAllowedUrl", () => {
  it("accepts https URLs on allowlisted hosts", () => {
    expect(assertAllowedUrl("https://api.mixcloud.com/a/b/", hosts).hostname).toBe(
      "api.mixcloud.com",
    );
    expect(assertAllowedUrl("https://API.mixcloud.com:443/a/", hosts).hostname).toBe(
      "api.mixcloud.com",
    );
  });

  it.each([
    ["http://api.mixcloud.com/a/", "protocol_not_allowed"],
    ["file:///etc/passwd", "protocol_not_allowed"],
    ["gopher://api.mixcloud.com/", "protocol_not_allowed"],
    ["ftp://api.mixcloud.com/", "protocol_not_allowed"],
    ["https://user:pass@api.mixcloud.com/", "credentials_in_url"],
    ["https://api.mixcloud.com:8443/", "port_not_allowed"],
    ["https://127.0.0.1/", "host_not_allowed"],
    ["https://[::1]/", "host_not_allowed"],
    ["https://169.254.169.254/latest/meta-data/", "host_not_allowed"],
    ["https://localhost/", "host_not_allowed"],
    ["https://api.mixcloud.com.evil.example/", "host_not_allowed"],
    ["https://evil.example/?api.mixcloud.com", "host_not_allowed"],
    ["https://mixcloud.com/", "host_not_allowed"],
    ["not a url", "invalid_url"],
  ])("blocks %s (%s)", (url, reason) => {
    expect(reasonOf(() => assertAllowedUrl(url, hosts))).toBe(reason);
  });
});

describe("isBlockedAddress", () => {
  it.each([
    "127.0.0.1",
    "10.1.2.3",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "255.255.255.255",
    "224.0.0.1",
    "198.18.0.1",
    "::1",
    "::",
    "fe80::1",
    "fd00::1",
    "fc00::1234",
    "ff02::1",
    "::ffff:127.0.0.1",
    "::ffff:10.0.0.1",
    "::ffff:7f00:1",
    "64:ff9b::a00:1",
    "2002:7f00:1::",
    "2001:db8::1",
    "not-an-ip",
  ])("blocks %s", (ip) => {
    expect(isBlockedAddress(ip)).toBe(true);
  });

  it.each(["8.8.8.8", "151.101.1.69", "172.32.0.1", "2a00:1450:4001:80b::200e", "::ffff:8.8.8.8"])(
    "allows public %s",
    (ip) => {
      expect(isBlockedAddress(ip)).toBe(false);
    },
  );
});

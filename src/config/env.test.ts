import { describe, expect, it } from "vitest";
import { parsePublicEnv } from "@/config/env";

describe("parsePublicEnv", () => {
  it("uses localhost as the default site URL", () => {
    expect(parsePublicEnv({}).NEXT_PUBLIC_SITE_URL).toBe("http://localhost:3000");
  });

  it("treats an empty site URL as not set", () => {
    expect(parsePublicEnv({ NEXT_PUBLIC_SITE_URL: "  " }).NEXT_PUBLIC_SITE_URL).toBe(
      "http://localhost:3000",
    );
  });

  it("removes trailing slashes from the site URL", () => {
    const env = parsePublicEnv({ NEXT_PUBLIC_SITE_URL: "https://taleofmusic.com/" });
    expect(env.NEXT_PUBLIC_SITE_URL).toBe("https://taleofmusic.com");
  });

  it("rejects an invalid URL with a readable error", () => {
    expect(() => parsePublicEnv({ NEXT_PUBLIC_SITE_URL: "not-a-url" })).toThrow(
      /Invalid public environment variables/,
    );
  });

  it("rejects non-http protocols", () => {
    expect(() => parsePublicEnv({ NEXT_PUBLIC_SITE_URL: "ftp://example.com" })).toThrow();
  });
});

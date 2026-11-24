import { describe, expect, it } from "vitest";
import { parsePublicEnv } from "@/config/env";

describe("parsePublicEnv", () => {
  it("uses localhost as the default site URL", () => {
    expect(parsePublicEnv({}).NEXT_PUBLIC_SITE_URL).toBe("http://localhost:3000");
  });

  it("removes trailing slashes from the site URL", () => {
    const env = parsePublicEnv({ NEXT_PUBLIC_SITE_URL: "https://taleofmusic.com/" });
    expect(env.NEXT_PUBLIC_SITE_URL).toBe("https://taleofmusic.com");
  });

  it("treats empty Supabase variables as not set", () => {
    const env = parsePublicEnv({
      NEXT_PUBLIC_SUPABASE_URL: "",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "   ",
    });
    expect(env.NEXT_PUBLIC_SUPABASE_URL).toBeUndefined();
    expect(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY).toBeUndefined();
  });

  it("rejects an invalid URL with a readable error", () => {
    expect(() => parsePublicEnv({ NEXT_PUBLIC_SITE_URL: "not-a-url" })).toThrow(
      /Invalid public environment variables/,
    );
  });

  it("rejects non-http protocols", () => {
    expect(() => parsePublicEnv({ NEXT_PUBLIC_SUPABASE_URL: "ftp://example.com" })).toThrow();
  });
});

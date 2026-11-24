import { describe, expect, it } from "vitest";
import { omniboxSchema, resolveOmniboxIntent } from "@/features/search/omnibox-schema";

const errorFor = (q: string) => {
  const result = omniboxSchema.safeParse({ q });
  return result.success ? null : result.error.issues[0]?.message;
};

describe("omniboxSchema", () => {
  it("accepts search text and supported set links", () => {
    expect(errorFor("techno closing set")).toBeNull();
    expect(errorFor("https://soundcloud.com/some-dj/some-set")).toBeNull();
  });

  it("requires a value", () => {
    expect(errorFor("   ")).toMatch(/Type an artist/);
  });

  it("explains unsupported and incomplete links", () => {
    expect(errorFor("https://example.com/a/b")).toMatch(/YouTube, SoundCloud and Mixcloud/);
    expect(errorFor("https://soundcloud.com/some-dj")).toMatch(/single set/);
  });

  it("limits search length", () => {
    expect(errorFor("a".repeat(201))).toMatch(/200 characters/);
  });
});

describe("resolveOmniboxIntent", () => {
  it("turns links into an add-set intent with a normalised URL", () => {
    expect(resolveOmniboxIntent(" youtu.be/abc ")).toEqual({
      kind: "add-set",
      url: "https://youtu.be/abc",
    });
  });

  it("turns text into a search intent", () => {
    expect(resolveOmniboxIntent("  boiler room  ")).toEqual({
      kind: "search",
      query: "boiler room",
    });
  });
});

import { describe, expect, it } from "vitest";
import { looksLikeUrl, parseSetUrl } from "@/features/dj-sets/platforms";

describe("parseSetUrl", () => {
  it.each([
    ["https://www.youtube.com/watch?v=abc123XYZ", "youtube"],
    ["https://youtu.be/abc123XYZ", "youtube"],
    ["https://www.youtube.com/live/abc123XYZ", "youtube"],
    ["https://soundcloud.com/some-dj/some-set", "soundcloud"],
    ["https://on.soundcloud.com/AbCdE", "soundcloud"],
    ["https://www.mixcloud.com/some-dj/some-set/", "mixcloud"],
  ])("recognises %s", (input, platform) => {
    const result = parseSetUrl(input);
    expect(result).toMatchObject({ ok: true, platform });
  });

  it("adds https:// to bare links and drops the fragment", () => {
    expect(parseSetUrl("soundcloud.com/some-dj/some-set#t=10")).toEqual({
      ok: true,
      platform: "soundcloud",
      url: "https://soundcloud.com/some-dj/some-set",
    });
  });

  it("upgrades http to https", () => {
    const result = parseSetUrl("http://www.mixcloud.com/some-dj/some-set/");
    expect(result.ok && result.url.startsWith("https://")).toBe(true);
  });

  it("rejects other websites", () => {
    expect(parseSetUrl("https://example.com/some-dj/some-set")).toEqual({
      ok: false,
      reason: "unsupported_platform",
    });
  });

  it("rejects look-alike hosts", () => {
    expect(parseSetUrl("https://youtube.com.evil.example/watch?v=x").ok).toBe(false);
    expect(parseSetUrl("https://notyoutube.com/watch?v=x").ok).toBe(false);
  });

  it("rejects pages that are not a single recording", () => {
    expect(parseSetUrl("https://www.youtube.com/")).toEqual({
      ok: false,
      reason: "not_a_set_page",
    });
    expect(parseSetUrl("https://soundcloud.com/some-dj")).toEqual({
      ok: false,
      reason: "not_a_set_page",
    });
  });

  it.each([
    "javascript:alert(1)",
    "ftp://soundcloud.com/a/b",
    "https://user:pass@soundcloud.com/a/b",
    "https://soundcloud.com:8080/a/b",
    "not a url",
    "",
    `https://soundcloud.com/a/${"b".repeat(3000)}`,
  ])("rejects unsafe or invalid input: %s", (input) => {
    expect(parseSetUrl(input).ok).toBe(false);
  });
});

describe("looksLikeUrl", () => {
  it("detects links", () => {
    expect(looksLikeUrl("https://soundcloud.com/a/b")).toBe(true);
    expect(looksLikeUrl("youtube.com/watch?v=1")).toBe(true);
  });

  it("does not treat search text as a link", () => {
    expect(looksLikeUrl("amelie lens awakenings")).toBe(false);
    expect(looksLikeUrl("Fred again..")).toBe(false);
    expect(looksLikeUrl("artist.name")).toBe(false);
  });
});

describe("supportedPlatformsLabel", () => {
  it("lists platforms in plain English", async () => {
    const { supportedPlatformsLabel } = await import("@/features/dj-sets/platforms");
    expect(supportedPlatformsLabel).toBe("YouTube, SoundCloud or Mixcloud");
  });
});

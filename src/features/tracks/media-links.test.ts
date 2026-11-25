import { describe, expect, it } from "vitest";
import { checkMediaLink, searchLinks } from "@/features/tracks/media-links";

describe("checkMediaLink", () => {
  it("recognises the services and strips tracking parameters", () => {
    expect(checkMediaLink("https://open.spotify.com/track/abc123?si=xyz#x")).toEqual({
      ok: true,
      platform: "spotify",
      url: "https://open.spotify.com/track/abc123",
    });
    expect(checkMediaLink("https://www.youtube.com/watch?v=abcDEF12345&t=30s")).toMatchObject({
      platform: "youtube",
      url: "https://www.youtube.com/watch?v=abcDEF12345",
    });
    expect(checkMediaLink("https://someartist.bandcamp.com/track/song")).toMatchObject({
      platform: "bandcamp",
    });
    expect(checkMediaLink("https://www.beatport.com/track/song/123")).toMatchObject({
      platform: "beatport",
    });
  });

  it("refuses other hosts, plain http, credentials, ports and home pages", () => {
    expect(checkMediaLink("https://evil.example/track").ok).toBe(false);
    expect(checkMediaLink("https://open.spotify.com.evil.example/track/1").ok).toBe(false);
    expect(checkMediaLink("http://open.spotify.com/track/1").ok).toBe(false);
    expect(checkMediaLink("https://user:pw@open.spotify.com/track/1").ok).toBe(false);
    expect(checkMediaLink("https://open.spotify.com:8443/track/1").ok).toBe(false);
    expect(checkMediaLink("https://www.beatport.com/").ok).toBe(false);
    expect(checkMediaLink("javascript:alert(1)").ok).toBe(false);
    expect(checkMediaLink("").ok).toBe(false);
  });
});

describe("searchLinks", () => {
  it("builds encoded search links only when there is a title", () => {
    const links = searchLinks("Röyksopp", "Eple & More");
    expect(links.find((l) => l.platform === "beatport")?.url).toBe(
      "https://www.beatport.com/search?q=R%C3%B6yksopp%20Eple%20%26%20More",
    );
    expect(links).toHaveLength(7);
    expect(searchLinks("Someone", null)).toEqual([]);
  });
});

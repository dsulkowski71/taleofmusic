import { describe, expect, it } from "vitest";
import { notASetReason } from "./rules";
import { soundcloudFeedItems, usernameFrom } from "./listing";

describe("finding sets", () => {
  it("reads profile names from links", () => {
    expect(usernameFrom("https://www.mixcloud.com/Cercle/", "mixcloud.com")).toBe("cercle");
    expect(usernameFrom("@boilerroom", "soundcloud.com")).toBe("boilerroom");
    expect(() => usernameFrom("https://evil.example/x", "mixcloud.com")).toThrow();
  });

  it("reads uploads from a SoundCloud feed", () => {
    const xml = `<rss><channel><item><title><![CDATA[Artist @ Festival 2026]]></title>
      <link>https://soundcloud.com/artist/festival-2026</link><itunes:duration>01:02:03</itunes:duration></item>
      <item><title>Bad</title><link>https://evil.example/x</link></item></channel></rss>`;
    expect(soundcloudFeedItems(xml, 10)).toEqual([
      {
        url: "https://soundcloud.com/artist/festival-2026",
        title: "Artist @ Festival 2026",
        durationSeconds: 3723,
        publishedAt: null,
      },
    ]);
  });

  it("skips clips that aren't sets", () => {
    expect(
      notASetReason({ title: "Tomorrowland 2026 | Official Aftermovie", durationSeconds: null }),
    ).toBeTruthy();
    expect(notASetReason({ title: "Artist live", durationSeconds: 600 })).toBe(
      "Shorter than 30 minutes",
    );
    expect(notASetReason({ title: "Anyma @ Ultra 2026", durationSeconds: 3600 })).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { parseIsoDuration } from "@/server/import/adapters/youtube";
import { trackIdFromEmbedHtml } from "@/server/import/adapters/soundcloud";
import { importFromUrl } from "@/server/import/import-service";
import type { Transport } from "@/server/import/safe-fetch";

// Synthetic platform responses — shaped like the real APIs, with invented content.
function transportFor(routes: Record<string, { status: number; body?: unknown }>): {
  transport: Transport;
  calls: string[];
} {
  const calls: string[] = [];
  const transport: Transport = async (url) => {
    calls.push(url.toString());
    const route = routes[url.toString()];
    if (!route) return { status: 404, headers: {}, body: "" };
    return {
      status: route.status,
      headers: {},
      body: typeof route.body === "string" ? route.body : JSON.stringify(route.body ?? {}),
    };
  };
  return { transport, calls };
}

const description = [
  "Recorded at a test venue.",
  "00:00 Test Artist - First Track (Extended Mix)",
  "05:10 Other Act - Second Track",
  "1:02:03 ID - ID",
].join("\n");

describe("YouTube", () => {
  it("loads the title via oEmbed without an API key, and says why there is no tracklist", async () => {
    const { transport, calls } = transportFor({
      "https://www.youtube.com/oembed?format=json&url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3DabcDEF12345":
        { status: 200, body: { title: "Test upload", author_name: "Test Channel" } },
    });
    const outcome = await importFromUrl("https://youtu.be/abcDEF12345", {
      fetchEnabled: true,
      transport,
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.preview.source).toMatchObject({
      platform: "youtube",
      externalId: "abcDEF12345",
      canonicalUrl: "https://www.youtube.com/watch?v=abcDEF12345",
      title: "Test upload",
    });
    expect(outcome.preview.notes.join(" ")).toMatch(/API key/);
    expect(calls).toHaveLength(1);
  });

  it("parses the description into proposals when an API key is set", async () => {
    const url =
      "https://www.googleapis.com/youtube/v3/videos?part=snippet%2CcontentDetails%2CliveStreamingDetails%2CrecordingDetails&id=abcDEF12345&key=test-key-0123456789abcdef";
    const { transport } = transportFor({
      [url]: {
        status: 200,
        body: {
          items: [
            {
              id: "abcDEF12345",
              snippet: { title: "Test upload", description, channelTitle: "Test Channel" },
              contentDetails: { duration: "PT1H30M5S" },
            },
          ],
        },
      },
    });
    const outcome = await importFromUrl("https://www.youtube.com/watch?v=abcDEF12345", {
      fetchEnabled: true,
      transport,
      youtubeApiKey: "test-key-0123456789abcdef",
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.preview.source.durationSeconds).toBe(5405);
    expect(outcome.preview.proposalOrigin).toBe("description");
    expect(outcome.preview.proposals.map((p) => p.identification)).toEqual([
      "proposed",
      "proposed",
      "unidentified",
    ]);
    expect(
      outcome.preview.proposals.every((p) => (p.identification as string) !== "identified"),
    ).toBe(true);
  });

  it("reports private or missing videos", async () => {
    const { transport } = transportFor({});
    const outcome = await importFromUrl("https://youtu.be/abcDEF12345", {
      fetchEnabled: true,
      transport,
    });
    expect(outcome).toEqual({ ok: false, message: expect.stringMatching(/doesn't exist/) });
  });

  it("parses ISO durations", () => {
    expect(parseIsoDuration("PT1H2M3S")).toBe(3723);
    expect(parseIsoDuration("PT45M")).toBe(2700);
    expect(parseIsoDuration("P0D")).toBeNull();
    expect(parseIsoDuration("nonsense")).toBeNull();
  });
});

describe("SoundCloud", () => {
  it("uses the numeric track id so different link forms map to one upload", async () => {
    const html =
      '<iframe src="https://w.soundcloud.com/player/?visual=true&url=https%3A%2F%2Fapi.soundcloud.com%2Ftracks%2F123456789&show_artwork=true"></iframe>';
    const { transport } = transportFor({
      "https://soundcloud.com/oembed?format=json&url=https%3A%2F%2Fsoundcloud.com%2Ftest-dj%2Ftest-set":
        {
          status: 200,
          body: { title: "Test set", author_name: "Test DJ", description, html },
        },
    });
    const outcome = await importFromUrl("https://m.soundcloud.com/test-dj/test-set?si=tracking", {
      fetchEnabled: true,
      transport,
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.preview.source.externalId).toBe("track:123456789");
    expect(outcome.preview.source.canonicalUrl).toBe("https://soundcloud.com/test-dj/test-set");
    expect(outcome.preview.proposals).toHaveLength(3);
  });

  it("extracts track ids from player HTML", () => {
    expect(trackIdFromEmbedHtml("url=https%3A%2F%2Fapi.soundcloud.com%2Ftracks%2F42")).toBe("42");
    expect(trackIdFromEmbedHtml("<p>nothing</p>")).toBeNull();
  });

  it("rejects playlists", async () => {
    const outcome = await importFromUrl("https://soundcloud.com/test-dj/sets/test-playlist", {
      fetchEnabled: true,
      transport: transportFor({}).transport,
    });
    expect(outcome.ok).toBe(false);
  });
});

describe("Mixcloud", () => {
  it("uses the platform's own tracklist when it is the best source", async () => {
    const { transport } = transportFor({
      "https://api.mixcloud.com/test-dj/test-show/": {
        status: 200,
        body: {
          key: "/test-dj/test-show/",
          name: "Test show",
          description: "Recorded live at a test venue.",
          audio_length: 3600,
          created_time: "2025-01-01T20:00:00Z",
          user: { name: "Test DJ" },
          sections: [
            {
              start_time: 0,
              track: { name: "Platform Track (VIP Mix)", artist: { name: "Platform Artist" } },
            },
            { start_time: 300, track: { name: "ID", artist: { name: "ID" } } },
          ],
        },
      },
    });
    const outcome = await importFromUrl("https://www.mixcloud.com/test-dj/test-show/", {
      fetchEnabled: true,
      transport,
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.preview.proposalOrigin).toBe("platform_tracklist");
    expect(outcome.preview.proposals[0]).toMatchObject({
      artist: "Platform Artist",
      title: "Platform Track",
      version: "VIP Mix",
      identification: "proposed",
    });
    expect(outcome.preview.proposals[1]?.identification).toBe("unidentified");
  });

  it("treats unexpected data as a fetch problem and falls back to the link", async () => {
    const { transport } = transportFor({
      "https://api.mixcloud.com/test-dj/test-show/": { status: 200, body: { unexpected: true } },
    });
    const outcome = await importFromUrl("https://www.mixcloud.com/test-dj/test-show/", {
      fetchEnabled: true,
      transport,
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.preview.metadataFetched).toBe(false);
    expect(outcome.preview.source.externalId).toBe("test-dj/test-show");
    expect(outcome.preview.notes.join(" ")).toMatch(/couldn't be loaded/);
  });
});

describe("importFromUrl", () => {
  it("never contacts the network when fetching is switched off", async () => {
    const { transport, calls } = transportFor({});
    const outcome = await importFromUrl("https://www.mixcloud.com/test-dj/test-show/", {
      fetchEnabled: false,
      transport,
    });
    expect(outcome.ok).toBe(true);
    expect(calls).toEqual([]);
  });

  it.each([
    ["https://example.com/a/b", /Only YouTube, SoundCloud and Mixcloud/],
    ["https://soundcloud.com/test-dj", /single set/],
    ["javascript:alert(1)", /doesn't look complete/],
    ["https://youtube.com.evil.example/watch?v=x", /Only YouTube/],
  ])("rejects %s before any request", async (input, message) => {
    const { transport, calls } = transportFor({});
    const outcome = await importFromUrl(input, { fetchEnabled: true, transport });
    expect(outcome).toEqual({ ok: false, message: expect.stringMatching(message) });
    expect(calls).toEqual([]);
  });
});

describe("tracklists from comments", () => {
  const commentTracklist = [
    "Tracklist:",
    "01. Intro | [00:00](https://www.youtube.com/watch?v=abcDEF12345)",
    "02. Comment Artist - Comment Track | [00:20](https://www.youtube.com/watch?v=abcDEF12345&t=20s)",
    "03. Another Artist - Another Track (Someone Remix) | [01:28](https://www.youtube.com/watch?v=abcDEF12345&t=88s)",
    "04. Third Artist - Third Track | [01:55](https://www.youtube.com/watch?v=abcDEF12345&t=115s)",
  ].join("\n");

  it("finds a tracklist in YouTube comments (with an API key) and credits the commenter", async () => {
    const key = "test-key-0123456789abcdef";
    const videoUrl = `https://www.googleapis.com/youtube/v3/videos?part=snippet%2CcontentDetails%2CliveStreamingDetails%2CrecordingDetails&id=abcDEF12345&key=${key}`;
    const commentsUrl = `https://www.googleapis.com/youtube/v3/commentThreads?part=snippet&videoId=abcDEF12345&maxResults=100&order=relevance&textFormat=plainText&key=${key}`;
    const comment = (text: string, author: string, channel: string) => ({
      snippet: {
        topLevelComment: {
          snippet: {
            textOriginal: text,
            authorDisplayName: author,
            authorChannelId: { value: channel },
          },
        },
      },
    });
    const { transport } = transportFor({
      [videoUrl]: {
        status: 200,
        body: {
          items: [
            {
              id: "abcDEF12345",
              snippet: {
                title: "Test upload",
                description: "No tracklist here.",
                channelId: "UC_uploader",
              },
            },
          ],
        },
      },
      [commentsUrl]: {
        status: 200,
        body: {
          items: [
            comment("What a set! 10:00 was insane", "Fan One", "UC_fan1"),
            comment(commentTracklist, "Helpful Fan", "UC_fan2"),
            comment("01. A - B | 00:00\n02. C - D | 01:00", "Short List", "UC_fan3"),
          ],
        },
      },
    });
    const outcome = await importFromUrl("https://youtu.be/abcDEF12345", {
      fetchEnabled: true,
      transport,
      youtubeApiKey: key,
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.preview.proposalOrigin).toBe("comment");
    expect(outcome.preview.proposalAuthor).toBe("Helpful Fan");
    expect(outcome.preview.proposals).toHaveLength(4);
    expect(outcome.preview.proposals[2]).toMatchObject({
      startSeconds: 88,
      artist: "Another Artist",
      title: "Another Track",
      version: "Someone Remix",
      identification: "proposed",
      origin: "comment",
    });
    expect(outcome.preview.notes.join(" ")).toMatch(/taken from a comment by Helpful Fan/);
  });

  it("finds a tracklist in Mixcloud comments without any key and prefers the uploader's", async () => {
    const { transport } = transportFor({
      "https://api.mixcloud.com/test-dj/test-show/": {
        status: 200,
        body: {
          key: "/test-dj/test-show/",
          name: "Test show",
          user: { name: "Test DJ", username: "test-dj" },
        },
      },
      "https://api.mixcloud.com/test-dj/test-show/comments/?limit=100": {
        status: 200,
        body: {
          data: [
            { comment: commentTracklist, user: { name: "Someone", username: "someone" } },
            { comment: commentTracklist, user: { name: "Test DJ", username: "test-dj" } },
          ],
        },
      },
    });
    const outcome = await importFromUrl("https://www.mixcloud.com/test-dj/test-show/", {
      fetchEnabled: true,
      transport,
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.preview.proposalOrigin).toBe("comment");
    expect(outcome.preview.proposalAuthor).toBe("Test DJ");
  });

  it("ignores failing comment requests and keeps the import working", async () => {
    const { transport } = transportFor({
      "https://api.mixcloud.com/test-dj/test-show/": {
        status: 200,
        body: { key: "/test-dj/test-show/", name: "Test show", description },
      },
      "https://api.mixcloud.com/test-dj/test-show/comments/?limit=100": { status: 500 },
    });
    const outcome = await importFromUrl("https://www.mixcloud.com/test-dj/test-show/", {
      fetchEnabled: true,
      transport,
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.preview.proposalOrigin).toBe("description");
  });
});

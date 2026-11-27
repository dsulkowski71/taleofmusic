import { describe, expect, it } from "vitest";
import { sizedThumbnail } from "./thumbnails";

describe("sizedThumbnail", () => {
  it("asks YouTube for a smaller cover", () => {
    expect(sizedThumbnail("https://i.ytimg.com/vi/abc/maxresdefault.jpg", "medium")).toBe(
      "https://i.ytimg.com/vi/abc/hqdefault.jpg",
    );
    expect(sizedThumbnail("https://i.ytimg.com/vi/abc/maxresdefault.jpg", "small")).toBe(
      "https://i.ytimg.com/vi/abc/mqdefault.jpg",
    );
  });

  it("resizes SoundCloud and Mixcloud artwork and leaves other links alone", () => {
    expect(sizedThumbnail("https://i1.sndcdn.com/artworks-x-t500x500.jpg", "medium")).toBe(
      "https://i1.sndcdn.com/artworks-x-t300x300.jpg",
    );
    expect(
      sizedThumbnail("https://thumbnailer.mixcloud.com/unsafe/600x600/extaudio/a.jpg", "small"),
    ).toBe("https://thumbnailer.mixcloud.com/unsafe/160x160/extaudio/a.jpg");
    expect(sizedThumbnail("https://example.com/a.jpg", "small")).toBe("https://example.com/a.jpg");
  });
});

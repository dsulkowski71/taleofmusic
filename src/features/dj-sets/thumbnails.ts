/**
 * Cover images at the size they are shown, instead of the full-size original: YouTube's 1280px
 * "maxresdefault" weighs 100–450 KB, its 480px "hqdefault" about 20–40 KB.
 */
export type ThumbSize = "small" | "medium";

export function sizedThumbnail(url: string, size: ThumbSize): string {
  try {
    const parsed = new URL(url);
    if (parsed.hostname === "i.ytimg.com") {
      // small: 320×180 (no bars); medium: 480×360 with bars above and below (cropped by .yt-hq).
      const name = size === "small" ? "mqdefault.jpg" : "hqdefault.jpg";
      parsed.pathname = parsed.pathname.replace(/\/[a-z]*default\.jpg$/, `/${name}`);
      return parsed.toString();
    }
    if (parsed.hostname.endsWith("sndcdn.com")) {
      return url.replace(/-(t\d+x\d+|large|original|crop)\.(jpg|png)$/, `-t300x300.$2`);
    }
    if (parsed.hostname === "thumbnailer.mixcloud.com") {
      const px = size === "small" ? 160 : 320;
      return url.replace(/\/unsafe\/\d+x\d+\//, `/unsafe/${px}x${px}/`);
    }
  } catch {
    // Not a URL: shown as given.
  }
  return url;
}

/** hqdefault has black bars above and below the 16:9 picture: zoom them out of a square crop. */
export const isLetterboxed = (url: string) => /i\.ytimg\.com\/.*\/hqdefault\.jpg/.test(url);

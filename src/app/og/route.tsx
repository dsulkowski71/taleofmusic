import { ImageResponse } from "next/og";

/**
 * Share picture (1200×630) for Facebook, X, Messenger… : the set's video frame (if any) dimmed,
 * the page title and the brand. Every page points its og:image here.
 */
export const runtime = "nodejs";

const YOUTUBE_ID = /^[\w-]{11}$/;

function clip(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const title = clip(params.get("t") ?? "TALEOFMUSIC", 110);
  const kicker = clip(params.get("k") ?? "", 60);
  const video = params.get("v") ?? "";
  const background = YOUTUBE_ID.test(video)
    ? `https://i.ytimg.com/vi/${video}/hqdefault.jpg`
    : null;
  const size = title.length > 70 ? 54 : title.length > 40 ? 64 : 78;

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
        backgroundColor: "#16171c",
        color: "#ffffff",
      }}
    >
      {background ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={background}
          alt=""
          width={1200}
          height={900}
          style={{
            position: "absolute",
            top: -135,
            left: 0,
            width: 1200,
            height: 900,
            objectFit: "cover",
          }}
        />
      ) : null}
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          backgroundImage: background
            ? "linear-gradient(180deg, rgba(10,11,15,0.25) 0%, rgba(10,11,15,0.92) 72%)"
            : "linear-gradient(135deg, #20222b 0%, #0d0e12 100%)",
        }}
      />
      <div
        style={{
          position: "relative",
          display: "flex",
          flexDirection: "column",
          justifyContent: "flex-end",
          width: "100%",
          padding: "56px 64px",
        }}
      >
        {kicker ? (
          <div style={{ fontSize: 30, color: "#c9ccd6", marginBottom: 14 }}>{kicker}</div>
        ) : null}
        <div style={{ fontSize: size, fontWeight: 700, lineHeight: 1.08, letterSpacing: -1 }}>
          {title}
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 34,
            fontSize: 28,
            fontWeight: 700,
            letterSpacing: 2,
          }}
        >
          TALEOFMUSIC.COM
        </div>
      </div>
    </div>,
    {
      width: 1200,
      height: 630,
      headers: { "Cache-Control": "public, max-age=86400, s-maxage=604800" },
    },
  );
}

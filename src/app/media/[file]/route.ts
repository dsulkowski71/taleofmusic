import { NextResponse } from "next/server";
import { isDatabaseConfigured } from "@/config/env.server";
import { getDb } from "@/server/db/client";
import { readPicture } from "@/server/news/media";

/** Pictures uploaded in the editor panel: /media/<id>.<ext>. They never change once stored. */
export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const match = /^([0-9a-f-]{36})\.(?:jpg|png|webp|gif)$/i.exec(file);
  if (!match || !isDatabaseConfigured()) return new NextResponse("Not found", { status: 404 });
  const picture = await readPicture(getDb(), match[1]!.toLowerCase());
  if (!picture) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(new Uint8Array(picture.data), {
    headers: {
      "Content-Type": picture.mime,
      "Content-Length": String(picture.data.length),
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

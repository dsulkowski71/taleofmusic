import { eq, sql } from "drizzle-orm";
import { mediaFiles } from "@/server/db/schema";
import type { DbExecutor } from "@/server/db/types";

export const MAX_PICTURE_BYTES = 5 * 1024 * 1024;

const KINDS = [
  { mime: "image/jpeg", ext: "jpg", magic: (b: Buffer) => b[0] === 0xff && b[1] === 0xd8 },
  {
    mime: "image/png",
    ext: "png",
    magic: (b: Buffer) => b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
  },
  {
    mime: "image/webp",
    ext: "webp",
    magic: (b: Buffer) =>
      b.subarray(0, 4).toString("latin1") === "RIFF" &&
      b.subarray(8, 12).toString("latin1") === "WEBP",
  },
  {
    mime: "image/gif",
    ext: "gif",
    magic: (b: Buffer) => b.subarray(0, 4).toString("latin1") === "GIF8",
  },
] as const;

export type UploadResult = { ok: true; path: string } | { ok: false; message: string };

/**
 * Stores an uploaded picture (JPEG, PNG, WebP or GIF, up to 5 MB) and returns its address,
 * e.g. /media/1f…c3.jpg. The type is checked from the file's own bytes, not its name.
 */
export async function storePicture(db: DbExecutor, file: File): Promise<UploadResult> {
  if (file.size === 0) return { ok: false, message: "The picture is empty." };
  if (file.size > MAX_PICTURE_BYTES) {
    return { ok: false, message: "The picture is larger than 5 MB: make it smaller first." };
  }
  const data = Buffer.from(await file.arrayBuffer());
  const kind = KINDS.find((k) => k.magic(data));
  if (!kind) return { ok: false, message: "Use a JPEG, PNG, WebP or GIF picture." };
  const [row] = await db
    .insert(mediaFiles)
    .values({ mime: kind.mime, size: data.length, data, name: file.name.slice(0, 200) })
    .returning({ id: mediaFiles.id });
  return { ok: true, path: `/media/${row!.id}.${kind.ext}` };
}

export async function readPicture(
  db: DbExecutor,
  id: string,
): Promise<{ mime: string; data: Buffer } | null> {
  const [ready] = (
    await db.execute<{ ok: boolean }>(
      sql`SELECT to_regclass('public.media_files') IS NOT NULL AS ok`,
    )
  ).rows;
  if (!ready?.ok) return null;
  const [row] = await db
    .select({ mime: mediaFiles.mime, data: mediaFiles.data })
    .from(mediaFiles)
    .where(eq(mediaFiles.id, id))
    .limit(1);
  return row ?? null;
}

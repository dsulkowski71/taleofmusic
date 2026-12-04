"use client";

import { useState } from "react";

const MAX_SIDE = 2000;
const QUALITY = 0.85;

/**
 * File field for a picture that shrinks it in the browser before it is sent: a phone photo of
 * 10–20 MB becomes a JPEG of a few hundred KB (longest side 2000 px), so uploads are fast and
 * the server never has to resize anything. GIFs are sent as they are (they may move).
 */
export function PictureInput({
  id,
  name,
  className,
}: {
  id: string;
  name: string;
  className?: string;
}) {
  const [note, setNote] = useState<string | null>(null);

  async function shrink(input: HTMLInputElement) {
    const file = input.files?.[0];
    setNote(null);
    if (!file || file.type === "image/gif" || !file.type.startsWith("image/")) return;
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
      if (scale === 1 && file.size <= 1.5 * 1024 * 1024) return;
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", QUALITY),
      );
      if (!blob) return;
      const smaller = new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", {
        type: "image/jpeg",
      });
      const transfer = new DataTransfer();
      transfer.items.add(smaller);
      input.files = transfer.files;
      setNote(
        `Ready: ${canvas.width}×${canvas.height}, ${Math.round(smaller.size / 1024)} KB (was ${Math.round(file.size / 1024 / 1024)} MB).`,
      );
    } catch {
      if (file.size > 5 * 1024 * 1024) {
        setNote("This picture is larger than 5 MB and couldn't be made smaller here.");
      }
    }
  }

  return (
    <>
      <input
        id={id}
        name={name}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,image/heic"
        className={className}
        onChange={(event) => void shrink(event.currentTarget)}
      />
      {note ? (
        <p role="status" className="mt-1 text-xs text-muted-foreground">
          {note}
        </p>
      ) : null}
    </>
  );
}

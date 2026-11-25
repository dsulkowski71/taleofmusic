"use client";

import { Heart } from "lucide-react";
import { useState, useTransition } from "react";
import { setLikeAction } from "@/app/account/actions";
import { cn } from "@/lib/utils";

/**
 * Heart that likes and saves a set or track. Signed-out visitors get a sign-in link instead.
 * Optimistic: the count changes at once and is corrected by the server's answer.
 */
export function LikeButton({
  kind,
  targetId,
  initialLiked,
  initialCount,
  signedIn,
  returnTo,
}: {
  kind: "set" | "track";
  targetId: string;
  initialLiked: boolean;
  initialCount: number;
  signedIn: boolean;
  returnTo: string;
}) {
  const [liked, setLiked] = useState(initialLiked);
  const [likes, setLikes] = useState(initialCount);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const label = `${likes} ${likes === 1 ? "save" : "saves"}`;

  if (!signedIn) {
    return (
      <a
        href={`/sign-in?next=${encodeURIComponent(returnTo)}`}
        className="inline-flex h-9 items-center gap-2 rounded-full border border-input bg-card px-4 text-sm font-semibold hover:border-primary hover:text-primary"
      >
        <Heart className="size-4" aria-hidden="true" />
        Save <span className="tabular text-muted-foreground">{likes}</span>
      </a>
    );
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        aria-pressed={liked}
        disabled={pending}
        onClick={() => {
          const next = !liked;
          setLiked(next);
          setLikes((n) => Math.max(0, n + (next ? 1 : -1)));
          setMessage(null);
          startTransition(async () => {
            const result = await setLikeAction(kind, targetId, next);
            if (!result.ok) {
              setLiked(!next);
              setLikes((n) => Math.max(0, n + (next ? -1 : 1)));
              setMessage(result.message ?? "Couldn't save.");
            } else if (typeof result.likes === "number") {
              setLikes(result.likes);
            }
          });
        }}
        className={cn(
          "inline-flex h-9 items-center gap-2 rounded-full border px-4 text-sm font-semibold",
          liked
            ? "border-primary bg-primary text-primary-foreground"
            : "border-input bg-card hover:border-primary hover:text-primary",
        )}
      >
        <Heart className={cn("size-4", liked && "fill-current")} aria-hidden="true" />
        {liked ? "Saved" : "Save"}
        <span className={cn("tabular", !liked && "text-muted-foreground")} aria-label={label}>
          {likes}
        </span>
      </button>
      {message ? (
        <span role="alert" className="text-sm text-destructive">
          {message}
        </span>
      ) : null}
    </span>
  );
}

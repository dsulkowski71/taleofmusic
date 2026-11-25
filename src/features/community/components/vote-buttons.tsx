"use client";

import { ThumbsDown, ThumbsUp } from "lucide-react";
import { useState, useTransition } from "react";
import { voteAction } from "@/app/account/actions";
import { Button } from "@/components/ui/button";

/** Agree / disagree with a suggestion. An opinion only — it never confirms a track. */
export function VoteButtons({
  submissionId,
  up,
  down,
}: {
  submissionId: string;
  up: number;
  down: number;
}) {
  const [counts, setCounts] = useState({ up, down, mine: 0 as -1 | 0 | 1 });
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const vote = (value: -1 | 1) => {
    const next = counts.mine === value ? 0 : value;
    startTransition(async () => {
      const result = await voteAction(submissionId, next);
      if (!result?.ok) {
        setMessage(result?.message ?? "Vote failed.");
        return;
      }
      setMessage(null);
      setCounts((c) => ({
        up: c.up - (c.mine === 1 ? 1 : 0) + (next === 1 ? 1 : 0),
        down: c.down - (c.mine === -1 ? 1 : 0) + (next === -1 ? 1 : 0),
        mine: next,
      }));
    });
  };

  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <Button
        type="button"
        size="sm"
        variant={counts.mine === 1 ? "default" : "ghost"}
        disabled={pending}
        aria-pressed={counts.mine === 1}
        aria-label={`Agree (${counts.up})`}
        onClick={() => vote(1)}
      >
        <ThumbsUp aria-hidden="true" /> {counts.up}
      </Button>
      <Button
        type="button"
        size="sm"
        variant={counts.mine === -1 ? "default" : "ghost"}
        disabled={pending}
        aria-pressed={counts.mine === -1}
        aria-label={`Disagree (${counts.down})`}
        onClick={() => vote(-1)}
      >
        <ThumbsDown aria-hidden="true" /> {counts.down}
      </Button>
      {message ? (
        <span role="status" className="text-xs text-destructive">
          {message}
        </span>
      ) : null}
    </span>
  );
}

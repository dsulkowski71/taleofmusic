"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setUserAccessAction } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";

type Props = {
  userId: string;
  name: string;
  role: "user" | "moderator" | "admin";
  status: "active" | "banned";
};

export function MemberAccess({ userId, name, role, status }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const change = (update: { role?: Props["role"]; status?: Props["status"] }) =>
    startTransition(async () => {
      const result = await setUserAccessAction(userId, update);
      setError(result.ok ? null : (result.message ?? "Couldn't save."));
      router.refresh();
    });

  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="sr-only" htmlFor={`role-${userId}`}>
        Role of {name}
      </label>
      <select
        id={`role-${userId}`}
        value={role}
        disabled={pending}
        onChange={(event) => change({ role: event.target.value as Props["role"] })}
        className="h-9 rounded-md border border-input bg-card px-2 text-sm"
      >
        <option value="user">Member</option>
        <option value="moderator">Moderator</option>
        <option value="admin">Admin</option>
      </select>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() => change({ status: status === "active" ? "banned" : "active" })}
      >
        {status === "active" ? `Block ${name}` : `Unblock ${name}`}
      </Button>
      {error ? (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      ) : null}
    </div>
  );
}

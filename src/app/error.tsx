"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/feedback/error-state";
import { Button } from "@/components/ui/button";

type ErrorPageProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

/** Error boundary for route segments. Shows a safe message; details go to the server log. */
export default function ErrorPage({ error, reset }: ErrorPageProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <ErrorState
        asPageTitle
        title="This page didn't load"
        description="Something failed on our side while loading this page. Try again — if it keeps happening, quote the error reference when you report it."
        reference={error.digest}
        action={<Button onClick={reset}>Try again</Button>}
      />
    </div>
  );
}

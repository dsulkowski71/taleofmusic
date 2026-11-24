import { Skeleton } from "@/components/ui/skeleton";
import { SetCardSkeleton } from "@/features/dj-sets/components/set-card";

export default function SearchLoading() {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16" aria-busy="true">
      <p className="sr-only" role="status">
        Loading search results
      </p>
      <Skeleton className="h-12 w-2/3 sm:h-14" />
      <Skeleton className="mt-10 h-14 max-w-4xl" />
      <div className="mt-10 max-w-4xl">
        <SetCardSkeleton />
        <SetCardSkeleton />
        <SetCardSkeleton />
      </div>
    </div>
  );
}

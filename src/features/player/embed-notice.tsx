import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * Said wherever a Play button loads a third-party player: nothing is loaded before the
 * visitor presses Play, and then the platform may set its own cookies.
 */
export function EmbedNotice({ className }: { className?: string }) {
  return (
    <p className={cn("text-xs text-muted-foreground", className)}>
      Play loads the YouTube, SoundCloud or Mixcloud player, which may set its own cookies.{" "}
      <Link href={"/privacy#players"} className="underline hover:text-primary">
        Privacy
      </Link>
    </p>
  );
}

import { publicEnv } from "@/config/env";
import { AppError } from "@/lib/errors";

export type SupabasePublicConfig = {
  url: string;
  publishableKey: string;
};

/** True when the public Supabase variables are set. */
export function isSupabaseConfigured(): boolean {
  return Boolean(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL && publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}

/**
 * Returns the public Supabase configuration or throws SERVICE_UNAVAILABLE.
 * Lets the app build and run before the database is connected.
 */
export function getSupabasePublicConfig(): SupabasePublicConfig {
  const url = publicEnv.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !publishableKey) {
    throw new AppError("SERVICE_UNAVAILABLE", "The database is not configured yet.");
  }

  return { url, publishableKey };
}

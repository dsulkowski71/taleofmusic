"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { serverEnv } from "@/config/env.server";
import { requireAdmin } from "@/server/admin/require-admin";
import { getDb } from "@/server/db/client";
import { foundSets, watchSources } from "@/server/db/schema";
import { addWithoutTracklist, recheckFound, runDiscovery } from "@/server/discovery/discovery";
import { ListingError, resolveYoutubeChannel, usernameFrom } from "@/server/discovery/listing";
import { SOURCE_KINDS } from "@/server/discovery/rules";

const deps = () => ({
  fetchEnabled: serverEnv.SET_IMPORT_FETCH_ENABLED,
  youtubeApiKey: serverEnv.YOUTUBE_API_KEY,
});

const back = (message: string): never =>
  redirect(`/admin/discovery?msg=${encodeURIComponent(message)}`);

/** Adds a channel or profile to watch. */
export async function addSourceAction(formData: FormData) {
  await requireAdmin();
  const platform = String(formData.get("platform"));
  const input = String(formData.get("handle") ?? "").slice(0, 300);
  const autoPublish = formData.get("autoPublish") === "on";
  const kindInput = String(formData.get("kind") ?? "other");
  const kind = SOURCE_KINDS.some((k) => k.value === kindInput) ? kindInput : "other";
  if (platform !== "youtube" && platform !== "soundcloud" && platform !== "mixcloud") {
    back("Choose YouTube, SoundCloud or Mixcloud.");
  }
  let handle: string;
  try {
    handle =
      platform === "youtube"
        ? await resolveYoutubeChannel(input, { youtubeApiKey: serverEnv.YOUTUBE_API_KEY })
        : usernameFrom(input, platform === "mixcloud" ? "mixcloud.com" : "soundcloud.com");
  } catch (error) {
    back(error instanceof ListingError ? error.message : "Couldn't read that channel.");
    return;
  }
  const label =
    String(formData.get("label") ?? "")
      .trim()
      .slice(0, 200) || input.trim().slice(0, 200);
  const db = getDb();
  const [row] = await db
    .insert(watchSources)
    .values({
      platform: platform as "youtube" | "soundcloud" | "mixcloud",
      handle,
      label,
      kind,
      autoPublish,
    })
    .onConflictDoNothing()
    .returning({ id: watchSources.id });
  if (!row) back("This channel is already on the list.");
  // Check it straight away so the first sets show up.
  const report = await runDiscovery(db, deps(), { sourceId: row!.id, uploads: 15 });
  revalidatePath("/admin/discovery");
  back(
    report.errors[0] ??
      `Added. Found ${report.found} uploads: ${report.withTracklist} with a tracklist, ${report.waiting} without.`,
  );
}

export async function toggleSourceAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  const field = String(formData.get("field"));
  const value = formData.get("value") === "true";
  // (kind uses the raw value below)
  const db = getDb();
  if (field === "active") {
    await db.update(watchSources).set({ active: value }).where(eq(watchSources.id, id));
  } else if (
    field === "kind" &&
    SOURCE_KINDS.some((k) => k.value === String(formData.get("value")))
  ) {
    await db
      .update(watchSources)
      .set({ kind: String(formData.get("value")) })
      .where(eq(watchSources.id, id));
  } else if (field === "autoPublish") {
    await db.update(watchSources).set({ autoPublish: value }).where(eq(watchSources.id, id));
  }
  revalidatePath("/admin/discovery");
}

export async function removeSourceAction(formData: FormData) {
  await requireAdmin();
  await getDb()
    .delete(watchSources)
    .where(eq(watchSources.id, String(formData.get("id"))));
  revalidatePath("/admin/discovery");
}

export async function checkNowAction(formData: FormData) {
  await requireAdmin();
  const id = formData.get("id");
  const report = await runDiscovery(getDb(), deps(), {
    sourceId: id ? String(id) : undefined,
    sources: 5,
    uploads: 10,
  });
  revalidatePath("/admin/discovery");
  back(
    `${report.sourcesChecked} checked, ${report.found} new uploads: ${report.withTracklist} with a tracklist (${report.published} published), ${report.waiting} without, ${report.skipped} skipped.${report.errors.length ? ` ${report.errors[0]}` : ""}`,
  );
}

export async function addAnywayAction(formData: FormData) {
  await requireAdmin();
  const result = await addWithoutTracklist(getDb(), String(formData.get("id")), deps());
  revalidatePath("/admin/discovery");
  if (result.setId) redirect(`/admin/sets/${result.setId}`);
  back(result.message);
}

export async function dismissAction(formData: FormData) {
  await requireAdmin();
  await getDb()
    .update(foundSets)
    .set({ status: "skipped", reason: "Dismissed by an editor" })
    .where(eq(foundSets.id, String(formData.get("id"))));
  revalidatePath("/admin/discovery");
}

export async function recheckAction(formData: FormData) {
  await requireAdmin();
  const report = await recheckFound(getDb(), String(formData.get("id")), deps());
  revalidatePath("/admin/discovery");
  back(
    report.withTracklist
      ? report.published
        ? "Tracklist found — the set is published."
        : "Tracklist found — saved as a draft."
      : report.waiting
        ? "Still no tracklist."
        : (report.errors[0] ?? "Checked."),
  );
}

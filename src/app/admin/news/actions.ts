"use server";

import type { Route } from "next";
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { newsFormSchema } from "@/features/news/schema";
import { requireAdmin } from "@/server/admin/require-admin";
import { getDb } from "@/server/db/client";
import { storePicture } from "@/server/news/media";
import { deleteNews, saveNews } from "@/server/news/news";

const field = (formData: FormData, name: string) => String(formData.get(name) ?? "");

/** Saves an article; the button pressed decides: save (keep status), publish or unpublish. */
export async function saveNewsAction(formData: FormData) {
  const actor = await requireAdmin();
  const id = field(formData, "id") || null;
  const intent = field(formData, "intent");
  const parsed = newsFormSchema.safeParse({
    title: field(formData, "title"),
    slug: field(formData, "slug"),
    lead: field(formData, "lead"),
    body: bodyPath
      ? `${field(formData, "body").trimEnd()}\n\n![${field(formData, "bodyAlt").replace(/[[\]]/g, "")}](${bodyPath})`
      : field(formData, "body"),
    coverImageUrl: coverPath ?? field(formData, "coverImageUrl"),
    coverAlt: field(formData, "coverAlt"),
    authorName: field(formData, "authorName"),
  });
  const back = id ? `/admin/news/${id}` : "/admin/news/new";
  const fail = (message: string): never =>
    redirect(`${back}?msg=${encodeURIComponent(message)}` as Route);
  const db = getDb();
  // Uploaded pictures: the cover replaces the picture link; a picture for the text is added at
  // the end of the article (move the line where it should go).
  const upload = async (name: string) => {
    const file = formData.get(name);
    if (!(file instanceof File) || file.size === 0) return null;
    const stored = await storePicture(db, file);
    if (!stored.ok) fail(stored.message);
    return stored.ok ? stored.path : null;
  };
  const coverPath = await upload("coverFile");
  const bodyPath = await upload("bodyFile");
  if (!parsed.success) fail(parsed.error.issues[0]?.message ?? "Check the form.");
  const publish = intent === "publish" ? true : intent === "unpublish" ? false : undefined;
  const result = await saveNews(db, actor, id, parsed.data!, publish);
  if (!result.ok) redirect(`${back}?msg=${encodeURIComponent(result.message)}` as Route);
  revalidatePath("/news");
  revalidatePath(`/news/${result.slug}`);
  updateTag("home");
  const done = publish === true ? "Published." : publish === false ? "Moved to drafts." : "Saved.";
  redirect(`/admin/news/${result.id}?msg=${encodeURIComponent(done)}` as Route);
}

export async function deleteNewsAction(formData: FormData) {
  const actor = await requireAdmin();
  const id = field(formData, "id");
  if (id) await deleteNews(getDb(), actor, id);
  revalidatePath("/news");
  updateTag("home");
  redirect(`/admin/news?msg=${encodeURIComponent("Article deleted.")}` as Route);
}

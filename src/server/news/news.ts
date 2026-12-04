import { and, desc, eq, isNotNull, lte, ne, sql } from "drizzle-orm";
import type { NewsForm } from "@/features/news/schema";
import { slugify } from "@/lib/validation/common";
import { recordAudit, type AuditActor } from "@/server/admin/audit";
import { newsArticles } from "@/server/db/schema";
import type { DbExecutor } from "@/server/db/types";

export type NewsSummary = {
  id: string;
  slug: string;
  title: string;
  lead: string;
  coverImageUrl: string | null;
  coverAlt: string | null;
  publishedAt: Date | null;
  updatedAt: Date;
  status: string;
};
export type NewsArticle = NewsSummary & { body: string; authorName: string };

let tableReady: boolean | null = null;
/** Before the migration is applied the site works without news (lists are empty). */
async function ready(db: DbExecutor): Promise<boolean> {
  if (tableReady) return true;
  const { rows } = await db.execute<{ ok: boolean }>(
    sql`SELECT to_regclass('public.news_articles') IS NOT NULL AS ok`,
  );
  tableReady = Boolean(rows[0]?.ok);
  return tableReady;
}

const summary = {
  id: newsArticles.id,
  slug: newsArticles.slug,
  title: newsArticles.title,
  lead: newsArticles.lead,
  // No main picture chosen: the first picture in the text stands in (lists, home page).
  coverImageUrl: sql<
    string | null
  >`COALESCE(${newsArticles.coverImageUrl}, substring(${newsArticles.body} from '!\\[[^]]*\\]\\(([^)[:space:]]+)\\)'))`,
  coverAlt: newsArticles.coverAlt,
  publishedAt: newsArticles.publishedAt,
  updatedAt: newsArticles.updatedAt,
  status: newsArticles.status,
};

const isPublic = and(
  eq(newsArticles.status, "published"),
  isNotNull(newsArticles.publishedAt),
  lte(newsArticles.publishedAt, sql`now()`),
);

/** Published articles, newest first. */
export async function listPublishedNews(
  db: DbExecutor,
  limit = 20,
  offset = 0,
): Promise<NewsSummary[]> {
  if (!(await ready(db))) return [];
  return db
    .select(summary)
    .from(newsArticles)
    .where(isPublic)
    .orderBy(desc(newsArticles.publishedAt))
    .limit(limit)
    .offset(offset);
}

export async function countPublishedNews(db: DbExecutor): Promise<number> {
  if (!(await ready(db))) return 0;
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(newsArticles)
    .where(isPublic);
  return row?.n ?? 0;
}

export async function findPublishedNews(db: DbExecutor, slug: string): Promise<NewsArticle | null> {
  if (!(await ready(db))) return null;
  const [row] = await db
    .select({
      ...summary,
      coverImageUrl: newsArticles.coverImageUrl,
      body: newsArticles.body,
      authorName: newsArticles.authorName,
    })
    .from(newsArticles)
    .where(and(eq(newsArticles.slug, slug), isPublic))
    .limit(1);
  return row ?? null;
}

/** For the sitemap. */
export async function listIndexableNews(db: DbExecutor) {
  if (!(await ready(db))) return [];
  return db
    .select({ slug: newsArticles.slug, updatedAt: newsArticles.updatedAt })
    .from(newsArticles)
    .where(isPublic)
    .orderBy(desc(newsArticles.publishedAt));
}

/** Every article, drafts first, for the editor panel. */
export async function listAllNews(db: DbExecutor): Promise<NewsSummary[] | null> {
  if (!(await ready(db))) return null;
  return db
    .select(summary)
    .from(newsArticles)
    .orderBy(sql`${newsArticles.status} = 'published'`, desc(newsArticles.updatedAt))
    .limit(500);
}

export async function getNews(db: DbExecutor, id: string): Promise<NewsArticle | null> {
  if (!(await ready(db))) return null;
  const [row] = await db
    .select({
      ...summary,
      coverImageUrl: newsArticles.coverImageUrl,
      body: newsArticles.body,
      authorName: newsArticles.authorName,
    })
    .from(newsArticles)
    .where(eq(newsArticles.id, id))
    .limit(1);
  return row ?? null;
}

async function freeSlug(db: DbExecutor, wanted: string, id: string | null): Promise<string> {
  const base = slugify(wanted) || "news";
  for (let n = 1; n < 50; n += 1) {
    const candidate = n === 1 ? base : `${base}-${n}`;
    const [taken] = await db
      .select({ id: newsArticles.id })
      .from(newsArticles)
      .where(
        id
          ? and(eq(newsArticles.slug, candidate), ne(newsArticles.id, id))
          : eq(newsArticles.slug, candidate),
      )
      .limit(1);
    if (!taken) return candidate;
  }
  return `${base}-${Date.now()}`;
}

export type SaveNewsResult =
  { ok: true; id: string; slug: string } | { ok: false; message: string };

/**
 * Creates or updates an article. `publish`: true publishes it (now, or keeps the first
 * publication date), false makes it a draft, undefined leaves the status as it is.
 */
export async function saveNews(
  db: DbExecutor,
  actor: AuditActor,
  id: string | null,
  form: NewsForm,
  publish?: boolean,
): Promise<SaveNewsResult> {
  if (!(await ready(db))) {
    return { ok: false, message: "Apply the database update in System first (news table)." };
  }
  const existing = id ? await getNews(db, id) : null;
  if (id && !existing) return { ok: false, message: "This article no longer exists." };
  const slug = await freeSlug(db, form.slug || form.title, id);
  const status =
    publish === undefined ? (existing?.status ?? "draft") : publish ? "published" : "draft";
  const values = {
    slug,
    title: form.title,
    lead: form.lead,
    body: form.body,
    coverImageUrl: form.coverImageUrl || null,
    coverAlt: form.coverAlt || null,
    authorName: form.authorName || "TALEOFMUSIC",
    status,
    publishedAt:
      status === "published"
        ? (existing?.publishedAt ?? new Date())
        : (existing?.publishedAt ?? null),
  };
  let savedId = id;
  if (existing && id) {
    await db.update(newsArticles).set(values).where(eq(newsArticles.id, id));
  } else {
    const [row] = await db.insert(newsArticles).values(values).returning({ id: newsArticles.id });
    savedId = row!.id;
  }
  await recordAudit(db, actor, {
    action: existing ? "news.update" : "news.create",
    entityKind: "news",
    entityId: savedId,
    summary: `${existing ? "Updated" : "Wrote"} “${form.title}” (${status})`,
  });
  return { ok: true, id: savedId!, slug };
}

export async function deleteNews(db: DbExecutor, actor: AuditActor, id: string) {
  const article = await getNews(db, id);
  if (!article) return;
  await db.delete(newsArticles).where(eq(newsArticles.id, id));
  await recordAudit(db, actor, {
    action: "news.delete",
    entityKind: "news",
    entityId: id,
    summary: `Deleted “${article.title}”`,
  });
}

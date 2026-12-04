import { deleteNewsAction, saveNewsAction } from "@/app/admin/news/actions";
import type { NewsArticle } from "@/server/news/news";

const input =
  "mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";
const label = "block text-sm font-semibold";
const button =
  "rounded-full px-5 py-2 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

/** The article form: write, save as a draft, publish, take down, delete. */
export function NewsEditor({ article }: { article: NewsArticle | null }) {
  const published = article?.status === "published";
  return (
    <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <form action={saveNewsAction} className="space-y-5">
        {article ? <input type="hidden" name="id" value={article.id} /> : null}
        <div>
          <label htmlFor="news-title" className={label}>
            Title
          </label>
          <input
            id="news-title"
            name="title"
            required
            maxLength={200}
            defaultValue={article?.title ?? ""}
            className={input}
          />
        </div>
        <div>
          <label htmlFor="news-lead" className={label}>
            Lead
          </label>
          <p className="text-xs text-muted-foreground">
            One or two sentences: shown under the title, in lists and in Google.
          </p>
          <textarea
            id="news-lead"
            name="lead"
            required
            maxLength={400}
            rows={3}
            defaultValue={article?.lead ?? ""}
            className={input}
          />
        </div>
        <div>
          <label htmlFor="news-body" className={label}>
            Article
          </label>
          <p className="text-xs text-muted-foreground">
            A blank line starts a new paragraph. ## Heading, - list item, **bold**,
            [link text](https://… or /sets/…). A YouTube link alone on a line shows the video.
          </p>
          <textarea
            id="news-body"
            name="body"
            required
            rows={18}
            defaultValue={article?.body ?? ""}
            className={`${input} font-mono`}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="news-cover" className={label}>
              Picture link (optional)
            </label>
            <input
              id="news-cover"
              name="coverImageUrl"
              type="url"
              placeholder="https://…"
              defaultValue={article?.coverImageUrl ?? ""}
              className={input}
            />
          </div>
          <div>
            <label htmlFor="news-alt" className={label}>
              What the picture shows
            </label>
            <input
              id="news-alt"
              name="coverAlt"
              maxLength={200}
              defaultValue={article?.coverAlt ?? ""}
              className={input}
            />
          </div>
          <div>
            <label htmlFor="news-slug" className={label}>
              Address (optional)
            </label>
            <input
              id="news-slug"
              name="slug"
              placeholder="made from the title"
              pattern="[a-z0-9-]*"
              defaultValue={article?.slug ?? ""}
              className={input}
            />
          </div>
          <div>
            <label htmlFor="news-author" className={label}>
              Author
            </label>
            <input
              id="news-author"
              name="authorName"
              maxLength={80}
              placeholder="TALEOFMUSIC"
              defaultValue={article?.authorName ?? ""}
              className={input}
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-3 border-t border-border pt-5">
          <button
            type="submit"
            name="intent"
            value="publish"
            className={`${button} bg-primary text-primary-foreground hover:opacity-90`}
          >
            {published ? "Save and keep published" : "Publish"}
          </button>
          <button
            type="submit"
            name="intent"
            value={published ? "save" : "unpublish"}
            className={`${button} border border-border hover:bg-muted`}
          >
            {published ? "Save" : "Save draft"}
          </button>
          {published ? (
            <button
              type="submit"
              name="intent"
              value="unpublish"
              className={`${button} border border-border hover:bg-muted`}
            >
              Take down (back to drafts)
            </button>
          ) : null}
        </div>
      </form>
      <aside className="space-y-4 text-sm">
        <p>
          Status:{" "}
          <strong>{published ? "published" : article ? "draft" : "new article"}</strong>
        </p>
        {published && article ? (
          <a href={`/news/${article.slug}`} className="font-semibold text-primary underline">
            Open the article
          </a>
        ) : null}
        {article ? (
          <form action={deleteNewsAction} className="border-t border-border pt-4">
            <input type="hidden" name="id" value={article.id} />
            <button
              type="submit"
              className={`${button} border border-destructive text-destructive hover:bg-destructive/10`}
            >
              Delete article
            </button>
            <p className="mt-2 text-xs text-muted-foreground">Deleting can&apos;t be undone.</p>
          </form>
        ) : null}
      </aside>
    </div>
  );
}

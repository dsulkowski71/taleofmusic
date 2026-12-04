import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { NewsEditor } from "@/features/news/components/news-editor";
import { getDb } from "@/server/db/client";
import { getNews } from "@/server/news/news";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string }> };

export default async function EditNewsPage({ params, searchParams }: Props) {
  const [{ id }, { msg }] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const article = await getNews(getDb(), id);
  if (!article) notFound();
  return (
    <>
      <PageHeader title="Edit article" description={article.title} />
      {msg ? (
        <p
          role="status"
          className="mt-4 rounded-md border border-border bg-muted px-4 py-2 text-sm"
        >
          {msg}
        </p>
      ) : null}
      <NewsEditor article={article} />
    </>
  );
}

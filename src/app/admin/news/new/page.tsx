import { PageHeader } from "@/components/layout/page-header";
import { NewsEditor } from "@/features/news/components/news-editor";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ msg?: string }> };

export default async function NewNewsPage({ searchParams }: Props) {
  const { msg } = await searchParams;
  return (
    <>
      <PageHeader title="Write an article" description="It stays a draft until you publish it." />
      {msg ? (
        <p role="alert" className="mt-4 rounded-md border border-destructive px-4 py-2 text-sm">
          {msg}
        </p>
      ) : null}
      <NewsEditor article={null} />
    </>
  );
}

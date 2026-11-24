import Link from "next/link";
import { mainNav } from "@/config/navigation";
import { siteConfig } from "@/config/site";
import { Omnibox } from "@/features/search/components/omnibox";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata = buildMetadata({
  title: siteConfig.defaultTitle,
  description: siteConfig.description,
  path: "/",
});

const browseSections = mainNav.filter((item) => item.href !== "/discover");

export default function HomePage() {
  return (
    <>
      <section className="mx-auto max-w-6xl px-4 pt-16 pb-20 sm:px-6 sm:pt-24 sm:pb-28">
        <h1 className="font-display max-w-5xl text-5xl leading-[0.95] text-balance sm:text-7xl lg:text-8xl">
          Find every track in the set.
        </h1>
        <p className="mt-6 max-w-[60ch] text-lg text-muted-foreground sm:text-xl">
          Tracklists for DJ sets from clubs and festivals around the world. Search the catalogue, or
          paste a link to a set you want listed.
        </p>
        <Omnibox size="large" className="mt-10 max-w-4xl" />
      </section>

      <section aria-labelledby="browse-heading" className="mx-auto max-w-6xl px-4 sm:px-6">
        <h2 id="browse-heading" className="font-display text-2xl sm:text-3xl">
          Browse
        </h2>
        <ul className="mt-8 grid gap-x-12 sm:grid-cols-2">
          {browseSections.map((item) => (
            <li key={item.href} className="border-t border-border">
              <Link href={item.href} className="group block py-6">
                <span className="block text-2xl font-bold group-hover:text-primary">
                  {item.title}
                </span>
                <span className="mt-1 block text-muted-foreground">{item.description}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

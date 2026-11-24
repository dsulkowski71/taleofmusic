import { Disc3, ListMusic, MapPin, Music2, Users } from "lucide-react";
import { siteConfig } from "@/config/site";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata = buildMetadata({
  title: siteConfig.defaultTitle,
  description: siteConfig.description,
  path: "/",
});

const sections = [
  { icon: Disc3, title: "DJ Sets", text: "Recorded sets from clubs and festivals worldwide." },
  { icon: ListMusic, title: "Tracklists", text: "Full, timestamped tracklists for every set." },
  { icon: Music2, title: "Tracks", text: "Track details, labels and where each track was played." },
  { icon: Users, title: "Artists", text: "Artist profiles with their sets and performances." },
  { icon: MapPin, title: "Festivals & Events", text: "Line-ups and sets from electronic events." },
] as const;

export default function HomePage() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
      <p className="text-sm font-semibold tracking-widest text-primary uppercase">Coming soon</p>
      <h1 className="mt-3 max-w-3xl text-4xl font-bold tracking-tight text-balance sm:text-5xl">
        DJ sets and tracklists from around the world
      </h1>
      <p className="mt-6 max-w-2xl text-lg text-muted-foreground">{siteConfig.description}</p>

      <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {sections.map(({ icon: Icon, title, text }) => (
          <li key={title} className="rounded-lg border border-border bg-card p-5">
            <Icon className="size-6 text-primary" aria-hidden="true" />
            <h2 className="mt-3 font-semibold">{title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

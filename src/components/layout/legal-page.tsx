import { legalConfig } from "@/config/legal";

/** Shared frame for legal documents: readable line length, operator box, effective date. */
export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  const effective = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" }).format(
    new Date(`${legalConfig.effectiveDate}T00:00:00Z`),
  );
  return (
    <article className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <h1 className="font-display text-4xl sm:text-5xl">{title}</h1>
      <p className="mt-4 text-sm text-muted-foreground">Effective from {effective}</p>
      <div className="legal mt-10 max-w-[70ch] space-y-5 leading-relaxed [&_a]:text-primary [&_a]:underline [&_h2]:mt-10 [&_h2]:text-xl [&_h2]:font-bold [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-2">
        {children}
      </div>
    </article>
  );
}

/** Who runs the site; shown at the top of each document. */
export function OperatorDetails() {
  const { operatorName, operatorAddress, contactEmail } = legalConfig;
  return (
    <p>
      TALEOFMUSIC.COM is run by{" "}
      {operatorName ? <strong>{operatorName}</strong> : <strong>the site operator</strong>}
      {operatorAddress ? `, ${operatorAddress}` : ""}. Contact:{" "}
      {contactEmail ? <a href={`mailto:${contactEmail}`}>{contactEmail}</a> : null}
      {contactEmail ? " or " : ""}
      the <a href="/report">report form</a>.
    </p>
  );
}

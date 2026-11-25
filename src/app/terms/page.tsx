import { LegalPage, OperatorDetails } from "@/components/layout/legal-page";
import { buildMetadata } from "@/lib/seo/metadata";

// Rendered per request so SITE_INDEXABLE (read at runtime) applies to the robots meta tag.
export const dynamic = "force-dynamic";

export const metadata = buildMetadata({
  title: "Terms of Use",
  description: "Rules for using TALEOFMUSIC.COM, suggesting tracks and reporting content.",
  path: "/terms",
});

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Use">
      <h2>About the service</h2>
      <OperatorDetails />
      <p>
        TALEOFMUSIC.COM is a catalogue of recorded DJ sets and their tracklists. Recordings are not
        hosted here: sets play in the official players of YouTube, SoundCloud and Mixcloud and
        remain the property of their owners and uploaders.
      </p>

      <h2>How accurate tracklists are</h2>
      <ul>
        <li>
          Tracklists are compiled from public information, editors&apos; work and community
          suggestions.
        </li>
        <li>
          Rows marked <em>Verified</em> were checked by our editors. Rows marked <em>Confirmed</em>{" "}
          were confirmed by the artist or label. Everything else is a suggestion and may be wrong or
          incomplete.
        </li>
        <li>Community votes are opinions; they never confirm a track on their own.</li>
      </ul>

      <h2>Names and trademarks</h2>
      <p>
        Names of artists, festivals, events, venues, labels and platforms are used only to describe
        the recordings. They belong to their owners, and their use does not mean that they endorse
        or are affiliated with this site.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>
          Keep your password to yourself. You are responsible for what is done with your account.
        </li>
        <li>You can delete your account at any time on your account page.</li>
        <li>We may block accounts that break these rules.</li>
      </ul>

      <h2>Suggestions you send</h2>
      <ul>
        <li>Send only information you believe to be correct, and say how you know when you can.</li>
        <li>
          Do not send spam, advertising, offensive content, personal data of other people, or links
          to unauthorised copies of music.
        </li>
        <li>
          By sending a suggestion you allow us to publish the information in it (for example an
          artist and track title) as part of the catalogue, free of charge and without time limit.
          Your display name may be shown next to open suggestions.
        </li>
        <li>
          Moderators decide whether a suggestion is accepted. They may edit, reject or remove it.
        </li>
      </ul>

      <h2>Reporting content</h2>
      <p>
        If something on the site is wrong, infringes rights, contains personal data or is abusive,
        use the <a href="/report">report form</a>. A person reviews every report, and we remove or
        correct content when it is justified. We may contact you for more details if you leave an
        email address.
      </p>

      <h2>Availability and liability</h2>
      <p>
        We work to keep the site available and accurate but cannot guarantee it. As far as the law
        allows, we are not liable for decisions made on the basis of tracklists or for content of
        external services. Nothing in these terms limits rights that consumers have under mandatory
        law.
      </p>

      <h2>Changes</h2>
      <p>We will publish changes here with a new effective date.</p>
    </LegalPage>
  );
}

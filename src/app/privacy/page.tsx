import { LegalPage, OperatorDetails } from "@/components/layout/legal-page";
import { buildMetadata } from "@/lib/seo/metadata";

// Rendered per request so SITE_INDEXABLE (read at runtime) applies to the robots meta tag.
export const dynamic = "force-dynamic";

export const metadata = buildMetadata({
  title: "Privacy Policy",
  description: "What personal data TALEOFMUSIC.COM processes, why, for how long, and your rights.",
  path: "/privacy",
});

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy">
      <p>
        This policy explains what personal data we process when you use TALEOFMUSIC.COM, why we do
        it, how long we keep it and what your rights are. We collect as little as we can.
      </p>
      <h2>Who is responsible</h2>
      <OperatorDetails />
      <p>The operator is the controller of the personal data described below.</p>

      <h2>Visiting the site</h2>
      <ul>
        <li>
          Our hosting provider records technical access logs (IP address, time, requested page,
          browser type) to run the site securely. We use them only for security and troubleshooting.
        </li>
        <li>
          To protect search, sign-in and forms from abuse we count requests per network address.
          These counters are kept only in the server&apos;s memory and disappear after at most an
          hour.
        </li>
        <li>
          We count plays of set pages without cookies. When a page has been open for a few seconds,
          we combine your network address and browser name with a random value that changes every
          day and keep only a one-way code, so the same visit isn&apos;t counted twice that day. The
          address itself is never stored, and the daily value and codes are deleted after two days.
          Only the total number of plays per set and day is kept.
        </li>
        <li>
          The same way, without cookies and without storing your address, we count when you play a
          track inside a set (for “Popular this week”) and when you press “Ask too” on an unnamed
          track. Only totals per track and day are kept.
        </li>
        <li>
          Your playlists, player volume and the IDs you asked about are saved only in your own
          browser (local storage). They never reach our server, and you can remove them by clearing
          the site&apos;s data in your browser.
        </li>
        <li>
          When you save (like) a set or track, we store that with your account so it appears in your
          saved list and counts towards the charts. You can remove it at any time.
        </li>
        <li>
          We use Google Tag Manager and Google Analytics to measure visits. In the EU/EEA, the
          UK, Switzerland, the rest of Europe, Quebec and China they run only after you press
          &quot;Accept&quot; in the cookie bar; elsewhere they run unless you say no in
          &quot;Cookie settings&quot; (in the footer), and a Global Privacy Control signal from
          your browser turns advertising off. We do not sell personal data.
        </li>
      </ul>

      <h2>Cookies</h2>
      <p>
        We set a single cookie, <code>tom_session</code>, only when you sign in. It keeps you signed
        in for up to 30 days or until you sign out. It is necessary for the account to work, so it
        does not require consent.
      </p>
      <p>
        When statistics and advertising are allowed (see above), Google may set cookies such as{" "}
        <code>_ga</code>. You can change your choice at any time in &quot;Cookie settings&quot;. Your choice is kept in your browser (
        <code>tom-consent</code>). See the{" "}
        <a href="https://policies.google.com/technologies/cookies">Google cookie policy</a>.
      </p>

      <h2>Accounts</h2>
      <p>If you create an account we store:</p>
      <ul>
        <li>your email address (to sign in; never shown publicly),</li>
        <li>your display name (shown next to your suggestions),</li>
        <li>a one-way hash of your password (we never store the password itself),</li>
        <li>the date of your last sign-in,</li>
        <li>your suggestions, evidence, votes and the moderation history of your suggestions.</li>
      </ul>
      <p>
        Legal basis: providing the service you signed up for (Art. 6(1)(b) GDPR), and our legitimate
        interest in keeping the catalogue accurate and free of spam (Art. 6(1)(f) GDPR).
      </p>
      <p>
        You can delete your account at any time on your account page. Your sessions, suggestions,
        votes and evidence are deleted with it. Corrections that moderators already accepted into a
        tracklist stay on the site, but are no longer linked to you.
      </p>

      <h2>Reports</h2>
      <p>
        When you report a page, we store the report and, if you give them, your name and email so we
        can reply. We keep reports as long as needed to handle them and to document how we did so
        (Art. 6(1)(c) and (f) GDPR).
      </p>

      <h2 id="players">Embedded players</h2>
      <p>
        DJ sets play in players from YouTube, SoundCloud or Mixcloud. Nothing is loaded from these
        services until you press play. After that, the provider may set its own cookies and process
        data under its own policy:{" "}
        <a href="https://policies.google.com/privacy">Google Privacy Policy</a> (YouTube),{" "}
        <a href="https://soundcloud.com/pages/privacy">SoundCloud Privacy Policy</a>,{" "}
        <a href="https://www.mixcloud.com/privacy/">Mixcloud Privacy Policy</a>. Cover images come
        from the same services.
      </p>

      <h2>YouTube API Services</h2>
      <p>
        When an editor adds a set from YouTube, we use YouTube API Services to read public
        information about the video (title, description, public comments) to suggest the set&apos;s
        details and tracklist. We do not access or store any data about visitors&apos; YouTube
        accounts. Texts received from YouTube are kept for at most 30 days. By using the parts of
        the site that rely on YouTube you are also bound by the{" "}
        <a href="https://www.youtube.com/t/terms">YouTube Terms of Service</a>; Google&apos;s
        handling of data is described in the{" "}
        <a href="https://policies.google.com/privacy">Google Privacy Policy</a>.
      </p>

      <h2>Who else receives data</h2>
      <p>
        Our hosting provider processes data on our behalf under a data processing agreement. We
        share data with authorities only when the law requires it. We do not transfer your data
        outside the European Economic Area ourselves.
      </p>

      <h2>Your rights</h2>
      <p>
        You can ask for access to your data, its correction or deletion, restriction of processing,
        a copy in a portable format, and you can object to processing based on legitimate interests.
        Write to us using the contact above. You may also complain to a data protection authority —
        in Poland, the President of the Personal Data Protection Office (UODO).
      </p>

      <h2>Age</h2>
      <p>You must be at least 16 years old to create an account.</p>

      <h2>Changes</h2>
      <p>
        We will publish any changes here with a new effective date. If a change matters for account
        holders, we will tell them when they next sign in.
      </p>
    </LegalPage>
  );
}

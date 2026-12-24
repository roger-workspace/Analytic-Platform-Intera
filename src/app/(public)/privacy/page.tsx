import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import styles from "../public.module.css";

export const metadata = {
  title: "Privacy policy | INTERA Marketing Hub",
  description:
    "What INTERA Marketing Hub reads from Google Analytics, how we protect and retain data, and how to revoke access or request deletion.",
};

export default function Privacy() {
  return (
    <article className={styles.policy}>
      <Link href="/about">
        <ArrowLeft size={16} aria-hidden="true" /> INTERA Marketing Hub
      </Link>
      <h1 id="content" tabIndex={-1}>
        Privacy policy
      </h1>
      <p>
        Last updated <time dateTime="2026-12-24">24 December 2026</time>
      </p>
      <nav className={styles.contents} aria-label="Privacy topics">
        <a href="#google">Google data</a>
        <a href="#retention">Disconnect a property</a>
        <a href="#deletion">Request deletion</a>
      </nav>
      <section>
        <h2>Who is responsible</h2>
        <p>
          N Vision Systems and Technologies SL (INTERA Group), C/ Creueta 28,
          08700 Igualada, Barcelona, Spain, is the data controller for INTERA
          Marketing Hub. Contact us at{" "}
          <a href="mailto:info@intera-group.com">info@intera-group.com</a>.
        </p>
        <p>
          This policy covers the Hub and its integrations. The{" "}
          <a href="https://www.intera-group.com/legal/privacy-policy">
            corporate website
          </a>{" "}
          has a separate privacy policy.
        </p>
      </section>
      <section>
        <h2>Your workspace</h2>
        <p>
          We use your email, account ID, role and session information to sign
          you in and restrict access. We store your settings, goals, alerts and
          report preferences to provide the features you choose. We rely on our
          legitimate interests in securing the workspace and measuring marketing
          performance. Connecting an external account is optional.
        </p>
        <p>
          We use an essential session cookie and store your display preferences
          in your browser. The public pages do not load Google Analytics
          tracking scripts.
        </p>
      </section>
      <section id="google">
        <h2>How we use Google data</h2>
        <p>
          When you connect Google Analytics 4, Google asks you to allow
          read-only access to Analytics reports. That permission can cover
          multiple properties. The Hub requests daily session totals by date for
          the properties you select. It stores those totals, the property ID,
          domain and update status. It does not request individual visitor
          profiles or change your Analytics settings.
        </p>
        <p>
          We use these figures to show trends, compare periods, evaluate goals
          and alerts, and generate reports you can download. We store an
          encrypted refresh token for each connection so our server can update
          the reports daily while you are signed out. Google handles your Google
          password.
        </p>
        <p>
          If you separately supply an access token, the Hub can check accessible
          Analytics accounts, Search Console sites or YouTube channels. Linking
          Search Console imports daily clicks and impressions for your selected
          site. The Analytics connection does not authorize these other
          services.
        </p>
        <p>
          Our use and transfer of information received from Google APIs follow
          the{" "}
          <a href="https://developers.google.com/terms/api-services-user-data-policy">
            Google API Services User Data Policy
          </a>
          , including its Limited Use requirements. We do not sell Google data
          or use it for advertising, credit decisions or training
          general-purpose AI models.
        </p>
      </section>
      <section>
        <h2>Other integrations</h2>
        <p>
          When you add an API key, our server checks it with the service you
          select and encrypts the saved credential. We store the connection
          status and the metrics you choose to import, such as Brevo email
          totals or daily figures from CSV files. You can remove saved keys in
          Integrations.
        </p>
      </section>
      <section>
        <h2>Access and storage</h2>
        <p>
          Personal connections and readings are tied to your Hub account. Vercel
          runs the server requests that retrieve Google data and deliver your
          reports. Supabase handles sign-in, stores the imported figures and
          encrypted credentials, and schedules updates. The Hub contacts each
          connected provider to verify permissions and retrieve reports. It does
          not send your Google reports to other marketing platforms. Downloads
          are saved to your device and remain under your control.
        </p>
        <p>
          We use encrypted connections to the database. Hosting providers may
          process IP addresses and request logs for security and
          troubleshooting. Our application server and database are configured in
          Frankfurt, Germany. Providers may process operational data outside the
          European Economic Area. Contact us for details about applicable
          transfer safeguards.
        </p>
      </section>
      <section id="retention">
        <h2>Retention and disconnection</h2>
        <p>
          The first Analytics import requests up to 90 days. Each successful
          update keeps a rolling window of up to 365 days. If updates stop, the
          last saved history remains until it is replaced or deleted. We keep
          account settings and other saved imports while the account is in use,
          unless removed earlier.
        </p>
        <p>
          In <strong>Integrations → Google Analytics 4</strong>, choose{" "}
          <strong>Disconnect</strong> and confirm for each property. This
          removes its saved token, stops updates and hides its history. It does
          not erase the imported figures. Reconnecting can restore them.
        </p>
        <p>
          To revoke the Hub’s Google access across properties, remove INTERA
          Marketing Hub from{" "}
          <a href="https://myaccount.google.com/connections">
            your Google Account connections
          </a>
          . Revocation does not delete existing copies in the Hub or your
          downloads.
        </p>
      </section>
      <section id="deletion">
        <h2>Deletion and your rights</h2>
        <p>
          To request deletion of imported Google data, credentials or your
          entire Hub account, email{" "}
          <a href="mailto:info@intera-group.com?subject=Marketing%20Hub%20data%20request">
            info@intera-group.com
          </a>{" "}
          from your account address. Identify the property or account concerned.
          Never send passwords, keys or tokens. We may need to verify your
          identity. Deleting Hub data does not delete the original reports in
          Google Analytics.
        </p>
        <p>
          You may also request access, correction, restriction or portability
          where applicable, object to processing based on legitimate interests,
          and withdraw consent where processing relies on it. You can complain
          to your local data protection authority or the{" "}
          <a href="https://www.aepd.es/">Spanish Data Protection Agency</a>.
        </p>
      </section>
    </article>
  );
}

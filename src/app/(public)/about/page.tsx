import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ProviderMark } from "@/components/ProviderMark";
import styles from "../public.module.css";

export const metadata = {
  title: "INTERA Marketing Hub",
  description:
    "How the INTERA team uses read-only Google Analytics data to compare website traffic, monitor goals and prepare reports.",
};

// Decorative curves only. This page never loads a workspace or its metrics.
function Waves() {
  return (
    <svg
      aria-hidden="true"
      className={styles.waves}
      viewBox="0 0 640 420"
      preserveAspectRatio="none"
      fill="none"
    >
      <defs>
        <linearGradient id="wave" x1="0%" x2="100%">
          <stop stopColor="currentColor" stopOpacity="0" />
          <stop offset=".34" stopColor="currentColor" />
          <stop offset=".70" stopColor="#5182ff" />
          <stop offset="1" stopColor="#18c6f7" />
        </linearGradient>
      </defs>
      <g stroke="url(#wave)" strokeWidth="1.6">
        {Array.from({ length: 44 }, (_, i) => (
          <path
            key={i}
            d={`M-8 ${289 + i * 2} C160 ${290 - i * 8} 214 ${86 + i * 10} 368 ${219 + i * 2} S544 ${-120 + i * 12} 672 ${64 + i * 3}`}
          />
        ))}
      </g>
    </svg>
  );
}

export default function About() {
  return (
    <>
      <section className={styles.hero}>
        <div>
          <h1 id="content" tabIndex={-1}>
            INTERA
            <br />
            Marketing Hub
          </h1>
          <p>
            Our marketing team compares traffic across websites, tracks progress
            toward goals and exports reports from one private workspace.
          </p>
          <Link href="/privacy">
            Privacy policy <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
        <Waves />
      </section>
      <section className={styles.analytics}>
        <div>
          <ProviderMark name="GA4" />
          <h2>Google Analytics 4</h2>
        </div>
        <div>
          <h3>What we read</h3>
          <p>
            After you sign in and approve read-only access with Google, the Hub
            imports daily session counts for the properties you select. Each
            website has its own report.
          </p>
        </div>
        <div>
          <h3>What you control</h3>
          <p>
            Reports refresh daily, even when the Hub is closed. You can stop
            updates for any property in Integrations. The Hub cannot change your
            Analytics settings.
          </p>
          <Link href="/privacy#google">
            How we use Google data <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </section>
      <p className={styles.contact}>
        Access is by invitation. For help, contact{" "}
        <a href="mailto:info@intera-group.com">info@intera-group.com</a>.
      </p>
    </>
  );
}

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Brand } from "@/components/Brand";
import { LegalFooter } from "@/components/LegalFooter";
import { Theme } from "@/components/Theme";
import styles from "./public.module.css";

export default function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className={styles.page}>
      <a className="skip" href="#content">
        Skip to content
      </a>
      <header className={styles.header}>
        <Link href="/about" aria-label="INTERA Marketing Hub home">
          <Brand />
        </Link>
        <nav aria-label="Main">
          <Theme />
          <Link className="primary" href="/acceso">
            Sign in <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
        </nav>
      </header>
      <main>{children}</main>
      <LegalFooter />
    </div>
  );
}

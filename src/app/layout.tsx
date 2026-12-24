import "@fontsource-variable/inter/index.css";
import "./globals.css";
import "./dashboard.css";
import "./overview.css";
import "@daypicker/react/style.css";
import "./explore.css";
export const metadata = {
  title: "INTERA | Marketing Intelligence Hub",
  robots: { index: false, follow: false },
  verification: { google: process.env.GOOGLE_SITE_VERIFICATION },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta
          name="color-scheme"
          content="light dark"
          suppressHydrationWarning
        />
        <script
          dangerouslySetInnerHTML={{
            __html:
              'try{const theme=localStorage.getItem("intera-theme");if(theme==="dark"||theme==="light")document.querySelector(\'meta[name="color-scheme"]\').content=theme}catch{}',
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}

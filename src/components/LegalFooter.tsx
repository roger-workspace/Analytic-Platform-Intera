const policies = [
  ["legal-notice", "Legal notice"],
  ["privacy-policy", "Privacy policy"],
  ["cookies-policy", "Cookie policy"],
] as const;

export function LegalFooter() {
  return (
    <footer className="legalFooter">
      <span>© {new Date().getFullYear()} INTERA Group</span>
      <ul>
        {policies.map(([slug, title]) => (
          <li key={slug}>
            <a
              href={"https://www.intera-group.com/legal/" + slug}
              hrefLang="en"
              lang="en"
              target="_blank"
              rel="noopener noreferrer"
            >
              {title}
              <span className="sr-only">
                {" "}
                (opens in a new tab)
              </span>
            </a>
          </li>
        ))}
      </ul>
    </footer>
  );
}

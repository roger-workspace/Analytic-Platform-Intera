const policies = [
  ["https://www.intera-group.com/legal/legal-notice", "Legal notice"],
  ["/privacy", "Privacy policy"],
  ["https://www.intera-group.com/legal/cookies-policy", "Cookie policy"],
] as const;

export function LegalFooter() {
  return (
    <footer className="legalFooter">
      <span>© {new Date().getFullYear()} INTERA Group</span>
      <ul>
        {policies.map(([href, title]) => (
          <li key={href}>
            <a
              href={href}
              hrefLang="en"
              lang="en"
              target="_blank"
              rel="noopener noreferrer"
            >
              {title}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </li>
        ))}
      </ul>
    </footer>
  );
}

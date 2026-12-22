const policies = [
  ["legal-notice", "Aviso legal"],
  ["privacy-policy", "Política de privacidad"],
  ["cookies-policy", "Política de cookies"],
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
              lang="es"
              target="_blank"
              rel="noopener noreferrer"
            >
              {title}
              <span className="sr-only">
                {" "}
                (en inglés, se abre en otra pestaña)
              </span>
            </a>
          </li>
        ))}
      </ul>
    </footer>
  );
}

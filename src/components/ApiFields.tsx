import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import {
  apiProviders,
  authNames,
  type ApiProvider,
  type ApiIntegration,
} from "@/api-integrations";

const identifiers = {
  autoCorrect: "off",
  autoCapitalize: "none",
  spellCheck: false,
};
const targets = {
  custom: [
    "URL de la API",
    "https://api.ejemplo.com/v1",
    "Usa la dirección HTTPS sin claves ni parámetros.",
  ],
  brevo: [
    "ID de cuenta de Brevo",
    "123456",
    "Usa el ID numérico de usuario de la cuenta.",
  ],
  ga4: [
    "ID de propiedad de GA4",
    "123456789",
    "Usa el ID numérico de propiedad, sin el prefijo G-.",
  ],
  search: [
    "Propiedad de Search Console",
    "sc-domain:ejemplo.com",
    "Introduce el dominio con sc-domain: o la URL HTTPS de la propiedad.",
  ],
};

export function Credential({ id, bearer }: { id: string; bearer: boolean }) {
  const [visible, setVisible] = useState(false);
  return (
    <>
      <label htmlFor={id}>{bearer ? "Token Bearer" : "Clave API"}</label>
      <span id={id + "-hint"}>
        Usa solo una credencial ficticia{bearer && " sin el prefijo Bearer"}. Se
        guardará cifrada.
      </span>
      <div className="apiCredential">
        <input
          {...identifiers}
          id={id}
          type={visible ? "text" : "password"}
          name="credential"
          required
          maxLength={4096}
          autoComplete="off"
          aria-describedby={id + "-hint"}
        />
        <button
          type="button"
          aria-label="Mostrar credencial"
          aria-pressed={visible}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>
    </>
  );
}

export function ApiFields({ keysEnabled }: { keysEnabled: boolean }) {
  const [provider, setProvider] = useState<ApiProvider>("custom");
  const [auth, setAuth] = useState<ApiIntegration["auth"]>(
    keysEnabled ? "key" : "oauth",
  );
  const [label, example, hint] = targets[provider];
  const method =
    provider === "custom" ? auth : provider === "brevo" ? "key" : "oauth";
  const numeric = provider === "brevo" || provider === "ga4";
  return (
    <>
      <label htmlFor="api-provider">Plataforma</label>
      <select
        name="provider"
        id="api-provider"
        value={provider}
        onChange={(e) => setProvider(e.target.value as ApiProvider)}
      >
        {Object.entries(apiProviders).map(([id, title]) => (
          <option key={id} value={id} disabled={!keysEnabled && id === "brevo"}>
            {title}
          </option>
        ))}
      </select>
      {!keysEnabled && (
        <p className="hint">
          Solo puedes preparar OAuth. Para guardar claves o tokens falta
          configurar el cifrado en el servidor.
        </p>
      )}
      <label htmlFor="api-name">Nombre de la integración</label>
      <input
        id="api-name"
        name="name"
        required
        minLength={2}
        maxLength={70}
        placeholder="Por ejemplo, CRM España"
        autoComplete="off"
      />
      <label htmlFor="api-target">{label}</label>
      <span id="api-target-hint">{hint}</span>
      <input
        {...identifiers}
        key={provider}
        type={provider === "custom" ? "url" : "text"}
        inputMode={numeric ? "numeric" : undefined}
        pattern={numeric ? "[0-9]{1,24}" : undefined}
        id="api-target"
        name="target"
        aria-describedby="api-target-hint"
        placeholder={example}
        maxLength={numeric ? 24 : 512}
        required
      />
      {provider === "custom" && (
        <>
          <label htmlFor="api-auth">Autenticación</label>
          <select
            id="api-auth"
            name="auth"
            value={auth}
            onChange={(e) => setAuth(e.target.value as ApiIntegration["auth"])}
          >
            {Object.entries(authNames).map(([id, title]) => (
              <option
                key={id}
                value={id}
                disabled={!keysEnabled && id !== "oauth"}
              >
                {title}
              </option>
            ))}
          </select>
          {method === "key" && (
            <>
              <label htmlFor="api-header">Cabecera de la clave</label>
              <input
                {...identifiers}
                id="api-header"
                name="header"
                defaultValue="X-API-Key"
                required
                maxLength={63}
              />
            </>
          )}
        </>
      )}
      {method === "oauth" ? (
        <p className="hint">
          OAuth 2.0 requiere autorización en{" "}
          {provider === "custom" ? "la plataforma" : "Google"}. Este paso solo
          guarda la configuración. La autorización queda pendiente.
        </p>
      ) : (
        <Credential
          key={provider + method}
          id="api-credential"
          bearer={method === "bearer"}
        />
      )}
    </>
  );
}

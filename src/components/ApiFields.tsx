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
    "API URL",
    "https://api.example.com/v1",
    "Use an HTTPS URL without keys or query parameters.",
  ],
  brevo: [
    "Brevo account ID",
    "123456",
    "Enter the numeric user ID for this account.",
  ],
  ga4: [
    "GA4 property ID",
    "123456789",
    "Use the numeric property ID, without the G- prefix.",
  ],
  search: [
    "Search Console property",
    "sc-domain:example.com",
    "Enter a domain with the sc-domain: prefix or the HTTPS property URL.",
  ],
};

export function Credential({ id, bearer }: { id: string; bearer: boolean }) {
  const [visible, setVisible] = useState(false);
  return (
    <>
      <label htmlFor={id}>{bearer ? "Bearer token" : "API key"}</label>
      <span id={id + "-hint"}>
        Use test credentials only{bearer && " without the Bearer prefix"}. The
        credential will be encrypted.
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
          aria-label="Show credential"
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
      <label htmlFor="api-provider">Platform</label>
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
          Only OAuth setup is available. The server needs an encryption key to
          store credentials.
        </p>
      )}
      <label htmlFor="api-name">Integration name</label>
      <input
        id="api-name"
        name="name"
        required
        minLength={2}
        maxLength={70}
        placeholder="For example, UK CRM"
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
          <label htmlFor="api-auth">Authentication</label>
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
              <label htmlFor="api-header">API key header</label>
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
          OAuth 2.0 requires authorization from{" "}
          {provider === "custom" ? "the platform" : "Google"}. This step saves
          the configuration only. Authorization remains pending.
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

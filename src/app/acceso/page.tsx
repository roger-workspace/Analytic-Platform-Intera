import { LegalFooter } from "@/components/LegalFooter";
import { LoginGlow } from "@/components/LoginGlow";
import "./login.css";
import { Theme } from "@/components/Theme";
import { es } from "../../messages";
import { signIn, recover, reset } from "../actions";
import { hosted } from "@/server/config";
import { Brand, Demo } from "@/components/Brand";
import { Password } from "@/components/Password";
export const metadata = { title: "Acceso | INTERA" };
const modes = {
  login: {
    title: es.login,
    subtitle: es.welcome,
    action: signIn,
    button: es.login,
  },
  recover: {
    title: es.recover,
    subtitle: es.resetHint,
    action: recover,
    button: es.submitCode,
  },
  reset: {
    title: es.newPassword,
    subtitle: es.codeHint,
    action: reset,
    button: es.savePassword,
  },
};
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const { mode, error, changed } = await searchParams;
  // The online demo has no recovery mailbox.
  const recovery = !hosted();
  const step =
    recovery && (mode === "reset" || mode === "recover") ? mode : "login";
  const { title, subtitle, action, button } = modes[step];
  return (
    <div className="login">
      <section className="splash" aria-label="Marketing Intelligence Hub">
        <Brand />
        <p>
          Marketing
          <br />
          Intelligence Hub
        </p>
        <LoginGlow />
      </section>
      <header className="entryTop">
        <Demo />
        <Theme />
      </header>
      <main className="entry">
        <div className="loginBox">
          <h1>{title}</h1>
          <p>{subtitle}</p>
          {error && (
            <p role="alert">
              {step === "login"
                ? "El correo o la contraseña no son válidos."
                : step === "recover"
                  ? "No se pudo solicitar el código. Inténtalo más tarde."
                  : "Revisa el código o solicita otro nuevo."}
            </p>
          )}
          {changed && <p role="status">{es.updated}</p>}
          <form action={action}>
            <label htmlFor="email">{es.email}</label>
            <div className="field">
              <input
                id="email"
                autoComplete="email"
                name="email"
                required
                type="email"
                placeholder="tu.nombre@intera-group.com"
              />
            </div>
            {step === "reset" && (
              <>
                <label htmlFor="code">{es.resetCode}</label>
                <div className="field">
                  <input
                    id="code"
                    name="code"
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    required
                  />
                </div>
              </>
            )}
            {step !== "recover" && <Password reset={step === "reset"} />}

            <button type="submit" className="primary">
              {button}
            </button>
          </form>
          <div className="loginHelp">
            {step === "login" && recovery && (
              <a href="/acceso?mode=recover">{es.forgot}</a>
            )}
            {step !== "login" && <a href="/acceso">{es.back}</a>}
            {step === "login" && <p>{es.inviteOnly}</p>}
          </div>
        </div>
      </main>
      <LegalFooter />
    </div>
  );
}

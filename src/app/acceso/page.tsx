import Link from "next/link";
import { LegalFooter } from "@/components/LegalFooter";
import { LoginGlow } from "@/components/LoginGlow";
import "./login.css";
import { Theme } from "@/components/Theme";
import { t } from "../../messages";
import { signIn, recover, reset } from "../actions";
import { hosted, fixtures } from "@/server/config";
import { Brand, Demo } from "@/components/Brand";
import { Password } from "@/components/Password";
export const metadata = { title: "Sign in | INTERA" };
const modes = {
  login: {
    title: t("login"),
    subtitle: t("welcome"),
    action: signIn,
    button: t("login"),
  },
  recover: {
    title: t("recover"),
    subtitle: t("resetHint"),
    action: recover,
    button: t("submitCode"),
  },
  reset: {
    title: t("newPassword"),
    subtitle: t("codeHint"),
    action: reset,
    button: t("savePassword"),
  },
};
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const { mode, error, changed } = await searchParams;
  // The hosted installation has no recovery mailbox.
  const recovery = !hosted();
  const step =
    recovery && (mode === "reset" || mode === "recover") ? mode : "login";
  const { title, subtitle, action, button } = modes[step];
  return (
    <div className="login">
      <section className="splash" aria-label="Marketing Intelligence Hub">
        <Link href="/about" aria-label="About INTERA Marketing Hub">
          <Brand />
        </Link>
        <p>
          Marketing
          <br />
          Intelligence Hub
        </p>
        <LoginGlow />
      </section>
      <header className="entryTop">
        {fixtures() && <Demo />}
        <Theme />
      </header>
      <main className="entry">
        <div className="loginBox">
          <h1>{title}</h1>
          <p>{subtitle}</p>
          {error && (
            <p role="alert">
              {step === "login"
                ? "Incorrect email or password."
                : step === "recover"
                  ? "Could not request the code. Try again later."
                  : "Check your code or request a new one."}
            </p>
          )}
          {changed && <p role="status">{t("updated")}</p>}
          <form action={action}>
            <label htmlFor="email">{t("email")}</label>
            <div className="field">
              <input
                id="email"
                autoComplete="email"
                name="email"
                required
                type="email"
                placeholder="your.name@intera-group.com"
              />
            </div>
            {step === "reset" && (
              <>
                <label htmlFor="code">{t("resetCode")}</label>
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
              <a href="/acceso?mode=recover">{t("forgot")}</a>
            )}
            {step !== "login" && <a href="/acceso">{t("back")}</a>}
            {step === "login" && <p>{t("inviteOnly")}</p>}
          </div>
        </div>
      </main>
      <LegalFooter />
    </div>
  );
}

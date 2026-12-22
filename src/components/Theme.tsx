"use client";
import { useEffect, useRef, useState } from "react";
import { Sun, Moon, Monitor, Check, X, SunMoon } from "lucide-react";
import { es } from "@/messages";

const key = "intera-theme";
const themes = [
  ["light", es.light, Sun],
  ["dark", es.dark, Moon],
  ["system", es.system, Monitor],
] as const;
type Scheme = (typeof themes)[number][0];

function apply(value: string | null): Scheme {
  const theme = value === "light" || value === "dark" ? value : "system";
  const meta = document.querySelector<HTMLMetaElement>(
    'meta[name="color-scheme"]',
  );
  if (meta) meta.content = theme === "system" ? "light dark" : theme;
  return theme;
}
export function Theme() {
  const modal = useRef<HTMLDialogElement>(null);
  const [selected, set] = useState<Scheme>("system");
  useEffect(() => {
    function sync() {
      try {
        set(apply(localStorage.getItem(key)));
      } catch {
        /* Keep the current tab usable without storage. */
      }
    }
    sync();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  function choose(theme: Scheme) {
    set(apply(theme));
    try {
      if (theme === "system") localStorage.removeItem(key);
      else localStorage.setItem(key, theme);
    } catch {
      /* The setting still applies until the next navigation. */
    }
    modal.current?.close();
  }
  return (
    <>
      <button
        className="themeButton"
        type="button"
        onClick={() => modal.current?.showModal()}
        aria-label={es.appearance}
        title={es.appearance}
        aria-haspopup="dialog"
      >
        <SunMoon size={20} />
      </button>
      <dialog className="themeDialog" ref={modal} aria-labelledby="themeTitle">
        <div className="flex items-center justify-between mb-4">
          <h2 id="themeTitle">{es.appearance}</h2>
          <button
            aria-label={es.close}
            type="button"
            onClick={() => modal.current?.close()}
          >
            <X size={19} />
          </button>
        </div>
        {themes.map(([theme, title, Icon]) => (
          <button
            type="button"
            className="themeOption"
            key={theme}
            aria-pressed={selected === theme}
            onClick={() => choose(theme)}
          >
            <Icon size={18} />
            {title}
            {selected === theme && <Check size={18} className="ml-auto" />}
          </button>
        ))}
      </dialog>
    </>
  );
}

"use client";
import { es } from "../messages";
import { useState } from "react";
import { LockKeyhole, Eye, EyeOff } from "lucide-react";
export function Password({ reset }: { reset: boolean }) {
  const [show, set] = useState(false);
  return (
    <>
      <label htmlFor="password">{reset ? es.newPassword : es.password}</label>
      <div className="field">
        <LockKeyhole size={19} />
        <input
          id="password"
          name="password"
          autoComplete={reset ? "new-password" : "current-password"}
          type={show ? "text" : "password"}
          required
          minLength={reset ? 12 : 1}
          placeholder={
            reset ? "Mínimo 12 caracteres" : "Introduce tu contraseña"
          }
        />
        <button
          type="button"
          aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"}
          onClick={() => set(!show)}
        >
          {show ? <EyeOff size={19} /> : <Eye size={19} />}
        </button>
      </div>
    </>
  );
}

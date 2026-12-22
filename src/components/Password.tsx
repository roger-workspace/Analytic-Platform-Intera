"use client";
import { es } from "../messages";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
export function Password({ reset }: { reset: boolean }) {
  const [show, set] = useState(false);
  return (
    <>
      <label htmlFor="password">{reset ? es.newPassword : es.password}</label>
      <div className="field">
        <input
          id="password"
          name="password"
          autoComplete={reset ? "new-password" : "current-password"}
          type={show ? "text" : "password"}
          required
          minLength={reset ? 12 : 1}
          placeholder={
            reset ? "At least 12 characters" : "Enter your password"
          }
        />
        <button
          type="button"
          aria-label={show ? "Hide password" : "Show password"}
          onClick={() => set(!show)}
        >
          {show ? <EyeOff size={19} /> : <Eye size={19} />}
        </button>
      </div>
    </>
  );
}

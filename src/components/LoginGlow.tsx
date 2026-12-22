"use client";

import { Pause, Play } from "lucide-react";
import { useState } from "react";

export function LoginGlow() {
  const [paused, setPaused] = useState(false);
  const label = paused ? "Reanudar animación" : "Pausar animación";

  return (
    <>
      <div className="loginGlow" aria-hidden="true" data-paused={paused} />
      <button
        type="button"
        className="motionToggle"
        aria-label={label}
        title={label}
        onClick={() => setPaused(!paused)}
      >
        {paused ? <Play size={16} /> : <Pause size={16} />}
      </button>
    </>
  );
}

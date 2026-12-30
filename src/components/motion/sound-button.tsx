"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { Speaker } from "@/lib/sack/speaker";

export function SoundButton({
  of,
  className,
}: {
  of: Speaker;
  className?: string;
}) {
  const state = useSyncExternalStore(of.listen, of.state, () => "waiting");
  useEffect(() => of.begin(), [of]);
  return (
    <button
      type="button"
      data-sound={state}
      className={className}
      onClick={() => of.toggle()}
    >
      {state === "on" ? (
        "Turn the sound off"
      ) : state === "loading" ? (
        "Loading sound"
      ) : state === "waiting" ? (
        <>
          <span className="mouse">Click</span>
          <span className="finger">Tap</span> for sound
        </>
      ) : (
        "Turn the sound on"
      )}
    </button>
  );
}

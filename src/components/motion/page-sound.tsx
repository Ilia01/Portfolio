"use client";

import { score } from "@/lib/sack/score";
import { SoundButton } from "./sound-button";

/** The button for pages that are put together on the server. */
export const PageSound = ({ className }: { className?: string }) => (
  <SoundButton of={score} className={className} />
);

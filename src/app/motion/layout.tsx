import type { ReactNode } from "react";
import { PageBlind } from "@/components/motion/blind";

/** Everything under /motion. The blind is here so it's still up when the next page comes in. */
export default function MotionLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <PageBlind />
    </>
  );
}

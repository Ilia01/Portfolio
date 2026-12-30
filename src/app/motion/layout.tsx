import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PageBlind } from "@/components/motion/blind";
import { card } from "./card";

/** Every page has a title of its own, so this is the one for addresses that lead nowhere. */
export const metadata: Metadata = {
  title: {
    default: "No such page",
    template: "%s | Ilia Goginashvili",
  },
  description: "Nothing at this address.",
  ...card(
    "Motion sheet",
    "Paste a link to see how a page is animated, frame by frame.",
  ),
};

/** Everything under /motion. The blind is here so it's still up when the next page comes in. */
export default function MotionLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <PageBlind />
    </>
  );
}

import type { Metadata } from "next";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { MotionTool } from "@/components/motion/motion-tool";
import type { Sheet } from "@/lib/motion/types";
import { card } from "./card";
import { archivo } from "./type";
import "./motion.css";

export const metadata: Metadata = {
  title: "Motion sheet",
  description:
    "Paste a link to see how a page is animated, frame by frame. You can change the timing and copy the GSAP code.",
  alternates: { canonical: "https://motion.iliagoginashvili.com" },
  ...card(
    "Motion sheet",
    "Paste a link to see how a page is animated, frame by frame.",
  ),
};

const sample = async (slug: string): Promise<Sheet> =>
  JSON.parse(
    await readFile(
      path.join(process.cwd(), "public/motion", slug, "sheet.json"),
      "utf8",
    ),
  );

export default async function MotionPage() {
  const first = await sample("shoti");
  return (
    <div className={`ms ${archivo.variable}`}>
      <MotionTool first={first} />
    </div>
  );
}

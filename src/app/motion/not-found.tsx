import type { Metadata } from "next";
import { Gone } from "@/components/motion/gone";
import { archivo } from "./type";
import "./motion.css";

export const metadata: Metadata = { title: "No such page · Motion sheet" };

export default function NotFound() {
  return (
    <div className={`ms ${archivo.variable}`}>
      <Gone kind="missing" />
    </div>
  );
}

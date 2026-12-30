import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import { Gone } from "@/components/motion/gone";
import "./motion.css";

const archivo = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-archivo",
  display: "swap",
});

export const metadata: Metadata = { title: "No such page · Motion sheet" };

export default function NotFound() {
  return (
    <div className={`ms ${archivo.variable}`}>
      <Gone kind="missing" />
    </div>
  );
}

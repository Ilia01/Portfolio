import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import { Shoti } from "@/components/shoti/shoti";
import "./shoti.css";

const archivo = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-archivo",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Shoti",
  description: "How Georgian shoti bread gets made, in four short scenes.",
  alternates: { canonical: "https://motion.iliagoginashvili.com/shoti" },
};

export default function ShotiPage() {
  return (
    <div className={`sh ${archivo.variable}`}>
      <Shoti />
    </div>
  );
}

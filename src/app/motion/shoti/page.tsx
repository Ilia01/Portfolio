import type { Metadata } from "next";
import { Shoti } from "@/components/shoti/shoti";
import { card } from "../card";
import { archivo } from "../type";
import "./shoti.css";

export const metadata: Metadata = {
  title: "Shoti",
  description: "How Georgian shoti bread gets made, in four short scenes.",
  alternates: { canonical: "https://motion.iliagoginashvili.com/shoti" },
  ...card("Shoti", "How Georgian shoti bread gets made, in four short scenes."),
};

export default function ShotiPage() {
  return (
    <div className={`sh ${archivo.variable}`}>
      <Shoti />
    </div>
  );
}

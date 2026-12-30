import type { Metadata } from "next";
import { Gone } from "@/components/motion/gone";
import { PageSound } from "@/components/motion/page-sound";
import { Shared } from "@/components/motion/shared";
import { Top } from "@/components/motion/top";
import { has } from "@/lib/motion/shelf";
import { card } from "../../card";
import { archivo } from "../../type";
import "../../motion.css";

type Props = { params: Promise<{ id: string }> };
const siteOf = (id: string) => id.slice(0, -17);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const site = siteOf((await params).id);
  if (!site) return { title: "No such recording", robots: { index: false } };
  const title = `How ${site} moves`,
    description = `The animations on ${site}, frame by frame.`;
  return {
    title,
    description,
    robots: { index: false },
    ...card(title, description),
  };
}

export default async function Recording({ params }: Props) {
  const { id } = await params;
  // when the storage doesn't answer the sheet itself says so
  if (!(await has(id).catch(() => true)))
    return (
      <div className={`ms ${archivo.variable}`}>
        <Gone kind="expired" />
      </div>
    );
  return (
    <div className={`ms ${archivo.variable}`}>
      <Top className="ms-top">
        <PageSound />
      </Top>
      <Shared id={id} host={siteOf(id)} />
    </div>
  );
}

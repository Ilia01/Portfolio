import { Gone } from "@/components/motion/gone";
import { archivo } from "./type";
import "./motion.css";

export default function NotFound() {
  return (
    <div className={`ms ${archivo.variable}`}>
      <Gone kind="missing" />
    </div>
  );
}

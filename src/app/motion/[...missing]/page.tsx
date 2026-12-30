import { notFound } from "next/navigation";

/** Any address under /motion that isn't a page gets the one in not-found.tsx. */
export default function Missing() {
  notFound();
}

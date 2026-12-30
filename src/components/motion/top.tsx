import Link from "next/link";
import type { ReactNode } from "react";

/** The line at the top of every page here. `here` is the page it's on, that one isn't a link. */
export function Top({
  className,
  here,
  children,
}: {
  className: "op-top" | "ms-top" | "ez-top";
  here?: "sheet" | "easings";
  children?: ReactNode;
}) {
  return (
    <header className={className}>
      <nav aria-label="Motion sheet">
        {here === "sheet" ? (
          <strong aria-current="page">Motion sheet</strong>
        ) : (
          <Link href="/motion">
            <strong>Motion sheet</strong>
          </Link>
        )}
        {here === "easings" ? (
          <span aria-current="page">Easings</span>
        ) : (
          <Link href="/motion/easings">Easings</Link>
        )}
      </nav>
      {children}
      <a href="https://www.iliagoginashvili.com">Ilia Goginashvili</a>
    </header>
  );
}

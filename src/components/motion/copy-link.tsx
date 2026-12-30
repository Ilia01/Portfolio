"use client";

import { useState } from "react";

const HOST = "motion.iliagoginashvili.com";

/** On the motion address the pages sit at the top, everywhere else they're under /motion. */
export const at = (path: string) =>
  `${location.origin}${location.host === HOST ? "" : "/motion"}${path}`;

export function CopyLink({ id, hash }: { id: string; hash: () => string }) {
  const [done, setDone] = useState<"" | "yes" | "no">("");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(at(`/r/${id}${hash()}`));
      setDone("yes");
    } catch {
      setDone("no");
    }
    setTimeout(() => setDone(""), 2400);
  };
  return (
    <div className="ms-cell ms-link">
      <span>Works for 30 days, with your changes</span>
      <button type="button" onClick={copy}>
        {done === "yes"
          ? "Link copied"
          : done === "no"
            ? "Couldn’t copy"
            : "Copy a link to this sheet"}
      </button>
      <p className="ms-sr" role="status">
        {done === "yes" ? "Link copied" : ""}
      </p>
    </div>
  );
}

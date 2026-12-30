"use client";

import { useEffect, useState } from "react";
import { hang, unpack } from "@/lib/motion/pack";
import type { Sheet } from "@/lib/motion/types";
import { MotionTool } from "./motion-tool";

/** A recording opened from its link. */
export function Shared({ id, host }: { id: string; host: string }) {
  const [sheet, setSheet] = useState<Sheet>();
  const [lost, setLost] = useState(false);
  useEffect(() => {
    const stop = new AbortController();
    let drop = () => {};
    (async () => {
      const r = await fetch(`/api/motion/${id}`, { signal: stop.signal });
      if (!r.ok) throw new Error(String(r.status));
      const { sheet, files } = unpack(await r.arrayBuffer());
      if (stop.signal.aborted) return;
      const hung = hang(sheet, files);
      drop = hung.drop;
      setSheet(hung.sheet);
    })().catch(() => !stop.signal.aborted && setLost(true));
    return () => {
      stop.abort();
      drop();
    };
  }, [id]);
  if (sheet) return <MotionTool first={sheet} kept={id} />;
  return (
    <section className="ms-slate ms-coming">
      <h2 style={{ "--n": host.length } as React.CSSProperties}>{host}</h2>
      <p role="status">
        {lost
          ? "The recording didn’t come through. Reload the page to try again."
          : "Getting the recording."}
      </p>
    </section>
  );
}

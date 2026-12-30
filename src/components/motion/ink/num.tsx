"use client";

import { useRef, useState } from "react";
import { score } from "@/lib/sack/score";

/** A number to type in, or to pull up and down by the two arrows. */
export function Num({
  label,
  unit,
  value,
  min = -20,
  max = 20,
  step = 0.01,
  pull = step,
  onChange,
}: {
  label: string;
  unit?: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  /** how much two pixels of pulling are worth */
  pull?: number;
  onChange: (v: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const held = useRef<{ y: number; v: number; at: number } | null>(null);
  const keep = (v: number) => Math.min(max, Math.max(min, v));
  const drop = () => (held.current = null);
  return (
    <label className="ms-field">
      <span>{label}</span>
      <span className="ms-num">
        <input
          type="number"
          inputMode="decimal"
          step={step}
          min={min}
          max={max}
          value={draft ?? String(+value.toFixed(2))}
          onChange={(e) => {
            setDraft(e.target.value);
            const v = parseFloat(e.target.value);
            if (Number.isFinite(v)) onChange(keep(v));
          }}
          onBlur={() => setDraft(null)}
        />
        {unit && <i>{unit}</i>}
        <span
          className="ms-pull"
          aria-hidden="true"
          onClick={(e) => e.preventDefault()}
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            setDraft(null);
            held.current = { y: e.clientY, v: value, at: 0 };
          }}
          onPointerMove={(e) => {
            const h = held.current;
            if (!h) return;
            const n = Math.round((h.y - e.clientY) / 2);
            if (n === h.at) return;
            if (Math.floor(n / 5) !== Math.floor(h.at / 5))
              score.hit("tick", 0.25);
            h.at = n;
            onChange(keep(+(h.v + n * pull).toFixed(3)));
          }}
          onPointerUp={drop}
          onPointerCancel={drop}
        />
      </span>
    </label>
  );
}

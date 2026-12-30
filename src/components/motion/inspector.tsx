"use client";

import { useMemo, useState } from "react";
import { EASE_NAMES, easeLabel } from "@/lib/motion/ease";
import { cue, describe, loopOf } from "@/lib/motion/play";
import { toGsap } from "@/lib/motion/code";
import { toStyles } from "@/lib/motion/styles";
import type { Ease, Edit, Motion, Scene } from "@/lib/motion/types";

type Props = {
  motion: Motion;
  original: Motion;
  all: Motion[];
  scene: Scene;
  /** which move this is in its column, and out of how many */
  nth?: number[];
  onEdit: (e: Edit) => void;
  onReset: () => void;
};

const same = (a?: Ease, b?: Ease) => JSON.stringify(a) === JSON.stringify(b);

/** How far the easing is from what the page did, at the worst moment. */
const close = (off: number) =>
  off < 0.1
    ? "This matches the page to a tenth of a pixel."
    : `At its worst this is ${off < 10 ? off.toFixed(1) : Math.round(off)} px off the page.`;

export function Inspector({
  motion: m,
  original,
  all,
  scene,
  nth,
  onEdit,
  onReset,
}: Props) {
  const [whole, setWhole] = useState(false);
  const [copied, setCopied] = useState<"" | "yes" | "no">("");
  const [css, setCss] = useState(false);
  const [tall, setTall] = useState(false);
  // a round of several moves only makes sense in one piece
  const round = loopOf(m),
    mine =
      (round?.moves ?? 1) > 1
        ? all.filter(
            (o) =>
              o.members[0].layer === m.members[0].layer &&
              loopOf(o)?.moves === round!.moves &&
              Object.keys(o.members[0].props).join() ===
                Object.keys(m.members[0].props).join(),
          )
        : [m],
    some = whole ? all : mine;
  const code = useMemo(
    () =>
      css
        ? toStyles(some, scene)
        : toGsap(some, scene, { was: scene.motions, single: !whole }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [css, whole, all, m, scene],
  );
  const scroll = scene.by === "scroll" ? scene : undefined,
    pace = scroll?.pace ?? 1,
    wait = cue(m, scene);
  const bez = m.ease?.t === "bezier" ? m.ease.p : null;
  const value = m.ease?.t === "named" ? m.ease.n : "measured";
  const measuredNamed = original.ease?.t === "named" ? original.ease.n : null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied("yes");
    } catch {
      setCopied("no");
    }
    setTimeout(() => setCopied(""), 1800);
  };

  return (
    <section className="ms-inspect" aria-label="Selected motion">
      <header>
        <h2>{m.name}</h2>
        {nth && (
          <p>
            Move {nth[0]} of {nth[1]} in this column.
          </p>
        )}
        <p>{describe(m)}</p>
        {wait && <p>{wait}</p>}
        {m === original && m.off !== undefined && !scroll && (
          <p>{close(m.off)}</p>
        )}
      </header>

      {m.kind === "tween" && (
        <div className="ms-fields">
          <Num
            label={scroll ? "From" : "Starts"}
            unit={scroll ? "px" : "s"}
            value={scroll ? Math.round(scroll.from! + m.start * pace) : m.start}
            min={scroll?.from ?? 0}
            max={scroll && 1e5}
            step={scroll ? 10 : undefined}
            onChange={(v) =>
              onEdit({ start: (v - (scroll?.from ?? 0)) / pace })
            }
          />
          <Num
            label={scroll ? "For" : "Lasts"}
            unit={scroll ? "px" : "s"}
            value={scroll ? Math.round(m.dur * pace) : m.dur}
            min={0.04 * pace}
            max={scroll && 1e5}
            step={scroll ? 10 : undefined}
            onChange={(v) => onEdit({ dur: v / pace })}
          />
          {m.step !== undefined && !(scroll && !m.step) && !m.on?.each && (
            <Num
              label="Gap"
              unit="s"
              value={m.step}
              min={0}
              onChange={(step) => onEdit({ step })}
            />
          )}
          <label className="ms-field ms-ease">
            <span>Easing</span>
            <select
              value={value}
              onChange={(e) =>
                onEdit({
                  ease:
                    e.target.value === "measured"
                      ? original.ease
                      : { t: "named", n: e.target.value },
                })
              }
            >
              {!measuredNamed && (
                <option value="measured">
                  {easeLabel(bez ? m.ease : original.ease, original.dur)}
                </option>
              )}
              {EASE_NAMES.map((n) => (
                <option key={n} value={n}>
                  {n === measuredNamed ? `${n} (original)` : n}
                </option>
              ))}
            </select>
            {(m.ease?.t === "named" || bez) && (
              <a
                className="ms-acted"
                href={`/motion/easings#${
                  bez ? `cubic-bezier(${bez.join(",")})` : value
                }`}
              >
                See him do {bez ? "this curve" : value}
              </a>
            )}
          </label>
          {bez &&
            (["x1", "y1", "x2", "y2"] as const).map((k, i) => (
              <Num
                key={k}
                label={k}
                value={bez[i]}
                min={i % 2 ? -2 : 0}
                max={i % 2 ? 3 : 1}
                onChange={(v) => {
                  const p = [...bez] as typeof bez;
                  p[i] = v;
                  onEdit({ ease: { t: "bezier", p } });
                }}
              />
            ))}
          {(m.start !== original.start ||
            m.dur !== original.dur ||
            m.step !== original.step ||
            !same(m.ease, original.ease)) && (
            <button type="button" className="ms-undo" onClick={onReset}>
              Undo my changes
            </button>
          )}
        </div>
      )}

      <div className="ms-code" data-tall={tall || undefined}>
        <div className="ms-code-bar">
          <div role="group" aria-label="How much code">
            <button
              type="button"
              aria-pressed={!whole}
              onClick={() => setWhole(false)}
            >
              This one
            </button>
            <button
              type="button"
              aria-pressed={whole}
              onClick={() => setWhole(true)}
            >
              All of them
            </button>
          </div>
          <div role="group" aria-label="Which code">
            <button
              type="button"
              aria-pressed={!css}
              onClick={() => setCss(false)}
            >
              GSAP
            </button>
            <button
              type="button"
              aria-pressed={css}
              onClick={() => setCss(true)}
            >
              CSS
            </button>
          </div>
          <button
            type="button"
            className="ms-copy ms-tall"
            aria-expanded={tall}
            onClick={() => setTall(!tall)}
          >
            {tall ? "Smaller" : "Bigger"}
          </button>
          <button type="button" className="ms-copy" onClick={copy}>
            {copied === "yes"
              ? "Copied"
              : copied === "no"
                ? "Couldn’t copy, select it below"
                : "Copy code"}
          </button>
        </div>
        <pre tabIndex={0} aria-label={css ? "CSS code" : "GSAP code"}>
          <code>{code}</code>
        </pre>
        <span className="ms-sr" role="status">
          {copied === "yes" ? "Code copied" : ""}
        </span>
      </div>
    </section>
  );
}

function Num({
  label,
  unit,
  value,
  min,
  max,
  step = 0.01,
  onChange,
}: {
  label: string;
  unit?: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (v: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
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
            if (Number.isFinite(v))
              onChange(Math.min(max ?? 20, Math.max(min ?? -20, v)));
          }}
          onBlur={() => setDraft(null)}
        />
        {unit && <i>{unit}</i>}
      </span>
    </label>
  );
}

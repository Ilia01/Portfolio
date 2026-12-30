"use client";

import { useMemo, useState } from "react";
import { easeFn, easeLabel } from "@/lib/motion/ease";
import { cue, describe, loopOf } from "@/lib/motion/play";
import { toGsap } from "@/lib/motion/code";
import { toStyles } from "@/lib/motion/styles";
import type { Ease, Edit, Motion, Scene } from "@/lib/motion/types";
import { EasePick } from "./ink/ease-pick";
import { Num } from "./ink/num";
import { Pad } from "./ink/pad";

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
    () => [
      toGsap(some, scene, { was: scene.motions, single: !whole }),
      toStyles(some, scene),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [whole, all, m, scene],
  );
  const scroll = scene.by === "scroll" ? scene : undefined,
    pace = scroll?.pace ?? 1,
    wait = cue(m, scene);
  const bez = m.ease?.t === "bezier" ? m.ease.p : null;
  const value = m.ease?.t === "named" ? m.ease.n : "measured";
  const curve = useMemo(() => easeFn(m.ease), [m.ease]);
  const measuredNamed = original.ease?.t === "named" ? original.ease.n : null;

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
            pull={scroll ? 5 : 0.02}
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
            pull={scroll ? 5 : 0.02}
            onChange={(v) => onEdit({ dur: v / pace })}
          />
          {m.step !== undefined && !(scroll && !m.step) && !m.on?.each && (
            <Num
              label="Gap"
              unit="s"
              value={m.step}
              min={0}
              pull={0.01}
              onChange={(step) => onEdit({ step })}
            />
          )}
          <EasePick
            label="Easing"
            value={
              value === "measured"
                ? easeLabel(bez ? m.ease : original.ease, original.dur)
                : value
            }
            fn={value === "measured" ? curve : undefined}
            original={measuredNamed}
            first={
              measuredNamed
                ? undefined
                : {
                    label: "As recorded",
                    pick: () => onEdit({ ease: original.ease }),
                  }
            }
            onPick={(n) => onEdit({ ease: { t: "named", n } })}
          >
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
          </EasePick>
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

      <Pad
        pages={[
          { label: "GSAP code", code: code[0] },
          { label: "CSS code", code: code[1] },
        ]}
        which={css ? 1 : 0}
        tall={tall}
      >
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
          <button type="button" aria-pressed={css} onClick={() => setCss(true)}>
            CSS
          </button>
        </div>
        <button
          type="button"
          className="ms-tall"
          aria-expanded={tall}
          onClick={() => setTall(!tall)}
        >
          {tall ? "Smaller" : "Bigger"}
        </button>
      </Pad>
    </section>
  );
}

"use client";

import { useMemo, useState } from "react";
import { easeFn, easeLabel, springFrom, springOf } from "@/lib/motion/ease";
import { cue, describe, filmFor, loopOf } from "@/lib/motion/play";
import { toGsap } from "@/lib/motion/code";
import { toReact } from "@/lib/motion/react";
import { toStyles } from "@/lib/motion/styles";
import { toScript } from "@/lib/motion/waapi";
import { borrowedCode } from "@/lib/motion/borrow";
import {
  fitted,
  YoursFields,
  YoursPage,
  type YoursProps,
} from "./yours-fields";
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
  /** set while the move is tried on another page */
  yours?: YoursProps;
};

const KINDS = ["GSAP", "CSS", "Motion", "JavaScript"];
/** the kind of code someone looked at last, so the next motion opens with it too */
let last = 0;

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
  yours,
}: Props) {
  const lent = yours?.borrowed;
  const [whole, setWhole] = useState(false);
  const [kind, setKind] = useState(last);
  const [tall, setTall] = useState(false);
  // a round of several moves only makes sense in one piece
  const round = loopOf(m),
    mine =
      (round?.moves ?? 1) > 1
        ? all.filter(
            (o) =>
              o.members[0].layer === m.members[0].layer &&
              loopOf(o)?.moves === round!.moves &&
              o.drawn?.each[0] === m.drawn?.each[0] &&
              Object.keys(o.members[0].props).join() ===
                Object.keys(m.members[0].props).join(),
          )
        : [m],
    some = whole ? all : mine;
  const code = useMemo(
    () =>
      lent
        ? borrowedCode(lent)
        : [
            toGsap(some, scene, { was: scene.motions, single: !whole }),
            toStyles(some, scene),
            toReact(some, scene),
            toScript(some, scene, { single: !whole }),
          ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [whole, all, m, scene, lent],
  );
  const scroll = scene.by === "scroll" ? scene : undefined,
    pace = scroll?.pace ?? 1,
    shown = lent?.scene.motions.find((o) => o.id === m.id) ?? m,
    wait = cue(shown, lent?.scene ?? scene);
  const stuck =
    m.drawn &&
    !filmFor(
      scene,
      { [m.id]: { start: m.start, dur: m.dur, ease: m.ease } },
      m.members[0].layer,
    );
  const bez = m.ease?.t === "bezier" ? m.ease.p : null;
  const spring = m.ease?.t === "spring" ? springOf(m.ease, m.dur) : null;
  const value = m.ease?.t === "named" ? m.ease.n : "measured";
  const curve = useMemo(() => easeFn(m.ease), [m.ease]);
  const measuredNamed = original.ease?.t === "named" ? original.ease.n : null;

  return (
    <section className="ms-inspect" aria-label="Selected motion">
      {yours && <YoursPage {...yours} />}
      <header>
        <h2>{m.name}</h2>
        {nth && (
          <p>
            Move {nth[0]} of {nth[1]} in this column.
          </p>
        )}
        {yours && !lent ? (
          <p>
            This one only works where it was made. Pick a column with something
            that moves, grows, turns or fades.
          </p>
        ) : (
          <p>{describe(shown)}</p>
        )}
        {(lent || !yours) && wait && <p>{wait}</p>}
        {lent && <p>{fitted(lent)}</p>}
        {m.drawn && m !== original && stuck && (
          <p>
            The canvas was filmed in one piece, so the picture still shows it
            the way it was. The code has your changes.
          </p>
        )}
        {!yours && m === original && m.off !== undefined && !scroll && (
          <p>{close(m.off)}</p>
        )}
      </header>

      {lent && (
        <div className="ms-fields">
          <YoursFields {...yours!} borrowed={lent} />
        </div>
      )}
      {m.kind === "tween" && (lent || !yours) && (
        <div className="ms-fields">
          {!(lent && scroll) && (
            <Num
              label={lent ? "Waits" : scroll ? "From" : "Starts"}
              unit={scroll ? "px" : "s"}
              value={
                lent
                  ? shown.start
                  : scroll
                    ? Math.round(scroll.from! + m.start * pace)
                    : m.start
              }
              min={scroll?.from ?? 0}
              max={scroll && 1e5}
              step={scroll ? 10 : undefined}
              pull={scroll ? 5 : 0.02}
              onChange={(v) =>
                onEdit({
                  start: lent
                    ? v + lent.from
                    : (v - (scroll?.from ?? 0)) / pace,
                })
              }
            />
          )}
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
          {!lent &&
            m.step !== undefined &&
            !(scroll && !m.step) &&
            !m.on?.each && (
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
            extra={
              scroll || spring
                ? undefined
                : {
                    label: "Spring",
                    pick: () =>
                      onEdit(
                        springFrom({
                          stiffness: 170,
                          damping: 20,
                          velocity: 0,
                        }),
                      ),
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
          {spring &&
            !scroll &&
            (["stiffness", "damping", "velocity"] as const).map(
              (k) =>
                (k !== "velocity" || !!spring[k]) && (
                  <Num
                    key={k}
                    label={k[0].toUpperCase() + k.slice(1)}
                    value={spring[k]}
                    min={k === "stiffness" ? 1 : k === "damping" ? 0.5 : -50}
                    max={k === "stiffness" ? 5000 : 200}
                    step={k === "velocity" ? 0.1 : 1}
                    pull={k === "stiffness" ? 2 : k === "damping" ? 0.5 : 0.1}
                    onChange={(v) => onEdit(springFrom({ ...spring, [k]: v }))}
                  />
                ),
            )}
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

      {(lent || !yours) && (
        <Pad
          pages={KINDS.map((k, i) => ({ label: `${k} code`, code: code[i] }))}
          which={kind}
          tall={tall}
        >
          {!yours && (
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
          )}
          <div role="group" aria-label="Which code">
            {KINDS.map((k, i) => (
              <button
                key={k}
                type="button"
                aria-pressed={i === kind}
                onClick={() => setKind((last = i))}
              >
                {k}
              </button>
            ))}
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
      )}
      {lent && !scroll && (
        <p className="ms-paste-in">
          To see it on your real page, paste the JavaScript into that page’s
          console.
        </p>
      )}
    </section>
  );
}

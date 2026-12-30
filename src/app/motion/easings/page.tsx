import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { Own } from "@/components/motion/easings/own";
import { PageSound } from "@/components/motion/page-sound";
import { Race } from "@/components/motion/easings/race";
import { Reels } from "@/components/motion/easings/reels";
import { Strip } from "@/components/motion/easings/strip";
import { Title } from "@/components/motion/easings/title";
import { toCss, type Css } from "@/lib/motion/css";
import { EASE_NAMES, easeFn } from "@/lib/motion/ease";
import { FAMILIES, MODES, nameOf } from "@/lib/sack/ease";
import type { Mode } from "@/lib/sack/ease/stage";
import { curveIn } from "@/lib/sack/ease/svg";
import { Top } from "@/components/motion/top";
import "../motion.css";
import { card } from "../card";
import { archivo } from "../type";
import "./easings.css";

export const metadata: Metadata = {
  title: "Easings, acted out",
  description:
    "Every GSAP easing performed by a flour sack at exactly the timing of the curve, with the code for GSAP and for CSS.",
  alternates: { canonical: "https://motion.iliagoginashvili.com/easings" },
  ...card(
    "Easings, acted out",
    "Every GSAP easing, performed by a flour sack.",
  ),
};

const CSS = Object.fromEntries(
  EASE_NAMES.map((n) => [n, toCss(easeFn({ t: "named", n }))]),
) as Record<string, Css>;
const cssFor = (family: string) =>
  Object.fromEntries(
    Object.entries(CSS).filter(([n]) =>
      family === "power" ? n.startsWith("power") : n.split(".")[0] === family,
    ),
  );

/** what he does in each strip, in words */
const ACTING: Record<string, Record<Mode, string>> = {
  none: {
    in: "",
    out: "",
    inOut:
      "The flour sack stands on a conveyor belt with his arms by his sides and is carried from A to B at the same speed the whole way. He looks bored.",
  },
  sine: {
    in: "He steps off a platform holding a rope and swings down. At the bottom, going fastest, he lets go and slides along the floor.",
    out: "He runs in, catches a rope at the bottom of its swing and rides it up to a platform, slowing all the way.",
    inOut:
      "He steps off a platform holding a rope, swings down and up the other side, and lands on a second platform.",
  },
  power: {
    in: "He leans his whole weight on a cart. It barely moves, then goes faster and faster until he has to jump on.",
    out: "He stands on a cart, kicks off once and rides it as it rolls to a stop.",
    inOut:
      "He pushes a cart up to speed, jumps on half way and rides it as it rolls to a stop.",
  },
  expo: {
    in: "He sits on a firework and watches the fuse. For most of the time nothing happens. Then he is gone.",
    out: "He is shot out of a cannon and comes down slower and slower into a heap of flour.",
    inOut:
      "He sits on a firework. Nothing, then it shoots off, burns out half way and slides to a very slow stop.",
  },
  circ: {
    in: "He tips over the lip of a quarter pipe on a board, drops, and leaves along the floor at full speed.",
    out: "He comes in along the floor at full speed, rolls up a quarter pipe and hangs at the top before stepping off.",
    inOut:
      "He drops into a half pipe from one side and rolls up the other, where he hangs for a moment and steps off.",
  },
  back: {
    in: "He takes a few steps back the wrong way, then runs from A through B and out of the picture.",
    out: "He runs in fast, can’t stop at B, teeters a little way past it and steps back.",
    inOut:
      "He steps back first, runs, overshoots B, teeters and steps back to it.",
  },
  bounce: {
    in: "On a trampoline he does three small hops, each bigger than the last, then one that takes him up on to a shelf.",
    out: "He steps off a shelf, hits the floor and bounces three times, lower each time.",
    inOut:
      "Small hops on a trampoline become a big one. Half way up he turns over, lands on the underside of a shelf and bounces there, upside down.",
  },
  elastic: {
    in: "Tied to a post by a rubber band, he rocks back and forth, further each time, then is flung past B. The band fetches him back.",
    out: "A rubber band ties one ear to a post. He pulls it tight, his feet slip, and he is flung past the post and back several times before he stops at it.",
    inOut:
      "He strains against a rubber band, rocking further each time, then is flung to the post, past it, and wobbles to a stop.",
  },
};

/** when you'd use each one, and when not */
const SAY: Record<string, ReactNode> = {
  none: (
    <>
      <p>
        The same speed from start to finish. It&rsquo;s right for things that
        never stop, like a spinner or a row of logos sliding past, and for a
        progress bar that follows real progress.
      </p>
      <p>On anything that starts and stops it looks like a machine moved it.</p>
    </>
  ),
  sine: (
    <>
      <p>
        The gentlest one. I use <code>inOut</code> for things that go back and
        forth for ever, something floating or breathing, because it turns round
        without a jolt.
      </p>
      <p>
        On a single move across the page it&rsquo;s so soft you can hardly tell
        it from <code>none</code>. Take a <code>power</code> instead.
      </p>
    </>
  ),
  power: (
    <>
      <p>
        The ones you&rsquo;ll use most. 1 is barely eased, 4 is nearly{" "}
        <code>expo</code>. <code>out</code> is for anything that arrives because
        someone asked for it: it moves at once and takes its time settling.{" "}
        <code>inOut</code> is for something that travels from one place to
        another while you watch.
      </p>
      <p>
        <code>in</code> makes people wait before anything happens, so keep it
        for things that are leaving.
      </p>
    </>
  ),
  expo: (
    <>
      <p>
        Nearly all the distance in a fraction of the time. <code>out</code>{" "}
        suits big things that have to feel quick, like a panel that covers the
        screen. It&rsquo;s most of the way there after a fifth of the time and
        spends the rest settling.
      </p>
      <p>
        Give it 0.6 s or more, otherwise the settling is too short to see and it
        just looks abrupt. Too much for a hover.
      </p>
    </>
  ),
  circ: (
    <>
      <p>
        Close to <code>power2</code>, but with a harder edge. <code>out</code>{" "}
        is at full speed on the very first frame and <code>in</code> ends like
        running into a wall. Good for short, sharp moves under 0.4 s.
      </p>
      <p>
        On a long move that first frame covers so much ground it looks like a
        dropped frame.
      </p>
    </>
  ),
  back: (
    <>
      <p>
        Goes a tenth too far and comes back. <code>out</code> gives small things
        some spring: a button appearing, a tooltip, a card being put down. In
        GSAP <code>back.out(3)</code> goes further past, the usual is 1.7.
      </p>
      <p>
        Not for opacity or colour, where there&rsquo;s nothing past the end to
        go to. And a tenth of a wide move is a long way, so keep it for short
        distances.
      </p>
    </>
  ),
  bounce: (
    <>
      <p>
        Hits the end and bounces three times. It&rsquo;s a ball being dropped,
        so it only makes sense on something that falls and lands. That&rsquo;s{" "}
        <code>out</code>. I&rsquo;ve never needed <code>in</code>.
      </p>
      <p>
        It needs about a second to read as bouncing. Once on a page is funny,
        twice is too many.
      </p>
    </>
  ),
  elastic: (
    <>
      <p>
        Shoots past the end and wobbles until it stops. <code>out</code> is for
        something small that should feel alive when it&rsquo;s poked, a switch
        or a pin dropping on a map. It gets to the end in a tenth of the time
        and the rest is wobble, so give it a second at least.
      </p>
      <p>
        CSS has no curve for this. <code>linear()</code> can follow it, with
        about 26 stops.
      </p>
    </>
  ),
};

/** One strip of film on the contact sheet: a row of small curves, each a link to its easing. */
function Film({ names, label }: { names: string[]; label: string }) {
  return (
    <li>
      <div className="ez-film">
        <span>{label}</span>
        <ol>
          {names.map((n) => {
            const c = curveIn(easeFn({ t: "named", n }), 60, {
                width: 3,
                over: 0.4,
              }),
              [x, y] = c.at(0, 0);
            return (
              <li key={n}>
                <a
                  href={`#${n}`}
                  style={{ "--ease": CSS[n].value } as CSSProperties}
                >
                  <svg viewBox={`-8 0 ${c.w + 16} ${c.h}`} aria-hidden="true">
                    <path d={c.d} />
                    {/* goes along the curve while the mouse is on it */}
                    <g>
                      <circle cx={x} cy={y} r={5.5} />
                    </g>
                  </svg>
                  {/* on a phone the long ones break after the dot */}
                  {n.split(".")[0]}
                  {n.includes(".") && (
                    <>
                      .<wbr />
                      {n.split(".")[1]}
                    </>
                  )}
                </a>
              </li>
            );
          })}
        </ol>
      </div>
    </li>
  );
}

export default function EasingsPage() {
  const all = (mode: Mode) =>
    FAMILIES.filter((f) => f.modes).flatMap((f) =>
      f.levels
        ? [1, 2, 3, 4].map((l) => nameOf(f.id, mode, l))
        : [nameOf(f.id, mode)],
    );
  return (
    <div className={`ms ez ${archivo.variable}`}>
      <Top className="ez-top" here="easings" />
      <main>
        <section className="ez-intro" aria-labelledby="ez-title">
          <Title />
          <div>
            <div className="ez-note">
              <p>
                Every easing GSAP has a name for, acted out. Between A and B he
                moves exactly as the curve says, frame for frame. What he does
                before and after is up to him.
              </p>
              <p>
                Each one plays when you scroll to it. Under it is the code for
                GSAP and for CSS.
              </p>
            </div>
            <PageSound className="ez-sound" />
          </div>
        </section>

        <Reels>
          <ul>
            <Film names={["none"]} label="" />
            {MODES.map((m) => (
              <Film key={m} names={all(m)} label={m} />
            ))}
          </ul>
        </Reels>

        {FAMILIES.map((f) => (
          <Strip
            key={f.id}
            family={f.id}
            css={cssFor(f.id)}
            acting={ACTING[f.id]}
          >
            {SAY[f.id]}
          </Strip>
        ))}

        <section className="ez-more" aria-labelledby="ez-race">
          <h2 id="ez-race">A race</h2>
          <p>
            Up to four of him. Same start, same distance, same time, so the only
            difference is the easing.
          </p>
          <Race />
        </section>

        <section className="ez-more" aria-labelledby="ez-own">
          <h2 id="ez-own">Your own</h2>
          <p>
            Drag the two handles, or paste a <code>cubic-bezier()</code> from
            your stylesheet. He runs whatever it says, past the end and back if
            that&rsquo;s where it goes.
          </p>
          <Own />
        </section>
      </main>
      <footer className="ms-foot ez-foot">
        <Link href="/motion">Record a page with Motion sheet</Link>
        <a href="https://www.iliagoginashvili.com">Back to my portfolio</a>
      </footer>
    </div>
  );
}

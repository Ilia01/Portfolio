"use client";

import type { Borrowed, Way, When, Wish } from "@/lib/motion/borrow";
import { LAYOUTS, type Mine } from "@/lib/motion/mine";
import { Num } from "./ink/num";

export type YoursProps = {
  /** nothing when this move can't go anywhere else */
  borrowed: Borrowed | undefined;
  mine: Mine;
  /** how many moves belong together, and whether only the selected one is wanted */
  chain: number;
  just: boolean;
  /** how many elements there are, and whether any is just text in a line */
  found: number;
  inline: boolean;
  onMine: (m: Partial<Mine>) => void;
  onWish: (w: Partial<Wish>) => void;
  onJust: (v: boolean) => void;
  onPlay: () => void;
};

const WHENS: Record<When, string> = {
  load: "The page opens",
  seen: "It scrolls into view",
  hover: "The mouse is on it",
  scroll: "The page scrolls",
};
const FROM: [Way, string, string][] = [
  ["above", "Above", "Up"],
  ["below", "Below", "Down"],
  ["left", "Left", "Left"],
  ["right", "Right", "Right"],
];

export function Choice<T extends string>({
  label,
  options,
  value,
  onPick,
}: {
  label: string;
  options: [T, string][];
  value: T;
  onPick: (v: T) => void;
}) {
  return (
    <div className="ms-cell">
      <span>{label}</span>
      <div role="group" aria-label={label}>
        {options.map(([k, name]) => (
          <button
            key={k}
            type="button"
            aria-pressed={k === value}
            onClick={() => onPick(k)}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}

/** What it should be tried on. */
export function YoursPage({ mine, found, inline, onMine, onPlay }: YoursProps) {
  const own = mine.layout === "own";
  return (
    <div className="ms-try">
      <Choice
        label="Try it on"
        value={mine.layout}
        options={[
          ...Object.entries(LAYOUTS).map(
            ([k, l]) => [k, l.label] as [string, string],
          ),
          ["own", "My HTML"],
        ]}
        onPick={(layout) => {
          onMine({ layout, selector: LAYOUTS[layout]?.selector ?? "" });
          if (layout !== "own") setTimeout(onPlay, 250);
        }}
      />
      <Choice
        label="Window"
        value={mine.narrow ? "phone" : "desk"}
        options={[
          ["desk", "Desktop"],
          ["phone", "Phone"],
        ]}
        onPick={(v) => onMine({ narrow: v === "phone" })}
      />
      {own && (
        <>
          <label className="ms-field ms-paste">
            <span>Your HTML, with its CSS in a style tag</span>
            <textarea
              value={mine.html}
              rows={4}
              spellCheck={false}
              placeholder={
                '<style>.card { … }</style>\n<div class="card">…</div>'
              }
              onChange={(e) => onMine({ html: e.target.value })}
            />
          </label>
          <label className="ms-field ms-which">
            <span>What moves</span>
            <span className="ms-num">
              <input
                type="text"
                value={mine.selector}
                spellCheck={false}
                autoCapitalize="none"
                placeholder=".card"
                onChange={(e) => onMine({ selector: e.target.value })}
              />
            </span>
          </label>
          <p>
            {!mine.html.trim()
              ? "It stays in your browser. Scripts in it don’t run."
              : !mine.selector.trim()
                ? "Click on something in the picture to choose it, or type a selector."
                : !found
                  ? `Nothing on it matches ${mine.selector.trim()}. You can also click on something in the picture.`
                  : `${found === 1 ? "That’s one element." : `That’s ${found} elements.`} Click the same thing again to take what’s around it.`}
            {inline &&
              " It’s text in a line, and transforms do nothing there. It needs display: inline-block."}
          </p>
        </>
      )}
    </div>
  );
}

const n = (v: number) => Math.round(v).toLocaleString("en");
const list = (a: string[]) =>
  a.length > 1 ? `${a.slice(0, -1).join(", ")} and ${a.at(-1)}` : a[0];

/** What was changed so it fits here, in words. */
export const fitted = ({ travel, left, arrives }: Borrowed) =>
  [
    travel &&
      (travel.outside
        ? `There it ${arrives ? "started" : "ended"} outside the window, ${n(travel.was)} px away. Here that takes ${n(travel.now)} px.`
        : Math.abs(travel.now - travel.was) < 1
          ? `It goes as far as it did there, ${n(travel.was)} px.`
          : travel.own < 0.1
            ? `There it went ${n(travel.was)} px, on something much bigger. Here it’s ${n(travel.now)} px.`
            : `There it went ${n(travel.was)} px, ${+travel.own.toFixed(1)} times its own ${travel.tall ? "height" : "width"}. Here it’s ${n(travel.now)} px.`),
    left.length && `What stays behind: ${list(left)}.`,
  ]
    .filter(Boolean)
    .join(" ");

/** How it should behave there. */
export function YoursFields({
  borrowed,
  chain,
  just,
  found,
  onWish,
  onJust,
}: YoursProps & { borrowed: Borrowed }) {
  const { travel, when, whens, arrives, scene } = borrowed,
    gap = scene.motions[0].step;
  return (
    <>
      {travel && (
        <Num
          label="Travels"
          unit="px"
          value={travel.now}
          min={0}
          max={5000}
          step={1}
          pull={2}
          onChange={(v) => onWish({ travel: v })}
        />
      )}
      {found > 1 && gap !== undefined && (
        <Num
          label="Gap"
          unit="s"
          value={gap}
          min={0}
          pull={0.01}
          onChange={(v) => onWish({ gap: v })}
        />
      )}
      {travel && (
        <Choice
          label={arrives ? "Comes from" : "Goes"}
          value={travel.way}
          options={FROM.map(([k, from, to]) => [k, arrives ? from : to])}
          onPick={(way) => onWish({ way })}
        />
      )}
      {whens.length > 1 && (
        <Choice
          label="Starts when"
          value={when}
          options={whens.map((w) => [w, WHENS[w]])}
          onPick={(w) => onWish({ when: w })}
        />
      )}
      {chain > 1 && (
        <Choice
          label="How much of it"
          value={just ? "one" : "all"}
          options={[
            ["all", chain === 2 ? "Both moves" : `All ${chain} moves`],
            ["one", "Just this one"],
          ]}
          onPick={(v) => onJust(v === "one")}
        />
      )}
    </>
  );
}

/** What a scene is made of: tracks that move elements, and drawings made for each frame. */
import type { Ctx } from "./shapes";

/** enough of a timeline to add to, without loading the library here */
export type Line = gsap.core.Timeline;

export const FPS = 24;
/** where feet stand, in stage units below the middle of the screen */
export const GROUND = 270;

export type Prop = "x" | "y" | "rotation" | "scaleX" | "scaleY" | "opacity";
export type Values = Record<Prop, number>;
export type Segment = {
  prop: Prop;
  from: number;
  to: number;
  f0: number;
  f1: number;
  ease: string;
};
type EaseOf = (name: string) => (p: number) => number;

/**
 * The path of one element: a list of eased moves, in frames and stage units.
 * The same list is handed to the timeline and can be asked where the element is on any frame.
 */
export class Track {
  /** set once the animation library has loaded */
  static easeOf: EaseOf = () => (p) => p;
  readonly segments: Segment[] = [];
  readonly start: Values;
  private end: Values;
  constructor(start: Partial<Values> = {}) {
    this.start = {
      x: 0,
      y: 0,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      opacity: 1,
      ...start,
    };
    this.end = { ...this.start };
  }
  to(f0: number, f1: number, values: Partial<Values>, ease = "none") {
    for (const [prop, to] of Object.entries(values) as [Prop, number][]) {
      this.segments.push({ prop, from: this.end[prop], to, f0, f1, ease });
      this.end[prop] = to;
    }
    return this;
  }
  /** jumps to a value on a frame */
  cut(f: number, values: Partial<Values>) {
    return this.to(f, f, values);
  }
  at(f: number): Values {
    const v = { ...this.start };
    for (const s of this.segments) {
      if (f < s.f0) continue;
      v[s.prop] =
        f >= s.f1
          ? s.to
          : s.from +
            (s.to - s.from) * Track.easeOf(s.ease)((f - s.f0) / (s.f1 - s.f0));
    }
    return v;
  }
}

export type Cue = {
  f: number;
  type: string;
  v?: number;
  x?: number;
  n?: number;
  i?: number;
};
/** half the width of the screen and how far the top is above the middle, in stage units; z is how much the scene is enlarged */
export type View = {
  w: number;
  h: number;
  z: number;
  /** room to leave at the top for the header, in units of a scene shown at its plain size */
  clear: number;
};
/** the room a scene needs, half its width and its height above the ground, and the most it may be enlarged */
export type Fit = { w: number; h: number; most: number };
export type Painter = (x: Ctx, f: number) => boolean | void;
/** One scene worked out for a screen size. */
export type Take = {
  /** elements by selector; a function gives each matching element its own track */
  tracks: [selector: string, track: Track | ((i: number) => Track)][];
  /** which drawing is up on a frame: twos, or ones when things are quick */
  shown: (f: number) => number;
  /** what to draw on each canvas, by name */
  draw: Record<string, Painter>;
  /** canvases that ride on a moving element stay with the drawing that is up */
  rides: Record<string, Track>;
  /** where a wipe to the next scene starts from */
  leave: [number, number];
  /** anything a track cannot say: looping flames, lines of steam */
  more?: (line: Line, part: HTMLElement) => void;
};
export type Scene = {
  name: string;
  frames: number;
  /** the frame the caption comes up on */
  caption: number;
  cues: Cue[];
  fit: Fit;
  make: (view: View) => Take;
};

export const twos = (f: number) => f - (f % 2);
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** 0 before a, 1 after b */
export const ramp = (f: number, a: number, b: number) =>
  clamp((f - a) / (b - a));
/** A value keyed on frames, eased between keys. */
export function keyed(keys: [f: number, v: number][]): (f: number) => number {
  return (f) => {
    let i = 0;
    while (i < keys.length - 1 && keys[i + 1][0] <= f) i++;
    const a = keys[i],
      b = keys[i + 1];
    if (!b || f <= a[0]) return a[1];
    const t = (f - a[0]) / (b[0] - a[0]);
    return mix(a[1], b[1], t * t * (3 - 2 * t));
  };
}

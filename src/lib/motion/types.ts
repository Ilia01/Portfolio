/** Things with one number. */
export type Plain =
  | "x"
  | "y"
  | "z"
  | "scaleX"
  | "scaleY"
  | "rotate"
  | "rotateX"
  | "rotateY"
  | "skewX"
  | "skewY"
  | "width"
  | "height"
  | "radius"
  | "spacing"
  | "opacity"
  | "dash"
  | Filter;
export type Filter =
  | "blur"
  | "brightness"
  | "contrast"
  | "saturate"
  | "grayscale"
  | "sepia"
  | "invert"
  | "hue-rotate";
export type Colour = "background" | "color" | "border" | "fill" | "stroke";
export type Prop = Plain | Colour | "clip";
/** A number, a colour as it's written in CSS, or every number in a clip-path. */
export type Value = number | string | number[];

export type Ease =
  | { t: "named"; n: string }
  | { t: "bezier"; p: [number, number, number, number] }
  | { t: "back"; m: "in" | "out" | "inOut"; s: number }
  | { t: "elastic"; a: number; p: number }
  | { t: "spring"; w: number; z: number }
  | { t: "steps"; n: number }
  /** a smooth line through x0, y0, x1, y1 and so on */
  | { t: "path"; p: number[] };

export type Values = Partial<Record<Plain, number>> & { clip?: number[] };

export type Layer = {
  id: number;
  parent: number | null;
  /** x, y, width, height in page pixels */
  rect: [number, number, number, number];
  /** left, top, right, bottom of whatever masks this layer */
  clip: [number, number, number, number] | null;
  origin: [number, number];
  /** the way a line gets drawn; older recordings only say that it does */
  wipe: boolean | "right" | "left" | "up" | "down";
  /** its own box on the page, which a clip-path is measured in */
  box?: [number, number, number, number];
  /** the clip-path with a # for every number */
  shape?: string;
  /** its perspective in px */
  deep?: number;
  init: Values;
  end: Values;
  /** Samples at 30 per second, for movement no easing explains */
  raw?: Partial<Record<Plain, number[]>>;
  img: string;
  /** drawings from a canvas: seconds, then x, y, width, height in img and x, y on the layer, in img pixels */
  cels?: number[][];
};

export type Member = {
  layer: number;
  at: number;
  /** how many gaps after the first one it starts, when that isn't simply its place in the list */
  k?: number;
  props: Partial<Record<Prop, [Value, Value]>>;
};

export type Loop = {
  /** seconds from the start of one round to the start of the next */
  period: number;
  yoyo?: boolean;
  wait?: number;
  /** how many moves make up one round, when it's more than this one */
  moves?: number;
  /** goes on for as long as the page is open without it */
  times?: number;
};

/** What sets a motion off when it isn't the page loading. */
export type On = {
  /** how far down the page it starts and ends, in px */
  y?: number;
  to?: number;
  trigger?: string;
  start?: string;
  end?: string;
  /** true when it sticks to the scroll, or how many seconds it takes to catch up */
  scrub?: boolean | number;
  pin?: boolean;
  /** each element waits for itself */
  each?: boolean;
};

export type Motion = {
  id: string;
  name: string;
  selector: string;
  kind: "tween" | "raw";
  /** just true in older recordings */
  loop?: boolean | Loop;
  /** how many other elements the selector finds as well */
  extra?: number;
  start: number;
  dur: number;
  ease?: Ease;
  step?: number;
  /** where a stagger starts from */
  from?: "end" | "center" | "edges" | "custom";
  /** the most it's ever off by, in px */
  off?: number;
  on?: On;
  /** for a move that ends where it began: time and value, time and value, 0 to 1 */
  keys?: Partial<Record<Plain, number[]>>;
  members: Member[];
};

export type Scene = {
  y: number;
  /** how many turns of the wheel in, on a page that doesn't scroll but takes the wheel itself */
  wheel?: number;
  /** set when the scroll drives it. Then a second stands for `pace` px, counted from `from` px down the page */
  by?: "scroll";
  from?: number;
  pace?: number;
  width: number;
  height: number;
  length: number;
  plate: string;
  layers: Layer[];
  motions: Motion[];
};

export type Sheet = { url: string; title: string; scenes: Scene[] };

export type Edit = Partial<Pick<Motion, "start" | "dur" | "step" | "ease">>;
export type Edits = Record<string, Edit>;

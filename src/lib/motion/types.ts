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
/** Anything less usual that something animates, "css.mask-size" or "attr.cx", with its value the way it's written. */
export type Look = `css.${string}` | `attr.${string}`;
/** A value inside a canvas, "gl.x" or "gl.uProgress". It has whatever unit it has in there. */
export type Inner = `gl.${string}`;
export type Prop = Plain | Colour | Look | Inner | "clip";
/** A number, a colour as it's written in CSS, or every number in a clip-path. */
export type Value = number | string | number[];

export type Ease =
  | { t: "named"; n: string }
  | { t: "bezier"; p: [number, number, number, number] }
  | { t: "back"; m: "in" | "out" | "inOut"; s: number }
  | { t: "elastic"; a: number; p: number }
  /** speed, damping and the push it starts with, all against its own duration. springOf() has them as they're typed */
  | { t: "spring"; w: number; z: number; v?: number }
  | { t: "steps"; n: number }
  /** a smooth line through x0, y0, x1, y1 and so on */
  | { t: "path"; p: number[] };

export type Values = Partial<Record<Plain, number>> & {
  clip?: number[];
  /** how far along its look is, from the first position to the last */
  look?: number;
};

export type Layer = {
  id: number;
  parent: number | null;
  /** x, y, width, height in page pixels */
  rect: [number, number, number, number];
  /** left, top, right, bottom of whatever masks this layer */
  clip: [number, number, number, number] | null;
  origin: [number, number];
  /** what it turns around when that isn't its middle: the way CSS has it, or a place in its SVG */
  pivot?: { css?: string; svg?: [number, number] };
  /** what a photo can't be made to do afterwards. It was put in a few positions between from and to */
  look?: {
    p: Look[];
    from: string;
    to: string;
    /** it only moves: how far from its last place, x and y for every position */
    slide?: [number, number][];
    /** how many pictures there are in img, one below the other */
    poses?: number;
  };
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
  /** how big those are next to the canvas, when it isn't three quarters */
  fine?: number;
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
  /** what it is on the page, "path" or "li" */
  tag?: string;
  /** the element whose shadow root it's in, where a selector for the page doesn't reach */
  host?: string;
  /** the iframe it's in. What's in there is a page of its own, and this is code for that page */
  frame?: string;
  /** it's in the drawing on a canvas, and the selector is the canvas */
  drawn?: {
    /** where its numbers come from. "film": there are none, only pictures */
    by: "three" | "pixi" | "gl" | "2d" | "film";
    part?: string;
    /** what to call each of them in code, "planet.position" */
    each: string[];
    /** the name its author gave it */
    called?: string;
  };
  /** in a scene of the mouse: it's the thing the mouse is on, or sits inside it */
  within?: "self" | "inside";
  /** nobody saw it before the click: hidden with visibility or display, or not on the page at all */
  hidden?: "visibility" | "display" | "gone";
  /** the display it has once it's there */
  shown?: string;
  /** the browser moved a picture of it: "view transition" */
  via?: string;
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
  /** what drives it, when it isn't time passing. With scroll a second stands for `pace` px, counted from `from` px down the page */
  by?: "scroll" | "hover" | "click";
  /** what the mouse was on, x, y, width and height in the window */
  who?: {
    name: string;
    selector: string;
    tag?: string;
    rect: [number, number, number, number];
    /** there are several of these, and each one answers for itself */
    each?: boolean;
  };
  from?: number;
  pace?: number;
  width: number;
  height: number;
  length: number;
  plate: string;
  layers: Layer[];
  motions: Motion[];
};

/** What the recorder looked at, in px. Older recordings don't say. */
export type Seen = {
  width: number;
  height: number;
  /** how tall the page is, and how far down it got */
  page: number;
  to: number;
  /** what there was no time left for */
  short?: ("scroll" | "follow" | "mouse")[];
};

export type Sheet = {
  url: string;
  title: string;
  seen?: Seen;
  scenes: Scene[];
};

export type Edit = Partial<Pick<Motion, "start" | "dur" | "step" | "ease">>;
export type Edits = Record<string, Edit>;

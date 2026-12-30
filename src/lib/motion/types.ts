export type Prop =
  "x" | "y" | "scaleX" | "scaleY" | "rotate" | "opacity" | "dash";

export type Ease =
  | { t: "named"; n: string }
  | { t: "bezier"; p: [number, number, number, number] }
  | { t: "back"; m: "in" | "out" | "inOut"; s: number }
  | { t: "elastic"; a: number; p: number }
  | { t: "spring"; w: number; z: number };

export type Values = Partial<Record<Prop, number>>;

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
  init: Values;
  end: Values;
  /** Samples at 30 per second, for movement no easing explains */
  raw?: Partial<Record<Prop, number[]>>;
  img: string;
  /** drawings from a canvas: seconds, then x, y, width, height in img and x, y on the layer, in img pixels */
  cels?: number[][];
};

export type Member = {
  layer: number;
  at: number;
  props: Partial<Record<Prop, [number, number]>>;
};

export type Motion = {
  id: string;
  name: string;
  selector: string;
  kind: "tween" | "raw";
  loop?: boolean;
  start: number;
  dur: number;
  ease?: Ease;
  step?: number;
  error?: number;
  members: Member[];
};

export type Scene = {
  y: number;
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

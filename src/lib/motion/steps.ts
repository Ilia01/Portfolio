/** What the recorder is busy with. */
export type Step =
  | { at: "line"; place: number }
  | { at: "camera" | "open" | "watch" | "follow" | "timing" }
  | { at: "scroll"; n: number; of: number }
  /** the mouse is on something, across and down the window from 0 to 1 */
  | { at: "hover" | "click"; x: number; y: number };

/** Why there's no sheet. The first two never leave the page. */
export type Why =
  | "empty"
  | "link"
  | "private"
  | "closed"
  /** the site only lets people in */
  | "robots"
  | "still"
  | "late"
  | "broke"
  | "offline"
  | "many"
  | "busy";

/** What the form tells the character. */
export type Told =
  | { t: "typed" | "press" }
  /** called off before it was done */
  | { t: "drop" }
  | { t: "sent"; host: string }
  | { t: "step"; step: Step; progress: number }
  /** a small picture of the page, scrolled to y */
  | { t: "shot"; image: ImageBitmap; y: number }
  | { t: "fail"; why: Why };

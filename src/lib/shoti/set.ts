/** The things that stay through the whole bake, and where they stand. */
import type { P } from "../sack/draw";
import { GROUND, type Node } from "./stage";

/** the middles of the four letters */
export const LETTERS = [-700, -488, -266, -66];
export const LETTER_BOX = [334, 371];
/** how high the middle of a letter's box is when it stands on the table */
export const LETTER_Y = GROUND - 110;
/** the top of the three low letters */
export const LETTER_TOP = GROUND - 209;
export const BOWL: P = [240, GROUND - 85];
export const BOWL_SIZE = [380, 183];
/** the middle of the bowl's mouth */
export const MOUTH_Y = GROUND - 142;
/** the top of the heap of flour in the bowl */
export const PILE_TOP: P = [BOWL[0], GROUND - 212];

const INSIDE: Node = {
  name: "inside",
  cel: "inside",
  box: [0, -130, 560, 440],
};
/** how far the front of the bowl's rim is below the middle of the bowl */
export const LIP = -46;
/** The bowl in layers, back to front, so that things can go into it. They move as one. */
export const bowlNodes = (
  pile: boolean,
  { at = BOWL, over = false } = {},
): Node[] => [
  {
    name: "bowl",
    box: [...at, ...BOWL_SIZE],
    origin: [50, 95],
    inside: [
      { name: "bowl-back", art: "bowl-back", box: [0, 0, ...BOWL_SIZE] },
      ...(pile
        ? [
            {
              name: "pile",
              art: "pile",
              box: [0, -83, 290, 112],
              origin: [50, 88] as [number, number],
            },
          ]
        : []),
      ...(over ? [] : [INSIDE]),
      { name: "bowl-front", art: "bowl-front", box: [0, 0, ...BOWL_SIZE] },
      // dough that has risen over the rim is in front of it
      ...(over ? [INSIDE] : []),
    ],
  },
];
/** The letters as they stand once the flour has settled on them. */
export const dustedLetters = (shift = 0): Node[] =>
  LETTERS.map((x, i) => ({
    name: "letter",
    art: `letter-${i + 1}-floured`,
    box: [x + shift, LETTER_Y, ...LETTER_BOX],
    origin: [50, 77],
  }));
/** The bowl once it has been turned over. */
export const turnedBowl = (at: P, gone = false): Node => ({
  name: "turned",
  art: "bowl-down",
  box: [...at, ...BOWL_SIZE],
  origin: [50, 93],
  gone,
});
/** where the three loaves lie at the end of the second scene, and how each is turned */
export const ROW: [x: number, tilt: number][] = [
  [1400, 3],
  [1262, -4],
  [1124, 2],
];
export const LOAF_SIZE = [280, 106];
/** where he stands when they are done */
export const BY_THE_ROW = 900;
/** the middle of him when he lies over the heap as an empty cloth, and how far his middle is pushed up */
export const DRAPED: P = [PILE_TOP[0], PILE_TOP[1] + 84],
  DRAPE = -66;
/** the flames in the oven: how far from its middle, and how big */
const FIRE: [number, number][] = [
  [-190, 0.75],
  [-95, 1],
  [0, 1.15],
  [100, 0.95],
  [195, 0.8],
];
export const OVEN_BOX = [900, 482];
/** The oven with its fire, the middle of it at x. Each flame grows as a whole and flickers inside that. */
export const ovenNode = (x: number): Node => ({
  name: "oven",
  box: [x, GROUND - 235, ...OVEN_BOX],
  inside: [
    { name: "kiln", art: "oven", box: [0, 0, ...OVEN_BOX] },
    ...FIRE.map(([dx, k], i): Node => {
      const size = [116 * k, 187 * k];
      return {
        name: "flame",
        box: [dx, 228 - 94 * k, ...size],
        origin: [50, 96],
        inside: [
          {
            name: "flicker",
            art: `flame-${(i % 2) + 1}`,
            box: [0, 0, ...size],
            origin: [50, 96],
          },
        ],
      };
    }),
  ],
});
/** how high the heap stands over the rim of the bowl, with him draped on it */
export const HEAP_HIGH = BOWL[1] + LIP - DRAPED[1] - 1.5 * DRAPE - 14;
/** how wide the dough is at the rim for how far it has risen, 0..1 */
export const doughHalf = (grown: number) => 150 + 44 * grown;

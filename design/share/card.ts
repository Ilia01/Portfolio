/** The picture people see when they get a link to the motion sheet. Runs in a browser, see card.mjs. */
import { brush, drawSack } from "../../src/lib/sack/draw";
import { Board, PAL } from "../../src/lib/sack/kit";
import type { Frame, LeapSpec } from "../../src/lib/sack/layout";
import { AIR, LeapFigure, leapPoses } from "../../src/lib/sack/leap";
import { FLOUR } from "../../src/lib/sack/stamp";

const frame: Frame = { k: 1, view: { x0: 0, y0: 0, x1: 1200, y1: 630 } };
const leap: LeapSpec = {
  sc: 1.1,
  x1: 112,
  x2: 985,
  ground: 588,
  sheet: { col: 0, top: 0, row: 0, split: 0, width: 0, size: 0 },
  lift: 0,
};

async function draw() {
  await document.fonts.load("800 100px Sheet");
  const c = document.createElement("canvas"),
    board = new Board(c, frame, 1),
    poses = leapPoses(leap),
    his = new LeapFigure(board, leap, poses),
    { x } = board;
  board.fill("#dceadb");
  x.fillStyle = PAL.ink;
  x.font = "800 240px Sheet";
  x.fillText("Motion sheet", 42, 206);
  brush(
    x,
    Array.from({ length: 30 }, (_, i) => [
      -10 + i * 42,
      594 + Math.sin(i) * 0.8,
    ]),
    5,
    5,
    { drift: 2 },
  );
  his.ghosts(99);
  his.arc(1, 0);
  x.scale(leap.sc, leap.sc);
  drawSack(x, poses[AIR[1] + 18], 90, PAL, { stamp: FLOUR });
  return c.toDataURL("image/png");
}
Object.assign(window, { draw });

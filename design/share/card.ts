/** The picture people see when they get a link to the motion sheet. Runs in a browser, see card.mjs. */
import { brush, drawSack, REST } from "../../src/lib/sack/draw";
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

/** Him on a tab in the browser. Fat lines, because he ends up 16 pixels tall. */
function icon(size: number, round: number) {
  const c = document.createElement("canvas"),
    x = c.getContext("2d")!;
  c.width = c.height = size;
  x.fillStyle = "#cf2a1c";
  x.beginPath();
  x.roundRect(0, 0, size, size, round * size);
  x.fill();
  const sc = size / 128;
  x.setTransform(sc, 0, 0, sc, 60 * sc, 112 * sc);
  drawSack(
    x,
    { ...REST, h: 92, top: 1.02, bottom: 1.1, lean: 3, la: 0.7, ra: 0.5 },
    4,
    PAL,
    { line: size < 100 ? 3 : 1.9 },
  );
  return c.toDataURL("image/png");
}
Object.assign(window, { draw, icon });

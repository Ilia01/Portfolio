import { brush, type P } from "./draw";
import { PAL, PAPER, RULE, type Board, type Ctx } from "./kit";
import type { Frame, Layout } from "./layout";

/** The page he pulls down: ruled paper, and the field he sits on. */

export function paper(b: Board<Frame>, off = 0) {
  const { x, L } = b,
    { x0, x1, y0, y1 } = L.view;
  b.fill(PAPER);
  x.fillStyle = RULE;
  const mid = (x0 + x1) / 2,
    from = Math.floor((y0 - off) / 64) - 1;
  for (let r = from; ; r++) {
    const y = 40 + r * 64 + off;
    if (y > y1 + 10) break;
    if (y > y0 - 5)
      brush(
        x,
        [
          [x0 - 20, y],
          [mid, y + 1],
          [x1 + 20, y],
        ],
        ((r % 6) + 6) % 6 === 0 ? 3.4 : 1.7,
        r + 60,
        { drift: 0.6, from: 1, to: 1 },
      );
  }
}

/** How far the field gives way under him, at any point along it. */
export const give = (at: number, X: number) =>
  Math.exp(-(((X - at) / 150) ** 2));

/** The field and its button. dip is how deep it is pressed, at is where. */
export function field(
  x: Ctx,
  L: Layout,
  dip: number,
  at: number,
  n: number,
  lift?: { at: number; by: number },
) {
  const [bx, by, bw, bh] = L.page.box,
    T: P[] = [],
    B: P[] = [],
    flat: P[] = [],
    up = lift && Math.abs(lift.by) > 0.5 ? lift : undefined;
  for (let i = 0; i <= 48; i++) {
    const X = bx + (bw * i) / 48,
      d = dip * give(at, X);
    flat.push([X, by + d]);
    T.push([
      X,
      by + d - (up ? up.by * Math.exp(-(((X - up.at) / 84) ** 2)) : 0),
    ]);
    B.push([X, by + bh + d * 0.45]);
  }
  const shape = (a: P[], b: P[]) => {
    x.beginPath();
    [...a, ...b.reverse()].forEach((p, i) =>
      i ? x.lineTo(...p) : x.moveTo(...p),
    );
    x.closePath();
    x.fill();
  };
  x.fillStyle = PAL.cloth;
  shape(flat, B.slice());
  x.fillStyle = PAL.ink;
  shape(flat.slice(L.page.cut), B.slice(L.page.cut));
  // the edge picked up, and the dark under it
  if (up) shape(T, flat.slice());
  const s = 9 + (n - (n % 4)),
    end = { from: 1, to: 1 };
  brush(x, T, 5.5, s, end);
  brush(x, B, 7.5, s + 1, end);
  brush(x, [T[0], [bx - 1, by + bh / 2], B[0]], 5.5, s + 2, end);
  brush(x, [T[48], [bx + bw + 1, by + bh / 2], B[48]], 7, s + 3, end);
}

/** The words in the field, for as long as the real ones are not there yet. */
export function labels(x: Ctx, L: Layout, dip: number) {
  const {
      box: [bx, by, bw, bh],
      cut,
      seat,
      prefix,
      label,
    } = L.page,
    y = (size: number) => by + bh / 2 + size * 0.36;
  x.font = `800 ${prefix}px Brush, Sheet`;
  x.textAlign = "left";
  x.fillStyle = "#4f6d58";
  x.fillText("https://", bx + 34, y(prefix));
  x.font = `800 ${label}px Brush, Sheet`;
  x.textAlign = "center";
  x.fillStyle = PAL.cloth;
  x.fillText(
    "Record it",
    bx + (bw * (cut / 48 + 1)) / 2,
    y(label) + dip * give(seat, seat) * 0.8,
  );
}

"use client";

import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  type Ref,
} from "react";
import {
  fills,
  filmFor,
  FPS,
  tracksFor,
  offsetOf,
  styleAt,
  valuesAt,
  type Tracks,
} from "@/lib/motion/play";
import type { Edits, Layer, Motion, Scene } from "@/lib/motion/types";

/** size the recorder keeps drawings at */
const CEL_SCALE = 0.75;

export type StageHandle = { seek: (t: number) => void };

type Props = {
  ref: Ref<StageHandle>;
  scene: Scene;
  edits: Edits;
  selected: Motion | undefined;
  trails: boolean;
  label: string;
};

/** The captured page, rebuilt from one photo per moving element so changed timing can be replayed. */
export function Stage({ ref, scene, edits, selected, trails, label }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const nodes = useRef(new Map<number, HTMLDivElement>());
  const cuts = useRef(new Map<number, HTMLDivElement>());
  const cels = useRef(new Map<number, (t: number) => void>());
  const mouse = useRef<HTMLDivElement>(null);
  const time = useRef(0);
  const tracks = useMemo(() => tracksFor(scene, edits), [scene, edits]);

  const films = useMemo(
    () =>
      new Map(
        scene.layers
          .filter((l) => l.cels)
          .map((l) => [l.id, filmFor(scene, edits, l.id)]),
      ),
    [scene, edits],
  );

  const paint = (t: number) => {
    time.current = t;
    cels.current.forEach((show, id) => show(films.get(id)?.(t) ?? t));
    // the button is down for four frames
    if (mouse.current)
      mouse.current.dataset.down = String(
        scene.by === "click" && t > 0 && t < 4 / FPS,
      );
    for (const l of scene.layers) {
      const el = nodes.current.get(l.id);
      if (!el) continue;
      const s = styleAt(l, valuesAt(l, tracks, t));
      el.style.transform = s.transform;
      el.style.opacity = s.opacity;
      el.style.clipPath = s.clipPath;
      el.style.filter = s.filter;
      const cut = cuts.current.get(l.id);
      if (cut) cut.style.clipPath = s.shape;
      const poses = l.look?.poses;
      if (poses) el.style.setProperty("--pose", `${(-100 * s.pose) / poses}%`);
    }
  };
  useImperativeHandle(ref, () => ({ seek: paint }));
  useLayoutEffect(() => paint(time.current));

  useLayoutEffect(() => {
    const el = box.current!;
    const fit = () => {
      const k = el.clientWidth / scene.width;
      page.current!.style.setProperty("transform", `scale(${k})`);
      page.current!.style.setProperty("--back", String(1 / k));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [scene.width]);

  const kids = (parent: number | null) =>
    scene.layers.filter((l) => l.parent === parent);
  const draw = (l: Layer): React.ReactNode => (
    <Masked key={l.id} layer={l} scene={scene}>
      {trails && selected && !fills(l, scene) && (
        <Trail
          layer={l}
          inside={kids(l.id).filter((k) => k.cels)}
          motion={selected}
          tracks={tracks}
        />
      )}
      <div
        className="ms-layer"
        ref={(el) => {
          if (el) nodes.current.set(l.id, el);
          else nodes.current.delete(l.id);
        }}
        style={{ transformOrigin: `${l.origin[0]}px ${l.origin[1]}px` }}
      >
        <Cut
          layer={l}
          hold={(el) => {
            if (el) cuts.current.set(l.id, el);
            else cuts.current.delete(l.id);
          }}
        >
          {l.cels ? (
            <Cel
              layer={l}
              hold={(show) => {
                cels.current.set(l.id, show);
                show(time.current);
                return () => void cels.current.delete(l.id);
              }}
            />
          ) : (
            <Photo layer={l} />
          )}
          {kids(l.id).map(draw)}
        </Cut>
      </div>
    </Masked>
  );

  return (
    <div
      className="ms-stage"
      ref={box}
      style={{ aspectRatio: `${scene.width} / ${scene.height}` }}
      role="img"
      aria-label={label}
    >
      <div
        className="ms-page"
        ref={page}
        style={{ width: scene.width, height: scene.height }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={scene.plate}
          alt=""
          width={scene.width}
          height={scene.height}
          draggable={false}
        />
        {kids(null).map(draw)}
        {scene.who && (
          <div
            className="ms-mouse"
            ref={mouse}
            style={{
              left: scene.who.rect[0] + scene.who.rect[2] / 2,
              top: scene.who.rect[1] + scene.who.rect[3] / 2,
            }}
          >
            <Mouse />
          </div>
        )}
      </div>
    </div>
  );
}

/** Where the mouse was. Drawn with the same brush as everything else, and as big on a phone as on a desk. */
const Mouse = () => (
  <svg viewBox="-16 -16 48 52" aria-hidden="true">
    <path
      className="arrow"
      d="M.4-.6C.9 7.8.7 15.4 1.3 23.1c2.1-1.6 3.7-3.4 5.8-5.2 1.5 3 2.6 6.1 4.4 9 1.6-.4 3.1-1.1 4.4-2-1.2-3-2.9-5.8-4.1-8.8 2.6-.2 5.2 0 7.8-.5C13.4 10.1 7.1 4.4.4-.6Z"
    />
    <path
      className="tap"
      d="M-4.5-6.2-9-12.4M2.8-7.4l1.6-7.2M-6.6 1.2l-7.3.6"
    />
  </svg>
);

function Masked({
  layer,
  scene,
  children,
}: {
  layer: Layer;
  scene: Scene;
  children: React.ReactNode;
}) {
  const c = layer.clip;
  if (!c) return children;
  return (
    <div
      className="ms-layer"
      style={{
        clipPath: `inset(${c[1]}px ${scene.width - c[2]}px ${scene.height - c[3]}px ${c[0]}px)`,
      }}
    >
      {children}
    </div>
  );
}

/** Holds a layer's own clip-path, which is measured in its own box and not in the page. */
function Cut({
  layer: { box },
  hold,
  shape,
  children,
}: {
  layer: Layer;
  hold?: (el: HTMLDivElement | null) => void;
  shape?: string;
  children: React.ReactNode;
}) {
  if (!box) return children;
  const [left, top, width, height] = box;
  return (
    <div
      className="ms-layer"
      ref={hold}
      style={{ inset: "auto", left, top, width, height, clipPath: shape }}
    >
      <div
        className="ms-layer"
        style={{ inset: "auto", left: -left, top: -top }}
      >
        {children}
      </div>
    </div>
  );
}

function Photo({ layer: { rect, img, look } }: { layer: Layer }) {
  if (look?.poses)
    return (
      <div
        className="ms-pose"
        style={{ left: rect[0], top: rect[1], width: rect[2], height: rect[3] }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={img}
          alt=""
          draggable={false}
          style={{ width: "100%", height: `${look.poses * 100}%` }}
        />
      </div>
    );
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={img}
      alt=""
      draggable={false}
      style={{ left: rect[0], top: rect[1], width: rect[2], height: rect[3] }}
    />
  );
}

/** A canvas from the page, showing whichever drawing was up at the time. */
function Cel({
  layer: { rect, img, cels = [], fine = CEL_SCALE },
  at = 0,
  hold,
}: {
  layer: Layer;
  at?: number;
  hold?: (show: (t: number) => void) => () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const w = Math.round(rect[2] * fine),
    h = Math.round(rect[3] * fine);
  useEffect(() => {
    const x = ref.current!.getContext("2d")!,
      sheet = new Image();
    let up = -2,
      ready = false,
      now = at;
    const show = (t: number) => {
      now = t;
      if (!ready) return;
      let n = -1;
      while (n < cels.length - 1 && cels[n + 1][0] <= t + 0.001) n++;
      if (n === up) return;
      up = n;
      x.clearRect(0, 0, w, h);
      const c = cels[n];
      if (c?.length > 1)
        x.drawImage(sheet, c[1], c[2], c[3], c[4], c[5], c[6], c[3], c[4]);
    };
    sheet.onload = () => {
      ready = true;
      show(now);
    };
    sheet.src = img;
    const drop = hold?.(show);
    return () => {
      sheet.onload = null;
      drop?.();
    };
    // the drawings of a layer never change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [img, at]);
  return (
    <canvas
      ref={ref}
      width={w}
      height={h}
      style={{ left: rect[0], top: rect[1], width: rect[2], height: rect[3] }}
    />
  );
}

/** Repeated exposures of the selected motion, two frames apart: wide gaps mean it is moving fast. */
function Trail({
  layer,
  inside,
  motion,
  tracks,
}: {
  layer: Layer;
  inside: Layer[];
  motion: Motion;
  tracks: Tracks;
}) {
  const i = motion.members.findIndex((m) => m.layer === layer.id);
  if (i < 0 || motion.kind !== "tween" || motion.drawn) return null;
  const start = motion.start + offsetOf(motion, i);
  const count = Math.min(14, Math.max(2, Math.floor((motion.dur * FPS) / 2)));
  return Array.from({ length: count }, (_, n) => {
    const s = styleAt(
      layer,
      valuesAt(layer, tracks, start + (n * motion.dur) / count),
    );
    return (
      <div
        key={n}
        className="ms-layer ms-trail"
        style={{
          transform: s.transform,
          clipPath: s.clipPath,
          filter: s.filter,
          opacity: 0.2,
          ...(layer.look?.poses && {
            "--pose": `${(-100 * s.pose) / layer.look.poses}%`,
          }),
          transformOrigin: `${layer.origin[0]}px ${layer.origin[1]}px`,
        }}
      >
        <Cut layer={layer} shape={s.shape}>
          <Photo layer={layer} />
        </Cut>
        {inside.map((k) => (
          <Cel key={k.id} layer={k} at={start + (n * motion.dur) / count} />
        ))}
        <i
          style={{
            left: layer.rect[0],
            top: layer.rect[1],
            width: layer.rect[2],
            height: layer.rect[3],
          }}
        />
      </div>
    );
  });
}

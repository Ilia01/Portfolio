"use client";

import {
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  type Ref,
} from "react";
import {
  FPS,
  buildTracks,
  offsetOf,
  styleAt,
  valuesAt,
  type Tracks,
} from "@/lib/motion/play";
import type { Edits, Layer, Motion, Scene } from "@/lib/motion/types";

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
  const time = useRef(0);
  const tracks = useMemo(() => buildTracks(scene, edits), [scene, edits]);

  const paint = (t: number) => {
    time.current = t;
    for (const l of scene.layers) {
      const el = nodes.current.get(l.id);
      if (!el) continue;
      const s = styleAt(l, valuesAt(l, tracks, t));
      el.style.transform = s.transform;
      el.style.opacity = s.opacity;
      el.style.clipPath = s.clipPath;
    }
  };
  useImperativeHandle(ref, () => ({ seek: paint }));
  useLayoutEffect(() => paint(time.current));

  useLayoutEffect(() => {
    const el = box.current!;
    const fit = () =>
      page.current!.style.setProperty(
        "transform",
        `scale(${el.clientWidth / scene.width})`,
      );
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [scene.width]);

  const kids = (parent: number | null) =>
    scene.layers.filter((l) => l.parent === parent);
  const draw = (l: Layer): React.ReactNode => (
    <Masked key={l.id} layer={l} scene={scene}>
      {trails && selected && (
        <Trail layer={l} motion={selected} tracks={tracks} />
      )}
      <div
        className="ms-layer"
        ref={(el) => {
          if (el) nodes.current.set(l.id, el);
          else nodes.current.delete(l.id);
        }}
        style={{ transformOrigin: `${l.origin[0]}px ${l.origin[1]}px` }}
      >
        <Photo layer={l} />
        {kids(l.id).map(draw)}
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
      </div>
    </div>
  );
}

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

function Photo({ layer: { rect, img } }: { layer: Layer }) {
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

/** Repeated exposures of the selected motion, two frames apart: wide gaps mean it is moving fast. */
function Trail({
  layer,
  motion,
  tracks,
}: {
  layer: Layer;
  motion: Motion;
  tracks: Tracks;
}) {
  const i = motion.members.findIndex((m) => m.layer === layer.id);
  if (i < 0 || motion.kind !== "tween") return null;
  const start = motion.start + offsetOf(motion, i);
  const count = Math.min(14, Math.max(2, Math.floor((motion.dur * FPS) / 2)));
  return Array.from({ length: count }, (_, k) => {
    const s = styleAt(
      layer,
      valuesAt(layer, tracks, start + (k * motion.dur) / count),
    );
    return (
      <div
        key={k}
        className="ms-layer ms-trail"
        style={{
          transform: s.transform,
          clipPath: s.clipPath,
          opacity: 0.2,
          transformOrigin: `${layer.origin[0]}px ${layer.origin[1]}px`,
        }}
      >
        <Photo layer={layer} />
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

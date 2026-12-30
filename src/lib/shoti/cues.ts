/** The sound cues of the four scenes, and where each scene starts in the one sound file. */
import { SCENES } from "./scenes";
import { FPS, type Cue } from "./stage";

/** silence left between scenes, in seconds */
const GAP = 0.5;

export type SceneCues = {
  name: string;
  start: number;
  frames: number;
  cues: Cue[];
};
export const EVENTS: { fps: number; scenes: SceneCues[] } = {
  fps: FPS,
  scenes: SCENES.reduce<SceneCues[]>((all, s) => {
    const before = all[all.length - 1],
      start = before ? before.start + before.frames / FPS + GAP : 0;
    return [
      ...all,
      {
        name: s.name,
        start: Math.round(start * 1000) / 1000,
        frames: s.frames,
        cues: [...s.cues, { f: s.caption, type: "caption" }]
          .map((c) => ({
            ...c,
            ...(c.v === undefined ? {} : { v: Math.round(c.v * 100) / 100 }),
            ...(c.x === undefined ? {} : { x: Math.round(c.x * 100) / 100 }),
          }))
          .sort((a, b) => a.f - b.f),
      },
    ];
  }, []),
};

# Motion sheet (`/motion`)

Paste a link, get the page's animations written out as an exposure sheet, change the timing, copy the GSAP code.

## How the recorder works

`motion-worker` opens the page in Chromium with the clock replaced. Time moves 1/120 s per step, and after
every step it reads the position, scale, rotation, opacity and clip of each element. The fitter then works out
start, duration and easing from those samples, so it doesn't matter which library made the animation.

`npm test` in `motion-worker` runs 21 animations with known timing (GSAP, Motion, anime.js, CSS, WAAPI) and
checks that the recorder can't reach private addresses. On those 21:

- start is at most 12 ms off
- duration is at most 19 ms off
- the easing curve is at most 0.8% off

Known limits:

- small movements with a long tail can read 8–14% short on real pages
- canvas, WebGL and video aren't measured
- hover, click and drag animations aren't recorded
- a heavy page takes 20–30 s

The worker needs its own server, it can't run on Vercel with the site. Without `MOTION_WORKER_URL` the page says
the recorder isn't online and only shows the two saved recordings.

## The page

The flour sack is the animator and the page is his paper. In the last shot of the film he pulls down a blind,
and that blind is the real page. He lands on the real input.

- The canvas and the CSS share the same numbers: `lib/sack/layout.ts` and `--u` in `motion.css`. Change both.
- There are two stagings, 1600 × 900 and 900 × 1600. They switch at an aspect ratio of 1.1. All cues are on the
  same frames, so they share one soundtrack.
- Red is only for the playhead, progress and edited values.
- First visit plays the whole film (39.7 s, can be skipped). After that it starts from the blind, about 4.5 s.
- With reduced motion there's no film, the page just shows the final picture.
- Sound is off until someone turns it on.

## Rebuilding assets

- `design/ink/make.ts` writes the border and line SVGs with the same brush that draws the character.
- `design/film-sound/sound.py` makes the soundtrack from `events.json`, the film's cue list.
- `design/film-sound/sprite.py` makes the single sounds. The order has to match `NAMES` in `lib/sack/score.ts`.

## Tested

Chromium at 1440, 1920, 820, 390 and 320 px wide, and a phone in landscape. Keyboard, skip, paste, bad links,
playback, editing, replay and reduced motion.

Still to test: Safari, Firefox, real phones, and recording an outside site from the page itself.

# Motion sheet (`/motion`)

Paste a link, get the page's animations written out as an exposure sheet, change the timing, copy the code for GSAP, CSS,
Motion or plain JavaScript.

## How the recorder works

`motion-worker` opens the page in Chromium with the clock replaced. Time moves 1/120 s per step. Whatever moved lately or
was just touched by a script is read on every step (`sampler.js`), the rest takes turns. It reads position, scale,
rotation, skew, 3D, opacity, clip-path, masks, filters, colours, corners, letter spacing, CSS variables, shapes that turn
into other shapes and how much of a line is drawn. Because it reads the page and not the code, it doesn't matter which
library made the animation. Shadow roots are read like the rest of the page.

The network can't be stepped, so while the page waits for something it asked for, its clock waits too: 1.5 s at most for
one answer and 6 s for all of them. Without that a slow page would have moved before there was anything to see.

`analyse.js` turns the samples into movements and `fit.js` finds the easing:

- When no single easing fits, the movement gets cut at its corners and each part is tried on its own. That's how a hop
  comes out as `power2.out` then `power2.in`.
- Things that repeat are found by comparing the samples with themselves a bit later: repeat, yoyo and the wait between.
- What explains one property of an element is tried on its others first. It's also how a fade that got cut off at 1 by
  an elastic ease is recognised.
- A curve with no name is kept as a path, a movement that ends where it began as keyframes.
- Springs come out as stiffness, damping, mass and starting speed.
- Results are rounded to what somebody would have typed, if that fits just as well.
- Between two scenes the clock is wound forward and nobody records. `leaps` says where, and loops are only counted up to
  the first one.

`sheet.js` puts them together: properties that move together, staggers with the order they start in, and a selector that
finds those elements and no others.

### Scroll

The page is scrolled in small steps, so it's known within 45 px where each animation was set off. `triggers.js` then looks
for the simplest ScrollTrigger start that means that place ("top 80%" of the element, of its section, and so on).

After that it goes down the page once more, slowly, and waits at every step until everything rests. Whatever is somewhere
else at every step follows the scroll. Those get scenes of their own, where the rows are pixels: 450 px stand for a
second, so everything that works on time works on them too. Things that lag behind the scroll moved after each jump
before, and how long that took is the `scrub`.

A page with nothing to scroll gets the wheel instead, up to three times.

### Hover and click

At the end the mouse goes to up to three things that look like they'd answer, and up to two more get clicked. What moves
because of it gets a scene of its own. The page has to stay where it is meanwhile: forms aren't sent and links lead
nowhere (a 204 for every new page, because a refused one would put up the browser's error page). Only before the first
scene is a page allowed to send us on, once.

### Frames

Up to four iframes, 60 × 40 px or more, get a clock and a sampler of their own that keep step with the page around them.
Their elements are numbered from `INDOORS` up until the recording is over, then they join the rest.

### Canvases

There are no elements in a canvas, so `drawn.js` listens to whoever draws on it:

- three.js and Pixi announce themselves to their own devtools, and from there the scene can be read by name.
- For other WebGL it's the uniforms, one set per draw call, matrices taken apart.
- For 2D it's the calls: circles, rectangles, lines, texts and images, in the order they're drawn. More than 90 of them,
  or a different number each time, is a crowd, and nobody wants a row for each of those.

What they find goes through the same fitting as everything else, measured against how far each number ever goes. The names
of these properties start with `gl.`. A shader's clock isn't a movement, so numbers that only count up are left out.

The canvas gets filmed as well (`__film`), about 15 pictures a second for up to six canvases and 5 s of work. The sheet
plays those pictures. When there's only one thing on a canvas, changing its time on the sheet changes the film. With more
of them that can't work, and the inspector says so.

### Shut doors

Some sites check for robots. `doorman` in `record.js` knows the usual ones by what's on the page, and then we say so
and leave. The recorder doesn't pretend to be anything else.

### Tests

`npm test` in `motion-worker`, about three minutes:

- `score.js` has 21 animations with known timing (GSAP, Motion, anime.js, CSS, WAAPI) and two chains of moves. Start is
  at most 12 ms off, duration at most 19 ms, the curve at most 0.8%.
- `hard-score.js` has 27 of the things real sites do: loops, clip-paths, blur, 3D, staggers from the middle, pinned
  sections, scrub with a lag. What it says has to match what I typed in `hard.js`, down to "top 80%".
- `round-trip.js` copies the code from that sheet, runs only that on the same page and records it again. Both recordings
  have to move the same on every frame. Once for GSAP, once for CSS.
- `replay.js` plays the sheet the way the page does and holds it against the samples. It takes a link as well:
  `node test/replay.js https://gsap.com`.
- `spots-score.js` is about the awkward places: hover and click, frames, shadow roots, springs, pivots, lists that reuse
  their items, smooth scrolling, View Transitions between two states.
- `canvas-score.js` has six canvases with 14 known movements, and runs the copied code on plain objects.
- `copy.js` copies the code in all four kinds, runs it on the same page and compares every frame.
- `borrow.js` takes 24 moves out of the two built-in recordings, puts them on other elements with the copied code and
  records that. It has to be what the page shows under "On something of yours". Once for each kind of code.
- `rounds.js` has loops with uneven halves, loops that don't fit into whole samples, and a landing that squashes.
- `doors.js` is robot checks, pages that only sound like one, slow data, and pages that try to leave.
- `guard.js` checks that the recorder can't reach private addresses.

Known limits:

- video isn't measured
- a canvas that's drawn somewhere else (a worker, or a frame past the fourth) is only a picture
- crowds of particles play as a film, without numbers
- a View Transition of the whole page is left out, the ones with a name of their own aren't
- dragging isn't recorded
- some sites want a graphics card, and Vercel hasn't got one. They show their fallback, and so does the sheet
- when several elements could have set something off, the trigger is a guess, the place on the page isn't

### Live recording

`/api/motion` records a link inside the site's own Vercel function: `@sparticuz/chromium` brings the browser, and
`motion-worker/live.js` runs it. The answer comes back as one JSON object per line: what it's doing now, small
pictures of the page while it scrolls, the pictures for the sheet, then the sheet itself or the reason there isn't
one. Steps and reasons are listed in `src/lib/motion/steps.ts`, what the page says for each is in `says.ts`.

- A recording gets 66 s. Looking around stops after 40 s, with 11 s of that kept for what follows the scroll, and fitting
  after 14 s. Whatever has been measured by then is shown. A heavy page takes about 45 s. The function itself may run for 300 s, because there can be a line.
- One recording at a time per running copy of the function, up to three people wait their turn, after that it says it's
  busy.
- `playwright-core` and `@sparticuz/chromium` have to be on the same Chromium version (153 now). Update both together.
- Files opened by path have to be listed in `outputFileTracingIncludes` in `next.config.ts`.
- Every request of the recorded page goes through `guard.js`, which only lets public addresses through. Links are
  only accepted from the page itself, 12 an hour per visitor (per running copy of the function).

### Links to recordings

Every finished recording is packed into one file (`pack.ts`, about 0.3 to 3 MB) and put on a shelf (`shelf.ts`): a
private Backblaze B2 bucket through its S3 interface, or the folder in `MOTION_SHELF` when it runs on my machine. Without
either the page works the same, there's just no link to copy. Any other S3 bucket works too.

- `MOTION_BUCKET` is the bucket's full address (`https://s3.<region>.backblazeb2.com/<bucket>`), `MOTION_BUCKET_KEY` and
  `MOTION_BUCKET_SECRET` an application key that can read and write that one bucket.
- The bucket needs a lifecycle rule: hide after 30 days, delete a day later. The page also refuses anything older.
- `/r/<site>-<16 random characters>` opens it. The pages aren't indexed and the files aren't public.
- What was changed on the sheet travels after the `#` (`hash.ts`), so it isn't stored and never reaches the server.

The page is at `motion.iliagoginashvili.com`, `next.config.ts` sends that host to `/motion`.

## The page

The flour sack is the animator and the page is his paper. In the last shot of the film he pulls down a blind,
and that blind is the real page. He lands on the real input.

- The canvas and the CSS share the same numbers: `lib/sack/layout.ts` and `--u` in `motion.css`. Change both.
- There are two stagings, 1600 × 900 and 900 × 1600. They switch at an aspect ratio of 1.1. All cues are on the
  same frames, so they share one soundtrack.
- Red is only for the playhead, progress and edited values.
- First visit plays the whole film (39.7 s, can be skipped). After that it starts from the blind, about 4.5 s.
- With reduced motion there's no film, the page just shows the final picture.
- Sound is on. Browsers keep a page quiet until the first click, tap or key, so it joins in then (`speaker.ts`). Once
  someone turns it off it stays off, on every page.
- A column is one thing on the page. If it does several things one after another they share the column.

### The desk

Everything round the sheet is his furniture, drawn with his brush. The plan is in `design/studio.md`.

- The paper comes off a roller, and the scenes are paper tabs clipped to it.
- The picture hangs from two cords (`hung.tsx`). Another scene rolls it up and lets it down with the new one on it.
- The crank plays the sheet and turns as fast as the speed says.
- The red pencil marks the row that is shown. It can be picked up anywhere on the frame numbers and put down
  somewhere else in the window.
- While a bar is dragged he hangs on the end of it (`helper.tsx`), except under a finger, where nobody would see him.
- Lines only get redrawn while someone is on them. Numbers, code and the dots never move.

### On something of yours

A recorded move can be tried on other elements: four small pages that are always there, or pasted HTML.

- `borrow.ts` takes everything the selected thing does around the same time. Lengths, easings and order stay. Colours,
  sizes and whatever else belonged to the old element stay behind, and the panel says so.
- How far it goes is fitted. What came from outside the window comes from outside here too, everything else goes less
  far on something smaller and never further than it did.
- The copied code is for the chosen selector, and does nothing for people who don't want motion.
- Something that starts when it's seen is held where it starts until then. If that's more than 100 px away from its
  place, the element around it is watched.
- Pasted HTML never leaves the browser. Scripts are taken out, and the frame it's shown in runs none.
- Moves that only change a colour or a size can't be tried, they'd need the old element.

"What I looked at" over the sheet says how wide the window was, how far down the recorder got, and what there was no
time for. While it records, the button says Cancel.

## The shoot

While a page is recorded he films it: a roller screen comes down over the letters, he drags a camera in, cranks, and
pulls the page up on a rope once for each scroll. The picture on the screen is the one the recorder sends after each
step. The plan is in `design/motion-acts.md`.

- `lib/motion/steps.ts` is what the form tells him. `lib/sack/shoot.ts` decides what he does about it. Steps wait
  their turn; when one is waiting he works at 1.4 times the speed and drops the walk back to the camera, and when two
  are waiting everything jumps to where it should be behind a puff of flour.
- What he does at each step is in `takes.ts`, what he does while a step lasts in `pastimes.ts`, the dead ends in
  `ends.ts`, the props in `gear.ts`. `gone.ts` is the two pages for a link that leads nowhere.
- The first picture drops on to the screen out of focus and he turns a knob until it's sharp. After that each
  picture that comes in sends him to the rope. If he can't get there within a second, the page rolls on by itself.
- `follow` puts the camera on a board with wheels and he walks it toward the screen.
- Sent again while a dead end is being cleared, he keeps what's standing and runs back to the screen.
- `settle()` in `shoot.ts` is the one drawing for each step. Reduced motion, a resize and a tab that was away all
  use it.
- The sounds and where they land are in `design/film-sound/shoot-cues.md`.

### The example

"See an example" records my portfolio in front of you, in about 15 s. Nothing is sent: `lib/motion/example.ts` says what
the recorder said that time (camera, open, watch, one scroll, timing) and puts the two pictures together from the
plate and layers in `public/motion/portfolio`. The form passes it on like a real recording, so he does what he always
does. Typing or pasting a link calls it off and he clears the stage. "Go straight to the sheet" skips to the end. With
reduced motion it's a plain link to the sheet.

The times in `example.ts` are set so each step comes just before he's done with the last one. If a take gets longer,
move them, or he'll skip ahead in a puff of flour.

## Between pages

`app/motion/layout.tsx` keeps one canvas on the page across all of `/motion` (`components/motion/blind.tsx`). A click
on a link to another page there pulls a blind down with him on the cord (`lib/sack/blind.ts`), 8 frames. The page
changes once it's covered, and the blind goes up when the new one is there, or after 1.5 s whatever happens. New tabs,
back and forward, links on the same page and reduced motion don't get one.

## Shoti (`/motion/shoti`)

The first example: how shoti bread is made, in four scenes, with the flour sack doing the work. Scrolling changes
the scene.

- GSAP moves the elements, and `Track` in `lib/shoti/stage.ts` holds the same moves so the drawings can ask where
  things are on any frame. He is drawn on twos and stays put between drawings.
- Each scene has a `camera` element that GSAP moves and enlarges; the shots are worked out for the window, so
  phones get their own framing. Canvases are sized for the closest the camera gets.
- When a scene is over he pushes the picture up from below, so it's plain there is more (`nudge.ts`). `#plain` leaves
  that out, and the flour between scenes, for recording.
- Scene lengths and cues live in `lib/shoti/scenes`. After changing them, rebuild the sound (below) and record again.

To record it, with the site running on port 3000:

```
cd motion-worker
node scripts/sample.js http://localhost:3000/motion/shoti#plain https://motion.iliagoginashvili.com/shoti shoti \
  '{"intro":9.2,"stay":9.2,"quiet":1.6,"drawings":".scene canvas","touch":[0,0]}'
```

`drawings` keeps every new drawing on those canvases and packs them into one picture per canvas. Build the site
again afterwards, the page has the first recording built in.

## Rebuilding assets

- `design/ink/make.ts` writes the border and line SVGs with the same brush that draws the character, and `sheet.ts`
  the furniture. `grain.py` is the paper grain, the same one the canvases get. Shoti's navy parts have `-navy` on the end.
- `design/letters` makes the `Brush` font and the big words on canvas. It has a README of its own.
- `design/film-sound/sound.py` makes the soundtrack from `events.json`, the film's cue list.
- `design/film-sound/sprite.py` makes the single sounds. The order has to match `NAMES` in `lib/sack/score.ts`.
- `design/film-sound/props.py` makes the props and what he does with them, out of recordings. Same rule, `PROPS`.
- `node design/share/card.mjs` draws the picture for shared links.
- `design/shoti/art.mjs` renders the still pictures. `events.mjs` writes `events.json` from the scenes, and
  `sound.py out.wav out.mp3` makes the soundtrack from it out of the recordings in `clips`. Copy the mp3 to
  `public/motion/shoti/shoti.mp3`. `verify.py out.wav` checks loudness, silences and that every cue is on time.
- `design/shoti/story.md` is what happens in each scene, and why.

## Tested

Chromium at 1440, 1920, 820, 390 and 320 px wide, and a phone in landscape. Keyboard, skip, paste, bad links,
playback, editing, replay and reduced motion. Shoti also without JavaScript and with the sound file missing.

Still to test: Safari, Firefox and real phones.

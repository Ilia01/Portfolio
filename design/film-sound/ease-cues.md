# Sounds on the easings page and for the reactions

Every cue is a call to `score.hit` with a name from `lib/sack/score.ts`. Frames are at 24 a second and counted from
the first frame of a performance, for a move that lasts 1 s. A longer or shorter move shifts everything after the
start by the difference. The number in brackets is the volume the cue is played at.

Where a cue falls is worked out from the drawing, in `lib/sack/ease/*.ts`: a landing sounds on the frame his feet
touch, a twang on the frame he turns round.

## The eleven made for this

They are at the end of `LIST` in `props.py`, after the 36 that were there, so nothing before them moved.

| Name                                   | Used for                                                                          | Made from                                                                                                                                                       |
| -------------------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `snatch`                               | Pulled off his feet when a move is made much shorter                              | A whoosh played fast, under two pieces of cloth                                                                                                                 |
| `board`                                | circ: the board on the pipe                                                       | The saw-bench motor, band-passed and run up and down in speed, sawing for the grain, wood taps for the joins and one for the lip                                |
| `whump`                                | expo.out: into the flour                                                          | The soft heavy impact with its top taken off, a step in snow, and powder settling                                                                               |
| `far`                                  | expo.in: the firework going off out of sight                                      | A firework bang with nothing above 1100 Hz, and two fainter copies after it                                                                                     |
| `scrabble`                             | Feet going round at the start of a dash, slipping behind the cart and on the band | Six footsteps on carpet, 58 ms apart, played fast                                                                                                               |
| `watch`                                | Looking at his watch when a move is made much longer                              | The metal click, higher, and a clock tick                                                                                                                       |
| `blow`, `tick`, `hood`, `cough`, `rub` | Not used on this page                                                             | A breath through a high-pass, one clock tick, two slow cloths and dropped leather, two puffs of cloth with a muffled punch, four scratches on paper slowed down |

## What plays where

| Name               | Used for                                                                                                         | Action lasts | Sound                                                                                      |
| ------------------ | ---------------------------------------------------------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------ |
| `belt`             | none: the conveyor, from the first frame                                                                         | 60 frames    | A rubber belt on rollers. Steady hum with a soft tick about four times a second. No start. |
| `sigh`             | none, half way along. expo.inOut when the rocket has stopped. Waiting too long                                   | 10 frames    | Air let out of a cloth bag. Falls in pitch.                                                |
| `creak`            | sine and bounce.out: the plank as he leans to look down. circ: the lip of the pipe                               | 8 frames     | One short creak of wood under weight.                                                      |
| `rope`             | sine: the frame he swings off, or catches it                                                                     | 24 frames    | Hemp rope taking a load, then the whoosh of one swing. Peak about a third of the way in.   |
| `boing1`           | sine.out: the jump for the rope                                                                                  | 3 frames     | Already there.                                                                             |
| `flop`             | sine.in: he lands on his front. Sitting down when a move is too long                                             | 3 frames     | Already there.                                                                             |
| `skid`             | sine.in after the flop. back when the heels go in. Quietly for a foot slipping behind the cart or on the band    | 10 frames    | Two rubber heels on a floor.                                                               |
| `land`             | Feet on a plank or a deck: sine, circ, power when he jumps on. Every hit of bounce.out, quieter each time        | 3 frames     | A full sack dropped from knee height.                                                      |
| `grunt`            | power.in and inOut: the first lean on the cart                                                                   | 6 frames     | Effort, mouth shut.                                                                        |
| `strain`           | power: just before it moves. elastic: pulling the band tight                                                     | 12 frames    | Already there.                                                                             |
| `wheels`           | power: when the cart first moves. circ: the board                                                                | 24 frames    | Small hard wheels on wood. Speeds up or slows down with the cart, so a loop won't do.      |
| `tap`              | A foot put down at the end: power.out, back                                                                      | 2 frames     | Already there.                                                                             |
| `fuse`             | expo: from the start until it reaches the powder                                                                 | 24–34 frames | Fizzing, getting a little louder. Has to stop dead when the next sound starts.             |
| `rocket`           | expo.in and inOut: the frame it catches                                                                          | 14 frames    | A firework going up: a crack, then a tearing whoosh that leaves to the right.              |
| `cannon`           | expo.out                                                                                                         | 4 frames     | A dull boom with some air in it. More comic than loud.                                     |
| `step`             | power.out: the foot that kicks off. back: up on his toes before he goes, and a foot put down when he has stopped | 2 frames     | One light footstep.                                                                        |
| `spring`           | bounce.in and inOut: with the two hardest take-offs, under `bounce`                                              | 3 frames     | The trampoline's springs.                                                                  |
| `bounce`           | bounce.in and inOut: every time he comes down on the mat. expo.out: into the flour                               | 2 frames     | A sack on a trampoline mat.                                                                |
| `shrug`            | bounce.inOut: upside down under the shelf. Waiting for a late start                                              | 8 frames     | Cloth lifted and dropped. Barely there.                                                    |
| `twang`            | elastic: once at full volume where the band lets go hardest, and at 0.3 or less on every other turn              | 3 frames     | A thick rubber band let go.                                                                |
| `rush`             | elastic: the frame his feet leave the ground                                                                     | 6 frames     | Already there.                                                                             |
| `bang`             | elastic.in: fetched up against the post                                                                          | 2 frames     | Something soft and heavy into wood that doesn't give.                                      |
| `smoke`            | expo.in: the firework giving up, out of sight                                                                    | 10 frames    | A pop and steam leaving.                                                                   |
| `clank`            | power.in: the cart coming to grief out of sight, before a wheel rolls back                                       | 4 frames     | Metal on metal, once.                                                                      |
| `wobble`           | elastic.out and inOut: standing at the post, still swaying                                                       | 14 frames    | Already there.                                                                             |
| `click`            | Looking at his watch when a move has been made much longer                                                       | 2 frames     | A stopwatch button.                                                                        |
| `flap`             | Shaking himself after being yanked. The bow                                                                      | 5 frames     | Already there.                                                                             |
| `thud`             | The title: he lands after his hop                                                                                | 2 frames     | Already there.                                                                             |
| `boing1`, `boing2` | A finger on the big letters                                                                                      | 4 frames     | Already there.                                                                             |

## Where they fall

| Easing        | Timed part starts | Cues                                                                                                                                             |
| ------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| none          | 25                | belt 0 (0.6), sigh 41 (0.6)                                                                                                                      |
| sine.in       | 26                | creak 14 (0.5), rope 26, flop 53, skid 54 (0.7)                                                                                                  |
| sine.out      | 16                | boing1 13 (0.6), rope 16, land 44 (0.7)                                                                                                          |
| sine.inOut    | 26                | creak 14 (0.5), rope 26, land 54 (0.7)                                                                                                           |
| power2.in     | 22                | scrabble 11 (0.8), grunt 12 (0.7), scrabble 18 (0.8), strain 20 (0.6), wheels 27 (0.8), land 54 (0.6), clank 59 (0.5), shrug 67 (0.5)            |
| power2.out    | 20                | step 20, wheels 21 (0.8), tap 46 (0.5)                                                                                                           |
| power2.inOut  | 22                | scrabble 11 (0.8), grunt 12 (0.7), scrabble 18 (0.8), strain 20 (0.6), wheels 24 (0.8), land 40 (0.6)                                            |
| expo.in       | 22                | fuse 2 (0.7), rocket 34, far 54, shrug 63 (0.5)                                                                                                  |
| expo.out      | 26                | fuse 1 (0.6), cannon 26, whump 51, shrug 62 (0.6)                                                                                                |
| expo.inOut    | 22                | fuse 2 (0.7), rocket 34, sigh 46 (0.5)                                                                                                           |
| circ.in       | 24                | creak 13 (0.4), board 30 (0.8)                                                                                                                   |
| circ.out      | 6                 | board 0 (0.8), land 35 (0.6)                                                                                                                     |
| circ.inOut    | 24                | creak 13 (0.4), board 30 (0.8), land 53 (0.6)                                                                                                    |
| back.in       | 16                | step 7 (0.5), scrabble 33 (0.8), shrug 58 (0.5)                                                                                                  |
| back.out      | 7                 | scrabble 7 (0.8), skid 10, step 35 (0.4)                                                                                                         |
| back.inOut    | 16                | step 7 (0.5), scrabble 25 (0.8), skid 29, step 44 (0.4)                                                                                          |
| bounce.in     | 24                | bounce 24 (0.84), spring 24 (0.5), bounce 26 (0.64), bounce 30 (0.57), bounce 39, spring 39 (0.5)                                                |
| bounce.out    | 24                | creak 12 (0.4), land 33, land 42 (0.67), land 46 (0.75), land 48 (0.35)                                                                          |
| bounce.inOut  | 24                | bounce 24 (0.4), bounce 27, spring 27 (0.5), land 45, land 48 (0.2), shrug 61 (0.7)                                                              |
| elastic.in    | 12                | strain 2 (0.6), rush 23 (0.7), twang 26 (0.12), twang 30 (0.12), twang 33, twang 38 (0.5), bang 44 (0.7)                                         |
| elastic.out   | 30                | strain 2 (0.6), scrabble 5 (0.7), scrabble 12 (0.7), twang 30, rush 30 (0.7), twang 34 (0.24), twang 37 (0.12), twang 41 (0.12), wobble 60 (0.5) |
| elastic.inOut | 30                | strain 2 (0.6), scrabble 5 (0.7), scrabble 12 (0.7), twang 32 (0.3), twang 35 (0.3), rush 36 (0.7), twang 40, twang 45 (0.12), wobble 60 (0.5)   |

The other three powers use the same sounds as power2. `wheels` moves with the frame the cart first gets going, which
is later the higher the power.

In the race everything is played at 0.6 of these volumes. A curve of your own and `back` share the same cues: `step`
9 frames before a standing start, `skid` where he brakes hard, `tap` 4 frames after he stops.

## Reactions on the sheet

Played at 0.6, panned a little to the right, where the strip is.

| Change           | Cues, in frames from the start of the reaction                                       |
| ---------------- | ------------------------------------------------------------------------------------ |
| much shorter     | twang 6 (0.7) as he is pulled, flap 3 frames after he arrives (0.7)                  |
| much longer      | click at 40% of the move (0.5), sigh at 60% (0.7), flop at 66% (0.6)                 |
| starts later     | shrug two thirds through the wait (0.6), then `step`, `skid` and `tap` as for `back` |
| another easing   | the cues of that easing's strip, starting up to 9 frames before the timed part       |
| back to original | flap 9 (0.4)                                                                         |

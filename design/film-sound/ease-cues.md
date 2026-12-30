# Sounds on the easings page and for the reactions

Every cue is a call to `score.hit` with a name from `lib/sack/score.ts`. Frames are at 24 a second and counted from
the first frame of a performance, for a move that lasts 1 s. A longer or shorter move shifts everything after the
start by the difference. The number in brackets is the volume the cue is played at.

Where a cue falls is worked out from the drawing, in `lib/sack/ease/*.ts`: a landing sounds on the frame his feet
touch, a twang on the frame he turns round.

## What each one should be

| Name               | Used for                                                                           | Action lasts | Sound                                                                                      |
| ------------------ | ---------------------------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------ |
| `belt`             | none: the conveyor, from the first frame                                           | 60 frames    | A rubber belt on rollers. Steady hum with a soft tick about four times a second. No start. |
| `sigh`             | none, half way along. expo.inOut when the rocket has stopped. Waiting too long     | 10 frames    | Air let out of a cloth bag. Falls in pitch.                                                |
| `creak`            | sine and bounce.out: the plank as he leans to look down. circ: the lip of the pipe | 8 frames     | One short creak of wood under weight.                                                      |
| `rope`             | sine: the frame he swings off, or catches it                                       | 24 frames    | Hemp rope taking a load, then the whoosh of one swing. Peak about a third of the way in.   |
| `boing1`           | sine.out: the jump for the rope                                                    | 3 frames     | Already there.                                                                             |
| `flop`             | sine.in: he lands on his front. Sitting down when a move is too long               | 3 frames     | Already there.                                                                             |
| `skid`             | sine.in after the flop. back.out and back.inOut when the heels go in               | 10 frames    | Cloth dragged on a dry floor, quick, fading out.                                           |
| `land`             | Feet on a plank or a deck: sine, circ, power when he jumps on. First hit of bounce | 3 frames     | A full sack dropped from knee height. Low, dead, no ring.                                  |
| `grunt`            | power.in and inOut: the first lean on the cart                                     | 6 frames     | Effort, mouth shut.                                                                        |
| `strain`           | power: just before it moves. elastic: pulling the band tight                       | 12 frames    | Already there.                                                                             |
| `wheels`           | power: when the cart first moves. circ: the board                                  | 24 frames    | Small hard wheels on wood. Speeds up or slows down with the cart, so a loop won't do.      |
| `kick`             | power.out: his foot on the ground                                                  | 2 frames     | A flat slap and a scrape.                                                                  |
| `tap`              | A foot put down at the end: power.out, back                                        | 2 frames     | Already there.                                                                             |
| `fuse`             | expo: from the start until it reaches the powder                                   | 24–34 frames | Fizzing, getting a little louder. Has to stop dead when the next sound starts.             |
| `rocket`           | expo.in and inOut: the frame it catches                                            | 14 frames    | A firework going up: a crack, then a tearing whoosh that leaves to the right.              |
| `cannon`           | expo.out                                                                           | 4 frames     | A dull boom with some air in it. More comic than loud.                                     |
| `pile`             | expo.out: into the flour                                                           | 6 frames     | A soft whump, and something like sand settling after it.                                   |
| `step`             | back.in and inOut: up on his toes before he goes                                   | 2 frames     | One light footstep.                                                                        |
| `spring`           | bounce.in and inOut: each time he leaves the trampoline                            | 3 frames     | A trampoline spring: metal, short, pitch rising with how hard.                             |
| `bounce`           | bounce.out: the second, third and fourth hit                                       | 2 frames     | The `land` sound, lighter and higher.                                                      |
| `shrug`            | bounce.inOut: upside down under the shelf. Waiting for a late start                | 8 frames     | Cloth lifted and dropped. Barely there.                                                    |
| `twang`            | elastic: every time he turns round at the end of the band. Yanked by a short move  | 3 frames     | A thick rubber band plucked. Played quieter for the smaller turns.                         |
| `rush`             | elastic: the frame his feet leave the ground                                       | 6 frames     | Already there.                                                                             |
| `wobble`           | elastic.out and inOut: standing at the post, still swaying                         | 14 frames    | Already there.                                                                             |
| `knock`            | elastic.in: fetched up against the post                                            | 2 frames     | Wood hit by something soft and heavy.                                                      |
| `click`            | Looking at his watch when a move has been made much longer                         | 2 frames     | A stopwatch button.                                                                        |
| `flap`             | Shaking himself after being yanked. The bow                                        | 5 frames     | Already there.                                                                             |
| `thud`             | The title: he lands after his hop                                                  | 2 frames     | Already there.                                                                             |
| `boing1`, `boing2` | A finger on the big letters                                                        | 4 frames     | Already there.                                                                             |

## Where they fall

| Easing        | Timed part starts | Cues                                                                               |
| ------------- | ----------------- | ---------------------------------------------------------------------------------- |
| none          | 25                | belt 0 (0.6), sigh 41 (0.6)                                                        |
| sine.in       | 26                | creak 14 (0.5), rope 26, flop 53, skid 54 (0.7)                                    |
| sine.out      | 16                | boing1 13 (0.6), rope 16, land 44 (0.7)                                            |
| sine.inOut    | 26                | creak 14 (0.5), rope 26, land 54 (0.7)                                             |
| power2.in     | 22                | grunt 12 (0.7), strain 20 (0.6), wheels 27 (0.8), land 54 (0.6)                    |
| power2.out    | 20                | kick 20, wheels 21 (0.8), tap 46 (0.5)                                             |
| power2.inOut  | 22                | grunt 12 (0.7), strain 20 (0.6), wheels 24 (0.8), land 40 (0.6)                    |
| expo.in       | 22                | fuse 2 (0.7), rocket 34                                                            |
| expo.out      | 26                | fuse 1 (0.6), cannon 26, pile 51 (0.8)                                             |
| expo.inOut    | 22                | fuse 2 (0.7), rocket 34, sigh 46 (0.5)                                             |
| circ.in       | 24                | creak 13 (0.4), wheels 30 (0.8)                                                    |
| circ.out      | 6                 | wheels 0 (0.8), land 35 (0.6)                                                      |
| circ.inOut    | 24                | creak 13 (0.4), wheels 30 (0.8), land 53 (0.6)                                     |
| back.in       | 16                | step 7 (0.5)                                                                       |
| back.out      | 7                 | skid 10, tap 35 (0.5)                                                              |
| back.inOut    | 16                | step 7 (0.5), skid 31, tap 44 (0.5)                                                |
| bounce.in     | 24                | spring 24 (0.8), 26 (0.6), 30 (0.6), 39 (1)                                        |
| bounce.out    | 24                | creak 12 (0.4), land 33 (1), bounce 42 (0.7), 46 (0.7), 48 (0.3)                   |
| bounce.inOut  | 24                | spring 24 (0.4), 27 (1), land 45 (1), bounce 48 (0.2), shrug 61 (0.7)              |
| elastic.in    | 12                | strain 4 (0.6), rush 24 (0.7), twang 26 (0.3), 30 (0.3), 33 (0.9), 38, knock 44    |
| elastic.out   | 18                | strain 4 (0.6), rush 18 (0.7), twang 22 (0.7), 25 (0.3), 29 (0.3), wobble 48 (0.5) |
| elastic.inOut | 18                | strain 4 (0.6), twang 20, 23, 25, 28, 33 (0.3), rush 26 (0.7), wobble 48 (0.5)     |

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

## Sounds I wanted and didn't have

- A whip or a snatch for being yanked. `twang` stands in.
- A skateboard on a ramp for circ. It uses `wheels`, which is the cart.
- The firework going off out of sight after expo.in. Nothing plays there now.
- Arms going round while he teeters in back.out.
- elastic.inOut has four loud twangs within eight frames. With the real recording that may be too many, and the
  volumes in `band.ts` will want another look.

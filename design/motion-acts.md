# The sack does more

Plan for the next version of the motion sheet. Only the motion site (`motion.iliagoginashvili.com`), nothing on the
portfolio.

The film and Shoti are full of acting. The tool in between isn't. This puts him to work in the four places where
something is happening anyway: the wait, the easings, the edits and the errors.

## Order of work

1. The recorder says what it's doing as steps, sends a picture of the page after each one, and says why it failed.
2. The shoot: what he does while a page is being recorded.
3. The dead ends: one short gag for each way it can go wrong.
4. `/easings`: every easing, acted out.
5. Reactions to edits on the sheet.
6. Recordings get a link of their own that lasts 30 days, and edits travel in the link.
7. Sounds for all of it, from recordings.
8. Every line of text read out loud once more. Then all checks, then live.

## Rules

- Timeline, numbers and code stay calm. He never moves next to something being read unless the visitor caused it.
- Colours are the ones in `PAL`. Red only for the playhead, progress and edited values. Everything he leaves behind
  is blue pencil.
- Same brush, same drawing style, on twos. Props have weight: he leans before they move, and they stop after him.
- Every gag has a setup, one idea and an end. If it needs a caption it isn't clear enough.
- A performance never holds up the page. When the recorder is ready, he finishes in under a second.
- Nothing repeats exactly. Loops have at least three variations.
- With reduced motion there's one still drawing for each step, and the text says the rest.

## The shoot

The top edge of the field is the floor. A roller screen hangs above the picture and a film camera on three legs is
kept off to the right. What's on the screen is the real page: the recorder sends a small picture every time it gets
somewhere, so he is filming what is actually being filmed.

Wide: screen left of the middle, about 700 × 438 in stage units, camera right of it, looking left. Tall: screen
across the top, camera under its right corner.

| Step           | He                                                                                                                                                                                                                                                 | It loops with                                                   |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| sent           | jumps, hangs on the bar of the roller screen and rides it down in front of the letters. Lets go, it swings. The address is pencilled on it.                                                                                                        |                                                                 |
| line           | stands behind whoever is ahead of him: pencil drawings of himself, one for each place. They shuffle up when one leaves.                                                                                                                            | looks round the one in front, sits down, stretches an ear       |
| camera         | drags the camera in backwards, two heaves, heels sliding. One leg folds. He kicks it straight.                                                                                                                                                     | wipes the lens, tightens a screw, blows off dust                |
| open           | pulls the cord. The countdown from old film reels runs on the screen, the hand going round.                                                                                                                                                        | taps a foot, leans to look behind the screen                    |
| watch          | the page drops on to the screen. He puts his head under the cloth, ears out at the sides, and cranks. Film comes out of the back and piles up on the floor.                                                                                        | changes ear, peeks out, cranks faster                           |
| scroll, n of m | runs to the rope beside the screen and pulls the page up to the next picture, then back to the camera. First time by hand. Second time he hangs his whole weight on it. Third time the rope takes him up with it. Fourth time he pulls lying down. | cranks, as in watch                                             |
| timing         | sits on the edge of the field in the pile of film, holds a strip up to the light and clicks a stopwatch.                                                                                                                                           | next strip, counts on his ears, loses his place and starts over |
| done           | the screen snaps up, the letters are back, he goes out of the top with the film trailing after him. The flour comes.                                                                                                                               |                                                                 |

The film on the floor is the progress bar people actually watch. The red line under the field stays as it is.

## The dead ends

| Why                           | Gag                                                                                               |
| ----------------------------- | ------------------------------------------------------------------------------------------------- |
| `empty` nothing typed         | lifts the edge of the field and looks under it                                                    |
| `link` not a link             | bends down to read it, straightens up, slowly shakes his head                                     |
| `private` private address     | walks behind the screen, gets shoved back out, dusts himself off                                  |
| `closed` the page didn't open | the countdown sticks. He tugs the cord and the screen rolls him up with it, spins, drops him      |
| `still` nothing moved         | he cranks, the page just hangs there. He walks up and prods it. Looks at us, shrugs with his ears |
| `late` took too long          | the pile of film has buried him, one ear comes out and drops                                      |
| `broke` recording broke       | the crank comes off in his hand. He tries to put it back. A spring jumps out of the camera        |
| `offline` no connection       | follows the cable off to the side and comes back holding the end of it                            |
| `many` too many in an hour    | the camera is smoking. He fans it with an ear                                                     |
| `busy` the line is too long   | the line goes out of the picture. He gets a chair                                                 |

After each one the screen rolls up and the letters come back, so another try starts clean. The text always says what
to do next.

Two pages use the same drawings: a recording whose link has run out (he looks at an empty nail and the pale patch
where a drawing hung) and a page that doesn't exist (he unrolls the screen, there's nothing on it, he looks behind).

## The easings

GSAP has a curve tool and easings.net has a table of curves. Neither tells you how an easing feels. Here he does each
one with something that really moves like that, at exactly the timing of the curve.

Everything between A and B follows the easing to the frame. The acting is what he does with the rest of him.

| Easing    | He                                                                                                                                  |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `none`    | stands on a conveyor belt with his arms folded, carried past at the same speed the whole way                                        |
| `sine`    | swings on a rope. `inOut` is a whole swing, `in` the way down, `out` the way up                                                     |
| `power`   | on a cart. A dial from 1 to 4 for how hard. `in`: leans on it until it goes. `out`: one kick, then it rolls to a stop               |
| `expo`    | `in`: sits on a firework watching the fuse, then he's gone. `out`: out of a cannon, into a pile of flour                            |
| `circ`    | the curve is a quarter of a circle, so it's a quarter pipe. `in`: tips over the lip and drops. `out`: rolls up and hangs at the top |
| `back`    | `in`: takes a run-up the wrong way first. `out`: can't stop in time, teeters past the line and steps back                           |
| `bounce`  | falls in from above and bounces. `in` is a trampoline, small hops that turn into a big one                                          |
| `elastic` | tied to a post by one ear with a rubber band. Let go, he shoots past and wobbles                                                    |

Then a race: up to four of him on four tracks with different easings, same start, same length. And one for your own
curve: drag the handles or paste a `cubic-bezier()`, and he does whatever it says.

The page is one long sheet, a strip for each family, the name in big letters he can lean on. At the top all the curves
are laid out small, like a contact sheet, and jump to their strip. Each strip has in / out / inOut, how long it takes,
the curve with a red dot on it, and the code for GSAP and for CSS.

## On the sheet

He already mirrors the move that's selected. When someone changes it:

- much shorter: gets yanked, arrives stretched, shakes it off
- much longer: goes along, runs out of patience, looks at a watch, sits down on the way
- later start: waits, looks at us, goes
- a different easing: does it with the prop from the easings page if there's room, otherwise with the same body language
- back to the original: a small bow

Once for each change, only after the hand has let go, and never for longer than the move and a second more.

## Links

A recording is one packed file: the sheet, then all its pictures. It gets a name nobody can guess and is deleted
after 30 days. The link to it is `/r/<site>-<id>`. What the visitor changed goes in the part after `#`, so it never
reaches the server.

## How the text should sound

Like me explaining it to a friend who also makes websites. Short, plain, contractions. Says what to do next. No
slogans, no exclamation marks, no dashes in place of commas, no lists of three for rhythm, nothing that would fit on
any other site. If a line can go, it goes.

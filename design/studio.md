# The studio

The film and the recording happen in a place: a wall, a floor, a screen on cords, a rope, a camera, film on the floor.
Then the sheet opens and the place is gone, there's a web page with inked borders. This is the plan for making all of
`/motion` that one place. The rest of my portfolio stays out of it.

## The place

His studio, seen from the side, the way the film and the recording already draw it. Every page is a spot in it.

| Page               | What it is                                                                                                                                  |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Front              | The blind he pulls down, with the field and the button he lands on                                                                          |
| Recording          | The screen, the camera and the heap of film                                                                                                 |
| The sheet          | The same screen, hung higher. Under it his bench with the crank, next to it the exposure sheet hanging off a roller, as long as the film is |
| How to read this   | A practice sheet he pinned up, with him leaping next to it                                                                                  |
| Easings            | The rehearsal floor. The reels hang on nails at the top, every easing has a stage                                                           |
| Shoti              | The set. Keeps its own colours                                                                                                              |
| Shared link        | The sheet, with a note about whose it is                                                                                                    |
| Gone, no such page | A bare nail, a bare screen                                                                                                                  |

## Rules

1. Whatever can be touched is an object, inked with the brush that draws him. No CSS boxes, no browser checkboxes,
   sliders or arrows.
2. The big words are drawn too: outlines of the lettering with his edges, and they give when he lands on them.
3. Small text, numbers and code are set in type. The dots on the sheet are measurements, they stay exact.
4. Things rest. A line only gets redrawn on twos while it's under the mouse, has the focus or is being held.
5. Nobody waits. A control works the moment it's pressed, what he does about it comes after or alongside. A page change
   takes 0.35 s at most to cover.
6. Red is the playhead, progress and whatever the visitor changed.
7. Keyboard, screen readers and reduced motion work as before. With reduced motion everything is a still drawing.
8. Phones get the same objects with less around them.

9. Everything runs on the film's clock: 24 frames a second, a held line redrawn on twos. No fades, no smooth slides. CSS
   transitions get `steps()`, anything done in code goes through `drawn()`.
10. The paper grain goes over everything he's in, and every page. A prop gets the same line, shade and wobble he has.
11. Before something new goes live, put a picture of it next to a frame of the film. If you can tell which is older, it
    isn't done.

## What each thing turns into

**Everywhere** (`components/motion/ink`)

- Button: a block of ink with a brushed edge. Gives when pressed. A choice out of several is the same block, filled in
  with a few strokes.
- Link: a brush stroke under it, drawn again when the mouse gets there.
- Field: a slip of paper in an inked frame. Number fields get pulled up and down as well as typed in.
- Checkbox: a box he ticked with the pencil. Slider: a pencil on a line. Select: a slip with a drawn arrow.
- Code: a slip on a nail with a torn edge. Copying tears it off, and a new one is under it.
- Headline: drawn letters.
- Pointer: a pencil over the sheet.

**The sheet**

- After a recording the screen he filmed stays hanging and turns into the preview. He clears the camera away and pulls
  the sheet down off its roller.
- The preview hangs on its cords and sways when it's hit. The cord next to it is for the next place on the page: he
  pulls, the picture changes the way it does while recording.
- Play is the crank on the bench. It turns as long as it plays, at the speed that's picked.
- The playhead is a red pencil lying across the paper. It can be taken and moved, and he rolls it when it plays.
- The names on top are paper tabs clipped on the roller. The one that's picked is pulled down a bit.
- When a column is dragged he holds on to its other end. On letting go he does what he does now (`react.ts`).
- The address of the page is drawn big, and he can knock a letter over.

**Front and recording**: the field, the button and the links from the kit. "See the film" goes up on top, it's hard to
find now. So is what he does while recording: whoever only looks at the examples never sees it. The examples get opened
by him as well: he hangs the picture on the screen and pulls the sheet down.

**Easings**: buttons, fields, sliders, code and headlines from the kit. The reels hang on nails. The race gets a starting
line and a bell. Everything is there, it only has to be drawn.

**Shoti**: sound button and links from the kit, in its own colours.

**Between pages**: he pulls the blind down, the next page is behind it.

**Sounds**: paper, pencil, crank, rope, nail and blind are recorded already. Each control gets one, quiet, and never two
at once.

## Order

1. The kit: strokes, buttons, fields, code slips, drawn letters.
2. The sheet.
3. Front, easings, gone, shoti, page changes.
4. How to read this, footer, share picture, icon.
5. Everything together: phone, keyboard, reduced motion, sound, speed. Then live.

## Done when

- On a picture of any part of any page nothing looks like it comes from a browser.
- Dragging a column, playing and scrolling stay at 60 frames a second on a middling laptop, 6 ms of drawing at most.
- Every control works with the keyboard and has a name. Text has a contrast of 4.5 or more.
- The recorder's tests still pass, and nothing got slower to use: no control answers later than it does now.

## Last read

When everything stands: go through all of it once more and take out whatever doesn't sound or look like me. Page text,
labels, errors, what screen readers get, the drawings, comments, notes, commits. The same for any animation that's added
or changed afterwards, before it goes live.

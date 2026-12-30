# Letters

`src/app/motion/brush.woff2` is Sheet lettered by hand: the same heavy condensed letters, gone over the way he would
paint them. Edges bow and swell a little, the ends of strokes sit slightly askew, corners fill with ink, and now and
then one runs dry at one end. It is a real font, so headlines stay text.

Every glyph takes exactly the room it takes in Sheet (advances, kerning, ligatures, figures of one width), so swapping
the two moves nothing.

## Making it

```
python -m venv venv && venv/bin/pip install fonttools brotli shapely numpy uharfbuzz
venv/bin/python design/letters/build.py outlines sheet.json
motion-worker/node_modules/.bin/esbuild design/letters/paint.ts --bundle --platform=node --outfile=paint.cjs
node paint.cjs sheet.json painted.json
venv/bin/python design/letters/build.py font painted.json
venv/bin/python design/letters/check.py
```

- `build.py outlines` takes the outlines out of `sheet.woff2`.
- `paint.ts` goes over them. The unevenness is `wobble()` and the dry streaks are `brush()` from
  `src/lib/sack/draw.ts`, the same that draw him. Change the amounts there.
- `build.py font` merges what overlaps, writes `brush.woff2` and both `type.json` (the words the canvas draws, set
  with the font so they land on the real headline).
- `check.py` compares every character and every pair with Sheet. It has to print "all as wide as Sheet".

## What's in it

- Everything Sheet has up to U+02FF, its punctuation, and arrows to the sides (Sheet only has up and down). Stacked
  Vietnamese accents and combining marks are left to Sheet, which comes next in `--display`.
- Letters and figures are painted three times. `calt` (on by default) sees to it that a letter never gets the painting
  it had one, two or three letters back. Spaces and punctuation start it over, so a word looks the same wherever it is.
- `ss02` moves every letter on to its next painting, `ss03` to the one after. `ss01` leaves them. Stepping through the
  three boils a word:

  ```css
  @keyframes boil {
    0% {
      font-feature-settings: "tnum", "ss01";
    }
    33% {
      font-feature-settings: "tnum", "ss02";
    }
    66% {
      font-feature-settings: "tnum", "ss03";
    }
  }
  .word {
    animation: boil 0.25s steps(1) infinite;
  }
  ```

  `font-feature-settings` replaces what is inherited, so `"tnum"` has to be repeated. With `"calt" 0` the three are the
  plain sets.

- The streaks are 8 to 15 units wide. Under about 24px they are thinner than a quarter of a pixel and don't show.

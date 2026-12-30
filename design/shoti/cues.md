# Shoti: sound cues

One track per scene, written to `events.json` by `node design/shoti/events.mjs`. A cue is
`{ f, type, v?, x?, n?, i? }`: frame (24 a second, the frame of contact), type, weight 0 to 1, place from -1 (left)
to 1 (right), length in frames for anything that lasts, and which one of several.

## What happens

1. **Flour.** The four letters land. He heaves the bowl in in two pushes and a shove; it gets away from him and
   knocks the last letter straight. He hops on the rim, then on top of the letter. He tips: nothing, then a trickle.
   He looks into himself, shakes twice, nothing. One big shake, a held silence, the flour slides up inside him and
   drops out in one lump. It hits the bowl, which squashes and rocks three times. The cloud closes over the picture
   and thins; the empty cloth floats down on to the heap.
2. **Dough.** The dough rises under the cloth in three breaths. He wakes, peers down, slides off, breathes in and
   pops back into shape. He grabs the dough and hauls it out in four skidding steps; the bowl is dragged after him.
   A held, trembling silence. The bowl lets go: the dough whips over him and slaps down, the bowl turns over in the
   air, lands on its rim, rattles and lies still. Two more slaps.
3. **Oven.** He trots along the row taking each loaf on his head; the oven comes in. Three jumps, three slaps on the
   wall. The loaves puff up and brown one after another. He leans in, the middle one drops on his head, the fire
   jumps and he runs out with a corner alight, flaps it, blows it out. The other two come off the wall on to his
   head.
4. **Home.** He trots home, stops by the sign, looks both ways, tiptoes behind the last two letters and gets down
   with the loaves in his lap. A held silence, then a crunch: the letter in front of him jolts, flour jumps off its
   top and crumbs fly out. He chews, leans out to look, goes back, scuttles along behind the sign, bites again
   behind the second letter, scuttles back and walks out. He sees us, tucks the last crumb away, gulps. The last
   letter falls over at his feet and he jumps.

## Types

| type    | what                                                                   |
| ------- | ---------------------------------------------------------------------- |
| letter  | a big letter lands on the table, or falls over on it (i = 0 to 3)      |
| push    | the clay bowl sliding on the table (n)                                 |
| bump    | the bowl knocks against a letter                                       |
| step    | one soft cloth footstep; v is low on tiptoe                            |
| hop     | he leaves the ground                                                   |
| land    | he comes down                                                          |
| look    | a quick turn of cloth                                                  |
| cloth   | any other movement of cloth: a wind-up, a sag, a slide (n when long)   |
| clunk   | clay knocked: his weight on the rim, the bowl coming down on its edge  |
| tip     | he tips himself over the bowl                                          |
| trickle | a thin run of flour (n); with v 0.1, one last speck                    |
| shake   | one shake of the sack; v 1 is the big one                              |
| slide   | the whole load sliding up inside the sack (n)                          |
| drop    | the load leaves him                                                    |
| fwump   | the load hits the bowl                                                 |
| creak   | something straining: the bowl hanging on its edge, dough, a letter (n) |
| rock    | the bowl comes down after a rock, v falling                            |
| cloud   | the flour cloud spreading over the picture (n)                         |
| settle  | flour coming down out of the air, or off a letter that was jolted (n)  |
| drift   | the empty cloth floating down (n)                                      |
| rise    | the dough swelling, one per breath (n)                                 |
| wake    | he starts awake                                                        |
| inhale  | he breathes in (n)                                                     |
| pop     | he pops back into shape; a loaf comes off the oven wall                |
| grab    | cloth takes hold of dough, or of a loaf                                |
| stretch | dough pulled longer and tighter (n)                                    |
| skid    | feet slipping on the table (n when long)                               |
| tremble | everything held taut and shaking (n)                                   |
| snap    | the dough comes free of the bowl                                       |
| whip    | dough through the air (n)                                              |
| slap    | dough slaps flat on the table or on the oven wall                      |
| spin    | the bowl in the air, then rattling on its rim (n)                      |
| oven    | the oven coming in, heavy clay (n)                                     |
| fire    | the fire burning (n)                                                   |
| bake    | a loaf puffs up                                                        |
| crackle | crust browning; with n, his corner burning                             |
| hat     | a hot loaf lands on his head                                           |
| flare   | the fire jumps                                                         |
| singe   | a hiss; with n, the smoke after                                        |
| blow    | he blows the flame out                                                 |
| tock    | a baked loaf lands on the pile, crusty and hollow                      |
| steam   | steam off the loaves (n)                                               |
| crunch  | a bite of crust                                                        |
| crumb   | crumbs scattering on the table (n)                                     |
| gulp    | swallowing the evidence                                                |
| caption | a line of text comes up                                                |

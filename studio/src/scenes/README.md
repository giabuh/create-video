# Scene templates (`studio/src/scenes`)

A scene template is a ready-made, reusable scene with several layouts. A storyboard uses it as a motion layer:
`{"component": "scene/<Id>", "props": {"layout": "...", ...}}`. Read this file, `../kit/CATALOG.md` and one existing
template (`OpeningLine/`) before building a new one. Nothing else is needed.

## Folder contract
`<Id>/` (PascalCase, unique) holds exactly two files; a folder counts only when it has both.
- `index.tsx`: `export default defineScene({component, schema, ownsExit: true})`. The zod schema has `layout: choice(...)` over the layout
  ids of `meta.json`, media as `media(...)` props (never a file name in code), and `...itemsAtShape` when the text has parts. Titles in the schema are Vietnamese.
- `meta.json`: `id`, `title`, `ideaTypes` (ids from `idea-types.json`), `useWhen`, `avoidWhen`, `needs` (`footage` | `image` | `none`), `formats`
  (`doc`, `ngang`), `seconds` [min, max], `layouts` [{id, title}], `example` (props for the preview clip; `"@A"` / `"@B"` are the two sample photos). Design facts only, no status.
- `shared.tsx` (this folder; import from it, never copy a helper into a template). Text: `useFitLines` / `useFitItems` (size that fits,
  never under the floor), `useRows` (landscape joins the lines on one row), `twoRowWidth`, `displayType`, `LH`. The one emphasised phrase:
  `splitMark`, `firstMarked`, `Marked` (`stroke` for an accent fill), `markStroke`, `emphasisType`, `markedWords` + `runsOf` (word by word).
  Time: `useSpringAt`, `spreadTimes` (item starts without voice timing), `clamp`. Parts: `Chip` + `useLabelSize` (lead-in label),
  `Backdrop` (cover footage with a slow move; its credit is off, so always render `MediaCredit` next to it or web media loses its
  attribution), `PageFootage` (footage under a paper page, to the frame's sides and bottom, with its credit). `index.ts` is generated.

## Token rule
Colours, fonts, radius, stroke and motion timing come only from `useStyle()` (`../styles`): `s.color.*`, `s.font.*`, `s.shape.*`, `s.motion`
with `enterAt` / `exitAt`. No hex or rgb literal, no font family name, no import of `motion/style.ts`, no palette copied from `studio/src/videos/*`.
A test lints every `.tsx` under this folder for this. If a look needs a value the style does not have, add a token to `VideoStyle`
(`../styles/index.ts`) and to every style file. Sizes are fractions of `useKit().short` or of the fitted font size, never fixed pixels.

## Binding taste rules (the creator rejected every look that broke one)
1. Real footage stays the hero: it fills the frame or most of it, cover-fit, with a slow move. Never a letterboxed landscape clip in a vertical frame, never a small thumbnail.
2. Surfaces under text are light (`surface`, `ground`, `accent`; every style keeps its accent light enough for ink) or absent. No dark panel,
   no scrim or shade over footage: white text on footage carries its own text shadow and sits where the footage is calm (`OpeningLine` low).
3. No small white card with small grey text, and no fake app-UI panel. Type is large: aim for 8-11% of the short
   side, and nothing under the floor (2.6%, `useFitLines` and `FitText` enforce it).
4. Text stays inside `<Content>` (clear of platform UI and the caption band) and clear of heads and faces. A template cannot see
   faces, so its layouts must put text in different places (top, bottom, side) and take `focusX` / `focusY`.
5. Captions are white: whatever lies under the caption band must be footage, not paper.
6. Every layout has its own entrance, never a plain fade or slide and never one used so far (template: its two layouts):
   OpeningLine: lines rising out of masks; strips unrolled from the left. KeyStatement: a line opening into a band; a sheet sliding in
   with lines coming into focus. StepFlow: a flap dropped like a departure board; a rail drawn through popping stops. PointList: cards
   dealt from the right; checks drawn in boxes. ProofShot: a label stamped on; viewfinder corners locking then a typed line. ActionCall:
   a dot stretching into a pill; a colour flooding in from a corner. BigNumber: digits rolling in a tile with a label drawer; an outlined
   numeral filling like a gauge. SideBySide: a second picture sliding in and pushing the first along, tabs opening out of the seam; pictures rolling down like
   blinds with texts assembled from slats. SourceQuote: a card inflating out of its quote disc, wide then tall; words inked one by one.
   ConceptNote: a tag swung down on a hinge, brackets parting to open a panel; a pen loop drawn round a term, bars wiping across lines.
   PlaceTime: markers dropped from above, plates printed beside them in halftone dots that grow and merge; a clock hand sweeping round a marker to uncover its
   row. OfferLine: a tag lowered on a string, swinging like a pendulum; a spinning seal that lines burst out of.
7. One emphasised phrase per scene at most (`mark`), shown in the style's emphasis face.
8. Both formats (1080x1920 and 1920x1080) unless `formats` says otherwise; branch on `area.width > area.height`.

## Still-check loop (do not skip: tests cannot judge a look)
1. Regenerate the registry: `cd tools && python3 -m reel.scenes_index`, then `cd studio && npx tsc --noEmit`.
2. Write the sample props to a file, e.g. `/tmp/p.json`:
   `{"group":"scene","name":"<Id>","style":"sang","seconds":4,"format":"doc","props":{...meta.example,"layout":"<id>"}}`
3. Render stills at the start, settled and end of the clip (frames 10, 80, 114 of a 4 s clip), for each layout and for `"format":"ngang"`
   too, one render at a time: `cd studio && npx remotion still Sample <out>.png --frame=<n> --props=/tmp/p.json --log=error`
4. Open every still and fix what you see: overflow or clipped diacritics (test "Ở", "ễ", "ậ"), weak hierarchy,
   text over a face, type that shrank because a line is too long, an entrance identical to another layout.
   Also try one long line and a missing `mark`: nothing may overflow. Check one still under every style (`"style"`: ids in `../styles/styles.json`).
5. Render the clips (`node tools/samples.mjs --only scene/<Id> --force`) and look at a contact sheet of each:
   `python3 .claude/skills/ffmpeg-skill/scripts/look.py "samples/scene/<Id>~<layout>~sang.mp4" -o <sheet>.png`
6. Run `uv run --with pytest --with pillow python -m pytest tools/tests/test_scenes_index.py -q`. Delete scratch stills.
A new template enters the library as pending (`scene-library.json` at the repo root, managed by `tools/scenes.py`); only the creator's word makes it accepted.

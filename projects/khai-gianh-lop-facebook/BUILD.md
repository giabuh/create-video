# Build brief (shared by every scene worker)

Video: landscape 1920x1080 course-promo ad, template `free`, 30 fps. Project `projects/khai-gianh-lop-facebook`.
Components live in `studio/src/videos/khai-gianh-lop-facebook/`.

## Read first (only these)
- `studio/src/videos/khai-gianh-lop-facebook/STYLE.md` (the look, the one card style, the type scale, the signature)
- `studio/src/videos/khai-gianh-lop-facebook/style.ts` (tokens `K`, colours `C`, type `T`, `POSE`, `poseAt`, `useSpringK`)
- `studio/src/videos/khai-gianh-lop-facebook/parts.tsx` (`Stage`, `Card`, `Eyebrow`, `Rise`, `Pop`, `Mark`, `Post`, `PostAt`, `Calendar`)
- `studio/src/videos/khai-gianh-lop-facebook/Feed.tsx` = the finished reference scene: copy its structure (schema with `itemsAtShape`, `useFontsLoaded`, `itemTime`, poses).
- `studio/src/kit/CATALOG.md` (kit API: `useKit`, `FitText`, `Footage`, `enterAt`, `itemTime` …)
- Your scene's entry in `projects/khai-gianh-lop-facebook/storyboard.json` (find by `id`): its `say`, `notes` and the props it passes. The schema you write MUST accept exactly those props.

## Rules
- Replace the stub file `<Name>.tsx` (export `<Name>Schema` zod object + `<Name>` component). Edit ONLY your own file. Do not touch `parts.tsx`, `style.ts`, `index.ts`, the storyboard, or other scenes. If you need a helper, put it inside your own file.
- THE TRAVELLING POST: your scene must START with the post exactly at the pose the previous scene ends on and END at the pose given in your task (use `PostAt` + `poseAt` with `POSE.*`; never invent new poses). This is what makes cuts seamless — get it exact.
- Time every reveal to spoken words: `itemTime(itemTimes, i, fallback)` with the storyboard `itemsAt` order. Post moves take 0.5–0.8 s.
- Taste (tasteskill rules adapted to video): one card style (`Card` / the `Post`), type only from `T`, flat grounds (`Stage`; scrims only over footage), equal left/right margins on `useKit().content` (x 96..1824, y 54..896; bottom band below 896 is for captions — keep ALL text and cards above y 896), one hero per moment, one yellow highlight per scene, no caption under pictures, no violet, no emoji, no logos of Facebook/Zalo. Not everything may fade-up identically: give the scene one distinct hero move.
- Footage arrives via props (`media()` schema) and renders through `<Footage src from? focus?>` inside a designed frame (radius 28) or full-bleed with a navy scrim. Never a letterboxed clip. Keep faces uncovered.
- Every text via `FitText` or a fixed-width box you checked on a still. Size floor 28 px.
- No new ad facts: text comes from props only.

## Done
1. `cd studio && npx tsc --noEmit` passes (report only errors in your file; others may be mid-edit).
2. Render stills of your scene (frames listed in your task) with
   `cd studio && npx remotion still Reel ../projects/khai-gianh-lop-facebook/preview/<id>-<frame>.png --frame=<n> --props=../projects/khai-gianh-lop-facebook/render-props.json`
   and LOOK at each: no overflow, nothing under y 896 except captions, nothing cropped, faces not covered, post pose matches the hand-off.
   Fix and re-render until clean. Do not render the full video.
3. Testing cadence: run only tsc + your stills; no full test suite.

## Report (≤ 10 lines)
`TASK: <Name>` / `STATUS: done|blocked` / what the scene does beat by beat / still paths / anything you could not make work.

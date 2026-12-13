# Scene Kit Style Rules (Bespoke Videos)

Read `studio/src/kit/CATALOG.md` (not the kit source) before coding. Default template for new vertical videos is `free`.

## 1. Style First
- Before writing any scene component, write `studio/src/videos/<slug>/STYLE.md`:
  1. Type system (display + body + size floor >= 2.6% of short side).
  2. Palette derived from `brands/<brand>/brand.json`.
  3. Shape language (corners, strokes, shadows) and one surface texture.
  4. Motion token values (`enter`, `exit = enter/2`, `stagger`, ease curve, spring).
  5. Caption style (template `free` sits captions on the platform safe bottom automatically).
  6. Sound plan (music mood, SFX accents).
  7. One **signature idea** carried through the video (e.g. drawn marker ring, stamp, notebook card). Check `docs/style/concepts.md` — never reuse the signature idea from this brand's previous video.
- Write `studio/src/videos/<slug>/style.ts` exporting `export const K = makeTokens({...})` plus palette/surface helpers. Every component of the video imports `K` from `./style` — never invent ad-hoc springs or durations.
- Render one style frame first, inspect it, and fix any issues before building the rest of the scenes. Reuse it on revisions.

## 2. Composition & Scene Form
- **One hero per moment:** one focal subject or headline at a time; supporting elements step back.
- Match scene form to the spoken idea:
  - **Proof** (real classroom, student practice, real result) -> full-bleed or framed **footage**.
  - **Mechanism or steps** (process, comparison, checklist, ad mockup) -> **full-stage motion** (`media: []`, `position: "full"`).
  - **Place or offer** (location, hotline, schedule) -> **footage with one information element**.
- Keep all readable text, CTAs, and logos inside `<Safe>` / `<Content>` (above the caption band). Use `FitText` so text never overflows or drops below the size floor.
- Tag purely visual bleeding typography with `role="decorative"` (never hide real information behind it).

## 3. Timing & Media
- Time reveals to spoken words with `itemsAt` / `itemTimes` (`itemsAtShape`, `itemTime`) — never guess hand-typed seconds.
- Media file names always arrive through component props (never hard-coded in `.tsx`) so validation, usage counts, and `mediaMeta` work.
- When using `fit: "cover"` (with `focus: [x, y]`) on scene media, inspect a rendered still to verify subjects are not awkwardly cropped.
- Template `free` has no built-in CTA card: design the closing CTA as the final scene.

## 4. Script Guardrails
The script is written and approved before any scene exists: see `docs/style/playbooks/<kind>.md` and
`docs/style/reel-script.md`. One scene per approved beat, same `id`.

## 5. Banned Defaults
Never ship these patterns (append to this list whenever the user rejects a visual pattern):
- Three equal cards in a row.
- Everything fading up identically.
- A letterboxed landscape clip floating in a vertical 9:16 frame (use `fit: "cover"` with a checked `focus`, or place the clip inside a designed layout with `<Footage>`).
- Small flat white UI cards with small grey text and placeholder grey bars, animated only by pop/fade/slide (rejected 2026-12-13 as "quá xấu, hiệu ứng chưa tốt").

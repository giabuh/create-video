# Scene Kit Style Rules

Read `studio/src/kit/CATALOG.md` (not the kit source) before coding. Default template for new vertical videos is `free`.

## 1. Where scenes come from
New videos are assembled from scene templates under a video style (CLAUDE.md rule 6, `python3 tools/scenes.py find`).
To build a new scene template read `studio/src/scenes/README.md`, which holds the token rule and the binding taste
rules. No per-video STYLE.md, style.ts or style frame. The sections below apply to every scene and to edits of
older videos built from per-video components.

## 2. Composition & Scene Form
- **One hero per moment:** one focal subject or headline at a time; supporting elements step back.
- Card surfaces stay light or transparent. Use contrast appropriate to the underlying footage. Place the card in stable negative space away from faces, hands, products and captions. Check the entire path as footage changes. Vary the entrance, color and layout when the idea changes. Keep the same anchor while explaining a continuous operation. Leave a shot clear if the picture already proves the point.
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
- Fake app-UI mock cards (post card, glass panels, input rows) stacked over darkened or blurred footage (rejected 2026-12-13 as "quá xấu, không thể xem nổi").
- Treating A+ or any earlier video as a house layout. The owner also rejected the previously selected A+ on 2026-12-13. Research fresh visual references and design original cards and motion for the current content.
- Dark card fills, arbitrary placement or a repeated entrance applied to every scene. Keep card backgrounds light or transparent. Vary color, composition, placement and entrance according to the focal subject, available space and spoken cue. Keep the subject visible and the text readable throughout the shot.

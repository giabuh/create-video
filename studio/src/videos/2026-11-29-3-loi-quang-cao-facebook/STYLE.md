# Style: "Review desk" — 3 lỗi quảng cáo Facebook bị từ chối

Subject: knowledge short, "3 lỗi khiến quảng cáo Facebook của người mới bị từ chối". Friendly explainer from Tin Học Sao Việt (brand `demo`), distinct from the course ad ("Studio board"): light paper stage, floating white cards, and a verdict badge stamped on every point. Built on `studio/src/kit` and template `free`.

## Type
- Everything: Be Vietnam Pro 800 (bundled Vietnamese subset), sentence case, 48–118 px, line-height 1.28 so stacked diacritics never clip.
- Numerals (`1`, `2`, `3`, hero `3`): Fraunces 700 (`paperSerif`), warm editorial contrast to the geometric sans.
- Size floor: `floor` from `useKit()` (>= 2.6% of 1080 = 29 px); credit line uses `<Credit>` at floor px, supporting sub-labels >= 38 px, hero headlines 52–118 px. No uppercase, no mono, no negative letter-spacing.

## Palette (derived from `brands/demo/brand.json`, light side)
- `paper` `#F2F5FF` (tint of brand navy)
- `ink` `#0B1530` (brand background: text, plates)
- `royal` `#1E3A8A` (brand primary: numerals, tags)
- `sun` `#FFD400` (brand accent: highlighted phrase on navy plates)
- Semantic verdicts: `no` `#E5484D` (red X, strike, padlock), `yes` `#1F9D6B` (green tick, underline, ringing phone)

## Shape & Texture
- Rounded geometry throughout: hero card 44 px radius, plates and chips pill-shaped, media tiles 44 px radius, soft layered navy shadows (no harsh borders).
- One surface texture: royal dot grid (44 px pitch, 16% opacity) drifting slowly over `paper`, plus two soft corner colour glows.

## Motion Tokens (`style.ts`)
- `K = makeTokens({enter: 0.5, stagger: 0.12, ease: Easing.bezier(0.2, 0.8, 0.2, 1), spring: {damping: 14, stiffness: 170, mass: 0.8}})` (`exit = 0.25`).
- Reveals synced to spoken words via `itemsAt` / `itemTimes` (`itemsAtShape`, `itemTime`).
- Cards breathe gently (±0.8% scale, ±0.2° tilt); cuts only, anchored by the card and verdict badge holding position across scenes.

## Captions & Safe Area
- Template `free` (`FreeCaptions`) places 2-line captions automatically on the TikTok safe bottom (`y <= 1498`), font size 50 px, dark navy box.
- All scene cards, badges, numbered tags, plates, and `<Footage>` credits stay strictly inside `useKit().content` (`x: 54..928`, `y: 192..1267`).

## Sound Plan
- Music: `Raising Me Higher - Ahjay Stelino.mp3`, volume `0.10`, ducked to `0.03` under voice, `fadeOut: 1.5`.
- SFX: volume `0.12` via `Beat` markers timed to spoken words (`whoosh` on new error card, `pop` on key item, `click` on red strike/stamp, `ting` on green fix/tick).

## Signature: THE VERDICT BADGE
One round sticker anchored at the top-right corner of the hero card, paired with a numbered royal tag (`1`, `2`, `3`) at the top-left. It starts as an empty dashed ring until the rule is decided, then stamps on a red X (the mistake) or flips to a green tick (the fix). Error numbers persist across mistake -> fix pairs; in the recap (`s9`) each numbered row gets its own verdict tick on the right; in the closing CTA (`s10`) the badge becomes a ringing green phone over the centre's own classroom footage.

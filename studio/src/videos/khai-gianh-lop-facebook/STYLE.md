# The Travelling Post (khai-gianh-lop-facebook)

Course-promo ad, template `free`, LANDSCAPE 1920x1080 (storyboard `video`), platform youtube safe (5%), caption band 12%.
Audience: sellers who only post on Facebook and have never run an ad. Rules borrowed from tasteskill: one card system,
one heading scale, flat grounds (no gradients except footage scrims), equal left/right edges, real photographs lead,
no caption under pictures, no violet, plain copy.

## Type (one scale, Be Vietnam Pro only; numerals Barlow Condensed 900)
- `T.h1` 104 / 800 / lh 1.02 / tracking -0.02em — one per scene max.
- `T.h2` 68 / 800 / lh 1.08. `T.h3` 44 / 800. `T.body` 34 / 600 / lh 1.35. `T.small` 28 / 700 (floor = 0.026*1080 = 28).
- `T.eyebrow` 26 / 800 / uppercase / tracking 0.12em, colour `muted`.
- Hero numerals (12, 35%, phone) Barlow Condensed 900. Every text block via `FitText` or fixed width with a checked still.

## Palette (from brands/demo/brand.json, used flat)
- `paper` #F3F0E8 (motion ground) · `ink` #0B1530 (text, dark ground) · `navy` #1E3A8A (brand blocks) · `sun` #FFD400 (ONE highlight per scene)
- `card` #FFFFFF · `line` rgba(11,21,48,.10) · `muted` #5B6478 · `no` #E5484D (strike/zero only) · `ok` #1F9D55 (growth only)
- `fb` #1877F2 only inside the post's own UI (like/message chip). No Facebook/Zalo logos.

## Shape & texture
- ONE card style (`Card`): white, radius 28, 1.5 px `line` border, shadow `0 2px 4px rgba(11,21,48,.06), 0 24px 48px -16px rgba(11,21,48,.22)`, padding 40.
- Pills radius 999. Photos inside cards radius 18. Footage frames radius 28 (same as cards).
- Texture: none on cards; the paper ground has one faint 48 px dot grid (ink 5%).

## Motion tokens (`style.ts`)
- `K = makeTokens({enter: 0.45, stagger: 0.08, spring: {damping: 18, stiffness: 170, mass: 0.8}})`, exit 0.225 s.
- Entrances: rise 28 px + fade (cards), spring scale 0.92->1 (stamps, numerals). Never everything identical: each scene has one hero move.
- Reveals on spoken words via `itemsAt`.

## Signature: THE TRAVELLING POST
One seller's post card (`<Post>`: avatar "Shop của bạn", 2-line text, real photo, reactions bar, message chip) is the
through-line. Each scene STARTS with the post exactly where the previous scene ENDED (named poses in `style.ts` `POSE`),
so cuts read as one continuous camera. Calendar "12" bookends the video (hook -> offer). The message chip that reads
"0 tin nhắn" in scene 2 becomes the "Nhắn tin" CTA button in the last scene.

## Captions & safe
Template `free` draws captions in the bottom band; all graphics inside `useKit().content` (x 96..1824, y 54..896).

## Sound
Music `Raising Me Higher - Ahjay Stelino.mp3` (upbeat, less used than Close Up), 0.18, duck 0.05.
SFX: whoosh on post moves, pop on cards, ting on 35% and phone, click on steps, stamp = pop-hard.

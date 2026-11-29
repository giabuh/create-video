# Blueprint + Marker (facebook-thuc-chien-aplus)

Course-promo ad for beginners (Facebook Ads, Bình Dương & Biên Hòa), built on `studio/src/kit` and template `free`.
Look: printed blueprint sheets marked up with a bold yellow marker pen over real classroom footage.

## Type
- Display headlines: Barlow Condensed 900, UPPERCASE, 120–240 px, chalk fill + ink stroke + hard ink shadow.
- Body/UI/tags: Be Vietnam Pro 800, 40–54 px (always >= kit floor `0.026 * short`), fitted with `FitText`.

## Palette (from `brands/demo/brand.json`)
- `ink` `#0B1530` | `royal` `#1E3A8A` | `chalk` `#EEF3FF` | `marker` `#FFD400` (strokes, ring, slider, active underline only) | `mist` `#B9C8F0`.

## Shape & Texture
- Blueprint sheets: royal fill, faint 48 px chalk grid, 5 px chalk border, 24 px radius, hard ink offset shadow (`12px 14px 0 #0B1530`), subtle paper grain (`feTurbulence` 7%).
- Light cards (ad mock, location tags, logo plate): chalk fill with 5 px ink border and hard ink shadow.

## Motion Tokens (`style.ts`)
- `K = makeTokens({enter: 0.45, stagger: 0.07, spring: {damping: 13, stiffness: 210, mass: 0.6}})` (`exit` = 0.225 s).
- Word reveals timed from whisper alignment via `itemsAtShape` / `itemTime`.

## Captions & Safe Area
- Template `free` renders `FreeCaptions` automatically inside the TikTok caption band above safe bottom (`y <= 1497.6`).
- All stage graphics stay inside `useKit().content` (`x: 54..928.8`, `y: 192..1267.2`).

## Sound Plan
- Music: `Close Up - Michael Ramir C.mp3` (volume 0.24, duckTo 0.05, fadeOut 1.25).
- SFX: crisp accents on reveals via `Beat` layers (volume 0.20) so true peak stays well below -1 dBTP.

## Signature: THE MARKER RING
One hand-drawn yellow marker loop carries across every cut: circles `FACEBOOK` -> glides to `BÌNH DƯƠNG` then `NGƯỜI MỚI` -> becomes the audience lasso inside the blueprint sheet -> slider knob expands into a yellow iris wipe -> lands as the bullseye on `THỬ CHIẾN DỊCH` -> carries to the ringing phone on the closing hotline scene.

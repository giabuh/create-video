# A+ poster on bright footage (khai-giang-khoa-hoc-facebook-thuc-chien-voi-ai)

Same craft as the approved A+ ad (`2026-11-29-facebook-thuc-chien-aplus`): no mock UI, no cards, no glass. Big condensed
poster caps set straight on bright, un-blurred classroom/product footage; one yellow marker gesture per idea.

- Type: Barlow Condensed 900 UPPERCASE 110–330 px, chalk `#EEF3FF` fill, ink stroke 6.5% + hard ink shadow
  (`posterStyle`). Body lines Be Vietnam Pro 800 46–50 px with ink stroke (`Line`). Sizes fitted with `posterFit` / `FitText`.
- Palette: ink `#0B1530`, royal `#1E3A8A`, chalk `#EEF3FF`, marker `#FFD400` (strokes, ring, ticks, ticked labels,
  "-35% / học phí" accent, Zalo line), mist `#B9C8F0` (icons).
- Marker vocabulary (`parts.tsx`): `Ring` loop drawn on via stroke-dashoffset around one keyword; `Mark` for arrows,
  underlines and the strike; `Box` chalk checkbox ticked in marker; `PinChip` chalk location plate; `Tag` small yellow
  label; `Badge` round chalk/ink icon badge (sparkle, two people, handset).
- Footage (`Shot`): full-bleed cover, hard cut on the spoken word, 6-frame punch 1.05→1 and slow push 1→1.06. No scrim,
  no blur. Legibility only from a light one-edge ink gradient (`Shade`, optional A+ halftone dots). CTA keeps a moderate
  ink veil like A+.
- Motion tokens: `K = makeTokens({enter: .45, stagger: .07, spring: {damping 13, stiffness 210, mass .6}})`; words punch in
  (spring rise + tilt) on their voice time from `itemsAt`.
- Placement varies: hook centre-low stack, myth top-left staircase with arrows, truth full blueprint sheet, stakes
  checklist top-left + poster bottom, help title top then centre checklist, practice bottom poster + badge top-right,
  opening centre month ring + chips, offer lower-centre -35%, cta centred A+ end card.
- Captions: template `fast-cut` boxed safe captions; all graphics inside `useKit().content`; credits via kit `<Credit>` at
  the content bottom edge.

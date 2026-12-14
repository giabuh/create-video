# Scene Kit Catalog (`studio/src/kit`)

Import everything from `'../../kit'`. Rule: media always arrives through props, never as a file name written in the component.

- `useKit(): Kit` — safe rect (`safe`), caption-free zone (`content`), `short`, `floor` (2.6% short side), `mediaMeta`.
  ```tsx
  const {safe, content, floor} = useKit();
  ```
- `makeTokens(o?): MotionTokens` — per-video motion tokens (`enter`, `exit = enter/2`, `stagger`, `ease`, `spring`), no colours.
  ```ts
  export const K = makeTokens({enter: 0.45, stagger: 0.07});
  ```
- `enterAt(t, at, k, dur?)` / `exitAt(t, end, k, dur?)` — 0->1 ease-in starting at `at`; 1->0 ease-out ending at `end`.
  ```tsx
  const p = enterAt(t, 0.2, K) * exitAt(t, layerSeconds, K);
  ```
- `useSeconds()` — current layer time in seconds (`useCurrentFrame() / fps`).
  ```tsx
  const t = useSeconds();
  ```
- `<Safe>` / `<Content>` — absolute wrapper sized to the platform safe rect or content zone (above caption band).
  ```tsx
  <Content><Stack gap={24}>...</Stack></Content>
  ```
- `<Stack gap row?>` — flex column (or row) container with consistent token spacing.
  ```tsx
  <Stack gap={16} row>{items}</Stack>
  ```
- `<FitText text width height max weight? family? lineHeight? wrap? role? style?>` — shrinks to fit box via `fit.ts`, enforces size floor, optional `data-audit-role`.
  ```tsx
  <FitText text={title} width={content.w} height={160} max={76} role="cta" />
  ```
- `auditRole(r)` — returns `{'data-audit-role': r}` for `'caption' | 'cta' | 'logo' | 'decorative' | 'credit'`.
  ```tsx
  <div {...auditRole('decorative')}>01</div>
  ```
- `itemsAtShape` / `itemTime(times, i, fallback)` — zod schema fragment for voice-timed `itemsAt`/`itemTimes` and safe reader.
  ```tsx
  export const S = z.object({items: lines('Mục'), ...itemsAtShape});
  const at = itemTime(itemTimes, i, i * K.stagger);
  ```
- `<Footage src from? focus? credit? style?>` — cover-fit library image/video tagged `data-media-src`; auto-draws `<Credit>` when `mediaMeta[src].sourceUrl` exists (pass `credit="none"` if placing `<Credit>` yourself).
  ```tsx
  <Footage src={photo} focus={[0.5, 0.3]} style={{height: 640, borderRadius: 24}} />
  ```
- `<Credit src style?>` — draws `Ảnh: <author> · <license>` (or `Nguồn: <publisher>` for a `Quotation` source shot) at floor px tagged `credit` + `data-credit-for`; renders nothing for local footage.
  ```tsx
  <Credit src={photo} style={{position: 'absolute', left: 16, bottom: 16}} />
  ```
- `<SourceShot src delay? style?>` — a source shot (`tools/sources.py shot`, licence `Quotation`) at its own aspect: set the width only, height follows the image. A highlighter draws across `mediaMeta[src].quoteRects` in reading order from `delay` (s, default 0.3), and `Nguồn: <publisher>` sits just below the image, so leave about 2 x `floor` px under it. Use only where the script has a claim on that source (`quotation_unlinked`).
  ```tsx
  <SourceShot src={shot} delay={0.4} style={{width: content.w}} />
  ```

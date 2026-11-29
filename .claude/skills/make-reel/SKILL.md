---
name: make-reel
description: Make or revise a course-promo ad or knowledge-sharing video (research/brief -> style -> bespoke Remotion scenes -> audit -> voice -> render): vertical `free` videos by default, or vertical/landscape `explainer`. Use when the user asks for a reel, ad video, knowledge video, or revision.
---

# Make a video

Follow CLAUDE.md rules. Steps:

0. **Read first:** `brands/<brand>/facts.md` (confirmed facts only), `taste.md`, `pronounce.md`, `wishlist.md`,
   `docs/style/concepts.md`, `docs/style/scene-kit.md`, `docs/style/expert-review.md`, `studio/src/kit/CATALOG.md`.
   - Choose the branch first: **course-promo ad** or **knowledge video**.
   - For a **knowledge video**, also read `docs/style/knowledge-video.md` and write `projects/<slug>/research.md` first (primary sources, original-language quotes, access dates, verbatim vs summarising-tool flag).
   - For `explainer`, also read `docs/style/paper.md` (default look; `docs/style/explainer.md` for `clean`).
1. **Media:** if `inbox/` has files (including web media with `<file>.license.json` sidecars), run `python3 tools/ingest.py`
   and describe the new entries in `library/media-index.json` (`description`, `tags`, `goodRanges`, `visibleText`).
   Run `python3 tools/usage.py` before picking footage: fit beats freshness; among equal fits pick least-used.
   For closing scenes or ad proof, check `visibleText` so no unconfirmed hotline/URL sits on a wall banner.
2. **Brief** (write into storyboard notes): video kind (ad or knowledge), audience, pain, promise/takeaway, proof
   (confirmed facts or `research.md` claims), one concrete closing action; plus template (default `free`), format
   (`explainer` only: 1080x1920 or 1920x1080), target length, voice, brand. Ask once for any missing ad fact; never invent.
   **Music:** always set storyboard `music: {"file": ...}` yourself (user's call 2026-11-21); pick a track that fits the mood
   (least used among equal fits):
   `python3 -c "import json,glob,collections as c;print(c.Counter((json.load(open(f)).get('music') or {}).get('file') for f in glob.glob('projects/*/storyboard.json')))"`.
   No music only when the user asks for it.
3. **Style first:** create `projects/<YYYY-MM-DD>-<slug>/` and write `studio/src/videos/<slug>/STYLE.md` (type, palette,
   shape language, one texture, motion tokens, caption style, sound plan, one fresh signature idea not reused from
   `docs/style/concepts.md`) and `studio/src/videos/<slug>/style.ts` (`export const K = makeTokens({...})`).
   Render one style frame, inspect it, and revise before building the rest of the scenes.
4. **Script & bespoke scene components:** write `projects/<slug>/storyboard.json` (template `free` by default; no top-level
   `cta`, design the CTA as the final scene).
   - Mode A (default): follow script guardrails (hook <= 8 words, one idea per scene, sentences <= 14 words, recap for
     knowledge videos, one closing action). Write one visual concept per spoken idea into the storyboard notes.
     Build components under `studio/src/videos/<slug>/` on `studio/src/kit` (`useKit`, `FitText`, `Footage`, `itemsAtShape`,
     `K` from `./style`). Several components -> dispatch parallel workers, one component each.
     Web-sourced images always render via `<Footage src={...} />` (automatic `<Credit>`). Log missing classroom shots in `wishlist.md`.
   - Mode B: the user dictated script/shots — transcribe faithfully, don't rewrite.
5. **Prepare:** `VieNeu-TTS/.venv/bin/python tools/prepare.py projects/<slug>`. Fix any validation or anchor errors.
   Over `targetSeconds` -> shorten `say` and rerun (only changed scenes re-synthesize).
6. **Audit & self-check:**
   - Run `python3 tools/audit.py projects/<slug>`. Fix every error (`0 lỗi`), answer every warning, and document any waiver
     (`audit.allow` with `reason`) to report to the user.
   - Render one still at the middle frame of each scene (2–3 for heavy-motion scenes, plus every `fit: "cover"` shot) and
     inspect every still.
   - Get a fresh `worker-sonnet` reviewer to check storyboard + still sheet + `audit.json` against `docs/style/expert-review.md`;
     fix findings before rendering.
7. **Render:** render `reel-v<N>.mp4` at full quality (no `--scale`). Run post-render checks (CLAUDE.md rule 7:
   `check.py` + `look.py`, `--platform/--safe tiktok` for vertical, `youtube` for landscape) and fix or report flags.
   Reply in Vietnamese with:
   - the absolute path (and tell the user to check in the app if running);
   - the `audit` line (`audit: <e> lỗi, <w> cảnh báo, <v> miễn`), answers to every warning, and every waiver with its reason;
   - a table (cảnh | lời đọc | hình | motion | giây) and total length;
   - for knowledge videos: claims with links, quotes still needing a human check, and credits (`CREDITS.md`).
8. **Iterate:** apply feedback per CLAUDE.md rule 2; log praise/rejections in `taste.md` (and banned defaults in
   `docs/style/scene-kit.md`) and TTS fixes in `pronounce.md`. Re-run prepare -> audit -> stills -> next `reel-v<N>`.
9. **Approve:** on approval, commit `storyboard.json` (no sync push of the mp4), then update `docs/style/concepts.md`
   (signature/concepts + verdict) and `wishlist.md`. A per-video primitive used well twice -> propose promoting it into
   `studio/src/kit/` (user decides).

## Existing building blocks (`studio/src/motion/*`)

Shared cards remain available for legacy templates or quick helpers (no longer the default way to make a video):
- `Ribbon`, `TwoTier`, `Callout` (verify `targetX`/`targetY` on a still), `PinLabel`, `GlossyPill`, `GiantText`,
  `OfferCard` (`card` | `giant`), `Stamp`, `Checklist` (`steps` | `grid`), `PriceTag` (`slam` | `countdown`),
  `DateBadge` (`slab` | `calendar`), `BarChart` / `LineChart` / `Headline` (`props.source` required).
- When using shared cards: vary `fx` (`none, typewriter, words, pop, scramble, mask, wave`), check `python3 tools/usage.py --motion`
  for least-used combos/transitions, and keep choreographed layers >= 2.5 s at `pace: normal` (or `pace: fast`).
- Legacy templates (`fast-cut`, `story`, `max`, `slideshow`, `split-compare`, `testimonial`) remain untouched; use them
  only when requested. Never switch `config.json` defaults silently.

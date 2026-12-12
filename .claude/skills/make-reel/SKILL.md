---
name: make-reel
description: Make or revise a course ad, a course-introduction video or a knowledge-sharing video (brief -> directions -> approved script -> style -> bespoke Remotion scenes -> audit -> voice -> render): vertical `free` videos by default, or vertical/landscape `explainer`. Use when the user asks for a reel, ad video, course introduction, knowledge, tips or how-to video, or a revision.
---

# Make a video

Follow CLAUDE.md rules. Steps:

0. **Read first:** `brands/<brand>/facts.md` (confirmed facts only), `taste.md`, `pronounce.md`, `wishlist.md`,
   `docs/style/concepts.md`, `docs/style/scene-kit.md`, `docs/style/expert-review.md`, `studio/src/kit/CATALOG.md`.
   - Recognise the video from the request: `kind` = `ad` (course ad), `intro` (course introduction) or `knowledge`
     (tips, sharing, how-to, explanation); `form` = `short` or `long`. Unsure -> ask once. Read
     `docs/style/playbooks/<kind>.md`.
   - For a **knowledge video**, also read `docs/style/knowledge-video.md` and write `projects/<slug>/research.md` first (primary sources, original-language quotes, access dates, verbatim vs summarising-tool flag).
   - For `explainer`, also read `docs/style/paper.md` (default look; `docs/style/explainer.md` for `clean`).
1. **Media:** if `inbox/` has files (including web media with `<file>.license.json` sidecars), run `python3 tools/ingest.py`
   and describe the new entries in `library/media-index.json` (`description`, `tags`, `goodRanges`, `visibleText`).
   Run `python3 tools/usage.py` before picking footage: fit beats freshness; among equal fits pick least-used.
   For closing scenes or ad proof, check `visibleText` so no unconfirmed hotline/URL sits on a wall banner.
2. **Brief** (in `projects/<YYYY-MM-DD>-<slug>/script.json`; the app creates the file with a new project, otherwise create
   it as `{"version": 1, "status": "brief"}`): `kind`, `form`, and `brief` = `audience`, `need` (their pain or
   question), `promise`, `proof` (confirmed facts or `research.md` claims), one closing `action`, `targetSeconds`
   (playbook default unless the user gave a length), `format` (`1080x1920` or `1920x1080`). Ask once for any missing
   ad fact; never invent. Template (default `free`), voice, brand and music stay in `storyboard.json`.
   **Music:** always set storyboard `music: {"file": ...}` yourself (user's call 2026-11-21); pick a track that fits the mood
   (least used among equal fits):
   `python3 -c "import json,glob,collections as c;print(c.Counter((json.load(open(f)).get('music') or {}).get('file') for f in glob.glob('projects/*/storyboard.json')))"`.
   No music only when the user asks for it.
3. **Directions (first stop):** write 2-3 `directions`, each on a different framework of the playbook (`id`, `framework`,
   `hook`, `premise`, `why`), set `status: "directions"`, run `python3 tools/script.py check projects/<slug>`, show the
   directions to the user in Vietnamese and stop.
   - The user picks in chat ("chọn d2") -> `python3 tools/script.py choose projects/<slug> d2`.
   - The message "Tôi chọn hướng ..." comes from the app's button: the choice is already saved, do not run `choose`.
   - Skip this stop only when the user dictated the script or named the direction: set `framework` (`free` for a
     dictated script, transcribed faithfully) and `status: "writing"` yourself, with `directions: []`.
4. **Script (second stop):** write `throughline` (one visual object or idea through the whole video) and `beats`
   (`id`, `role`, `text` in normal spelling, `onScreen`, `visual`; `section` for long forms). One idea per beat.
   - `python3 tools/script.py check projects/<slug>`: fix every error; fix or answer every warning.
   - Get a fresh `worker-sonnet` reviewer to judge the script against `docs/style/script-review.md` (Codex: review it
     yourself); apply the findings; then `python3 tools/script.py reviewed projects/<slug> --by <reviewer> --fixed <n>`
     and `python3 tools/script.py submit projects/<slug>`.
   - Show the script to the user (table: câu | vai trò | lời | chữ trên màn hình | hình | giây, plus the warnings you kept
     and why) and stop. In the app they read it in the "Kịch bản" view.
   - Approval in chat ("duyệt") -> `python3 tools/script.py approve projects/<slug>`. The message "Tôi duyệt kịch bản."
     comes from the app's button: already saved, do not run `approve`.
   - Feedback -> `python3 tools/script.py revise projects/<slug>`, edit, then check, review, `reviewed`, `submit` again.
   - Never write `"review"`, `"approved"` or the `approved` block by hand, and never run `choose` / `approve`
     without the user's word. No style, scene or voice work before the script is approved.
5. **Style first:** write `studio/src/videos/<slug>/STYLE.md` (type, palette,
   shape language, one texture, motion tokens, caption style, sound plan, one fresh signature idea not reused from
   `docs/style/concepts.md`, consistent with the script's `throughline`) and `studio/src/videos/<slug>/style.ts`
   (`export const K = makeTokens({...})`).
   Render one style frame, inspect it, and revise before building the rest of the scenes.
6. **Storyboard & bespoke scene components:** write `projects/<slug>/storyboard.json` (template `free` by default; no
   top-level `cta`, design the CTA as the final scene). One scene per beat with the same `id`; `say` is the beat's
   `text` spelled the way it is read (rule 4), `caption` the normal spelling; copy each beat's `visual` into the scene notes.
   Build components under `studio/src/videos/<slug>/` on `studio/src/kit` (`useKit`, `FitText`, `Footage`, `itemsAtShape`,
   `K` from `./style`). Several components -> dispatch parallel workers, one component each.
   Web-sourced images always render via `<Footage src={...} />` (automatic `<Credit>`). Log missing classroom shots in `wishlist.md`.
7. **Prepare:** `VieNeu-TTS/.venv/bin/python tools/prepare.py projects/<slug>` (it refuses with "Script not approved"
   until step 4 is done). Fix any validation or anchor errors.
   Over `targetSeconds` -> shorten `say` and rerun (only changed scenes re-synthesize).
8. **Audit & self-check:**
   - Run `python3 tools/audit.py projects/<slug>`. Fix every error (`0 lỗi`), answer every warning, and document any waiver
     (`audit.allow` with `reason`) to report to the user.
   - Render one still at the middle frame of each scene (2–3 for heavy-motion scenes, plus every `fit: "cover"` shot) and
     inspect every still.
   - Get a fresh `worker-sonnet` reviewer to check storyboard + still sheet + `audit.json` against `docs/style/expert-review.md`;
     fix findings before rendering.
9. **Render:** render `reel-v<N>.mp4` at full quality (no `--scale`). Run post-render checks (CLAUDE.md rule 7:
   `check.py` + `look.py`, `--platform/--safe tiktok` for vertical, `youtube` for landscape) and fix or report flags.
   Reply in Vietnamese with:
   - the absolute path (and tell the user to check in the app if running);
   - the `audit` line (`audit: <e> lỗi, <w> cảnh báo, <v> miễn`), answers to every warning, and every waiver with its reason;
   - a table (cảnh | lời đọc | hình | motion | giây) and total length;
   - for knowledge videos: claims with links, quotes still needing a human check, and credits (`CREDITS.md`).
10. **Iterate:** apply feedback per CLAUDE.md rule 2; log praise/rejections in `taste.md` (and banned defaults in
    `docs/style/scene-kit.md`, type-wide script lessons in the playbook's "Learned rules") and TTS fixes in `pronounce.md`.
    Small wording changes go straight into `storyboard.json`. A script rewrite goes back to step 4 (`revise`).
    Re-run prepare -> audit -> stills -> next `reel-v<N>`.
11. **Approve:** on approval, commit `storyboard.json` and `script.json` (no sync push of the mp4), then update
    `docs/style/concepts.md` (signature/concepts + verdict) and `wishlist.md`. A per-video primitive used well twice ->
    propose promoting it into `studio/src/kit/` (user decides).

## Existing building blocks (`studio/src/motion/*`)

Shared cards remain available for legacy templates or quick helpers (no longer the default way to make a video):
- `Ribbon`, `TwoTier`, `Callout` (verify `targetX`/`targetY` on a still), `PinLabel`, `GlossyPill`, `GiantText`,
  `OfferCard` (`card` | `giant`), `Stamp`, `Checklist` (`steps` | `grid`), `PriceTag` (`slam` | `countdown`),
  `DateBadge` (`slab` | `calendar`), `BarChart` / `LineChart` / `Headline` (`props.source` required).
- When using shared cards: vary `fx` (`none, typewriter, words, pop, scramble, mask, wave`), check `python3 tools/usage.py --motion`
  for least-used combos/transitions, and keep choreographed layers >= 2.5 s at `pace: normal` (or `pace: fast`).
- Legacy templates (`fast-cut`, `story`, `max`, `slideshow`, `split-compare`, `testimonial`) remain untouched; use them
  only when requested. Never switch `config.json` defaults silently.

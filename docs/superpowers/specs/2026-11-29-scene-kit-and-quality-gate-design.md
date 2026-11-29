# Scene kit and quality gate (design)

Date: 2026-11-29. Status: approved by the user 2026-11-29 ("viết 2 cái chung đi không tách gì hết"). Covers both of
the user's video kinds: course-promo ads and knowledge videos built from web content and images. One plan and one
implementation for everything in this document, no phases. A fuller script framework comes later.

## Intent
The user makes two kinds of video, only through chat with Claude or Codex and never by hand in the Editor: course-promo
ads (classroom footage) and knowledge-sharing videos. Today the drafts come out with clumsy card placement, sometimes
wrong on-screen information, patchy animation, and a rigid "card + footage" shape. The user is not a video editor and
judges by feel; the pipeline itself has to carry the standard, so a first draft is already right and looks designed.

## Evidence this design rests on
- Audit of the current pipeline: cards are placed by hand-set percentages or three fixed bands
  (`studio/src/components/bands.ts`), nothing checks overflow, overlap or safe zones before a render, no code compares
  on-screen text with `brands/<brand>/facts.md`, and motion uses about 14 different spring configs.
- Survey of about 30 agent-video repos (`docs/research/2026-11-29-github-video-repos.md`): the strong ones have the agent
  write bespoke scene code per video on a small shared kit, and measure the rendered layout instead of trusting the agent.
- Spike (2026-11-29, `projects/2026-11-29-spike-engine`): the same 24 s ad built twice. Remotion with bespoke scene
  components (A) and HyperFrames (B) took the same time and looked comparable in stills; B's built-in checks caught 4
  layout errors automatically, A had none and shipped with captions in TikTok's bottom UI zone. The user watched both and
  chose A: "có các card animation như edit video và mô tả cho khách hàng biết", and expects it to suit knowledge videos
  even better.
- Second spike, A+ (`projects/2026-11-29-spike-aplus`): the same ad again, but with a written style and a style frame
  before any scene was built, one signature idea carried through the video, word-timed headlines, cover-fit footage and
  captions inside the safe area. It took about 17 min against 8 for A. The user: "A+ có tốt hơn nhưng tôi vẫn có ưng 1
  số ở A, nói chung A+ được á chốt". So style-first is part of the default workflow.
- Third spike, a knowledge video (`projects/2026-11-29-spike-kien-thuc`, "3 lỗi khiến quảng cáo Facebook của người mới
  bị từ chối", 38.7 s): research from Meta's policy pages with sources, a script, three Wikimedia Commons photos with
  licence files, built style-first. The user: "ok được á sau này sẽ cải thiện thêm". What it exposed: the policy site
  blocks direct fetching, so quotes arrived through a summarising tool and were not checked word for word; the library
  has no place for licence, credit or crop; a stranger's photo was nearly used as if it were the centre's student; and
  the closing classroom footage shows a different hotline and a web address on a wall banner, next to the confirmed
  phone number on screen, which no DOM check can see.
- The approved reel `khai-giang-khoa-hoc-facebook-thuc-chien` v1 shows a phone number and a website that are not in
  `facts.md`. Prose rules alone did not stop it.

## Goals
1. New videos are built from per-video scene components on a shared kit. A scene may be full-screen footage, footage
   with information on it, footage placed inside a designed layout, or a full-stage motion scene, in any order.
2. A gate measures the real rendered layout and blocks a draft that has: text overflowing or clipped, text off canvas,
   text or CTA in the platform UI zones, text blocks overlapping, text too small, or an unconfirmed fact on screen. It
   warns on text shown too briefly, too many words at once and an empty first frame.
3. One motion language: shared tokens and helpers that every new component uses.
4. Claude and Codex get the same written guidance and the same gate.

## Non-goals
- Face or subject detection (user's call 2026-11-29: the footage is classrooms, not a talking head).
- An "edit an existing recorded video" mode. HyperFrames as engine.
- Migrating old projects or deleting the 26 shared motion components and the existing templates.
- A full script and hook framework. The few script rules the spikes used (section 4) go into the skill now.
- Automatic verification of quoted sources, and automatic detection of people or minors in web photos: both stay
  written rules that the agent follows and reports on.
- Editor UI for the new layouts: design changes go through chat. The app keeps previewing and rendering as today.
- OCR of rendered frames; checking the spoken `say` text (numbers there are spelled out for TTS).

## Anti-goals
- A gate the agent can pass silently by switching it off: every waiver is written down and shown to the user.
- A kit that turns into the next fixed catalog. It holds primitives, not finished cards.
- Any visible change to a project that already has an approved render.

## Constraints
- Old projects render pixel-identical: no change to existing templates' defaults, the shared components, or caption
  position for existing templates.
- `VieNeu-TTS/` untouched. Remotion stays at 4.0.544 for every `@remotion/*` package.
- The gate must be usable on the home machine (GTX 1650): target under 90 s for a 30 s video; the builder measures and
  adjusts sampling to meet it.
- Vietnamese text: fitting keeps using the repo's own `fit.ts`.
- One safe-zone table. `.claude/skills/ffmpeg-skill/scripts/_platforms.py` already drives `look.py`/`check.py`
  (TikTok: top 0.10, bottom 0.22, left 0.05, right 0.14). The kit, the gate and the post-render sheet must use the same
  numbers. Today `Captions.tsx:34` pads 0.20 from the bottom, which is why captions land in the shaded zone.

## Approaches considered
- **A. Keep the JSON catalog, add checks.** Cheapest; fixes wrong positions and facts, but the agent still only picks
  from 26 cards, so the shape and the look do not change. Rejected: does not reach "xịn".
- **B. Bespoke scene components per video on a shared kit, with a measuring gate, on Remotion.** Extends what the
  `explainer` template already does to ads. Costs more agent time per video (spike: about 8 min and 150k tokens for
  24 s). **Chosen by the user after the spike.**
- **C. Move to HyperFrames.** Ready-made layout audit and block registry, but the app's preview and render, the
  captions and the voice timing glue would be rebuilt. The spike showed no visual advantage. Rejected.

## Design

### 1. Kit: `studio/src/kit/`
Small, and written to be read through one catalog file (`studio/src/kit/CATALOG.md`) so agents do not open the source.
- **Tokens** (`tokens.ts`): the shape of a video's motion tokens (enter, exit = half of enter, stagger, one ease-out
  curve, one spring) with sensible defaults, and helpers for "0 to 1 starting at t" and "1 to 0 ending at t". Each
  video's style sets its own values; the kit guarantees every component of that video reads the same ones. Seeds: the
  token files of both spikes. Colours come from the brand and the video's style, not from the kit.
- **Layout**: the safe rectangle and a content zone (safe rectangle minus the caption band) available to components as
  values and as wrapper elements; a simple stack with token gaps. The safe fractions arrive in render props, written by
  `prepare.py` from the platform table (vertical = tiktok, landscape = youtube; a storyboard may name another platform).
- **Text**: a text primitive that wraps `fit.ts` (shrink to fit its box, never overflow) and enforces the size floor.
- **Timing**: a helper that turns a word of the scene's `say`/`caption` into seconds for a component, so reveals land on
  the spoken word without hand-typed times (the spike had to pass `times: [0.2, 1.5, ...]` by hand). Uses the word
  timings `prepare.py` already produces for `at`/`until`, with the same behaviour as `at`/`until` when the whisper
  aligner is not installed.
- **Footage inside a layout**: a clip/image primitive a component can place anywhere (framed, split, inset), so a scene
  is not limited to "media underneath, motion on top". Media named in props is validated and counted for usage the same
  way scene `media` is.
- Per-video components keep the existing contract (`studio/src/videos/<slug>/`, zod schema, `defineMotion`); the README
  there is updated to point at the kit. Promotion into the kit follows the existing rule: used well twice, then propose.

### 2. A template for bespoke videos
A new vertical template (working name `free`), one more entry in `studio/src/templates/` on the same `Reel`
composition and `ReelFrame`, so nothing changes for old projects. The storyboard schema gets no new scene type: a
full-stage scene is a scene without `media` and with a `position: "full"` layer, exactly as the spike did. The template has no baked-in gradient, logo plate or
CTA card; captions sit inside the content zone derived from the platform table; the CTA is a scene the video designs.
`explainer` keeps its paper look and gets the same caption/safe-zone source. Scene media gains an optional
`fit: "cover"` with a focus point (default stays contain-over-blur, which exists so students are never cropped by
accident); the agent must look at a still when it uses cover. The A+ spike already added `fit`/`focus` and a captions
`hide` option as opt-in keys (uncommitted, 88 tool tests and tsc pass); implementation reviews and keeps or replaces them.

### 3. Gate: one command, `audit`
`python3 tools/audit.py projects/<slug>` (name is the builder's call), exit code 1 on any error, result written to
`projects/<slug>/audit.json` and printed as a short table.
- **Measure.** A probe inside the composition, active only when an `audit` input prop is set, walks the rendered DOM at
  sampled frames and reports every visible text block: text, rectangle, font size, clipped or not, effective opacity,
  scene and layer it belongs to, and a role when one is tagged (caption, cta, logo, decorative). It walks all text, so
  hand-written markup that skips the kit is still measured. A Node runner renders the sampled frames headless and
  collects the reports. Sampling: frame 0, then a fixed cadence (start at every 0.25 s) plus each layer's settled moment.
- **Rules, errors:** `text_overflow` (content larger than its box or clipped by an ancestor), `off_canvas`,
  `outside_safe` (visible text, CTA or logo outside the platform safe rectangle), `overlap` (two text blocks that are not
  ancestor and descendant intersect; captions count), `text_small` (below 2.6% of the short side),
  `unconfirmed_fact` (below).
- **Rules, warnings:** `line_unread` (a block visible for less than 0.5 s + 0.3 s per word), `text_load` (more than 18
  words visible at once, captions excluded), `first_frame_empty`.
- **Facts.** From all measured on-screen text plus storyboard `caption`s, extract tokens in two classes. Strict: phone
  numbers, URLs and domains, money amounts, percentages, dates and times. Each must match (digits normalised) a line in
  `brands/<brand>/facts.md` tagged `status: đã xác nhận` (the file's header already defines untagged lines as
  unconfirmed); otherwise `unconfirmed_fact`, an error. Loose: any other number of two or more digits that has no
  confirmed match becomes the warning `unsourced_number`, listed for the agent to justify. A project whose brand has no
  `facts.md` gets every strict token as an error too: an ad fact needs a source. Knowledge videos: see section 5.
- **What counts as visible and settled.** A block is visible at effective opacity 0.6 or more. `text_overflow` and
  `text_small` apply whenever a block is visible. `overlap`, `outside_safe` and `off_canvas` apply only when the block is
  settled: visible with the same rectangle in two consecutive samples, so entrances, exits and crossfades do not fire.
- **What is measured.** Text blocks, plus elements tagged `cta` or `logo`. Untagged text is treated as information and
  fully checked. Backgrounds, footage and shapes are not measured. Type that bleeds on purpose is tagged `decorative`
  through the kit's text primitive: it skips `outside_safe`/`off_canvas`/`overlap` but is printed, with its text, in the
  audit output so information cannot hide behind the tag.
- **Preconditions.** `audit` needs `render-props.json`, so `prepare.py` must have run; otherwise it stops with that
  message. Platforms and their safe fractions and caption band come from `_platforms.py`, which already has entries for
  the vertical and feed destinations.
- **Waivers.** A storyboard may carry `audit.allow: [{rule, match, reason}]`. Waived findings stay in the output under
  their own heading and the agent must repeat them to the user with the draft.
- Rule logic is pure functions over the measurement JSON, with unit tests on small fixtures.

### 4. Workflow and guidance
- **Style first.** Before any scene is built the agent writes `studio/src/videos/<slug>/STYLE.md` (type system, palette
  from the brand, shape language, one texture, motion token values, caption style, sound plan, and one signature idea
  that runs through the video) and renders one style frame, looks at it and revises. A signature idea is not reused
  from this brand's previous video (`docs/style/concepts.md`).
- `/make-reel` (and `AGENTS.md`, which mirrors `CLAUDE.md` for Codex): ads follow the same path `explainer` uses now:
  one visual concept per spoken idea written into the storyboard notes, components under `studio/src/videos/<slug>/`,
  several components built by parallel workers. New step before the stills review: run `audit`, fix every error, answer
  every warning. The reply to the user includes the audit line (errors 0, warnings and waivers listed).
- New `docs/style/scene-kit.md`: one hero per moment; which scene form fits which kind of idea (proof = footage,
  mechanism or steps = full stage, place/offer = footage with one information element); tokens only; a "banned defaults"
  list that grows when the user rejects something (starts with: three equal cards in a row, everything fading up,
  letterboxed landscape clip in a vertical frame).
- `CLAUDE.md` rule 5 is reworded: footage stays the proof material for ads, but scene form is free and full-stage scenes
  are allowed wherever they explain better. Rule 7 gains the audit step. The card list in the skill becomes "existing
  building blocks", no longer the default way to make a video.
- `config.json`: the default template for new vertical ads becomes the new template.

### 5. Knowledge videos
Same kit, template, style-first workflow and gate as ads. Added on top:
- **Research file.** `projects/<slug>/research.md`: each claim in Vietnamese with its primary-source URL, a short quote in
  the original language, the access date, and whether the quote was read verbatim or through a summarising tool. A
  script line that states a fact names its claim; advice from the writer is marked as advice and never attributed to the
  source. A claim with only a secondary source stays out of the script. The reply to the user lists the claims with
  their links and says which quotes still need a human look before publishing.
- **Script rules used in the spikes** (both kinds): a hook of at most 8 words naming a situation the viewer has lived,
  one idea per scene, sentences of at most 14 words, a recap line for knowledge videos, one closing action.
- **Web media.** Allowed sources only: Wikimedia Commons (public domain, CC0, CC BY, CC BY-SA), Openverse with its
  commercial-use and modification filters, Pexels and Pixabay when reachable. Never general image search, screenshots
  of websites or app interfaces, third-party logo files, or anything NC, ND or of unknown licence. The agent looks at a
  contact sheet of candidates before choosing. A photo with an identifiable stranger is never presented as the centre's
  student or teacher, and photos showing children are avoided; closing scenes about the centre use its own footage.
- **Library support.** `tools/ingest.py` accepts a licence sidecar next to a file in `inbox/` and carries `source_url`,
  `author`, `license`, `license_url` and `retrieved` into `library/media-index.json`; those fields reach render props. A
  kit primitive shows a web image inside a layout (crop with focus) with its credit line drawn from those fields, so no
  credit is typed by hand. `audit` errors when a web-sourced image is on screen without its credit, and writes
  `projects/<slug>/CREDITS.md` from the media actually used.
- **Text visible in footage.** Each library file gets a `visibleText` list in `media-index.json` (phone numbers, web
  addresses and names readable in the shot), filled when the file is described after ingest and backfilled once for the
  existing library. `audit` errors (`footage_unconfirmed_text`) when a scene uses footage whose `visibleText` holds a
  phone number or address that is not a confirmed fact. This is described by the agent looking at frames, not OCR.
- **Facts.** Phone, URL, money, percentage and date rules are the same as for ads. Other numbers in a knowledge video
  must each point at a `research.md` claim, or they stay warnings.

### 6. Acceptance
1. The A+ spike ad (`projects/2026-11-29-spike-aplus`) is rebuilt on the kit and the new template, passes `audit` with 0 errors, and its post-render safe-zone
   sheet shows no text in the shaded zones. The user reviews it in the app.
2. `audit` on spike A (`projects/2026-11-29-spike-engine`) reports the captions as `outside_safe`.
3. `audit` on `khai-giang-khoa-hoc-facebook-thuc-chien` reports `0812 114 345` and `tinhocsaoviet.com` as
   `unconfirmed_fact` (unless the user has confirmed them by then).
4. An old approved project renders identically before and after (frame comparison on three frames).
5. The knowledge spike (`projects/2026-11-29-spike-kien-thuc`) is rebuilt on the kit; its three web photos
   come in through ingest with their licence, show an automatic credit, and `CREDITS.md` is generated. `audit` reports
   the wall-banner hotline in its closing footage as `footage_unconfirmed_text` until another shot is chosen.
6. All spike projects (`2026-11-29-spike-engine` with its HyperFrames folder, `2026-11-29-spike-aplus`,
   `2026-11-29-spike-kien-thuc`), their component folders and the `web-spike-kt-*` library files are deleted or
   replaced by the rebuilt versions.

## Decided by the user
- Remotion with bespoke scenes (approach B), after watching the spike.
- No face detection.
- Everything through chat; no hand editing in the Editor.
- One plan covering ads and knowledge videos together, no phases, 2026-11-29.
- Style-first workflow (A+), 2026-11-29. The user: "lấy A+ đi không cần hỏi", so nothing from A needs to be preserved separately.
- The product serves two video kinds: course ads and knowledge videos built from web content and images. The knowledge
  trial was accepted as the direction ("ok được á sau này sẽ cải thiện thêm"), 2026-11-29.

## Calls made by Claude (to check)
- A new template instead of changing `fast-cut`, to keep old projects identical.
- The gate measures the DOM instead of OCR, and checks `caption` and on-screen text but not `say`.
- Errors block, warnings must be answered; waivers are allowed but always shown to the user.
- Thresholds (2.6% size floor, 0.5 s + 0.3 s per word, 18 words) are borrowed from HyperFrames and vargHQ media-judge
  and are starting values.
- `fit: "cover"` is opt-in per media item.
- Facts: phone, URL, money, percentage, date are hard errors; other numbers are warnings (builder check, 2026-11-29).
- Layout errors are judged on settled frames only; decorative type is exempt but always listed.
- New vertical ads default to the new template in `config.json`.
- Knowledge videos: licence-safe sources only; no strangers shown as the centre's people; credits drawn automatically.
- Text in footage is recorded by the agent looking at frames (`visibleText`), not by OCR.
- `explainer` moves its captions onto the safe bottom only when a storyboard sets `captions.safe`, so old explainer
  projects stay identical; the gate flags a new one that forgets it.
- Sampling is frame 0 plus every 6th frame; there are no extra per-layer samples.
- Web-sourced media must be drawn with the kit footage primitive (it draws the credit); `validate` rejects it in scene `media`.

## Left to the builder
- First task is a go/no-go on the probe: confirm headless stills can return the probe's report
  (`@remotion/renderer` is a dependency of `app/`, hoisted to the root `node_modules`; `onBrowserLog` exists on `renderStill` and `renderFrames` in the installed 4.0.544 types, not yet tried). Fallback if it fails: report through the
  rendered page's console with the CLI's verbose log.
- Where the runner lives, the Node/Python split, file and prop names, sampling cadence needed to meet the time target.
- Exact kit primitives beyond the list above: add one only when the rebuilt spike needs it.
- How the platform table reaches `prepare.py` without a second copy of the numbers.

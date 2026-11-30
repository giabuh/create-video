# Scene Kit and Quality Gate Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** New videos (course ads and knowledge videos) are built from per-video scene components on a shared kit, in a new template, and a measuring gate (`audit`) blocks drafts with layout, fact, credit or footage-text errors.

**Architecture:** A probe mounted in the `Reel` composition reports every rendered text block per sampled frame through the browser console; a Node runner collects the reports; pure Python rules judge them against the platform safe zone, `facts.md`, `research.md` and the media index. The kit (`studio/src/kit/`) gives per-video components one source for safe zone, motion tokens, fitted text, word times and credited footage. The `free` template is one more entry on the existing `ReelFrame`.

**Tech Stack:** Python 3 (tools/reel, pytest via uv), Remotion 4.0.544 (studio), `@remotion/renderer` + `@remotion/bundler` (app workspace, hoisted to root `node_modules`), Node running TypeScript directly (as `app/server` does), zod.

**Spec:** `docs/superpowers/specs/2026-11-29-scene-kit-and-quality-gate-design.md`

## Global Constraints

- Old projects render pixel-identical: no change to existing templates' defaults, the 26 shared motion components, or caption position of existing templates. Attribute-only additions (`data-audit-role`) are allowed.
- Remotion stays at 4.0.544 for every `@remotion/*` package. No new npm or Python dependencies. `VieNeu-TTS/` untouched.
- One safe-zone table: `.claude/skills/ffmpeg-skill/scripts/_platforms.py`. No second copy of its numbers anywhere (tests may assert them).
- Audit rule names, exact. Errors: `text_overflow`, `off_canvas`, `outside_safe`, `overlap`, `text_small`, `unconfirmed_fact`, `footage_unconfirmed_text`, `missing_credit`. Warnings: `line_unread`, `text_load`, `first_frame_empty`, `unsourced_number`, `footage_text_unknown`.
- Thresholds: visible = opacity >= 0.6; settled = visible with the same rectangle (2 px tolerance) in two consecutive samples; size floor = 2.6% of the short side; unread = visible for less than 0.5 s + 0.3 s per word; load = more than 18 words at once; sampling = frame 0 then every 6th frame.
- Audit roles (DOM attribute `data-audit-role`): `caption`, `cta`, `logo`, `decorative`, `credit`. A credit block also carries `data-credit-for="<library file>"`; kit footage carries `data-media-src="<library file>"`.
- Facts: only lines of `brands/<brand>/facts.md` containing `status: đã xác nhận` count. Never write a phone, URL, price or date into code, fixtures of real brands, or docs unless it is in that file as confirmed. Test fixtures use made-up values.
- Git: work on branch `scene-kit` in the main tree (media in `library/` and `projects/` is not in git, so no separate worktree). Commit messages are one line, no body, no trailers. Stage only your own files by explicit path. Never stage `studio/src/videos/index.ts` (generated; committed once in Task 14) or anything under the spike folders.
- Tests per task: only the touched modules. Python: `uv run --with pytest python -m pytest tools/tests -q -k <name>`; studio: `cd studio && npx tsc --noEmit`; app: `cd app && npx vitest run <file>` and `npx tsc --noEmit`. Full suite (`make test`) only in Task 14.
- Code, comments, docs for agents: English. Text shown to the user (zod `title`s, audit table headings, credit prefix `Ảnh:`): Vietnamese.

## Review Focus

1. Word-by-word animated text (each word its own `inline-block` span, scaled or translated) must be measured as one block with the full sentence, not N small overlapping blocks. Test in Task 2.
2. The same phone number written `0876.929.145`, `0876 929 145` or `+84 876 929 145` must match one confirmed fact; a number that is only a prefix of a confirmed one must not. Test in Task 5.
3. A scene crossfade or an entrance (two texts intersecting while one is below 0.6 opacity or still moving) must not raise `overlap` or `outside_safe`. Test in Task 5.
4. A licence sidecar that is missing a key, is not valid JSON, or names an NC/ND licence must leave the file in `inbox/` with a clear message while the other files still ingest. Test in Task 4.
5. A `render-props.json` written before this change (no `safe` key) must make `audit` stop with "run tools/prepare.py again", exit code 2, not a stack trace. Test in Task 10.

## Shared contract (every task reads this)

Render props additions (`studio/src/types.ts`, written by Task 1):
```ts
export type SafeFractions = {top: number; bottom: number; left: number; right: number};
export type MediaMeta = {type: 'video' | 'image'; width: number; height: number; author?: string; license?: string; sourceUrl?: string};
// RenderProps gains: platform?: string; safe?: SafeFractions; captionBand?: number;
//   mediaMeta?: Record<string, MediaMeta>;  // key = library file name as written in the storyboard
//   audit?: boolean;                        // set only by the audit runner
// CaptionStyle gains: safe?: boolean        // captions sit on the platform safe bottom
```
Measurement file `projects/<slug>/audit-measure.json` (written by the runner, read by the rules):
```ts
type AuditBlock = {text: string; x: number; y: number; w: number; h: number; fontSize: number; opacity: number;
  clipped: boolean; role?: 'caption' | 'cta' | 'logo' | 'decorative' | 'credit'; creditFor?: string};
type AuditMedia = {src: string | null; x: number; y: number; w: number; h: number; opacity: number};
type AuditFrame = {frame: number; blocks: AuditBlock[]; media: AuditMedia[]};
type AuditMeasure = {fps: number; width: number; height: number; step: number; frames: AuditFrame[]};
```
Finding (Python dict): `{"rule", "level": "error"|"warning", "scene": id|None, "time": seconds, "text", "detail"}`.

## Waves

W0: Tasks 0, 1 (in order). W1: Tasks 2, 3, 4, 5 in parallel. W2: Tasks 6, 7, 8 in parallel. W3: Tasks 9, 10 in parallel. W4: Task 11. W5: Task 12, then Task 13 (both use the GPU and regenerate `videos/index.ts`). W6: Task 14.

---

### Task 0: Branch, baseline frames, commit what exists
- [x] **Step 1:** `git switch -c scene-kit`.
- [x] **Step 2:** Baseline stills from code as of HEAD: `git stash push -- studio/src/types.ts studio/src/components/MediaShot.tsx studio/src/components/ReelFrame.tsx tools/reel/props.py tools/reel/validate.py`; for `projects/2026-11-24-tin-hoc-van-phong-giay` and `projects/khai-giang-khoa-hoc-facebook-thuc-chien`, copy `render-props.json` to `<scratchpad>/baseline/<slug>.json` and render frames at 10%, 50% and 90% of the duration with `npx remotion still Reel <scratchpad>/baseline/<slug>-<frame>.png --frame=<n> --props=<that copy>`; then `git stash pop`.
- [x] **Step 3:** Commit `docs/research/`, the spec, this plan, `brands/demo/taste.md`, `docs/style/concepts.md`: `Docs: scene kit and quality gate spec, plan, research`.
- [x] **Step 4:** Commit the five stashed-and-restored files after re-reading their diff: `Media fit cover with focus, captions hide (opt-in keys)`.

### Task 1: Contract types
**Files:** Modify `studio/src/types.ts`.
- [x] **Step 1:** Add the types and optional fields from "Shared contract". `cd studio && npx tsc --noEmit` passes.
- [x] **Step 2:** Commit: `Types: safe zone, media meta, audit flag in render props`.

### Task 2: Audit probe and runner
**Files:**
- Create: `studio/src/audit/Probe.tsx`, `studio/src/audit/measure.ts`, `app/server/audit-run.ts`, `app/server/audit-run.selftest.ts`, `studio/src/videos/audit-fixture/{index.ts,Cases.tsx}`, `studio/fixtures/audit-fixture/render-props.json`
- Modify: `studio/src/Reel.tsx` (mount `{props.audit && <AuditProbe />}` after the template), `app/server/render.ts` (export the existing bundle-with-cache function instead of copying it), `Makefile` (target `audit-selftest`)

**Interfaces:**
- Produces: `measureFrame(root: HTMLElement, frame: number): AuditFrame` in `measure.ts`; the probe logs one line per frame, `'__AUDIT__' + JSON.stringify(auditFrame)`, holding the frame with `delayRender` until fonts are loaded and the log is sent.
- Produces: CLI `node app/server/audit-run.ts <projectDir> [--step 6]`: reads `<projectDir>/render-props.json`, renders frames `0, step, 2*step, ...` of composition `Reel` with input props `{...props, audit: true}` (`renderFrames` with `everyNthFrame`, `onBrowserLog`, frames discarded, `chromiumOptions` as in `render.ts`), writes `<projectDir>/audit-measure.json`, prints elapsed seconds. Exit 2 with a one-line message when `render-props.json` is missing or any sampled frame produced no report.

Measuring rules (`measure.ts`):
- A text block is the nearest ancestor of a non-empty text node whose computed `display` does not start with `inline`; one block per such element; `text` = its `innerText` with whitespace collapsed.
- Rectangle = union of the client rects of the block's text ranges (glyph boxes, transforms included). Skip blocks with zero area, `visibility: hidden` or `display: none`.
- `opacity` = product of computed opacity up to the root. `fontSize` = computed font size of the largest text run times the block's rendered scale.
- `clipped` = the block's own scroll size exceeds its client size by more than 1 px, or its rectangle extends more than 1 px outside an ancestor whose overflow is not `visible`.
- `role` / `creditFor` = nearest ancestor-or-self `data-audit-role` / `data-credit-for`. Elements tagged `cta` or `logo` that hold no text are reported as a block with `text: ''` and their bounding box.
- `media` = each visible `img`, `video` or `canvas` covering at least 10% of the canvas, with `src` from the nearest `data-media-src` (else `null`).

- [x] **Step 1 (go/no-go):** Minimal probe that logs `__AUDIT__{"frame":N}` and a minimal runner on `studio/fixtures/smoke-props.json`; confirm one line per sampled frame arrives through `onBrowserLog`, including a payload of 300 blocks of 60 Vietnamese characters (chunk the log line if it is truncated). If no report arrives at all, stop and report BLOCKED with the evidence; do not build a fallback.
- [x] **Step 2:** Fixture video `audit-fixture` (component `Cases`, prop `case`), one full-stage scene of 1 s per case, 1080x1920: `overflow` (a long sentence in a 300x60 box with `overflow: hidden`), `words` (the sentence "Mỗi từ một nhịp bật lên" as six `inline-block` spans, each scaled 1.1), `faded` (a block at opacity 0.3), `small` (20 px text), `roles` (one block per role, the credit with `data-credit-for="a.jpg"`), `edge` (a block whose rectangle ends at x = 1070).
- [x] **Step 2b:** Regenerate `studio/src/videos/index.ts` with `write_videos_index(ROOT)` from `tools/reel/videos_index.py` so the fixture components resolve; never hand-edit or stage that file.
- [x] **Step 3:** `audit-run.selftest.ts` (plain `node:assert`) runs the runner on the fixture and asserts: `overflow` block has `clipped === true`; `words` yields exactly one block with `text === 'Mỗi từ một nhịp bật lên'`; `faded` block has `opacity < 0.6`; `small` block has `fontSize` between 19 and 21; `roles` blocks carry their roles and `creditFor === 'a.jpg'`; `edge` block has `x + w` between 1068 and 1072; every sampled frame is present. Run it: fails.
- [x] **Step 4:** Implement `measure.ts`, `Probe.tsx`, the full runner. `make audit-selftest` passes; `cd studio && npx tsc --noEmit` and `cd app && npx tsc --noEmit` pass.
- [x] **Step 5:** Run the runner on `projects/2026-11-29-spike-aplus` (24 s); report elapsed seconds. Target: a 30 s video under 90 s on this machine; if slower, raise the default step to 9 and say so.
- [x] **Step 6:** Commit: `Audit probe and runner: measure rendered text per sampled frame`.

### Task 3: Safe zone and audit waivers in the Python pipeline
**Files:**
- Create: `tools/reel/platform.py`, `tools/tests/test_platform.py`
- Modify: `tools/reel/props.py` (`build_render_props`), `tools/reel/validate.py`, `tools/tests/test_props.py`, `tools/tests/test_validate.py`

**Interfaces:**
- Produces: `platform_for(width: int, height: int, name: str | None = None) -> dict` returning `{"platform": str, "safe": {"top","bottom","left","right"}, "captionBand": float}`. It loads `_platforms.py` by file path with `importlib` and uses that module's `resolve`; default name is `"tiktok"` when `height > width`, else `"youtube"`; an unknown name raises `ValueError` listing the valid names. `CAPTION_BAND = 0.12` (fraction of frame height kept free above the safe bottom for two caption lines) is defined here and nowhere else.
- Produces: render props keys `platform`, `safe`, `captionBand`, and `captions.safe: true` when the resolved caption settings have `safe`.
- Produces: storyboard keys `platform` (string) and `audit.allow: [{rule, match, reason}]`.

- [x] **Step 1:** Tests. `test_platform_vertical_default`: `platform_for(1080, 1920)["safe"] == {"top": 0.10, "bottom": 0.22, "left": 0.05, "right": 0.14}` and `["platform"] == "tiktok"`. `test_platform_landscape_default`: `platform_for(1920, 1080)["platform"] == "youtube"`. `test_platform_unknown_raises`. `test_props_carry_safe`: props built from the existing fixture storyboard contain `safe`, `captionBand == 0.12`, `platform`. `test_validate_platform_unknown`: storyboard `"platform": "nope"` gives one error containing `platform`. `test_validate_audit_allow`: an entry missing `reason`, or with an empty `match`, gives an error containing `audit.allow`; a full entry gives none. `test_validate_free_rejects_cta`: template `free` with a top-level `cta` gives an error containing `design the CTA as a scene`.
- [x] **Step 2:** Run `-k "platform or safe or audit_allow or free_rejects"`: fail.
- [x] **Step 3:** Implement. Existing tests in `test_props.py` must pass unchanged apart from the three new keys.
- [x] **Step 4:** `uv run --with pytest python -m pytest tools/tests -q -k "platform or props or validate"` passes.
- [x] **Step 5:** Commit: `Pipeline: platform safe zone in render props, audit waivers in storyboard`.

### Task 4: Licence sidecar at ingest
**Files:** Modify `tools/ingest.py`, `tools/tests/test_ingest.py`.

**Interfaces:**
- Consumes: a sidecar `inbox/<file name>.license.json` with keys `source_url`, `author`, `license` (required), `license_url`, `retrieved` (optional); other keys ignored.
- Produces: `read_license(media: Path) -> dict | None` (None when there is no sidecar; raises `LicenseError` otherwise-invalid); media-index entries of sidecar files carry `source_url`, `author`, `license`, `license_url`, `retrieved`. Accepted licences, case-insensitive prefix: `CC0`, `Public domain`, `CC BY x.y`, `CC BY-SA x.y`, `Pexels License`, `Pixabay Content License`. Anything containing `NC` or `ND` is rejected. The sidecar moves to `inbox/_done/` with its file. `.json` files in `inbox/` are not reported as unsupported media.
- New entries get no `visibleText` key (absent means "not described yet"); the closing message of `ingest.py` asks to describe `description`, `tags`, `goodRanges` and `visibleText`.

- [x] **Step 1:** Tests (use the existing ingest test's way of making a tiny image). `test_ingest_sidecar_fields`: entry has `license == "CC BY 2.0"`, `author`, `source_url`. `test_ingest_rejects_nc`: licence `CC BY-NC 4.0` leaves the file and sidecar in `inbox/`, adds nothing to the index, and a second valid file in the same run is still ingested. `test_ingest_bad_sidecar`: invalid JSON and a sidecar without `author` behave the same way. `test_ingest_plain_file_unchanged`: a file with no sidecar gets exactly the keys it gets today.
- [x] **Step 2:** Run `-k ingest`: fail. **Step 3:** Implement. **Step 4:** `-k ingest` passes.
- [x] **Step 5:** Commit: `Ingest: carry licence and source from a sidecar, reject NC/ND`.

### Task 5: Fact extraction and audit rules
**Files:** Create `tools/reel/facts.py`, `tools/reel/audit_rules.py`, `tools/tests/test_facts.py`, `tools/tests/test_audit_rules.py`.

**Interfaces:**
- `confirmed_lines(facts_md: str) -> list[str]`: list-item lines containing `status: đã xác nhận` (the header sentence that explains the tag is not a list item).
- `strict_tokens(text: str) -> list[tuple[str, str]]`: `(kind, normalised)`, kinds `phone` (9 to 11 digits starting `0` or `+84`, separators space, dot, dash; normalised to digits with a leading `0`), `url` (domains and URLs; lower case, no scheme, no `www.`, no trailing slash), `money` (number followed by `đ`, `₫`, `vnd`, `vnđ`, `k`, `nghìn`, `ngàn`, `triệu`, `tr`; normalised to digits + unit), `percent`, `date` (`dd/mm`, `dd/mm/yyyy`, `hh:mm`, `19h30`, `ngày d tháng m`). No unit conversion: `# shortcut: "1,5 triệu" does not match "1.500.000đ", upgrade when a real video needs it`.
- `loose_numbers(text: str) -> list[str]`: other integers of two or more digits.
- `is_confirmed(token: tuple[str, str], confirmed: list[str]) -> bool`: the token equals a strict token extracted from a confirmed line (equality, never substring).
- `layout_findings(measure: dict, safe: dict) -> tuple[list[dict], list[dict]]`: (findings, decorative blocks listed with their text).
- `fact_findings(texts: list[tuple[str, str | None, float]], confirmed: list[str], research: str) -> list[dict]`: texts are `(text, scene, time)` from visible non-credit blocks and storyboard captions; `unconfirmed_fact` errors and `unsourced_number` warnings (a loose number is sourced when it appears in a confirmed line or in `research`).
- `media_findings(uses: list[dict], media_index: dict, measure: dict, confirmed: list[str]) -> list[dict]`: `uses` are `{"src", "scene", "layer"}`. `footage_unconfirmed_text`: a used file whose `visibleText` has a strict `phone` or `url` token that is not confirmed. `footage_text_unknown`: a used file with no `visibleText` key. `missing_credit`: a used file with `source_url` that (a) appears in a sample as visible media with that `src` while no visible block has `role == "credit"` and `creditFor == src`, or (b) never appears as tagged media in any sample.
- `apply_waivers(findings: list[dict], allow: list[dict]) -> tuple[list[dict], list[dict]]`: (kept, waived); a waiver matches when `rule` is equal and `match` is a substring of the finding's `text` or `detail`.
- `scene_at(props: dict, seconds: float) -> str | None`.
- Findings are deduplicated by `(rule, text, scene)`, keeping the earliest time.

- [x] **Step 1:** `test_facts.py`: `strict_tokens("Gọi 0900.111.222 hoặc +84 900 111 222")` gives two `("phone", "0900111222")`; `strict_tokens("vidu.vn và https://www.fb.com/trang-vi-du/")` gives `("url", "vidu.vn")` and `("url", "fb.com/trang-vi-du")`; `"giảm 30%"`, `"1.500.000đ"`, `"500k"`, `"20/12"`, `"19h30"` each give one token of their kind; `loose_numbers("3 lỗi, 120 học viên") == ["120"]`; with `confirmed = confirmed_lines("- Hotline: 0900 111 222 — `status: đã xác nhận`\n- Web: vidu.vn — `status: chưa xác nhận`")`: phone `0900111222` is confirmed, `090011122` is not, url `vidu.vn` is not; a header sentence containing the tag but not starting with `- ` yields no line.
- [x] **Step 2:** `test_audit_rules.py` builds small measure dicts inline (1080x1920, fps 30, step 6, tiktok safe). One test per rule: block with the same rectangle in frames 0 and 6 reaching x = 1000 gives `outside_safe`; the same block with a different rectangle in each sample gives nothing; two intersecting blocks at opacity 1.0 settled give `overlap`, at 0.5 give nothing; a `decorative` block outside safe gives no finding and is listed; `fontSize` 27 gives `text_small`, 28.1 gives nothing; `clipped` gives `text_overflow` even when not settled; a three-word block visible in two samples gives `line_unread`, a caption does not; 19 words in one frame give `text_load`; frame 0 with no blocks and no media gives `first_frame_empty`, with one media gives nothing; the three `media_findings` rules (including a credit present only for another file); `apply_waivers` moves a matching finding to waived and keeps the rest.
- [x] **Step 3:** Run `-k "facts or audit_rules"`: fail. **Step 4:** Implement. **Step 5:** passes.
- [x] **Step 6:** Commit: `Audit rules: layout, facts, credits and footage text as pure functions`.

### Task 6: Scene kit
**Files:**
- Create: `studio/src/kit/{context.tsx,tokens.ts,layout.tsx,text.tsx,timing.ts,Footage.tsx,index.ts,CATALOG.md}`, `studio/src/videos/audit-fixture/KitCases.tsx` (and register it in that folder's `index.ts`)
- Modify: `studio/src/Reel.tsx` (wrap the template in `<KitProvider p={props}>`), `studio/fixtures/audit-fixture/render-props.json`, `app/server/audit-run.selftest.ts`, `studio/src/videos/README.md`

**Interfaces (all exported from `studio/src/kit/index.ts`):**
```ts
type Rect = {x: number; y: number; w: number; h: number};                 // px
type Kit = {safe: Rect; content: Rect; short: number; floor: number; mediaMeta: Record<string, MediaMeta>};
const KitProvider: React.FC<{p: RenderProps; children: React.ReactNode}>;
const useKit: () => Kit;   // throws 'render props have no "safe": run tools/prepare.py again' when p.safe is missing
type MotionTokens = {enter: number; exit: number; stagger: number; ease: (t: number) => number;
  spring: {damping: number; stiffness: number; mass: number}};
const makeTokens: (o?: Partial<MotionTokens>) => MotionTokens;
const enterAt: (t: number, at: number, k: MotionTokens, dur?: number) => number;   // 0 -> 1 starting at `at`
const exitAt: (t: number, end: number, k: MotionTokens, dur?: number) => number;   // 1 -> 0 ending at `end`
const useSeconds: () => number;
const Safe, Content: React.FC<{style?: React.CSSProperties; children?: React.ReactNode}>;
const Stack: React.FC<{gap: number; row?: boolean; style?: React.CSSProperties; children?: React.ReactNode}>;
type AuditRole = 'caption' | 'cta' | 'logo' | 'decorative' | 'credit';
const auditRole: (r: AuditRole) => {'data-audit-role': AuditRole};
const FitText: React.FC<{text: string; width: number; height: number; max: number; weight?: number | string;
  family?: string; lineHeight?: number; wrap?: boolean; role?: AuditRole; style?: React.CSSProperties}>;
const itemsAtShape: {itemsAt: z.ZodOptional<z.ZodArray<z.ZodString>>; itemTimes: z.ZodOptional<z.ZodArray<z.ZodNumber>>};
const itemTime: (times: number[] | undefined, i: number, fallback: number) => number;
const Footage: React.FC<{src: string; from?: number; focus?: [number, number]; credit?: 'inside' | 'none';
  style?: React.CSSProperties}>;
const Credit: React.FC<{src: string; style?: React.CSSProperties}>;
```
- `content` = safe rectangle minus `captionBand * height` at the bottom. `floor` = `0.026 * short`.
- `makeTokens` defaults: `enter 0.4`, `exit` = half of `enter` unless given, `stagger 0.09`, ease `Easing.bezier(0.22, 1, 0.36, 1)`, spring `{damping: 16, stiffness: 160, mass: 0.8}`. No colours in the kit.
- `FitText` wraps `fitFontSize` from `studio/src/fit.ts` with `minSize = floor` (unless `role === 'decorative'` or `'credit'`, whose minimum is `floor` exactly), and sets `data-audit-role` when `role` is given.
- `itemsAt` already exists in the pipeline: `tools/reel/props.py` turns a layer's `props.itemsAt` (words of the scene's `say`/`caption`) into `props.itemTimes` (seconds), with estimated times when whisper is not installed. The kit only gives the schema fragment and the reader.
- `Footage` fills its parent box with a library image or video (`staticFile('library/' + src)`, cover, `objectPosition` from `focus`, video muted and started at `from`), tags itself `data-media-src`, and when `mediaMeta[src].sourceUrl` exists draws `<Credit>` inside its bottom-left corner unless `credit="none"`. `Credit` draws `Ảnh: <author> · <license>` at `floor` px on a legible plate, tagged `credit` with `data-credit-for`; it renders nothing for media without a source.
- `CATALOG.md` (at most 80 lines): one entry per export with a two-line usage example, and the rule "media always arrives through props, never as a file name written in the component".

- [x] **Step 1:** Extend the fixture and selftest: `KitCases` case `fit` (a 60-word sentence in `FitText` 600x200) must give a block that is not clipped with `fontSize >= 28`; case `safe` (a `FitText` filling `<Content>`) must lie inside the tiktok safe rectangle minus the 0.12 band; case `credit` (`Footage` of a fixture media with `sourceUrl` in `mediaMeta`) must give a media entry with that `src` and a `credit` block with matching `creditFor`. Put a tiny image for it under `studio/public/` wherever the existing fixtures keep theirs. Run `make audit-selftest`: fails.
- [x] **Step 2:** Implement the kit and the `KitProvider` mount. `make audit-selftest` and `cd studio && npx tsc --noEmit` pass.
- [x] **Step 3:** Rewrite `studio/src/videos/README.md` (keep it under 15 lines): the existing contract, then "build on `studio/src/kit` (read `kit/CATALOG.md`, not the source)", a per-video `style.ts` exporting `const K = makeTokens({...})` that every component of the video imports, and `STYLE.md` beside it.
- [x] **Step 4:** Commit: `Scene kit: safe zone, tokens, fitted text, word times, credited footage`.

### Task 7: Media named in layer props
**Files:**
- Create: `tools/reel/media_refs.py`, `tools/tests/test_media_refs.py`
- Modify: `tools/reel/validate.py`, `tools/reel/props.py`, `tools/usage.py`, `tools/reel/pipeline.py` (only if the media index must be passed in), their tests

**Interfaces:**
- `prop_media(props: dict) -> list[str]`: every string value, at any depth, whose suffix is a media extension (reuse `VIDEO`/`IMAGE` from `tools/ingest.py` or `IMAGE_EXTS` in `props.py`; move the sets to one place if both are needed).
- `media_uses(storyboard: dict) -> list[dict]`: `{"src", "scene": id | None, "layer": component | None}` for scene `media` and for prop media of scene and top-level `motion` layers.
- `validate`: a prop media not in `library/media-index.json` gives `<where>: media "<src>" is not in the library`; a file with `source_url` used in scene `media` gives `<where>: web-sourced media must be placed with the kit Footage primitive (it draws the credit)`.
- Render props `mediaMeta`: one entry per used file, `{type, width, height}` plus `author`, `license`, `sourceUrl` when the index has them.
- `tools/usage.py counts()` counts prop media too.

- [x] **Step 1:** Tests: `test_prop_media_nested` (`{"a": "x.jpg", "b": [{"c": "y.mp4"}], "t": "không phải file"}` gives `["x.jpg", "y.mp4"]`); `test_media_uses_scene_and_layers`; `test_validate_prop_media_missing`; `test_validate_web_media_in_scene_media`; `test_props_media_meta` (licensed file carries `author`, `license`, `sourceUrl`; plain file has only the three base keys); `test_usage_counts_prop_media`.
- [x] **Step 2:** Run `-k "media_refs or prop_media or web_media or media_meta or usage"`: fail. **Step 3:** Implement. **Step 4:** `-k "media or props or validate or usage"` passes.
- [x] **Step 5:** Commit: `Pipeline: validate, count and describe media named in layer props`.

### Task 8: Backfill `visibleText` for the library
**Files:** Modify `library/media-index.json` (not in git: no commit).
- [x] **Step 1:** Split the 77 entries into three lists (they can be read in parallel). Checklist for each list: for an image view `library/thumbs/<stem>.jpg` and the library file itself; for a video view a six-frame sheet made with `python3 .claude/skills/ffmpeg-skill/scripts/look.py library/<file> -o <scratchpad>/vt/<stem>.png`. Report, per file, every phone number, web address, social handle, price and organisation name that a viewer could read in the frame, copied character by character; `[]` when none; `"unsure"` plus what was seen when text is present but unreadable. Output: one JSON object `{file: [strings]}`.
- [x] **Step 2:** Merge the three objects into `visibleText` on each entry with a short script; look again at the files marked unsure. Skip `web-spike-kt-*` (deleted in Task 14).
- [x] **Step 3:** Check: every entry except `web-spike-kt-*` has a `visibleText` list; print the files whose list holds a phone number or web address.

### Task 9: Template `free`, captions in the safe zone
**Files:**
- Create: `studio/src/templates/free/Free.tsx`, `studio/src/templates/free/FreeCaptions.tsx`
- Modify: `studio/src/templates/index.ts`, `studio/src/templates/explainer/ExplainerCaptions.tsx`, `studio/src/components/{Captions,PopCaptions,StoryCaptions}.tsx` (attribute only), `config.json`, `studio/fixtures/audit-fixture/render-props.json`, `app/server/audit-run.selftest.ts`, tests that pin the default template name

**Interfaces:**
- `Free: React.FC<RenderProps>`: `<ReelFrame p={p} logo={false} captions={...FreeCaptions} empty={() => <AbsoluteFill style={{background: p.brand.colors.background}} />} />`. No gradient, no logo plate, no CTA card (Task 3 already rejects a top-level `cta` for this template).
- `FreeCaptions`: same props as `Captions`; text fitted with `fitFontSize` to the safe width and two lines; the caption block's bottom edge sits on the safe bottom, inside the caption band; tagged `caption`. Honours `captions.hide` through `ReelFrame` as today.
- The four existing caption components get `data-audit-role="caption"` on their text wrapper and nothing else. `ExplainerCaptions` additionally places its bottom on the safe bottom when `style.safe` is true (new explainer storyboards set `"captions": {"safe": true}`; old ones are unchanged).
- `config.json`: `defaults.template` becomes `"free"`; add `templates.free` only for values that must differ from the global ones.

- [x] **Step 1:** Fixture + selftest: a second fixture props file with `template: "free"`, one scene with a two-line caption; assert the caption block has `role === 'caption'`, its bottom is at most `1920 * (1 - 0.22)` and at least `1920 * (1 - 0.22 - 0.12)`, and its left/right lie inside the safe rectangle. Fails.
- [x] **Step 2:** Implement. `make audit-selftest`, `cd studio && npx tsc --noEmit`, and the Python/app tests that mention the default template pass (update the ones that pin `fast-cut` as the default; do not change tests that use `fast-cut` as an explicit template).
- [x] **Step 3:** Render one still of `studio/fixtures/explainer-doc.json` before and after this task's change at the same frame and confirm the files are byte-identical or PSNR is infinite (`ffmpeg -i a.png -i b.png -lavfi psnr -f null -`).
- [x] **Step 4:** Commit: `Template free: bespoke scenes, captions on the platform safe bottom`.

### Task 10: `tools/audit.py`
**Files:** Create `tools/audit.py`, `tools/tests/test_audit_cli.py`. Modify `Makefile` (target `audit`, `P=projects/<slug>`).

**Interfaces:**
- Consumes: the runner CLI (Task 2), `audit_rules` and `facts` (Task 5), `media_uses` (Task 7), `safe` in render props (Task 3).
- Produces: `python3 tools/audit.py projects/<slug> [--step N] [--no-render]`. `--no-render` reuses an existing `audit-measure.json`. Reads `render-props.json`, `storyboard.json`, `brands/<brand>/facts.md` (missing file = no confirmed lines), `projects/<slug>/research.md` (missing = empty), `library/media-index.json`. Writes `projects/<slug>/audit.json`: `{"errors": [], "warnings": [], "waived": [], "decorative": [], "samples": n, "seconds": s}`. Writes `projects/<slug>/CREDITS.md` when a used file has `source_url`: one line per file, `- <file>: <author>, <license> (<license_url>). <source_url>`. Prints a table grouped Lỗi / Cảnh báo / Đã miễn / Chữ trang trí with scene, time, rule, text, and a last line `audit: <e> lỗi, <w> cảnh báo, <v> miễn`.
- Exit codes: 0 no errors, 1 errors, 2 precondition (`render-props.json` missing, no `safe` in it, runner failed, or a waiver names an unknown rule), each with a one-line message; for the first two the message is `run tools/prepare.py again`.

- [x] **Step 1:** Tests with `--no-render` on a temp project dir: `test_audit_exit_1_on_error` (measure with a settled block outside safe; `audit.json` has one `outside_safe` error); `test_audit_waiver_listed` (same plus a matching `audit.allow`: exit 0, finding under `waived`); `test_audit_old_props_exit_2` (render props without `safe`: exit 2, output contains `prepare.py`, no traceback); `test_audit_unknown_waiver_rule_exit_2`; `test_audit_writes_credits` (one licensed file used: `CREDITS.md` has its line; no licensed file: no `CREDITS.md`); `test_audit_caption_fact` (a storyboard caption with an unconfirmed phone gives `unconfirmed_fact` with no block showing it).
- [x] **Step 2:** Run `-k audit_cli`: fail. **Step 3:** Implement. **Step 4:** passes.
- [x] **Step 5:** Run for real on `projects/2026-11-29-spike-engine` and `projects/khai-giang-khoa-hoc-facebook-thuc-chien` (after `prepare.py --preview` on each so their props carry `safe`); paste both last lines and the error rows into the report. Expected: `outside_safe` on captions for the first; `unconfirmed_fact` for the phone and the website of the second.
- [x] **Step 6:** Commit: `audit command: run the probe, apply the rules, write audit.json and CREDITS.md`.

### Task 11: Guidance for Claude and Codex
**Files:**
- Create: `docs/style/scene-kit.md`, `docs/style/knowledge-video.md`
- Modify: `CLAUDE.md` (`AGENTS.md` is a symlink to it), `.claude/skills/make-reel/SKILL.md`, `docs/style/expert-review.md`

- [x] **Step 1:** `docs/style/scene-kit.md` (at most 60 lines): style first (`STYLE.md` contents and one style frame before any scene; signature idea not reused, check `docs/style/concepts.md`); one hero per moment; scene form by idea (proof = footage, mechanism or steps = full stage, place or offer = footage with one information element); tokens only through the video's `style.ts`; reveals on spoken words with `itemsAt`; cover-fit needs a still; banned defaults (three equal cards in a row, everything fading up, letterboxed landscape clip in a vertical frame), with the rule that the list grows when the user rejects something.
- [x] **Step 2:** `docs/style/knowledge-video.md` (at most 60 lines): `research.md` format (claim, primary-source URL, short quote in the original language, access date, "read verbatim" or "through a summarising tool"); advice is marked as advice; secondary-only claims stay out; script rules (hook of at most 8 words, one idea per scene, sentences of at most 14 words, a recap line, one closing action); web media rules (allowed sources and licences, never screenshots or third-party logos, contact sheet before choosing, no identifiable stranger shown as the centre's people, avoid children, closing scene uses the centre's own footage); sidecar format for `inbox/`; what the reply to the user must list (claims with links, quotes needing a human look, credits).
- [x] **Step 3:** `CLAUDE.md`: first line names both video kinds; Commands gains `Audit: python3 tools/audit.py projects/<slug>` and `visibleText` in the ingest line; rule 5 reworded (footage is still the proof material for ads, scene form is free, full-stage scenes wherever they explain better); rule 6 points new videos at `studio/src/kit` and `docs/style/scene-kit.md`, shared cards become "existing building blocks"; rule 7 gains "run audit, fix every error, answer every warning, show waivers to the user" before the stills review, and the reviewer gets `audit.json`; one line for Codex: read `.claude/skills/make-reel/SKILL.md` and follow it.
- [x] **Step 4:** `SKILL.md`: description covers knowledge videos; new first branch "ad or knowledge video"; style-first step; components under `studio/src/videos/<slug>/` on the kit, built by parallel workers; audit step; the reply template includes the audit line; knowledge branch points at `docs/style/knowledge-video.md`; the card list is retitled "existing building blocks".
- [x] **Step 5:** `docs/style/expert-review.md`: add "audit output read; every waiver judged" to the checklist.
- [x] **Step 6:** Commit: `Guidance: scene kit, audit and knowledge-video rules for Claude and Codex`.

### Task 12: Rebuild the A+ ad on the kit
**Files:** Create `projects/2026-11-29-facebook-thuc-chien-aplus/storyboard.json`, `studio/src/videos/2026-11-29-facebook-thuc-chien-aplus/**`. Read-only sources: `projects/2026-11-29-spike-aplus/`, `studio/src/videos/2026-11-29-spike-aplus/`.

- [x] **Step 1:** Follow `.claude/skills/make-reel/SKILL.md` as written, with the spike's script, style (`STYLE.md`, same signature) and footage; template `free`; every component on the kit (`useKit`, `makeTokens` in `style.ts`, `FitText`, `itemsAt`, `Footage`); no copy of the spike's `kit.tsx` helpers that the shared kit now provides.
- [x] **Step 2:** `prepare.py`, then `python3 tools/audit.py projects/2026-11-29-facebook-thuc-chien-aplus`: 0 errors; each warning answered in the report.
- [x] **Step 3:** Render `reel-v1.mp4`; `check.py --platform tiktok` has no FAIL (keep music and sfx low enough for true peak <= -1 dBTP); `look.py --safe tiktok` sheet has no text in a shaded zone; `cd studio && npx tsc --noEmit` passes.
- [x] **Step 4:** Report: anything the kit lacked (a primitive that had to be written locally), anything in the guidance that was wrong or missing, audit findings that were false alarms, minutes spent. Commit the storyboard and components: `Ad rebuilt on the scene kit: facebook-thuc-chien-aplus`.

### Task 13: Rebuild the knowledge video on the kit
**Files:** Create `projects/2026-11-29-3-loi-quang-cao-facebook/{storyboard.json,research.md}`, `studio/src/videos/2026-11-29-3-loi-quang-cao-facebook/**`. Read-only sources: `projects/2026-11-29-spike-kien-thuc/`, `studio/src/videos/2026-11-29-spike-kien-thuc/`.

- [x] **Step 1:** Copy the three used photos with their `.license.json` from the spike's `web-media/` into `inbox/` (shorten `author` to the name alone) and run `python3 tools/ingest.py`; describe the new entries including `visibleText`. Copy `research.md`, adding per claim the line "quote read through a summarising tool, not verbatim".
- [x] **Step 2:** Follow the skill's knowledge branch with the spike's script and style; photos only through `Footage` (automatic credit); for the jar scene choose a `focus` that keeps the child out of frame or draw the scene instead.
- [x] **Step 3:** First run `audit` with the spike's closing clip: expect `footage_unconfirmed_text` naming the wall-banner hotline. Then choose a classroom clip whose `visibleText` has no phone or web address and run again: 0 errors. `CREDITS.md` exists with three lines.
- [x] **Step 4:** Render, `check.py`, `look.py`, `tsc` as in Task 12. Report as in Task 12. Commit: `Knowledge video rebuilt on the scene kit: 3-loi-quang-cao-facebook`.

### Task 14: Acceptance, cleanup, final review
- [x] **Step 1:** Old projects unchanged: render the same frames as Task 0 from the saved props copies and compare with the baselines (`ffmpeg ... -lavfi psnr`: infinite, or at least 50 dB with the difference explained).
- [x] **Step 2:** Spec acceptance 1 to 5 checked one by one against Tasks 10, 12, 13 outputs; write the result of each in the ledger.
- [x] **Step 3:** Ask the user once before deleting (untracked files cannot be recovered): `projects/2026-11-29-spike-{engine,aplus,kien-thuc}`, `studio/src/videos/2026-11-29-spike-{engine,aplus,kien-thuc}`, `library/web-spike-kt-*` with their thumbs, index entries and `inbox/_done` copies. After the answer: delete, run `prepare.py --preview` on one project to regenerate `studio/src/videos/index.ts`, commit it: `Regenerate per-video motion index`.
- [x] **Step 4:** `make test` and `make audit-selftest` pass. Read the whole branch diff against the spec; triage deferred items from the ledger.
- [x] **Step 5:** Tell the user to open the two rebuilt videos in the app (`make app`), with the audit line of each, the waivers, the knowledge video's claims with links and the quotes that still need a human look.

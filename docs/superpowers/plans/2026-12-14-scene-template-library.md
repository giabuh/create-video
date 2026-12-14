# Scene Template Library Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Read only your own task section plus "Global Constraints" and "Shared contracts". Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** New videos are assembled from a library of accepted, runnable scene templates under a video style, chosen by the idea type of each script beat, and the app lets the creator start a video by kind and accept or reject scene templates by eye.

**Architecture:** A scene template is a folder `studio/src/scenes/<Id>/` (component + `meta.json`) registered into the existing motion layer pipeline under the key `scene/<Id>`. A video style is a token set delivered through a React context mounted by the frame, selected by `storyboard.videoStyle`. Python tools and the app server read the same `meta.json` files; nothing is duplicated in a second catalog.

**Tech Stack:** Remotion 4 + React + zod (studio), Python 3 tools under `tools/reel` (pytest), Express + React + vitest (app).

Spec: `.scratch/scene-template-library/spec.md`. Decision record: `docs/adr/0004-build-scenes-from-accepted-scene-templates.md`. Terms: `GLOSSARY.md`.
Deviation from the writing-plans skill, on purpose: tasks give exact contracts, files and acceptance checks, not full code listings (context budget; the creator's orchestration rules win over the skill).

## Global Constraints

- Worktree: `/home/giabao/dev/create-video/.claude/worktrees/scene-template-library`, branch `worktree-scene-template-library`. Never touch `/home/giabao/dev/create-video` outside this worktree (another session works there). `node_modules`, `library`, `music`, `sfx`, `reference` are symlinks into the main checkout: never write inside them, never run `npm install`.
- Prefix external programs with `rtk` (not shell builtins). `rg` may be missing: use grep.
- Commits: only on this branch, single-line message, no body, no Co-Authored-By. Stage only your own files by explicit path (`git add <paths>`, then `git commit -m "..."`); retry once if `index.lock` exists. Never push.
- Existing projects and the eight old templates must keep rendering unchanged. No migration of existing projects.
- UI copy is Vietnamese with full diacritics; no English or internal names (explainer, fast-cut, template) in the UI. Code, comments, tests and docs are English.
- Never invent ad facts (prices, phones, dates, addresses). Example text in previews uses neutral teaching content, no brand offers.
- `VieNeu-TTS/` is upstream code: never edit it.
- Everything an assistant needs must be a command under `tools/` plus files, identical for Claude and Codex.
- A failing test, type error or render error in a file outside your task's list is not yours: retry once after a minute (another worker may be mid-edit), then report it. Never edit files outside your list to get green.
- Renders (`remotion still`, `remotion render`, `tools/samples.mjs`) run one at a time and only in studio-lane tasks (1a, 1b, 4a, 4b, 8, 9x). The disk is 96% full: delete your scratch stills when done.
- Creator state (accept, reject, likes) lives in `scene-library.json` at the repo root, never under `studio/src` (the app watches `studio/src` and would offer a reload on every click).
- Testing cadence: per task run only the tests of the files/modules you touched. Shared core changes (tools/reel/props.py, validate.py, videos_index.py, studio/src/types.ts, MotionLayer) get the wider run listed in the task. The full suite runs once at the final review.
- UI tasks: before the first UI edit read `/home/giabao/.claude/skills/impeccable/reference/craft-floor.md` and `/home/giabao/.claude/skills/impeccable/reference/operate.md`; inherit the app's existing look and `app/src/ui` components. Never run `impeccable hooks on` or `npx impeccable login`. Verify with screenshots at 1440 and 390 px wide.
- Report format (last lines of your reply): `TASK: <id>`, `STATUS: DONE|BLOCKED|PARTIAL`, `TESTS: <command> -> <result>`, `COMMITS: <hashes>`, then at most 8 lines on what a reviewer should look at and anything you could not do.

## Shared contracts

**Idea types** (exists): `studio/src/scenes/idea-types.json`, an array of `{id, title, hint}`. Ids: opening, statement, number, compare, steps, list, quote, concept, proof, place-time, offer, cta.

**Scene template folder** `studio/src/scenes/<Id>/` (`<Id>` is PascalCase, unique):
- `index.tsx`: `export default defineScene({component, schema})` where `defineScene` wraps `defineMotion` (`studio/src/motion/schema.ts`). The zod schema always has `layout: choice(...)` over the layout ids in `meta.json`. The component reads colours, fonts, shape and motion tokens only from `useStyle()`; it never imports `studio/src/motion/style.ts`, never hard-codes a hex colour or a font family, and receives media file names only through props.
- `meta.json`:
```json
{
  "id": "OpeningLine",
  "title": "Câu mở đầu trên hình quay",
  "ideaTypes": ["opening"],
  "useWhen": "Một câu, hai câu ngắn; có hình quay làm nền.",
  "avoidWhen": "Câu dài hơn 14 từ.",
  "needs": ["footage"],
  "formats": ["doc", "ngang"],
  "seconds": [3, 7],
  "layouts": [{"id": "low", "title": "Chữ nằm dưới"}, {"id": "stacked", "title": "Chữ xếp tầng"}],
  "example": {"layout": "low", "text": "…", "src": "@A"}
}
```
  `needs` items: `footage`, `image`, `none`. `meta.json` holds design facts only, no status. In `example`, `"@A"` and `"@B"` stand for the two sample media files.
- Storyboard reference: a motion layer with `"component": "scene/<Id>"` and `props.layout`.
- State file `scene-library.json` (repo root, tracked): `{"templates": {"<Id>": {"status": "pending|accepted|rejected", "origin": "seed|<root project slug>", "reason": "", "at": "YYYY-MM-DD"}}, "likedRecipes": []}`. A scene template with no entry counts as `{status: "pending", origin: "seed"}`. Every scene template stays in the studio registry whatever its status, so old storyboards always render; changing status never regenerates code.
- `origin` is the root project slug: a video variant (a multi-Page video is several `projects/<slug>/` folders) resolves to its root project (see `app/server/routes/variants.ts` and `app/shared/variants.ts` for how a variant names its root).
- Usable in a project: `accepted`; or `pending` with origin `seed`; or `pending` with origin equal to the project's root slug. `tools/scenes.py find` offers only usable ones and never a `rejected` one.
- Validation (`tools/reel/validate.py`): error only for a `pending` scene template whose origin is another project; a `rejected` one in a storyboard is a warning.

**Video style:** `storyboard.videoStyle` (string id) -> render props `videoStyle` -> `StyleProvider` -> `useStyle()`. Style list for tools and the app: `studio/src/styles/styles.json`, an array of `{id, title, description, defaultFor}` with `defaultFor` a subset of `["ad", "knowledge"]` (the kinds for which the assistant picks this style by default; every style stays selectable for every kind). The name `look.style` ('paper' | 'clean') is an older, unrelated field: do not reuse or change it.

**Preview clips:** `samples/scene/<Id>~<layout>~<style>.mp4` plus entries in `samples/index.json` with `{group: "scene", name: "<Id>~<layout>~<style>", template: "<Id>", layout, style, file}`, produced by `node tools/samples.mjs --only scene/<Id>`.

**CLI:** `python3 tools/scenes.py list|find|new|accept|reject|restore|accept-used` (Task 5).

---

## Lanes and order

**Creator instructions 2026-12-14:** subagents ran on Fable (`worker-opus` with model `fable`) until about 12:55; from then on every new dispatch (reviews, fix rounds, implementers) is a plain `worker-opus` with no model override. The tier labels on task headings below are history. Lanes and order are unchanged.

- Studio lane, strictly one task at a time (each compile and render reads all of `studio/src`): 1a -> 1b -> 4a -> 4b -> **creator eye test** -> 8 -> 9a -> 9b -> 9c.
- App and tools lane, in parallel with the studio lane: 2 and 3 start with 1a; 5 after 1a; 6 after 5; 7 after 6; 10 after 5.
- Eye test checkpoint: after 4b the main session shows the creator the six scene templates on the first style. Tasks 8 and 9x wait for that verdict; the app and tools lane does not. Stop rule: if most are rejected after two rounds, stop the studio lane and ask the creator for references.

## Wave 1

### Task 1a: Studio plumbing for video styles and scene templates  [worker-sonnet: the contracts are settled below; tests decide]

**Files:**
- Create: `studio/src/styles/index.ts` (`VideoStyle` type, `STYLES`, `StyleProvider`, `useStyle`, `DEFAULT_STYLE`), `studio/src/styles/base.ts` (one neutral placeholder style with id `base`), `studio/src/styles/styles.json`
- Create: `studio/src/scenes/define.ts` (`defineScene`), `studio/src/scenes/index.ts` (generated), `studio/src/scenes/Probe/{index.tsx,meta.json}` (a minimal scene template used by tests and deleted by Task 1b)
- Create: `tools/reel/scenes_index.py`, `tools/tests/test_scenes_index.py`, `scene-library.json` (`{"templates": {}, "likedRecipes": []}`)
- Modify: `studio/src/types.ts` (`videoStyle?: string` on RenderProps), `studio/src/components/MotionLayer.tsx` (resolve `scene/*`), the frame that mounts providers (`studio/src/components/ReelFrame.tsx` or `studio/src/kit/context.tsx`), `studio/src/samples/Sample.tsx`, `studio/src/Root.tsx` (preview duration), `tools/samples.mjs`, `tools/reel/props.py`, `tools/reel/validate.py`, `tools/reel/videos_index.py` (motion-meta covers scenes) and their tests

**Interfaces (Produces):**
- `useStyle(): VideoStyle` with: `id`, `color {ground, surface, ink, inkOnMedia, muted, accent, accentInk, scrim}`, `font {display, body, displayWeight, bodyWeight, upper}`, `shape {radius, stroke}`, `motion` (the kit `MotionTokens` from `makeTokens`). A style is built by a function of the brand (`(brand: FullBrand) => VideoStyle`) so it works for any brand; `StyleProvider` takes the style id and the brand.
- `tools/reel/scenes_index.py`: `load_scenes(root) -> list[dict]` (every meta.json, validated, sorted by id), `load_state(root) -> dict` (the state file with defaults applied per scene template), `usable(meta_id, state, root_slug) -> bool`, `root_slug(project_dir) -> str`, `write_scenes_index(root) -> bool` (regenerates `studio/src/scenes/index.ts` exporting `SCENES: Record<string, MotionDef>` keyed `scene/<Id>`, and refreshes `studio/src/motion-meta.json`), `scene_key(meta) -> str`.
- Validation per "Shared contracts": unknown `videoStyle` id is an error; pending with a foreign origin is an error; rejected is a warning.
- `node tools/samples.mjs --only scene/<Id>` renders that template's clips for every layout and every style; clip length is `meta.seconds[0] + 1` seconds clamped to 3-8; `"@A"`/`"@B"` in `meta.example` become the two sample media files. Index entries per "Preview clips".

**Must do:**
- [ ] Read `MotionLayer.tsx`, `motion/schema.ts`, `samples/Sample.tsx`, `tools/samples.mjs`, `tools/reel/videos_index.py`, `validate.py` around the motion-meta check, `props.py` where `look` is written, and how the tools resolve a variant's root project.
- [ ] Before any change render two baseline stills from `studio/fixtures/smoke-props.json` (frames 15 and 60) into the scratch dir. After your change render them again and compare (`cmp` or pixel diff): they must be identical, proving old projects are untouched.
- [ ] Failing pytest cases first for: `load_scenes` rejecting a meta with an unknown idea type, an empty layout list, an id that differs from its folder, a `needs` or `formats` value outside the lists; `load_state` defaults; `usable` for accepted, pending-seed, pending-own-root, pending-foreign and rejected; a variant resolving to its root; the validation rules; the unknown style id. Then implement.
- [ ] `StyleProvider` is mounted for every template and for `Sample`; when `videoStyle` is absent it supplies `DEFAULT_STYLE`.
- [ ] A test fails when any `studio/src/scenes/*/index.tsx` contains a hex colour literal, a `fontFamily` string literal or an import from `motion/style`.

**Must NOT add:** a second catalog file; status inside meta.json; any visual design beyond the placeholder; new npm dependencies; changes to old templates.

**Done:** `uv run --with pytest --with pillow python -m pytest tools/tests -q` passes; `cd studio && npx tsc --noEmit` exits 0; `cd app && npx tsc --noEmit` exits 0; `node app/server/audit-run.selftest.ts` passes; baseline stills identical; `node tools/samples.mjs --only scene/Probe` writes its clips and index entries.

### Task 1b: First video style and the first two scene templates  [worker-opus: the look every later scene template inherits; every earlier look was rejected]

**Files:** Create `studio/src/styles/<id>.ts` (update `styles.json`, remove the `base` placeholder unless tests need it as default), `studio/src/scenes/OpeningLine/{index.tsx,meta.json}`, `studio/src/scenes/KeyStatement/{index.tsx,meta.json}`, `studio/src/scenes/README.md`. Delete `studio/src/scenes/Probe` and move its test use to a fixture under `tools/tests`. Regenerate the index.

**Must do:**
- [ ] Read `studio/src/kit/CATALOG.md`, the Task 1a files, and the spec's "Evidence" bullets on rejected looks.
- [ ] Design the first video style, for course ads. Study before designing: `reference/max-pilot-p1-r-1.mp4` (`python3 .claude/skills/ffmpeg-skill/scripts/look.py reference/max-pilot-p1-r-1.mp4 -o <scratch>.png`, look at the sheet), three Shotcraft previews (`node tools/recipes.mjs "mở đầu gây chú ý"`, `node tools/recipes.mjs "nhấn một câu"`), and `brands/demo/taste.md` rows dated 2026-12-13. Binding taste rules: real footage stays the hero; card surfaces light or transparent, never dark fills; no small white UI cards with small grey text; no fake app-UI mock panels; no letterboxed landscape clip in a vertical frame; entrances differ between layouts; text clear of faces and of the caption band (`<Safe>`/`<Content>`, `FitText`); size floor 2.6% of the short side. Do not copy palette or tokens from any `studio/src/videos/*` folder.
- [ ] Build `OpeningLine` (idea type opening) and `KeyStatement` (statement): two layouts each, both formats (1080x1920 and 1920x1080; confirm template `free` renders landscape correctly and fix the smallest thing if not), reveals timed by `itemsAt` when the text has parts.
- [ ] Render stills at start, settled and end for each layout and LOOK at each image; fix what you see (overflow, weak hierarchy, text over faces, identical entrances), then render the clips with `node tools/samples.mjs --only scene/OpeningLine` and `--only scene/KeyStatement`.
- [ ] Write `studio/src/scenes/README.md` (max 60 lines): the folder contract, the token rule, the binding taste rules, the still-check loop and the commands. An assistant reads only this when it must build a new scene template.

**Must NOT add:** hard-coded colours or fonts in scene templates; a third template; changes to plumbing beyond a missing token (list any token you added).

**Done:** `uv run --with pytest --with pillow python -m pytest tools/tests -q` passes; `cd studio && npx tsc --noEmit` exits 0; 4 clips under `samples/scene/`; report lists the absolute paths of one settled still per layout.

### Task 2: Idea type on script beats  [worker-sonnet: contained change with clear tests]

**Files:** Modify `tools/reel/script.py`, its tests in `tools/tests/`, `app/shared/types.ts` (`ScriptBeat.idea?: string`), `app/src/screens/Editor/ScriptPane.tsx` (+ its test if one exists), `docs/style/reel-script.md`.

**Interfaces:** Consumes `studio/src/scenes/idea-types.json`. Produces: beat field `idea`; `script.py check` findings `bad_idea` (error, value not in the list) and `missing_idea` (warning, field absent or empty); helper `idea_types(root) -> list[dict]` in `tools/reel/script.py` or a small new module.

**Must do:**
- [ ] Failing tests first: a beat with `idea: "steps"` passes; `idea: "foo"` gives error `bad_idea` naming the beat; a beat without `idea` gives warning `missing_idea`; the approval hash changes when `idea` changes (beats are already inside `HASHED`).
- [ ] The script outline in `ScriptPane.tsx` shows the idea type title after the role title (e.g. "2 · Nỗi đau · Con số"), read from the same JSON; a beat without one shows nothing extra.
- [ ] Add to `docs/style/reel-script.md` (at most 6 lines): each beat carries `idea`, the list lives in `studio/src/scenes/idea-types.json`, it is set before approval, and retagging needs renewed approval.

**Must NOT add:** migration of existing `script.json` files; a blocking error for a missing `idea`.

**Done:** `uv run --with pytest --with pillow python -m pytest tools/tests -q -k script` passes; `cd app && npx vitest run src/screens/Editor` passes; `cd app && npx tsc --noEmit` exits 0.

### Task 3: Start a video by kind  [worker-sonnet: one route, one dialog]

**Files:** Modify `app/server/routes/projects.ts` (+ `projects.test.ts`), `app/src/api/hooks.ts`, `app/src/screens/Projects/Projects.tsx` (+ css module), tests near them. Do not touch `Home.tsx` layout (it opens the same dialog).

**Interfaces (Produces):** `POST /projects` body gains `kind: 'ad' | 'knowledge'` (required for new requests from the dialog), `format: 'doc' | 'ngang'` allowed for every kind, `videoStyle?: string`. The server writes `storyboard.json` with `template: "free"` (internal, never shown), `videoStyle` when given, `video` for landscape exactly as the explainer path does today, and `script.json` `{version: 1, status: "brief", kind}`. Requests that still send `template` (tests, variants) keep working.

**Must do:**
- [ ] Failing route tests first: kind ad + doc; kind knowledge + ngang writes `video` 1920x1080; unknown kind is 400; legacy body with `template` still works.
- [ ] Check that `python3 tools/script.py check` accepts a `script.json` that already has `kind` at status `brief`; if not, report instead of forcing it.
- [ ] Dialog per the spec's "UI brief" surface 1, except the style row: remove "Mẫu"; "Loại video" as two choice cards (Quảng cáo khóa học: "Video ngắn mời người xem đăng ký một khóa học."; Chia sẻ kiến thức: "Giải thích một chủ đề, có dẫn nguồn."); "Khổ" segmented for every kind; preselect the last used kind and format (localStorage); description "Chọn loại video, thương hiệu và giọng đọc.". Keyboard: arrow keys move between the two cards (radio group semantics).
- [ ] Screenshot the dialog at 1440 and 390 px (the app runs with `cd app && npm run dev`; use a free port if 5317 is taken, do not stop a running app) and look at both.

**Must NOT add:** a wizard, a style picker (Task 7), new fields, changes to `GET /templates`.

**Done:** `cd app && npx vitest run server/routes/projects.test.ts src/screens/Projects` passes; `cd app && npx tsc --noEmit` exits 0; `/home/giabao/.claude/skills/impeccable/scripts/impeccable detect --json --changed` run once from `app/` and its findings answered in the report.

## Wave 2

### Task 4a: Scene templates StepFlow and PointList  [worker-sonnet: follows the pattern Task 1 set]
### Task 4b: Scene templates ProofShot and ActionCall  [worker-sonnet: same]

**Files:** Create only `studio/src/scenes/<Id>/{index.tsx,meta.json}` for your two ids; regenerate `studio/src/scenes/index.ts` and `studio/src/motion-meta.json` with `write_scenes_index` and commit them (if the other 4x task committed first, regenerate again rather than merging by hand).

**Idea types:** StepFlow -> steps; PointList -> list; ProofShot -> proof; ActionCall -> cta. Two layouts each, both formats. Do not write to `scene-library.json` (no entry means pending, origin seed).

**Must do:**
- [ ] Read `studio/src/scenes/README.md`, one existing scene template folder and `studio/src/kit/CATALOG.md`. Study one Shotcraft preview per template (`node tools/recipes.mjs "<intent>"`).
- [ ] Same binding taste rules and still-check loop as Task 1 (they are repeated in the README). StepFlow and PointList reveal items with `itemsAt`. ProofShot keeps footage full-bleed with one information element at most. ActionCall states one action; its example uses a neutral line such as "Nhắn tin để nhận lịch học" with no phone number, price or date.
- [ ] Render the clips: `node tools/samples.mjs --only scene/<Id>` for both ids.

**Must NOT add:** changes outside your two folders and the two generated files; new tokens in the style (ask for one in the report if a design truly needs it).

**Done:** `uv run --with pytest --with pillow python -m pytest tools/tests -q -k scenes` passes; `cd studio && npx tsc --noEmit` exits 0; clips exist for both ids.

### Task 5: tools/scenes.py and accept-on-export  [worker-sonnet]

**Files:** Create `tools/scenes.py`, `tools/tests/test_scenes_cli.py`. Modify `tools/render.mjs` and the app's render path if it does not go through `tools/render.mjs` (find it), `Makefile` only if a target is needed.

**Interfaces:** Consumes `load_scenes`, `load_state`, `usable`, `root_slug`, `write_scenes_index` (Task 1a), `idea_types` (Task 2). Produces the CLI:
- `list [--status S] [--idea T] [--json]`
- `find projects/<slug> [--json]`: for each beat of the approved script: beat id, idea type, and the fitting scene templates (the usable ones per "Shared contracts", filtered by the project's format) each with title, layouts, useWhen, avoidWhen, needs and `lastUsed` (slug of the most recent project whose storyboard uses it, by storyboard mtime, or null). Also `styles`: every style, the default for the script kind marked, and `lastStyle` (videoStyle of the most recent other project of the same brand). Exit 1 with a clear message when the script is not approved or a beat has no `idea`. Default output is compact text, a few lines per beat.
- `new <Id> --project <slug> --idea <T> [--idea <T>...]`: scaffolds the folder (meta.json and an index.tsx skeleton that already follows the contract), records `{status: pending, origin: <root slug>}` in `scene-library.json` and regenerates the index.
- `accept <Id>`, `reject <Id> [--reason "..."]`, `restore <Id>` (rejected -> pending): edit `scene-library.json` only.
- `like <recipeId>` / `unlike <recipeId>`: edit `likedRecipes` in `scene-library.json`.
- `accept-used projects/<slug>`: accepts every pending scene template that this project's storyboard uses; prints what it accepted. Called after a successful full render.

**Must do:** failing tests first for each subcommand on a temp tree (fixtures under tmp_path, no real projects); idempotence of accept; reject keeps the folder; `find` on a script missing `idea` exits 1.

**Must NOT add:** anti-repeat rules or scoring (recent use is information only); network access.

**Done:** `uv run --with pytest --with pillow python -m pytest tools/tests -q -k "scenes"` passes.

### Task 6: Scene template API and Library tab  [worker-sonnet]

**Files:** Create `app/server/routes/sceneTemplates.ts` (+ test), `app/src/screens/Library/SceneTemplatesTab.tsx` (+ css module, test), `app/shared/sceneTemplates.ts` (types). Modify `app/server` route registration, `app/src/screens/Library/Library.tsx` (tab + `?tab=scenes`), `app/src/screens/Library/RecipesTab.tsx` (like toggle + "Đã thích" filter), `app/src/api/hooks.ts`.

**Interfaces (Produces):** `GET /scene-templates` -> `{templates: SceneTemplate[], styles: VideoStyleInfo[], ideaTypes: IdeaType[]}` where each template has the meta fields plus `previews: {layout, style, file}[]` (from `samples/index.json`), `lastUsed: string | null`, `usedBy: string[]`. `POST /scene-templates/:id/accept`, `/reject` (body `{reason?: string}`), `/restore`: run the same logic as `tools/scenes.py` (spawn the CLI; do not reimplement) and return the updated template. `GET /recipes/likes` and `PUT /recipes/likes/:id` (body `{liked: boolean}`) through the CLI's `like`/`unlike`, stored in `scene-library.json`.

**Must do:** the spec's "UI brief" surfaces 2 and 3 and its states (empty library, missing preview, failed accept or reject keeps the previous state and offers retry, 390 px list -> detail). Pending first. Counts on the status filter. Screenshots at 1440 and 390 px, looked at.

**Must NOT add:** editing of meta fields in the UI; upload; drag and drop.

**Done:** `cd app && npx vitest run server/routes/sceneTemplates.test.ts src/screens/Library` passes; `cd app && npx tsc --noEmit` exits 0; `impeccable detect --json --changed` run once from `app/`.

## Wave 3

### Task 7: Draft review controls, style choice, Home line  [worker-sonnet]

**Files:** Modify `app/src/screens/Editor/ScenePanel.tsx`, `SceneStrip.tsx`, `TopBar.tsx`, `PreviewPane.tsx` or the smallest set that fits, `app/src/screens/Projects/Projects.tsx` (style row), `app/src/screens/Home/Home.tsx`, a server route for `PUT /projects/:slug/video-style` (+ tests).

**Must do:** the spec's "UI brief" surfaces 1 (style row only), 4 and 5. "Loại mẫu này" calls `POST /scene-templates/:id/reject` then posts an edit request for that scene through the existing feedback path (find how scene feedback reaches the assistant; if no programmatic path exists, show the rejection and leave the request to the creator, and say so in the report). The style control lists every style (the default for the kind first). Switching style writes `storyboard.videoStyle` through the project history so undo works. The export confirmation lists pending scene templates used by the project.

**Done:** `cd app && npx vitest run src/screens/Editor src/screens/Home src/screens/Projects server/routes` passes; `cd app && npx tsc --noEmit` exits 0; screenshots at 1440 and 390 px; `impeccable detect --json --changed` once.

### Task 8: Second video style for knowledge videos  [worker-opus: a second look that every template must survive]

**Files:** Create `studio/src/styles/<id>.ts`; modify `styles.json`. Fix scene templates only where the second style exposes a token they ignored.

**Must do:** a light editorial "paper" direction (the only knowledge look the creator has called acceptable: `docs/style/paper.md`, taste row 2026-11-24), expressed purely as tokens; render every existing scene template under it and look at the stills; clips for every template x layout under the new style.

**Done:** pytest scenes tests pass; `cd studio && npx tsc --noEmit` exits 0; clips exist.

### Task 9a: Scene templates BigNumber and SideBySide  [worker-sonnet]
### Task 9b: Scene templates SourceQuote and ConceptNote  [worker-sonnet]
### Task 9c: Scene templates PlaceTime and OfferLine  [worker-sonnet]

Same contract, rules and Done as Task 4. Idea types: BigNumber -> number; SideBySide -> compare; SourceQuote -> quote (shows a source line; the example names no real source, use "Nguồn: tài liệu mẫu"); ConceptNote -> concept; PlaceTime -> place-time and OfferLine -> offer (examples use placeholder wording such as "Lịch khai giảng" and "Ưu đãi tháng này" with no figures). Render under both styles.

### Task 10: Assistant instructions  [main session, not delegated]

Rewrite the Production part of `.claude/skills/make-reel/SKILL.md` (and the Codex mirror under `.agents/skills/` if it is a copy) and `CLAUDE.md` rules 5-7 and 11 for the new flow: `tools/scenes.py find` after script approval, fill accepted scene templates, `tools/scenes.py new` only when nothing fits (then read `studio/src/scenes/README.md`), never open earlier `studio/src/videos/*` folders, no per-video STYLE.md/style.ts/style frame, eye review only for scenes using a pending scene template. Freeze `docs/style/concepts.md` with a header. Trim `docs/style/scene-kit.md` to what the README does not cover or point to it.

## Final review (main session)

Read the whole branch diff, run `make test` equivalents (pytest, both tsc, app vitest, `npm run e2e`), render all clips (`node tools/samples.mjs --only scene` or per id), look at one contact sheet per scene template, triage the ledger, then show the creator the previews (app Library tab "Mẫu cảnh") for the eye test. Stop rule from the spec: if most are rejected after two rounds, stop and ask the creator for references.

## Ledger

| Task | Agent | Status | Review | Notes |
|---|---|---|---|---|
| 1a | worker-sonnet | pending | | |
| 1b | worker-opus | pending | | |
| 2 | worker-sonnet | pending | | |
| 3 | worker-sonnet | pending | | |
| 4a | worker-sonnet | pending | | |
| 4b | worker-sonnet | pending | | |
| 5 | worker-sonnet | pending | | |
| 6 | worker-sonnet | pending | | |
| 7 | worker-sonnet | pending | | |
| 8 | worker-opus | pending | | |
| 9a | worker-sonnet | pending | | |
| 9b | worker-sonnet | pending | | |
| 9c | worker-sonnet | pending | | |
| 10 | main | pending | | |

Notes:
- Merge hazard: the main checkout still holds uncommitted copies of GLOSSARY.md, the roadmap, ADR 0004 and `.scratch/scene-template-library/spec.md`. Before merging this branch, restore or remove those copies in main (their content is on this branch).
- Worktree setup: `node_modules` x3, `music`, `sfx`, `reference` are symlinks; `library/*` media are hardlinks to the main checkout (the Remotion bundler does not follow per-file symlinks).
- Smoke render in the worktree passed 2026-12-14 (`node tools/samples.mjs --only transition/cube --force`).

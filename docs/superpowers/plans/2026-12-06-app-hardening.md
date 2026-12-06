# App hardening + chat skills Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the app safer and faster to use: direct scene editing, undo, AI-edit visibility, verified TTS takes, validated storyboards, hardened per-video renders, and a chat that can call skills.

**Architecture:** Changes stay inside existing layers: app/src (React editor + chat UI), app/server (Hono routes, jobs, render), tools/reel (Python pipeline + long-lived worker), studio (Remotion). No new services or dependencies.

**Tech Stack:** React 19 + TanStack Query + Vitest (app), Hono on Node 24 (server), Python 3 + pytest (tools), Remotion 4.0.544 (studio), whisper.cpp (.whisper/).

**Spec:** docs/superpowers/specs/2026-12-06-app-hardening-design.md (each task names the spec decision number it implements — read that decision first).

## Global Constraints
- All UI copy in Vietnamese; code, comments, commit messages in English.
- No new npm or Python dependencies. Never edit VieNeu-TTS/.
- Old projects (no schemaVersion, no seed, no raw cache) must still open, prepare and render; validation warns, never blocks opening.
- Commit messages: single line, no body, no Co-Authored-By trailer. Stage only your own files by explicit path (other workers share the tree). Never git add -A.
- Testing cadence: per task run only the tests for touched files/modules (commands given per task). Full suite only at final review.
- Do not run full renders or full prepare on real projects; use unit tests and fakes.

## Review Focus
1. Undo after an AI edit then a local edit: stack order must restore exactly the pre-AI storyboard after two undos (Task 2 test).
2. Saving while the AI is writing (409): the local edit must be recoverable via redo, never silently lost (Task 2 test).
3. A take that is silent or garbled (whisper returns empty text) must retry with a different seed and, after 2 retries, keep the best take and warn — prepare must not fail (Task 4 test).
4. Codex chat with "/make-reel abc" must receive the rewritten instruction, Claude chat must receive the text unchanged; text with "/" not at the start is untouched (Task 3 test).
5. Server restart mid-render leaves temp parts; next boot must delete only temp parts, never reel-vN.mp4 or snapshots (Task 6 test).

---

### Task 1: Scene panel, save status, chip labels, render-done toast (spec decision 1)
Agent: worker-sonnet.
**Files:**
- Create: app/src/screens/Editor/ScenePanel.tsx (+ ScenePanel.test.tsx)
- Modify: app/src/screens/Editor/PreviewPane.tsx (mount panel under preview), SceneStrip.tsx (chip label), TopBar.tsx (save status chip), editorState.ts (add moveScene), and wherever render job completion is observed (useDoneJobIds) for the toast.
**Interfaces:**
- Produces: `moveScene(sb: Storyboard, id: string, dir: -1 | 1): Storyboard` in editorState.ts; ScenePanel edits only via the provider's `update(fn)` (Task 2 wraps update with history).
- Consumes: existing addScene/duplicateScene/removeScene, useAutosave state (state/dirty/error/retry).
- [ ] Test `moveScene`: moves s2 above s1; no-op at edges; unknown id returns same object.
- [ ] Test ScenePanel: editing caption textarea calls update and the scene's caption changes; delete asks confirm; duplicate inserts a copy with a new id (newSceneId) right after.
- [ ] Test chip label: first ~4 words of say, fallback to id when say empty.
- [ ] Implement; save chip shows "Đang lưu…", "Đã lưu", "Lỗi lưu — Thử lại" (button calls retry).
- [ ] Toast when a render job of this project finishes: "Render xong" with link "Xem" (Bản render screen) and "Tải về" (direct mp4 URL with download attribute).
- [ ] Run: `cd app && npx vitest run src/screens/Editor && npx tsc --noEmit` → pass.
- [ ] Commit: "Editor: edit scene text, order, duplicate and delete in place".

### Task 2: Undo/redo, AI lock and AI change summary (spec decisions 2-3)
Agent: worker-sonnet. Starts after Task 1 is reviewed.
**Files:**
- Create: app/src/screens/Editor/history.ts (+ history.test.ts), app/src/screens/Editor/diffSummary.ts (+ test)
- Modify: EditorContext.tsx, autosave.ts (409 path), Editor.tsx (shortcuts), ScenePanel.tsx (read-only while busy).
**Interfaces:**
- Produces: `createHistory(limit = 50)` with `push(sb)`, `undo(current): Storyboard | null`, `redo(current): Storyboard | null`, `clearRedo()`; `summarizeChange(before: Storyboard, after: Storyboard): string` (Vietnamese, e.g. "AI vừa đổi: cảnh s2 (lời đọc), thêm cảnh s5"; "" when equal).
- [ ] Tests: limit drops oldest; undo after AI adopt then local edit needs two undos to reach pre-AI state; redo restores; new push clears redo.
- [ ] Test: on 409 the discarded local storyboard is pushed so redo recovers it.
- [ ] Tests summarizeChange: changed say/caption, added, removed, reordered scenes.
- [ ] Implement: snapshot before every update() and before adopting an external change; Ctrl+Z, Ctrl+Shift+Z, Ctrl+Y (ignored while focus in a textarea/input so native text undo works); while chatBusy, panel inputs disabled with hint "AI đang sửa…"; after adopting an external change show summarizeChange as a toast with an "Hoàn tác" action.
- [ ] Run: `cd app && npx vitest run src/screens/Editor && npx tsc --noEmit`.
- [ ] Commit: "Editor: undo and redo, lock while AI edits, show what AI changed".

### Task 3: Chat skills picker and simpler chat (spec decision 11)
Agent: worker-sonnet.
**Files:**
- Create: app/server/chat/skills.ts (+ skills.test.ts), app/src chat skill picker component (+ test) next to ChatBody.
- Modify: app/server/routes/chat*.ts (GET /chat/skills), app/server/chat/service.ts or runner.ts (codex rewrite), app/server/chat/stream.ts (Skill tool summary), ChatBody.tsx (picker + "Nâng cao" collapse).
**Interfaces:**
- Produces: `listSkills(root: string): Promise<{name: string; description: string}[]>` reading .claude/skills/*/SKILL.md YAML frontmatter (name, description; skip dirs without SKILL.md; sort by name); `codexPrompt(prompt: string): string` — leading "/name rest" where name is a listed skill → "Đọc .agents/skills/<name>/SKILL.md và làm theo hướng dẫn trong đó. Yêu cầu: <rest>"; otherwise unchanged.
- [ ] Tests listSkills on a temp dir: 2 skills + 1 dir without SKILL.md → 2 entries.
- [ ] Tests codexPrompt: "/make-reel abc" rewritten; "hãy /make-reel" unchanged; "/unknown x" unchanged.
- [ ] Test stream: a Skill tool_use line yields summary "Đang dùng skill <name>".
- [ ] Picker: typing "/" at start of input opens a filtered list (name + description), arrows + Enter insert "/name ", Esc closes. Engine/account/model/effort controls move into a collapsed "Nâng cao" section; defaults unchanged.
- [ ] Run: `cd app && npx vitest run server/chat src/screens && npx tsc --noEmit` (adjust to the chat test paths).
- [ ] Commit: "Chat: call repo skills with a slash picker for Claude and Codex".

### Task 4: TTS seed, raw-take cache, take verification, pronunciation table (spec decisions 4-6, TTS side)
Agent: worker-sonnet.
**Files:**
- Create: tools/reel/pronounce.py, tools/reel/verify.py (+ tools/tests/test_pronounce.py, test_verify.py)
- Modify: tools/reel/tts.py, cache.py, pipeline.py, config.py (TTS_KEYS / seed / verify), align.py (reuse transcript).
**Interfaces:**
- Produces: `load_pronounce(path) -> list[tuple[str, str]]` parsing a markdown table "| viết | đọc |" (skip header/separator/empty rows); `apply_pronounce(text, table) -> str` whole-word, case-insensitive, longest match first; `score_take(say: str, transcript: str | None, duration: float) -> tuple[bool, float]` (ok, similarity); `scene_seed(scene_id: str, base: int | None) -> int` stable (hash of id, or base + index-free hash).
- Pipeline result per scene gains `warnings: list[str]` (e.g. "s3: giọng đọc có thể sai, đã thử 3 lần").
- [ ] Tests pronounce: table parse; "Zalo" → "da lô"; does not touch "Zalong"; captions never pass through it.
- [ ] Tests score_take: identical text ok; empty transcript fails; duration < 0.5x or > 2x of len(say)/chars-per-second estimate fails; similarity uses align.norm.
- [ ] Test pipeline with a fake synth: first two takes fail verification, third passes → used, seeds differ; all three fail → best kept + warning, no exception.
- [ ] Test cache: changing speed/loudness/pauseAfter reuses raw take (fake synth called once); changing say or seed re-synthesizes.
- [ ] Seed: pass to upstream infer if its signature accepts it, else set torch/random/numpy seeds before infer. Raw take kept (do not delete raw.wav). Whisper transcript saved with the take and reused for word timings for every spoken scene when whisper is installed; no whisper → duration-only check and current estimate fallback.
- [ ] Run: `uv run --with pytest python -m pytest tools/tests -q -k "tts or cache or pipeline or align or pronounce or verify"`.
- [ ] Commit: "Voice: seeded takes, verify and retry, raw cache, brand pronunciation table".

### Task 5: Storyboard validation at save, schemaVersion, one source for motion meta (spec decision 6 lint + 7)
Agent: worker-sonnet.
**Files:**
- Modify: tools/reel/validate.py (say lint warnings, schemaVersion/migrate, component list from motion-meta), tools/reel/props.py (OWNS_EXIT from motion-meta), the generator of studio/src/videos/index.ts (also writes studio/src/motion-meta.json), tools/worker.py (validate command), app/server/routes/projects.ts (PUT validates via worker; sizeOf uses resolved config), app/shared/types.ts (schemaVersion, validation result type), app/src (show warnings/errors toast on save and on external change). Do NOT edit app/server/index.ts, watcher.ts, render.ts (Task 6/7 own them).
**Interfaces:**
- Produces: worker command `{"cmd": "validate", "slug": ...}` → `{errors: string[], warnings: string[]}`; `migrate(sb: dict) -> dict` sets schemaVersion 1 when missing; studio/src/motion-meta.json `[{name, ownsExit, slug|null}]`.
- Consumed by Task 7: the generator script path and its output format (Task 7 adds per-slug index output).
- [ ] Tests lint: say "Giá 999K" warns (digit); "học Zalo" warns unless Zalo in pronounce table; "%" warns; caption with digits does not warn.
- [ ] Test migrate: missing version → 1; existing 1 unchanged.
- [ ] Test props reads ownsExit from motion-meta (fixture) and validate rejects an unknown component.
- [ ] Test server PUT: invalid storyboard (fake worker returns errors) → 400 with Vietnamese message; warnings → 200 with warnings in body.
- [ ] Run: `uv run --with pytest python -m pytest tools/tests -q -k "validate or props or worker or videos"` and `cd app && npx vitest run server/routes && npx tsc --noEmit` and `cd studio && npx tsc --noEmit`.
- [ ] Commit: "Storyboard: validate on save, schema version, motion meta from one source".

### Task 6: Render hardening (spec decision 9)
Agent: worker-sonnet.
**Files:**
- Create: tools/render.mjs or a Makefile-driven node script (CLI render + limiter), app/server/sweep.ts (+ test)
- Modify: app/server/render.ts (timings, timeouts, Vietnamese missing-media error), app/server/index.ts (boot sweep, abort jobs on SIGTERM/SIGINT, prewarm on studio/src change), app/server/jobs.ts (abortAll), app/server/watcher.ts (ignore *.mp4.ts), Makefile (render P=...), CLAUDE.md render command line.
**Interfaces:**
- Produces: `sweepTempRenders(projectsDir: string): Promise<string[]>` (deleted paths); `JobQueue.abortAll(): void`; project.json renders[name] gains `startedAt, endedAt, bundleMs, renderMs`.
- [ ] Test sweep: deletes reel-v3.tmp.mp4, reel-v3.lim.mp4, reel-v3.0.mp4, reel-v3.0.mp4.ts, reel-v3.0.aac; keeps reel-v3.mp4, reel-v3.storyboard.json, reel-v2.mp4.
- [ ] Test abortAll aborts running and pending jobs.
- [ ] make render P=projects/<slug>: next free reel-vN, studio render, then ffmpeg with the same limiterArgs (import from render.ts or a shared module).
- [ ] timeoutInMilliseconds: 120000 on selectComposition and renderMedia; prewarm getServeUrl debounced 3000 ms after studio/src change.
- [ ] Run: `cd app && npx vitest run server && npx tsc --noEmit`.
- [ ] Commit: "Render: limiter for CLI renders, temp sweep, abort on shutdown, prewarm, timings".

### Task 7: Per-video bundle and lazy preview components (spec decision 10)
Agent: worker-opus (bundler + preview + generator span 3 modules). Starts after Tasks 5 and 6 are reviewed.
**Files:**
- Modify: the videos index generator (per-slug index output), app/server/render.ts getServeUrl (slug-aware cache key + webpackOverride alias), app/server/audit-run.ts, studio/src/components/MotionLayer.tsx (or wherever videos/index is consumed), app preview loading.
**Interfaces:**
- Consumes: Task 5 generator + motion-meta.json; Task 6 render.ts.
- Produces: `getServeUrl(slug: string): Promise<string>`.
- [ ] Test: generator writes a per-slug index containing only that slug's MOTION import.
- [ ] Test: bundle cache key differs per slug and per studio/src change.
- [ ] Studio CLI (npx remotion studio / render) keeps working with the full index (default alias).
- [ ] App preview loads a video's MOTION via dynamic import; other videos' modules are not loaded (check vite build chunk output).
- [ ] Run: `cd app && npx vitest run server && npx tsc --noEmit`, `cd studio && npx tsc --noEmit`, then one real render of the smallest project through the app API or a test harness to confirm it renders.
- [ ] Commit: "Render: bundle and preview load only the current video's components".

### Task 8: Repo hygiene and safe sync (spec decision 8) — main session
- [ ] gitignore projects/*/audit.json, projects/*/audit-measure.json; track library/media-index.json.
- [ ] tools/sync.sh: --backup-dir (remote <remote>/_backup/<date>/<sub>, local library/.sync-backup/<date>) on push and pull; gitignore .sync-backup.
- [ ] Commit approved khai-gianh-lop-facebook files (storyboard.json, script.md, BUILD.md, studio/src/videos/khai-gianh-lop-facebook, regenerated videos/index.ts if it references it).
- [ ] List junk/typo projects to the user for a yes/no.

# App hardening + chat skills — design (2026-12-06)

Source: expert review in session 2026-12-06 (5 reviewers: render, TTS, UI, architecture, quality). User said "làm tất cả" for the 10 recommendations plus: the in-app chat must be able to call skills.
User is not an editing expert: judges by feel, so every change must remove friction or silent failure, not add choices.

## Goals
1. Edit scenes directly in the Editor (no chat round-trip for text/order).
2. Undo/redo, including undoing an AI chat edit.
3. AI chat and user never silently overwrite each other; user sees what the AI changed.
4. Bad TTS takes are caught and retried automatically.
5. Reproducible takes (seed) and cheap re-post-processing (speed/loudness/pause do not re-run the model).
6. Pronunciation problems caught before GPU time; brand pronunciation table applied automatically.
7. Storyboard validated when saved (not at render), versioned, and duplicated knowledge (Python vs TS) has one source.
8. No data loss: approved video committed, sync keeps backups, media index in git, generated noise ignored.
9. Render hardening: CLI render gets the limiter, temp files swept, jobs aborted on shutdown, bundle pre-warmed, render timings recorded, explicit timeouts.
10. Render bundle and preview load only the current video's components.
11. Chat can call skills: "/" picker listing repo skills, works for Claude and Codex, skill use visible in the stream.

## Non-goals / anti-goals
- No new editing features beyond: caption, say, reorder, duplicate, delete (media swap stays in chat; logged as later).
- No change to VieNeu-TTS/ (upstream).
- No renaming of existing project slugs; no deletion of projects without the user's yes.
- No permission sandbox for the chat agent (stays --dangerously-skip-permissions / --yolo); trust model documented instead.
- Anti-goal: anything that makes a one-word fix slower than today, or that blocks old projects from opening (validation warns, never blocks opening).

## Approach (decided in conversation: do all, my calls below)
Parallel tasks on disjoint files, per-task reviewer, final whole-branch review by main session.

### Decisions per item (my calls)
1. Scene panel under the preview for the scene at the playhead: textareas for caption and say, buttons move up/down, duplicate, delete (confirm). Uses existing editorState helpers (addScene/duplicateScene/removeScene, app/src/screens/Editor/editorState.ts:14-35) and update() + autosave. Also: save status chip ("Đang lưu / Đã lưu / Lỗi lưu — Thử lại") from useAutosave state; filmstrip chips labelled with first words of say (fallback id); toast "Render xong — Xem / Tải về" when a render job finishes.
2. Undo/redo: bounded (50) stack of storyboard snapshots in the Editor provider; Ctrl+Z / Ctrl+Shift+Z (and Ctrl+Y); snapshot pushed before every local change and before adopting an external (AI) change, so the AI edit is one undo step. Undo writes through the normal autosave path. On 409 conflict the discarded local edit stays in the redo stack (not lost).
3. While the chat is busy (chatBusy event), editing controls are read-only with a hint "AI đang sửa…". After an external change is adopted, show a short summary "AI vừa đổi: cảnh s2 (lời đọc), thêm cảnh s5…" computed client-side by diffing the previous snapshot by scene id and top-level fields.
4. Take verification (tools/reel): after synthesis, check duration against a chars-per-second band (always) and, when whisper is installed, transcribe and compare to say with align.norm similarity. Fail → retry with next seed, max 2 retries; still failing → keep best take and report a warning for that scene (shown in app voice progress / prepare output). The transcript is saved and reused for word timings, so every spoken scene gets real word timings (not only anchored ones). Config: tts.verify (default true), thresholds in code constants.
5. Seed: per-scene seed (default derived from scene id hash, override tts.seed) passed to upstream if supported else torch/numpy seed set before infer; seed part of the raw-take cache key. Raw take cached as audio/<id>-<rawkey>.raw.wav (key = ref bytes, say after pronounce, sampling params, seed); post-processed file keyed by rawkey + speed/trim/loudness/pauseAfter/denoise-post. Changing speed/loudness re-runs only ffmpeg.
6. Pronunciation: brands/<brand>/pronounce.md table (| viết | đọc |) parsed and applied to say (whole-word, case-insensitive) before TTS; captions untouched. validate.py warns (not errors) when say contains digits, Latin-only tokens not in the pronounce table, or % + / & @ symbols.
7. Storyboard: "schemaVersion": 1; missing = 1 (migrate() hook at load, no-op today). PUT /projects/:slug/storyboard runs the Python validator through the long-lived worker (tools/worker.py) and returns warnings/errors; errors reject the save with a Vietnamese message, warnings are returned for display. External (AI) changes: server validates on the changed event and pushes a toast with problems. Single source: a generated studio/src/motion-meta.json (component name, ownsExit, videos slug) produced by the same generator as studio/src/videos/index.ts; props.py reads OWNS_EXIT from it; validate.py reads the component list from it; app sizeOf uses the Python-resolved config (or the same merge order) — no divergent reimplementation.
8. Repo hygiene (main session): commit the approved khai-gianh-lop-facebook files only; gitignore audit.json/audit-measure.json; tools/sync.sh adds --backup-dir on the destination (remote: <remote>/_backup/<date>, local: library/.sync-backup/<date>) so overwritten files are kept; track library/media-index.json in git. Junk/typo projects listed to the user for a yes/no, not touched.
9. Render: make render P=projects/<slug> (studio CLI render + same limiterArgs via a small node or shell step, next reel-vN). Server boot sweeps projects/*/ temp render files (*.tmp.mp4, *.lim.mp4, *.N.mp4, *.mp4.ts, *.aac parts); SIGTERM/SIGINT aborts running jobs before exit; watcher ignores *.mp4.ts. Watcher pre-warms getServeUrl() debounced (~3 s) after studio/src changes. renders[name] in project.json gains startedAt, endedAt, bundleMs, renderMs. timeoutInMilliseconds: 120000 on selectComposition/renderMedia; missing media error rewritten to Vietnamese naming the file.
10. Per-video bundle: render bundle uses a webpackOverride alias so videos/index resolves to a generated per-slug index (only that slug's MOTION); bundle cache key includes slug. App preview loads per-video MOTION via dynamic import() per slug (vite code-split). Shared motion/kit unaffected. tsc still checks everything (acceptable).
11. Chat skills: server GET /chat/skills lists .claude/skills/*/SKILL.md frontmatter (name, description; Vietnamese label if present). Chat input: typing "/" opens a picker (filter, Enter to insert "/name "). Claude engine: prompt sent as is (claude -p supports /skill). Codex engine: a leading "/name args" is rewritten to "Đọc .agents/skills/<name>/SKILL.md và làm theo. Yêu cầu: args". Stream shows "Đang dùng skill <name>" for Skill tool events. Also: engine/account/model/effort move into a collapsed "Nâng cao" section with current defaults.

## Trust model (documented, unchanged)
The app server binds 127.0.0.1 with host/origin guard. The chat agent runs with full permissions in the repo root: anything it reads (web pages, media text) can steer it. Single-user local tool; do not expose the port.

## Left to the builder
Exact component layout and CSS within the existing design language; thresholds for take verification (start: similarity >= 0.8, duration within 0.5x–2x of estimate).

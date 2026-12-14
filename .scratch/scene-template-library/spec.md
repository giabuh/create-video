# Scene template library and video creation flow

Status: needs-info

Design discussion (grilling) on 2026-12-14. The creator confirmed the decisions and the consolidated proposal (P1-P6) the same day ("ok được"). Still open: the UI design study, to be made with the `impeccable` skill (creator instruction 2026-12-14) and shown to the creator before any app code.
Terms: `GLOSSARY.md`. Related: `docs/superpowers/specs/2026-12-11-video-quality-roadmap.md` (this is row 3 pulled forward, plus project creation),
`.scratch/studio-redesign/spec.md`, `.scratch/video-workflow-review/spec.md`, `.scratch/sources-and-claims/spec.md` (parallel session, row 2).

## Problem (creator, 2026-12-14)

1. The "Mẫu" field in "Dự án mới" lists eight code folder names with no explanation; the creator cannot tell which to pick.
2. Videos come out clumsy: cards are ugly and assistants copy earlier videos ("ngựa quen đường cũ").
3. One video takes very long and burns far more tokens than before.

## Evidence (2026-12-14, at bd2d855)

- The dropdown is the sorted folder list of `studio/src/templates` (`app/server/routes/settings.ts:107`); labels are raw names; the preselected value is the first alphabetically (`app/src/screens/Projects/Projects.tsx:92`), ignoring `config.json` `defaults.template`. Projects per template: fast-cut 8, explainer 8, free 5, max 3, story 1, slideshow 1, split-compare 1, testimonial 0.
- The template choice sets the outer frame only (transitions, captions, CTA, look). Cards are written per video whatever the template: the two latest fast-cut videos carry 357 and 916 lines of per-video code; `free` videos 755-1622 lines. Older rendered videos (`2026-11-25-hoc-de-tu-lam`, `hd-sdh` series) have none.
- One new video needs about 22 mandatory steps and about 48 KB of instructions read up front (CLAUDE.md, make-reel, scene-kit, CATALOG, taste, concepts, playbook, reviews).
- The 124 scene recipes are reference only (Shotcraft clips plus text); the kit holds primitives only, so every card is designed from scratch during a video.
- Six recent video folders share one palette (#0B1530, #1E3A8A, #FFD400); one `style.ts` says "copied from ...aplus" although `docs/style/concepts.md` says A+ is not a standard.
- Every assistant-designed look was later rejected (`brands/demo/taste.md`): ghost-editor ports 11-21, card + footage mould 11-29, A and A+ on 12-13, white and frosted cards 12-13.
- Token cost per video could not be measured from local session logs. Do not quote before/after token figures until a real run is measured.
- Outside systems (10 repos read for structure only, output quality not viewed): cheap ones use runnable units plus a short metadata index (remocn, talkcraft, cinetic); prose recipes make the agent rewrite code each time (shotcraft, about 80 KB mandatory reading); look is always separate tokens; prose-only anti-repeat rules do not work. Reusable code licences: remocn, snapcn, cinetic, claude-code-video-toolkit (MIT), shotcraft (Apache-2.0). Ideas only: talkcraft, anything2explainer (non-commercial), OpenMontage, mortiflix (AGPL).

## Decisions confirmed by the creator (2026-12-14)

1. No baseline video: the earlier videos are on another machine, and the one built there had badly placed cards and information. "Good" is judged by eye on new previews.
2. Designs are made once, approved, then reused; per-video bespoke design stops being the default. This supersedes "AI writes bespoke scenes per video" (chốt 2026-11-29) and "design cards and animation specifically for the approved idea" (`.scratch/video-workflow-review/spec.md`, 2026-12-13).
3. A library unit is a **scene template**: runnable, ready-made, with several layouts. Not a reference text and not a whole-video template.
4. Vocabulary: Mẫu cảnh (scene template), Công thức dựng cảnh (scene recipe, reference only), Phong cách video (video style), Mẫu tham khảo (unchanged). The bare word "Mẫu" leaves the new-video UI; the eight folder names stay internal so old projects render.
5. Project creation asks only: name, video kind, format (vertical or landscape), brand, voice. Style may be preselected. (The default for style is revised in proposal P2.)
6. The visual bar comes from references the creator supplies plus candidates the assistant finds; nothing counts as accepted without the creator seeing a moving preview.
7. Scope now: two video kinds only, course ads and knowledge-sharing videos. Both are covered from the start. More kinds later.
8. Scene templates are classified and found by what a script line conveys (a closed list of about twelve types, shared by both kinds), not by playbook role.
9. The creator's model, confirmed on a diagram: after script approval the assistant looks through the library and decides; it uses a fitting scene template, otherwise it builds a new one with Remotion (as a reusable scene template, not per-video code) and adds it to the library. Use the library to the maximum. No cap on new scene templates per video and no mandatory anti-repeat conditions; recent use is shown as information only.
10. A new scene template enters the library as pending. The video it was built for uses it; other videos may reuse it only once it is accepted. A rejected one is never reused.
11. The library starts with a seed batch built in a separate design session, not inside a real video.
12. The creator works with both Claude and Codex. Everything (index, search, checks) is a command in `tools/` plus project files, identical for both.
13. The creator seldom sends references. The seed must not wait for them: the assistant proposes candidates from the 124 recipes and permissively licensed libraries; references sent later are recorded for the next expansion.

## Decided by the assistant after the creator deferred ("đề xuất đi")

14. Pending scene templates become accepted when the creator requests export of a video that contains them, unless rejected. Rejecting stays possible at any time, in chat or with one click.

## Consolidated proposal, confirmed by the creator 2026-12-14

- P1 Per-video flow for the assistant: read a slimmed make-reel plus the script playbook; run one command that lists fitting scene templates per line; fill words and footage; build a new scene template only when none fits; machine audit; show the draft. Removed for new videos: per-video STYLE.md, style.ts and style frame; per-video recipe research; reading `concepts.md` and the visual rows of `taste.md` at the start; prose rules on "least used", banned defaults and varying entrances; eye review of every frame (kept only for scenes using a new scene template; accepted templates rely on the audit); hand-called task logging per action (tools record the stage instead). Kept: facts gate, direction choice, script approval, audit, export only on request, post-render checks.
- P2 Creator stops: choose direction, approve script, review draft and request export. The assistant picks the video style by itself (by kind, avoiding the previous video's style); the creator can switch style on the draft, which re-renders with other tokens. This revises decision 5 (which made the style pick a stop) because of decision 13 and studio-redesign Q20.
- P3 Old anchors: assistants do not open earlier video folders; `docs/style/concepts.md` is frozen as history and no longer read; visual praise and rejections live on scene templates (accepted or rejected); `taste.md` keeps script feedback. The eight old templates, 26 shared cards and old video folders stay untouched so old projects open and render, hidden from new videos.
- P4 Order of work. M1 eye test: five or six scene templates on one video style as preview clips in the existing effects gallery; the creator accepts or rejects. Stop rule: if most are still rejected after two rounds, stop and get references from the creator before building anything else. M2: rest of the seed (one scene template per line type, two layouts each), second style, search command, pending/accepted/rejected states. M3: one real ad and one real knowledge video; measure tokens and time. UI (impeccable) is designed after confirmation and built alongside M2: creation entry (Projects and Home), "Thư viện mẫu cảnh" tab with preview and accept/reject, style switch on the draft, a "like" on recipes.
- P5 Names still to confirm: "Loại video (video kind)" and a name for the per-line type (proposed "Loại ý (idea type)").
- P6 Record an ADR for decision 2 and update the roadmap after confirmation.

## Constraints for the design

- The per-line type is part of the approved script: `tools/reel/script.py` `HASHED` covers `beats`, so it is set before approval and retagging needs renewed approval.
- Pending scene templates must not be workspace decisions: `workspace_gate` (`tools/reel/script.py:284`) blocks production while decisions are open, and the creator checks in rarely.
- Existing projects are out of scope (roadmap, 2026-12-11): no migration.
- Implementation runs on its own branch and worktree; the sources-and-claims session works on `main`. Shared files: `app/src/screens/Library/Library.tsx`, `.claude/skills/make-reel/SKILL.md`, `CLAUDE.md`, `docs/style/knowledge-video.md`, `GLOSSARY.md`.
- Committed on the feature branch `worktree-scene-template-library` (2026-12-14); nothing is pushed.


## UI brief (impeccable shape, 2026-12-14) — waiting for the creator's confirmation

Mode: Operate. Established visual world: inherit the app as built (neutral surfaces, yellow accent, `app/src/ui` components). These are extensions of existing surfaces, so no new identity and no concept round. No DESIGN.md exists; do not create one for this work.

**Job and audience.** The creator and staff, mostly on desktop, sometimes on a phone. They watch and click; they do not fill forms or read jargon. They arrive to start a video, to look at what the library holds, or to review a draft.

**Outcomes.**
- Start a video without meeting a term they cannot judge ("explainer", "fast-cut" never appear).
- Decide accept or reject on a scene template by watching it move.
- On a draft, see which scenes use a new scene template, reject one, and switch the video style, without leaving the draft.

**Surfaces.**
1. "Dự án mới" dialog (`NewDialog` in `app/src/screens/Projects/Projects.tsx`, also opened from Home). Order: Tên dự án; Loại video as two choice cards (Quảng cáo khóa học, Chia sẻ kiến thức), each with one plain line on what it is for; Khổ as the existing segmented control (Dọc 9:16, Ngang 16:9), now for every kind; Thương hiệu; Page đăng video (unchanged); Giọng. One quiet row "Phong cách: AI tự chọn" with "Đổi" that reveals the styles as small moving previews. The "Mẫu" field is removed. The last used kind and format are preselected. Dialog description: "Chọn loại video, thương hiệu và giọng đọc."
2. Library tab "Mẫu cảnh", placed before "Công thức dựng cảnh", same list-plus-preview composition as `RecipesTab`. Filters: search, Loại ý, Trạng thái (Chờ duyệt, Đã duyệt, Đã loại) with counts; pending first. Row: name, idea type, number of layouts, status, last used. Detail: looping preview, layout picker, style picker that re-skins the preview, "Dùng khi nào", videos that use it. Actions: Duyệt and Loại while pending; Loại when accepted; Khôi phục when rejected. Rejecting offers one optional line for the reason and never requires it.
3. Library tab "Công thức dựng cảnh": add a "Thích" toggle per recipe and a "Đã thích" filter.
4. Draft (Editor): a "Mẫu mới" chip on scenes that use a pending scene template; in the scene panel a line "Mẫu cảnh: <name> · <layout>" with "Loại mẫu này" (the assistant then redoes that scene); a "Phong cách" control near the preview that opens the styles as previews and re-renders on choice, undoable; the export confirmation lists the new scene templates that export will accept.
5. Home: no layout change. A quiet line "N mẫu cảnh chờ duyệt" links to the Library filter. Pending scene templates never appear under "Chờ bạn quyết định" and never block work.

**States and ranges.** Library with 0, about 12 and 200 scene templates; 2 to 6 styles; 0 to 10 pending in one video; names up to about 40 Vietnamese characters; previews 3 to 8 seconds. Empty library (explains that the first set is being prepared), missing preview clip, failed accept or reject (state stays as it was, with a retry), offline preview.

**Interaction and layout.** Desktop: list left, preview right, as in RecipesTab. At 390 px: the list opens the detail as its own view; accept and reject stay reachable with one thumb. Keyboard reaches every control; previews are muted and respect reduced motion (poster frame plus play).

**Anti-goals.** A template marketplace look; grids of identical shadowed cards; any English or internal name in the UI; a wizard; any required text field beyond the project name.

**Build path.** Code-led, directly in the app on the feature branch (impeccable guidance for Operate surfaces), read `reference/craft-floor.md` before the first UI edit, verify with `impeccable shot` at 1440 and 390 px, run `impeccable detect --json --changed` once at the end. Never run `impeccable hooks on` or `npx impeccable login`.

**For the builder to settle in the plan, not in the UI.** Which internal frame a new video uses per kind and format; how preview clips are produced (the existing `make samples` gallery mechanism is the starting point); where scene template state and recipe likes are stored.

---
name: make-reel
description: Create or revise course ads, course introductions and knowledge videos in Reel Studio. Use for script choices, approvals, scene edits, voice, drafts and export.
---

# Resume the current video

Use project rules in CLAUDE.md (also AGENTS.md). Work from the repo root. Read only the relevant stage.
For a question, answer it without starting a build. Reuse the current project's decisions and files.

- **New or unapproved script.** Follow `docs/style/reel-script.md`. Only the owner chooses and approves.
  The app saves button actions before sending the message. Verify the current state before continuing.
  In chat use `python3 tools/script.py approve projects/<slug>` only on explicit approval.
- **Approved.** Continue straight to production. Preserve the approved words, order, facts, visual throughline
  and beat IDs. For a rewrite use `tools/script.py revise` and return to the script stage. Legacy videos
  without script.json may continue only when Prepare accepts their existing audio.
- **Local edit.** Start at the tagged scene, frame, caption or audio. Keep the existing style, components,
  voice and other scenes. Change only what the request affects. Skip setup and go to Draft once.
  A pronunciation correction changes `say` while the displayed caption keeps normal spelling.

## Production

For a new look, apply rule 6 once. Use the real hook as the style frame and reuse it in the video.
Check legibility, visual hierarchy and crop before scaling the design. Keep a consistent signature,
vary scene rhythm and form, use real footage for proof and time reveals to spoken words.
Read `docs/style/scene-kit.md`, `studio/src/kit/CATALOG.md` and the relevant brand preferences once.
Follow the template-specific rules for explainers. Use `docs/style/knowledge-video.md` for sourcing.

When choosing media, ingest and describe new files per project rules. Check usage and visible text.
Use `<Footage>` for web images and record missing proof shots in the brand wishlist. Choose fitting music
unless the user asked for silence. Prefer less-used tracks and shots among equally suitable choices.

Build scenes as one batch under `studio/src/videos/<slug>/` with shared style tokens and reusable layouts.
One scene per beat, same id, visual in notes. Keep `say` phonetic and `caption` normally spelled.
For `free`, design the CTA as the last scene. Keep existing legacy templates on edits.
Use the matching local Remotion reference for technical work, only the section needed. Resolve under
`.claude/skills/remotion-<topic>/` or its Codex mirror. Use `markup` for motion and layout, `captions` for
subtitles, `maps` for maps, `multimedia` for media processing and `render` for export issues.
Consult `remotion-best-practices` only when unsure. Project gates, kit and app commands take precedence.

## Draft

Run `make draft P=projects/<slug>` once after the batch. It prepares cached voice, validates anchors,
audits the full timeline and produces labeled review sheets. Keep the approved script intact if timing
runs long. Adjust pauses or visual holds within the brief and report any remaining mismatch.
Inspect the indicated sheets once using `docs/style/expert-review.md`. Use the full sheets for the
first review or if the prior version was never inspected. For an edit focus on changed shots, their
transitions and the exact requested frame if needed. For unchanged visuals verify only the affected
audio, timing or metadata. Never infer audio quality from stills.

Group concrete fixes. Re-run the check once after the batch, verify the fixes and stop when clean.
If a blocker remains, diagnose that specific issue. Never ship a failing draft. Avoid extra style
variants, duplicate reviewers, or rebuilding the whole project for cosmetic preferences.
In the app give duration, changes, audit counts, warnings and waiver reasons. Point to Editor.
Keep claims, sources and credits for knowledge videos.

## Export

When a finished video or MP4 is requested, continue directly through `make render P=projects/<slug>`
at full quality once the draft passes. Use the next version, then do the rule 7 delivery checks once.
Point to Bản render and give the path. For preview edits use Editor and skip intermediate MP4s.
On acceptance commit storyboard and script, update the concept verdict, and record learning per rule 11.

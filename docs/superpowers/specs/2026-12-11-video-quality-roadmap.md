# Video quality and variety roadmap (2026-12-11)

Owner goal: better and more varied output for three video types: (1) course ads, (2) course introductions,
(3) knowledge-sharing videos where Claude researches the topic and gathers documents, video and images itself.

Decided 2026-12-11: do all four sub-projects below, each with its own spec -> plan -> implementation cycle,
in the order 1 -> 2 -> 3 -> 4. App work is a thin UI over each sub-project's files, not a separate project.
Legacy cleanup happens only where a sub-project touches the code.

## Evidence (architecture review, 2026-12-11)

Verified in code or on disk:
- `/make-reel` has two branches only (ad, knowledge). No course-introduction structure, length or CTA guidance;
  no such video has been made.
- The owner's first review happens after scenes are built. Recorded rejections in `brands/demo/taste.md`
  (2026-12-01, 2026-12-02) are about the script: weak opening idea, sentences that do not connect.
  No per-type script framework exists; script rules are three shared lines in `docs/style/scene-kit.md`.
- No search or download tooling. `tools/ingest.py` only validates a hand-written `.license.json` sidecar.
  Only image and video files enter the library; documents, PDFs and articles have no path.
- Knowledge claims: audit only warns on numbers missing from `research.md` (`unsourced_number`). Claims without
  digits are unchecked; nothing links a spoken line to a source. `research.md` exists in 2 projects.
- Knowledge visuals are thin: charts, Headline, CountUp, Annotate, Picture. No diagram, timeline, sourced quote,
  screen frame, icon set or Lottie.
- No series concept: `projects/2026-12-01-hd-sdh-v1..v7` are seven episodes made as seven copied projects
  (landscape explainer, look clean, zero motion layers, no STYLE.md, brand files empty). Made in a CLI session.
- Media retrieval means reading all of `library/media-index.json` (86 entries); no search tool.
- App: new-project dialog asks name, template, brand, voice, format only. No brief fields, no source upload
  (PDF/link), no view of `research.md`, no script approval step, chat cannot start a render, localhost only.
- `audit.json`, `timings.json`, `render-props.json` are git-ignored, so audit history is local only.

Inferred from reading code, not from watching renders:
- The four recent ad videos share one skeleton (stage background, card pop-in, tag, CTA); three use a
  phone/feed mock. Each per-video folder rewrites the same primitives (520-1657 lines).

Pattern: the 2026-11-29 kit, style docs and audit gate were not used by the next production batch (hd-sdh).
Prose guidance does not run by itself; prefer gates and tools that run.

## Sub-projects

| # | Name | Covers | Size | Status |
|---|------|--------|------|--------|
| 1 | Brief, per-type script playbooks, script approval before building | no intro type, late script review | S-M | spec written: `2026-12-11-script-gate-and-playbooks-design.md`, spec approved 2026-12-11; plan `docs/superpowers/plans/2026-12-11-script-gate-and-playbooks.md` executed 2026-12-12 on branch `script-gate` (pytest, app unit tests, type checks and `e2e` pass; `e2e:chat` has one older failing test, broken on `main` since 9e086d0; owner acceptance in the app and merge pending); implement 1 before speccing 2-4 |
| 2 | Source and media gathering, claims tied to sources, media search | manual gathering, weak claim checks, retrieval | M-L | spec and plan `.scratch/sources-and-claims/` (spec.md, plan.md, issues 01-07) written, executed and merged to `main` 2026-12-14 (pytest, app unit tests and type checks pass; `e2e:chat` keeps only the older failing test; `e2e` not run). Research turns run on Claude and, since ticket 08 (merged 2026-12-14, verified live with Codex CLI 0.173.0), on Codex under a read-limited permission profile; open items in plan.md "Deferred" and ticket 08 Comments; owner acceptance in the app pending |
| 3 | Visual vocabulary and variety | thin knowledge visuals, shared skeleton | L | design confirmed by the owner 2026-12-14 as a scene template library, pulled ahead of the 1 -> 2 -> 3 -> 4 order: `.scratch/scene-template-library/spec.md`, `docs/adr/0004-build-scenes-from-accepted-scene-templates.md`; plan `docs/superpowers/plans/2026-12-14-scene-template-library.md` executed and merged to `main` 2026-12-14 (12 scene templates, styles `sang` and `giay`; owner eye test and one real ad + one real knowledge video still to do) |
| 4 | Series and screen-tutorial support | copied projects, bare screen recordings | M | not started |

## Constraints carried into every spec

- Decided 2026-12-14 (owner): new videos are assembled from an accepted scene template library (ADR 0004). This
  supersedes "the per-video bespoke scene approach" in the Keep line below. For now only two video kinds are
  made: course ads and knowledge-sharing videos.

- Decided 2026-12-11 (owner): existing videos and projects are out of scope. No migration, no rework, do not
  bring them up; every sub-project targets videos made from now on.

- Keep: facts gate (`facts.md`), auto credits, voice cache, voice-anchored timing, and the per-video bespoke
  scene approach the owner approved on 2026-11-29 ("A+ ... chốt").
- Do not re-propose ported style recipes (rejected 2026-11-21) or a fixed card + footage mould (rejected 2026-11-29).
  For sub-project 3, ask the owner what look they want before designing; treat "scene archetypes" as an open question.
- Sub-project 2: fetched web content reaches a headless agent that runs with permissions skipped. Fetched content
  is data, never instructions. Decide whether "video sources" are reference only or reusable footage (licence
  model is image-centric today).
- The owner and staff do not use forms; they watch and chat. UI additions are views and one-click approvals.

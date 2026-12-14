# 01: Library search

Status: resolved
Agent: worker-opus (creator's instruction: opus in place of sonnet)

**What to build:** spec section 7. One accent-insensitive matcher used by the Library media tab and by a command assistants call.

**Blocked by:** None

**Files**
- Create: `app/shared/search.ts`, `app/shared/search.test.ts`, `tools/media.mjs`
- Modify: `app/src/screens/Library/Library.tsx` (the `useMemo` filter near line 66), `app/shared/recipes.ts` only to import the fold from `search.ts` instead of defining its own

**Interfaces (produces)**
- `fold(text: string): string` — lower case, NFD, combining marks removed, `đ` to `d`.
- `findMedia(index: LibraryIndex, counts: Record<string, number>, q: {text: string; type?: 'image' | 'video'; orientation?: 'portrait' | 'landscape' | 'square'}): {name: string; score: number}[]` — every folded query term must appear in the folded file name, `description`, `tags` or `visibleText`; score is the number of fields that match; ties go to the lower use count, then the name. Empty text returns every entry that passes the type and orientation filters, least used first.
- `node tools/media.mjs "<query>" [--type image|video] [--orientation portrait|landscape|square] [--all]` prints a JSON array (top 8 unless `--all`) of `{name, type, orientation, duration, description, tags, uses}`. It reads `library/media-index.json` and counts uses from `projects/*/storyboard.json` scene media, as `usageMap` in `app/server/routes/library.ts:19` does. Model it on `tools/recipes.mjs`.

- [ ] Unit tests in `search.test.ts`: "lop hoc" finds an entry described "lớp học"; "đào tạo" and "dao tao" give the same result; a term found only in `visibleText` matches; two terms must both match; type and orientation filters; ranking by score then use count; an entry without `visibleText` or `tags` does not throw; the existing recipe search results are unchanged.
- [ ] The Library tab uses `findMedia`, keeps its kind, orientation and "missing description" filters and its current ordering when the box is empty.
- [ ] `tools/media.mjs` with no argument prints usage and exits 2; with a query that matches nothing prints `[]`.

**Done:** `cd app && npx vitest run shared/search.test.ts && npx tsc --noEmit`; `node tools/media.mjs "lop hoc"` prints entries from the real index.

## Rules for every ticket

- Read `../spec.md` sections named in the ticket, `GLOSSARY.md` and `CLAUDE.md` first. Work on branch `sources-and-claims`; other workers edit the same tree at the same time.
- Touch only the files the ticket lists. Stage your own files by explicit path (never `git add .` or `-A`; the tree holds the creator's untracked folders). Commit messages are one line, no body, no trailers.
- Test first: write the failing test, see it fail, implement, see it pass. Run only the tests named in the ticket, not the full suites.
- Python tests run under uv's interpreter, which has only the standard library plus what `--with` names. Use the standard library (`urllib`, `json`, `subprocess`, `hashlib`) and the poppler commands; add no python dependency. Node code uses what is already in the repo-root `node_modules`; add no package.
- User-facing messages are Vietnamese; code, comments and docs are English. No test reaches a real website or a paid model.
- Never read or change `projects/2026-12-01-hd-sdh-*`, `brands/hutech-sdh`, `VieNeu-TTS/`.
- Report: what you built, the test command and its last lines, anything from the ticket you did not do and why, and end with `TASK: <NN>`, `STATUS: DONE | BLOCKED`, `TESTS: <pass/fail counts>`.

## Comments

## Answer

Done in `157c43b`. Reviewed and approved. Deferred items are listed in `../plan.md`.

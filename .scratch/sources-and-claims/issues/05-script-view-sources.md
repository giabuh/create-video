# 05: Sources in the script view

Status: resolved
Agent: worker-opus (creator's instruction: opus in place of sonnet)

**What to build:** spec section 4: source chips under each beat and the source list, from the existing script payload.

**Blocked by:** 03

**Files**
- Modify: `app/src/screens/Editor/ScriptPane.tsx` (beat head near lines 247-266 and below the beats), `app/src/screens/Editor/scriptView.ts` (pure helpers), its stylesheet, `app/server/routes/library.ts` (`GET /library/sources/:id/preview`)
- Create: `app/src/screens/Editor/scriptSources.test.ts` (helpers), a route test beside the existing library route tests

**Interfaces**
- Consumes: `ScriptSourcing`, `ScriptClaim`, `SourceInfo` and the payload field `sources` from `app/shared/types.ts` (ticket 03).
- Produces in `scriptView.ts`: `beatSources(script, sources, beatId): {claims: {claim: ScriptClaim; source: SourceInfo | null}[]; label: 'advice' | 'bridge' | null}` and `scriptSources(script, sources): (SourceInfo & {id: string; claims: number})[]` (creator-supplied first, then by title).

- [ ] Under a beat: one chip per claim with the source title (ellipsis past 28 characters), or "Lời khuyên" / "Câu dẫn". A chip opens a popover with the quote, the claim text, the publisher, the retrieved date, the preview image and a link that opens the original in a new tab (`rel="noopener noreferrer"`; links only for `http` and `https` urls). Keyboard: Enter opens, Escape closes, focus returns to the chip.
- [ ] Below the beats: "Nguồn đã dùng" with title, publisher, who supplied it and how many lines cite it. Hidden when the script has no sources.
- [ ] Nothing changes for a script without `sourcing`. Quote and claim text render as text, never as HTML.
- [ ] The preview route validates the id against `^[a-z0-9-]{1,80}$`, serves only `library/sources/<id>/preview.jpg`, and returns 404 otherwise.
- [ ] Use the impeccable skill's `polish` pass on the result at 1440 px and 390 px widths (never run `npx impeccable login` or `impeccable hooks on`).

**Done:** `cd app && npx vitest run src/screens/Editor/scriptSources.test.ts server/routes && npx tsc --noEmit`; screenshots of a scratch project at both widths described in the report.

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

Done in `1638cb4`, `0af75f1`. Approved after one fix round. Deferred items are listed in `../plan.md`.

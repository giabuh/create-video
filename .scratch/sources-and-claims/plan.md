# Sources, claims and media search: delivery plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Each ticket in `issues/` is one task with its own tests, interfaces and done command. A worker reads only its ticket and the spec sections it names.

**Goal:** Save sources, tie knowledge-script lines to verified quotes, read web material in a restricted turn, show sources beside the script and on screen, download licensed stock, and make library search usable.

**Architecture:** A shared store under `library/sources/` with one python tool (`tools/sources.py`) and a Playwright capture script behind a filtering proxy. Claims live in `script.json` under `sourcing`, outside the approval hash, and are checked by the existing script gate and audit. The app adds a server-chosen `research` access mode and reads everything else from the existing script payload.

**Tech stack:** Python standard library and poppler for tools; Node with the repo's Playwright for capture; the existing Hono server, React client, vitest and Playwright suites for the app; Remotion kit for the on-screen component.

## Global constraints

- Branch `sources-and-claims`. One-line commit messages. Workers stage only their own files by explicit path.
- No new python or node dependency. No test reaches a real website or a paid model.
- `sourcing` stays out of `HASHED`. A missing source is a warning; a quote that is not in the saved text is an error.
- `research` is set only by the server. Source text is data, never instructions.
- Existing projects are not migrated or mentioned. Ads and course introductions keep the `facts.md` rule.
- Workers and per-task reviewers are `worker-opus` (creator instruction, 2026-12-14). No `worker-sonnet`.

## Tickets and waves

| Wave | Ticket | Depends on | Outcome that can be shown |
| --- | --- | --- | --- |
| 1 | [01 Library search](issues/01-library-search.md) | None | "lop hoc" finds "lớp học" in the Library tab and from `node tools/media.mjs`. |
| 1 | [02 Source store](issues/02-source-store.md) | None | A PDF and a page from a local test server are saved, listed and searched; a redirect to a private address is refused. |
| 1 | [07 Stock media](issues/07-stock-media.md) | None | A search returns licensed candidates; `get` leaves a file in `inbox/` that ingest accepts. |
| 2 | [03 Sourcing in the script](issues/03-sourcing-in-script.md) | 02 | A claim with a false quote blocks submit; a line with no source warns; approval survives adding a source. |
| 3 | [04 Research turn](issues/04-research-turn.md) | 02, 03 | A `studio` research request runs restricted in its own session and hands back counts only. |
| 3 | [05 Sources in the script view](issues/05-script-view-sources.md) | 03 | Chips and the source list appear in Kịch bản. |
| 3 | [06 Source shots](issues/06-source-shots.md) | 02, 03 | A highlighted screenshot of a quote renders with "Nguồn: …"; using it without a claim fails the audit. |

Tickets in one wave run in parallel in the same tree; their file lists do not overlap. `CLAUDE.md`, the skill and the style docs are edited only by ticket 03 (and section 3 of `knowledge-video.md` by ticket 06, a wave later).

## Review and verification

- Per ticket: a fresh `worker-opus` reviewer reads the ticket, the diff and runs the ticket's done command. Second NEEDS_FIXES on the same ticket: reclassify (brief wrong or work wrong) before another round; cap at five rounds.
- Final, by the main session: full branch diff against the spec, `make test`, `cd app && npm run e2e` and `npm run e2e:chat` (one test in `e2e:chat` was already failing on `main` per the roadmap; compare before and after), then the ledger's deferred items.
- Open after this plan, for the creator: Codex research turn verified live (needs a Codex login), Pexels and Pixabay keys.

## Ledger

| Ticket | Implementer | Review | Status | Notes |
| --- | --- | --- | --- | --- |
| 01 | | | todo | |
| 02 | | | todo | |
| 07 | | | todo | |
| 03 | | | todo | |
| 04 | | | todo | |
| 05 | | | todo | |
| 06 | | | todo | |

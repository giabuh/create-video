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
| 01 | worker-opus | approved | done | `157c43b` |
| 02 | worker-opus | approved | done | `54874d4`, `6a6c006`, `13419d7` (two security fixes: image signatures and forced demuxer, bounded pdftotext and timeouts) |
| 07 | worker-opus | approved | done | `250080e`, `46f9e4b` |
| 03 | worker-opus | approved after 1 fix round | done | `5a19157`, `189df36`, `f146566` |
| 04 | worker-opus | approved after 1 fix round | done | `5eff840`, `1a6e12f`, `dfd26d4`, `fc2dd7b`; research turns run on Claude only, Codex is switched off (see ticket Comments) |
| 05 | worker-opus | approved after 1 fix round | done | `1638cb4`, `0af75f1` |
| 06 | worker-opus | approved | done | `1879ba4`, `ae9bff3`, `39b830c` |

## Final review (main session, 2026-12-14)

- Full branch diff read against the spec: no blocking finding. Two small fixes made in the final commit: `sources.py shot` no longer leaves an orphan sidecar when the image cannot be moved into `inbox/`; `CLAUDE.md` lists the `shot` command.
- `make test`: pytest 346 passed, studio and app type checks clean, app unit tests 558 passed and 1 skipped.
- `npm run e2e:chat`: 16 passed, 2 failed. `chat.spec.ts:145` fails the same way on `main` (older failure). `script.spec.ts:13` failed in the first full run, then passed alone and in a second full run (17 passed, 1 failed), so it is timing-dependent, not a regression.
- `npm run e2e` not run: it reuses the app on port 5317 and rewrites a real project and the real library, and the creator's app was running from the main checkout.
- `make samples ARGS="--only kit/SourceShot"` not run: the worktree has no library media. Run it in the main checkout.

## Deferred (not blocking; pick up when the area is next touched)

- Research turn: runs on both engines. Codex runs it under the `reel-research` permission profile (verified live, CLI 0.173.0); residuals in ticket 08 Comments: the response names the profile but not its entries, allow rules in `~/.codex/rules` bypass the sandbox, the user's own hooks still run. The Claude hook has no effect if hooks are disabled in account or managed settings. A research reply stays in the transcript and is copied by fork and compact. After an automatic run fails on a research item, the queue pauses and the follow-up is run by hand.
- Normal turns: the rule "read source text only through `tools/sources.py`" is enforced by a `Read` deny rule and by instruction, not for shell commands. `access` still comes from the request body (older behaviour, separate hardening item).
- Source store: `tools/sources.py` reports only `SourceError` in one line (an `OSError` prints a traceback); `capture.mjs` prints a stack trace on malformed stdin; the 5 MB cap covers the main document only; HTTPS through the proxy was checked by hand only; `claim`, `link` and `label` write `script.json` without the app's slug lock or `--rev`.
- Sourcing: `script check` counts `research.md` lines as sourced, `audit` counts claims only.
- Source shots: the web shot lowercases with JavaScript and the claim check with Python `casefold`, so a character such as "ß" can pass `claim` and fail `shot`; a credit can spill below a full-height image; a per-video component that hardcodes a shot's file name escapes `quotation_unlinked`; the Library editor was not checked for keeping `source_id` and `quoteRects` on save.
- Stock: Pexels field names and download hosts are unverified without a key; a photo and a video with the same id share one cache entry; thumbs are fetched one at a time and never pruned; `get` writes the file before its sidecar.
- Library search: `tools/media.mjs` parses storyboards itself; `byUsage` is now used only by its test.
- No Playwright spec covers the source chips in the script view.

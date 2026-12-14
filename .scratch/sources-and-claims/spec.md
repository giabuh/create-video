# Sources, claims and media search (roadmap sub-project 2)

Status: ready-for-agent

Design approved by the creator in chat on 2026-12-14 ("ok làm lẹ đi") after a plain-language summary. Roadmap: `docs/superpowers/specs/2026-12-11-video-quality-roadmap.md`, row 2. Tickets: `issues/`. Plan: `plan.md`.

## Problem Statement

A knowledge video states facts, and today nothing keeps the material those facts came from. The assistant reads web pages through a summarising tool, so a quoted sentence cannot be compared with the original. The script view does not show which lines rest on a source and which are the writer's own. A PDF or link the creator sends in chat stays in a temporary chat folder. Web media is downloaded by hand with a hand-typed licence. Finding a library file means reading the whole index, and the Library search misses unaccented queries.

## Solution

Keep every source as a saved snapshot in a shared store. Tie each script line of a knowledge video to a verified quote from a saved source, or label it as advice. Show that beside the script. Read web material only in a restricted turn. Let a video show the quoted passage of the source with a credit. Download stock media with licence data taken from the provider. Make library search accent-insensitive and available to assistants as a command.

Ads and course introductions keep their current rule (`brands/<brand>/facts.md`). Existing projects are not migrated.

## Decisions confirmed by the creator (2026-12-14)

1. Sources come from both sides: material the creator supplies (PDF, link, document) and material the assistant finds.
2. Web media on screen is limited to (a) stock with a licence `tools/ingest.py` accepts and (b) screenshots of the source page, document or original chart, shown as a cited quote with a credit. Other people's video and images (YouTube, news, social posts) are reference for content only.
3. A factual line with no source is a warning under that line, never a block. The creator decides at approval.
4. No extra stop for sources. The assistant goes on to write the script; the source list is shown beside the script and the creator objects to a source while reviewing.
5. A turn that reads material fetched from the web runs restricted: it may find, read and save sources and nothing else. The app switches by itself.

Decided by the assistant and shown to the creator in the summary: a wrong citation blocks (section 3); attaching a source after approval does not void the approval (section 3); the store is shared across videos (section 1); Word files are not accepted in this version.

## 1. Source store

A **source** is one saved document. It lives in `library/sources/<id>/`, beside the media library, so `tools/sync.sh` already copies it to Drive and every project and video variant can cite it by id.

- `source.json`: `id`, `kind` (`web` | `pdf` | `image` | `text`), `title`, `url` (null for files), `publisher`, `retrieved` (date), `addedBy` (`creator` | `assistant`), `sha256` of the original, `pages` (PDF), `chars`, `textLayer` (false for an image or a scanned PDF).
- `original.<ext>`: the PDF, the image, the text, or for a web page a single-file MHTML snapshot.
- `text.txt`: visible text only. PDF pages are separated by a form feed.
- `preview.jpg`: the first screen or page, for the app.
- `library/sources-index.json` maps id to the `source.json` fields. It is tracked in git like `media-index.json` (`.gitignore` gets `!library/sources-index.json`).
- The id is a slug of the title or host plus eight hex digits of the hash. Adding the same file again returns the existing id. Adding the same URL again returns the existing id unless `--refresh` is given.

Command `python3 tools/sources.py` (logic in `tools/reel/sources.py`, web capture in `tools/capture.mjs`):

- `add <url|path> [--by creator|assistant] [--title T] [--refresh]` prints `{id, kind, title, chars, textLayer}`.
- `list [projects/<slug>]` prints the index, or the sources a project cites.
- `find <id> "<phrase>"` prints matching passages with page and offset, at most 8 passages of 300 characters.
- `show <id> [--page N] [--from N]` prints at most 4000 characters of text.
- `claim` and `shot` are described in sections 3 and 5.

Capture rules, verified on this machine (Playwright 1.65.1 in the repo-root `node_modules`, Chromium in `~/.cache/ms-playwright`, poppler 26.01):

- Web: only `http` and `https`, checked before navigation. Chromium runs through a small forward proxy started by the tool. The proxy resolves the host, refuses loopback, private, link-local and CGNAT addresses, and connects to the address it checked. This covers redirects and DNS rebinding, which context routing does not (a 302 to `127.0.0.1` passed the route handler in the experiment). HTTPS through the proxy (CONNECT) was not tested and is the first thing ticket 02 verifies. Fresh context, service workers blocked, downloads off, 30 s navigation timeout with a fallback to `domcontentloaded`, 5 MB document cap, 400 000 characters of text kept.
- Text is `document.body.innerText` of the loaded page; hidden elements and script source are not included. The MHTML snapshot is what later screenshots are taken from, offline, with JavaScript disabled.
- PDF: `pdftotext` per page. A PDF whose text is empty has `textLayer: false`.
- A path given to `add` must be a regular file under `inbox/` or the chat attachment folder, at most 50 MB, with extension pdf, png, jpg, jpeg, webp, txt or md. Anything else is refused, so the tool cannot be used to copy an arbitrary file into the store.
- `find` and `show` print source text under a fixed header that says the text is quoted material, not instructions.

Errors, each with a Vietnamese message and exit code 1: unreachable or blocked address, timeout, page over the cap, unsupported file type, path outside the allowed folders, unknown id.

## 2. Restricted reading turn

Source text is untrusted. Only a **research turn** reads it. The rest of the work sees claims: short quotes that the tool has compared with the saved text.

Flow in the app:

1. In a normal turn the assistant asks for research by adding a `research` key to its final `studio` block: `{"topic": "...", "questions": ["..."], "urls": ["..."], "files": ["<attachment path>"]}`. `urls` and `files` carry what the creator supplied.
2. The server queues a research turn for the same project. The server sets the access mode `research`; the request body cannot ask for it or widen it. The turn runs in its own new session, never a resumed one, so web text does not stay in the context of later turns. Its prompt is a fixed server template plus the request fields.
3. The research assistant searches, saves sources with `sources.py add`, reads them with `find` and `show`, and records claims with `sources.py claim` (section 3). It cannot write files or run anything else.
4. When it ends, the server queues a follow-up message in the original session that names the project and the counts of sources and claims saved. That session reads the claims with `python3 tools/sources.py claims projects/<slug>` and continues. The research turn's own reply is shown in the chat transcript but is not pasted into the follow-up.

Enforcement per engine:

- **Claude Code** (tested with CLI 2.1.346): `--restricted --strict-mcp-config`, tools limited to `Bash` and `WebSearch`, and the only allowed command family is `python3 tools/sources.py *`. Chained commands, substitutions, redirects, environment prefixes and `python3 -c` were refused in the test. Built-in read-only commands (`cat`, `ls`) ran without a rule in that test; ticket 04 must close this (deny by server policy at the permission callback) or record it as a residual gap.
- **Codex**: sandbox `read-only`, approval `on-request`, apps and browser features off, and the server answers approval requests itself: accept only a command that is exactly the `sources.py` family with plain arguments, decline everything else. The provider fails closed: if the thread reports a wider sandbox or profile than requested, the turn is stopped. This flow follows the generated protocol types and could not be run live, because the Codex login on this machine is revoked. Ticket 04 tests it against the fake app-server peer and leaves "verified live" open until the creator logs in again.
- **Full-access turns**: Claude gets a deny rule for the Read tool on `library/sources/**`. Reading the store through the shell cannot be prevented on either engine and stays an instruction in the project rules.
- **Terminal sessions** outside the app are not enforced by anything. The rules tell the assistant to use `sources.py` and to treat source text as data.

Residual risks, accepted for this version: a claim's text is written by the research assistant and enters later turns (each quote and each claim text is capped at 300 characters); search queries can carry data out; web access in normal turns for visual references is unchanged.

## 3. Sourcing in the script

`projects/<slug>/script.json` gains one optional top-level key. It is not part of the approval hash (`HASHED`), so attaching or correcting a source after approval does not void the approval of the spoken words. The check and the audit read it every time, so a wrong citation is still caught after approval.

```json
"sourcing": {
  "sources": ["meta-ads-policy-3f2a91c0"],
  "claims": [{"id": "c1", "source": "meta-ads-policy-3f2a91c0", "quote": "…", "text": "…", "where": "tr. 3", "beats": ["b2"]}],
  "labels": {"b1": "bridge", "b5": "advice"}
}
```

- `python3 tools/sources.py claim projects/<slug> --source <id> --quote "…" --text "…" [--beat <id>]…` checks the quote against `text.txt` and appends the claim. It refuses a quote that is not in the text. `claims projects/<slug>` lists them. `link` and `label` attach a claim or a label to a beat once the beats exist.
- Matching normalises Unicode (NFC), case, whitespace, quote marks and dashes, and joins words hyphenated across PDF lines. A quote is 20 to 300 characters.

Rules in `tools/reel/script.py`. The first two apply whenever `sourcing` exists; the others only for `kind: knowledge`:

| Rule | Level | When |
| --- | --- | --- |
| `sourcing` | error | wrong shape, duplicate claim id, unknown source id, unknown beat id |
| `quote_not_found` | error | the source has text and the quote is not in it |
| `quote_unchecked` | warning | the source has no text layer, or its files are not on this machine |
| `no_source` | warning | a beat whose role is not `cta` has no claim and no label |
| `unsourced_number` | warning | as today; the number may also come from the quote or text of a claim |

`tools/script.py show` adds `sources`: id to title, url, publisher, kind and retrieved date for every source the script names. `tools/audit.py` uses the same claim text for its number rule. `research.md` is no longer required for a new knowledge video; when present it is still read.

## 4. Script view

`app/src/screens/Editor/ScriptPane.tsx`, from the existing `useScript` payload:

- Under each beat, a chip per claim with the source title, or the chip "Lời khuyên" or "Câu dẫn". Opening a source chip shows the quote, the claim, the retrieved date, the preview image and a link to the original.
- Below the beats, the list of sources of this script, creator-supplied first.
- Warnings and errors from section 3 appear through the existing findings list under their beat. `quote_not_found` blocks approval like any error.
- No new action. The creator objects through the existing feedback note or chat. `GET /library/sources/:id/preview` serves the preview image.

## 5. Source shots

`python3 tools/sources.py shot <id> --quote "…" [--page N]` writes a PNG and a sidecar into `inbox/`.

- Web: opens the MHTML snapshot offline, finds the quote, and screenshots the containing block at scale 2. PDF: `pdftotext -bbox-layout` locates the words, `pdftoppm` renders the cropped region. Image source: the whole image or `--rect`.
- The quote may span several text nodes; the tool maps the normalised quote back to DOM ranges. A quote it cannot locate is an error, not a guess.
- Sidecar: `source_url`, `author` (the publisher), `license: "Quotation"`, `retrieved`, `source_id`, `quoteRects` (normalised boxes of the quote inside the image).
- `tools/ingest.py` accepts `Quotation` only with a `source_id` that exists in the index, and keeps `source_id` and `quoteRects` in `media-index.json`.
- `<Credit>` draws "Nguồn: <publisher>" for a quotation. New kit component `<SourceShot src>`: the image, a highlight that draws over `quoteRects`, and the credit. It gets a sample in the effects gallery.
- Audit rule `quotation_unlinked` (error): a quotation image is used in a video whose script has no claim on that source. This keeps screenshots to their cited-quote use.
- `docs/style/knowledge-video.md` section 3 changes: screenshots of a cited source are allowed through this command only; app interfaces and third-party logos stay banned.

## 6. Stock media

`python3 tools/stock.py search "<query>" [--type image|video] [--source pexels,pixabay,commons] [--orientation portrait|landscape]` prints candidates and writes a contact sheet. `python3 tools/stock.py get <source>:<id>` downloads into `inbox/` with a sidecar written from the provider's data. `tools/ingest.py` then runs as today.

Provider facts checked against the official documentation on 2026-12-14:

- **Pexels**: key required (free), 200 requests an hour. No licence field: the tool writes "Pexels License". Photos and video.
- **Pixabay**: key required (free), 100 requests a minute, responses must be cached for 24 hours, images must be downloaded and not hot-linked. The tool writes "Pixabay Content License". Photos and video.
- **Wikimedia Commons**: no key, a descriptive User-Agent is required. Accept a file only when `LicenseShortName` matches the accepted list, `NonFree` is not set and `Restrictions` is empty. The author is the creator named in the metadata, not the uploader.
- Openverse is left out: no video, and Commons covers the same licences.

Keys are read from the environment (`PEXELS_API_KEY`, `PIXABAY_API_KEY`) or `~/.config/reel-studio/keys.json`, outside the repo. A source with no key is skipped with one line saying so. A rate-limit reply stops that source with a message. A result whose licence is missing or not accepted is dropped before download and counted in the output. Searches are cached for 24 hours under `.cache/stock/`. Downloads come only from the provider's own hosts.

## 7. Library search

- One matcher in `app/shared/search.ts`: accent and `đ` folding (the `normalize` already used for recipes), every query term must appear, over file name, description, tags and `visibleText`. Ranked by number of matching fields, then least used.
- The Library media tab uses it in place of the lower-case substring test.
- `node tools/media.mjs "<query>" [--type image|video] [--orientation …] [--all]` prints the top 8 as JSON with name, type, orientation, duration, description, tags and use count, the same way `tools/recipes.mjs` works. The project rules tell assistants to use it before opening `media-index.json`.

## Implementation Decisions

- New vocabulary for `GLOSSARY.md`: **Nguồn (source)**, **Nhận định (claim)**, **Ảnh trích nguồn (source shot)**, **Lượt đọc nguồn (research turn)**.
- Shared store over per-project folders: a video variant is its own `projects/<slug>/`, and the python tools are not variant-aware; an id in a shared store resolves the same way from any of them.
- `sourcing` sits in `script.json` because that file is already checkpointed, served to the script view and guarded by its revision. It stays out of `HASHED` deliberately.
- Guidance that changes with the code: `docs/style/knowledge-video.md`, `docs/style/reel-script.md`, `docs/style/script-review.md`, `docs/style/playbooks/knowledge.md`, `.claude/skills/make-reel/SKILL.md`, `CLAUDE.md` commands.
- Workers are `worker-opus` in place of `worker-sonnet` (creator instruction, 2026-12-14).

## Testing Decisions

- Python: pure rules and store logic with temporary folders. Web capture against a local HTTP server: the address check takes an allow-list argument that only the tests pass (never an environment variable or a CLI flag), plus the redirect, private-address and oversize cases from the experiment. PDF with a generated fixture, including one without a text layer.
- Stock: provider responses as recorded JSON fixtures; no live calls in tests.
- App: route and provider tests with the existing fake Claude and Codex peers; the script view through the existing Playwright suite with a scratch project.
- No test fetches a real website or calls a paid model.

## Out of Scope

- Word, PowerPoint, spreadsheets, YouTube transcripts.
- A one-click "remove this source" action; migrating existing projects or `research.md` files.
- Restricting web access in normal turns (visual reference research keeps working as today).
- Server-side confirmation for the `full` access level (`app/server/routes/chats.ts:135`); noted for the creator as a separate hardening item.
- New visual treatments for sources beyond `<SourceShot>` (roadmap sub-project 3).

## Current state (code survey 2026-12-14, at bd2d855)

Sources and claims
- `docs/style/knowledge-video.md` asks for `projects/<slug>/research.md`: numbered claims with a Vietnamese claim, primary-source URL, quote, access date and a verbatim flag. It is free prose. Nothing parses it except a number lookup.
- `tools/reel/script.py` `_check_beats` (line 134): for `kind: knowledge`, a number found in neither `facts.md` nor `research.md` is the warning `unsourced_number`. Lines without digits are unchecked. A beat carries `id, role, section, text, onScreen, visual` and no link to a claim. The approval hash covers `kind, form, brief, framework, throughline, beats` (`HASHED`, line 19).
- No project has both `script.json` and `research.md`, so no knowledge script has gone through the script gate yet.
- Section 3 of the same doc bans screenshots of websites. The creator's decision above replaces that rule for cited source pages.

Material from the creator
- Chat attachments are stored in `app/.data/chats/images/<chatId>/` (git-ignored, never copied into the project, never cleaned up). Accepted: images up to 10 MB; PDF, audio and video up to 50 MB (`app/shared/chatMedia.ts`). docx, txt and md are rejected. The CLI receives file paths in the prompt. A pasted URL is plain text.
- The new-project dialog has no brief, link or upload field.

Workspace and workflow
- `projects/<slug>/workspace.json` holds notes, proposals, decisions, answers and picks. An assistant adds decisions and proposals through a fenced `studio` JSON block at the end of its message (`app/server/workspace.ts`) and never writes the file. A non-empty `decisions` list blocks production (`tools/reel/script.py:284`, `workspace_gate`).
- Script view: `app/src/screens/Editor/ScriptPane.tsx` over `GET /projects/:slug/script` (`tools/script.py show`). Findings `{rule, beat, message}` render under their beat, and errors block approval.
- Workflow stages are computed from files (`tools/reel/workflow.py`). Stage 1 is complete once `script.status` leaves `brief` / `directions`.
- Checkpoints cover only top-level `script.json`, `storyboard.json` and `*.md` in the project, plus `studio/src/videos/<slug>/**` (`app/server/chat/historySources.ts:18`). A new JSON file or a subfolder in the project is not covered as written.
- Pattern for a route over a python tool: `app/server/scriptTool.ts` with `app/server/routes/script.ts`.

Media
- `tools/ingest.py` accepts CC0, Public domain, CC BY, CC BY-SA, Pexels License and Pixabay Content License from a hand-written sidecar. The library has 86 files, 12 of them from the web (9 Pexels, 2 CC BY 2.0, 1 CC0).
- No search or download tool exists. The Library media tab filters client-side by substring on name, description and tags, without accent folding and without `visibleText` (`app/src/screens/Library/Library.tsx:66`). Recipe search already folds accents (`normalize` in `app/shared/recipes.ts`).
- `tools/sync.sh` copies `library`, `music`, `sfx` and `reference` to Drive. `library/*` is git-ignored except `media-index.json`.
- On this machine: `pdftotext`, `pdftoppm`, `curl`, `yt-dlp`; python `pypdf`, `requests`, `bs4`. Python `playwright` and `trafilatura` are not installed.

Chat access
- `access` comes from the request body (`app/server/routes/chats.ts:135`). The client default comes from `config.json` `defaults.chatAccess`, currently `full`. The full-access confirmation is client-side only.
- Claude: `workspace` turns use `--permission-mode manual` with no tool restriction, `full` uses `bypassPermissions`. Codex: sandbox `workspace-write` or `danger-full-access`. The working directory is the repo root for both.

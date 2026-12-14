# 07: Stock media

Status: resolved
Agent: worker-opus (creator's instruction: opus in place of sonnet)

**What to build:** spec section 6: search and download from Pexels, Pixabay and Wikimedia Commons with the sidecar written from provider data.

**Blocked by:** None

**Files**
- Create: `tools/stock.py` (CLI), `tools/reel/stock.py`, `tools/tests/test_stock.py`, `tools/tests/fixtures/stock/*.json` (recorded-shape responses you write by hand from the documented fields)

**Interfaces (produces)**
- `python3 tools/stock.py search "<query>" [--type image|video] [--source pexels,pixabay,commons] [--orientation portrait|landscape] [--limit N]` prints JSON `{results: [{ref, source, type, width, height, duration, author, license, page, thumb}], skipped: [{source, reason}], dropped: N, sheet: "<path or null>"}`. `ref` is `<source>:<id>`.
- `python3 tools/stock.py get <ref>` downloads to `inbox/<source>-<id>.<ext>` and writes `<file>.license.json` with `source_url`, `author`, `license`, `license_url`, `retrieved`. Prints the file name. `tools/ingest.py` is not changed.
- In `tools/reel/stock.py`: one function per provider that turns a decoded response into the result rows (pure, tested from fixtures), and `fetch_json(url, headers)` as the single network seam the tests replace.

**Provider facts** (official documentation, checked 2026-12-14; confirm field names against the docs before relying on them)
- Pexels: `GET https://api.pexels.com/v1/search` and `/v1/videos/search`, header `Authorization: <key>`; 401 without a key; 200 requests an hour, 429 over. Fields: `src.original`, `video_files[].link`, `photographer` / `user.name`, `url`, `width`, `height`, `duration`. No licence field: write "Pexels License" and `https://www.pexels.com/license/`.
- Pixabay: `GET https://pixabay.com/api/` and `/api/videos/`, `key=` parameter; 400 without a key; 100 requests a minute; responses must be cached 24 hours; images must be downloaded, not hot-linked. Fields: `largeImageURL`, `videos.large.url`, `user`, `pageURL`, `imageWidth`, `imageHeight`, `duration`. Write "Pixabay Content License".
- Wikimedia Commons: no key; a descriptive User-Agent is required (empty gives 403): use `ReelStudio/1.0 (local video tool)` with no personal detail. `https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrsearch=<q>&prop=imageinfo&iiprop=url|size|mime|mediatype|extmetadata`. Accept only when `extmetadata.LicenseShortName` matches the patterns in `tools/ingest.py:27-33`, `NonFree` is not set and `Restrictions` is empty. Author is `Artist` with HTML stripped.
- Keys: `PEXELS_API_KEY`, `PIXABAY_API_KEY` from the environment, else `~/.config/reel-studio/keys.json`. Never print a key and never write one inside the repo.

- [ ] Tests from fixtures: each provider's mapping; a provider without a key lands in `skipped` and the others still answer; a 429 lands in `skipped` with a Vietnamese reason; a Commons result with an NC licence, with `NonFree`, with non-empty `Restrictions` or without a licence is dropped and counted; `get` writes a sidecar that `tools/ingest.py`'s `read_license` accepts; `get` refuses a download host outside the provider's own hosts; search responses are cached under `.cache/stock/` for 24 hours (second call does not hit `fetch_json`).
- [ ] Text fields from providers (author, titles) are cut to 120 characters before printing.
- [ ] The contact sheet (one JPG grid of thumbs with the `ref` under each) is written under `.cache/stock/`; when thumbs cannot be fetched `sheet` is null and the search still succeeds. Use Pillow if it imports, otherwise skip the sheet.

**Must not:** call a live API in tests; add Openverse; edit docs (ticket 03 documents the command).

**Done:** `uv run --with pytest --with pillow python -m pytest tools/tests/test_stock.py tools/tests/test_ingest.py -q`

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

Done in `250080e`, `46f9e4b`. Reviewed and approved. Pexels and Pixabay were not checked against the live services (no keys). Deferred items are listed in `../plan.md`.

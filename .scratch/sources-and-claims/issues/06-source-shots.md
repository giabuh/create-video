# 06: Source shots

Status: resolved
Agent: worker-opus (spans tools, ingest, audit and the scene kit)

**What to build:** spec section 5: a cited screenshot of the quoted passage, usable on screen with a credit, and only where the script cites that source.

**Blocked by:** 02, 03

**Files**
- Modify: `tools/sources.py` (subcommand `shot`), `tools/reel/sources.py`, `tools/capture.mjs` (subcommand `shot`), `tools/ingest.py` (accept `Quotation`), `tools/reel/audit_rules.py` and `tools/audit.py` (rule `quotation_unlinked`), `studio/src/kit/Footage.tsx` (`<Credit>`), `studio/src/kit/index.ts`, `studio/src/kit/CATALOG.md`, `studio/src/samples/examples.ts`, `docs/style/knowledge-video.md` section 3, and the matching tests (`test_sources.py`, `test_ingest.py`, `test_audit_rules.py`)
- Create: `studio/src/kit/SourceShot.tsx`

**Interfaces**
- `python3 tools/sources.py shot <id> --quote "…" [--page N] [--rect x,y,w,h]` writes `inbox/<id>-<n>.png` and `inbox/<id>-<n>.png.license.json` with `source_url`, `author` (the publisher, or the title when there is none), `license: "Quotation"`, `retrieved`, `source_id`, `quoteRects` (arrays `[x, y, w, h]` normalised to the image). Prints the file name.
- `node tools/capture.mjs shot <mhtml> <quote> <out.png>` prints `{"rects": [[x,y,w,h], …]}` or `{"error": "quote_not_found"}`.
- `media-index.json` entries keep `source_id` and `quoteRects`; studio `mediaMeta` exposes them.
- `<SourceShot src delay? style?>`: the image, a highlight that draws across `quoteRects` in reading order, and the credit "Nguồn: <author>".

**Verified facts**
- Reopen the snapshot with `page.goto('file://…/original.mhtml')` in a context with `{javaScriptEnabled: false, offline: true}` and a route that aborts everything that is not `file:`. `page.evaluate` still works.
- Locate text with `createTreeWalker(document.body, NodeFilter.SHOW_TEXT)`, build a `Range`, read `range.getClientRects()`; screenshot with `page.screenshot({fullPage: true, clip})` at `deviceScaleFactor: 2`. The experiment matched a quote inside one text node only: this ticket must map a normalised quote across several text nodes.
- PDF: `pdftotext -f N -l N -bbox-layout in.pdf -` gives `word` elements with `xMin yMin xMax yMax` in points from the top left (parse with the standard library's `xml.etree`, the file is produced locally); `pdftoppm -f N -l N -r 144 -x X -y Y -W W -H H -png -singlefile in.pdf out` crops in pixels at that resolution (pixels = points × r / 72).

- [ ] Tests: web quote in one node and across inline tags; PDF quote on a given page and found without `--page`; image source with and without `--rect`; quote not found is exit 1 with no file written; rects are inside 0..1.
- [ ] `ingest.py` accepts `Quotation` only when `source_id` is in `library/sources-index.json`; otherwise `LicenseError`.
- [ ] `quotation_unlinked` (error): a quotation image used in a project whose `script.json` has no claim on that `source_id`; a project without `script.json` also errors. Add the rule to `ALL_RULES` so it can be waived with a reason like the others.
- [ ] `<Credit>` draws "Nguồn: …" for `Quotation` and keeps "Ảnh: … · …" otherwise; the existing missing-credit audit rule still sees it.
- [ ] A sample for `SourceShot` in the effects gallery (`make samples ARGS="--only kit/SourceShot"` or the group name the gallery uses), and a `CATALOG.md` entry.
- [ ] `knowledge-video.md` section 3: screenshots of a cited source are allowed through `sources.py shot` only; app interfaces and third-party logos stay banned.

**Done:** `uv run --with pytest --with pillow python -m pytest tools/tests/test_sources.py tools/tests/test_ingest.py tools/tests/test_audit_rules.py -q` and `cd studio && npx tsc --noEmit`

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

Done in `1879ba4`, `ae9bff3`, `39b830c`. Reviewed and approved. The gallery clip still needs `make samples ARGS="--only kit/SourceShot"` in a checkout that has library media. Deferred items are listed in `../plan.md`.

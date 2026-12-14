# Knowledge Video Rules

Knowledge videos use the same kit (`studio/src/kit`), `free` template, scene template library (`python3 tools/scenes.py find`, CLAUDE.md rule 6), and `tools/audit.py` gate as ads, plus the sourcing and attribution rules below.

## 1. Research File (`projects/<slug>/research.md`)
Write `research.md` before drafting the script. Every factual claim in the script must map to a numbered claim entry containing:
- **Claim** (Vietnamese, concise).
- **Primary-source URL** (official policy, docs, study, or standard).
- **Short quote** in the original language.
- **Access date** (`YYYY-MM-DD`).
- **Verification status:** either `quote read verbatim` or `quote read through a summarising tool, not verbatim`.

Rules:
- Every script line stating a fact names its claim ID in storyboard notes.
- Practical tips/advice from the writer are explicitly marked as advice and never attributed to the source.
- Secondary-only claims (blog summaries with no primary source) stay out of the script.
- Numbers other than confirmed ad facts must appear in `research.md` or `audit` flags them as `unsourced_number`.

## 2. Script Rules
Structure, hook and length rules are in `docs/style/playbooks/knowledge.md` and are checked by
`python3 tools/script.py check projects/<slug>`. Two rules stay here because they concern sources:
- The recap and every factual line use only claims from `research.md`.
- The closing action uses only confirmed facts from `brands/<brand>/facts.md`.

## 3. Web Media & Licences
- **Allowed sources only:** Wikimedia Commons (`CC0`, `Public domain`, `CC BY x.y`, `CC BY-SA x.y`), Openverse filtered for commercial use + modification, Pexels (`Pexels License`), Pixabay (`Pixabay Content License`) when reachable.
- **Never use:** general web/Google image search, screenshots of websites or app UIs, third-party logo files, or any `NC`, `ND`, or unknown-licence media.
- Look at a contact sheet of candidates before picking.
- Never present an identifiable stranger as the centre's student or teacher. Avoid photos showing children (crop cleanly out of frame or draw the scene instead).
- Closing scenes about the centre use the centre's own classroom footage (check `visibleText` so no unconfirmed wall-banner hotline/URL appears).

## 4. Ingest Sidecar & Credits
Place `<file>.license.json` beside each downloaded file in `inbox/` before running `python3 tools/ingest.py`:
```json
{"source_url": "...", "author": "Name", "license": "CC BY 2.0", "license_url": "...", "retrieved": "YYYY-MM-DD"}
```
- Web-sourced media is rejected in scene `media`; always render it through `<Footage src={...} />` so `<Credit>` draws `Ảnh: <author> · <license>` automatically.
- `python3 tools/audit.py projects/<slug>` checks credits and generates `projects/<slug>/CREDITS.md`.

## 5. Reply to the User
Always include:
- The `audit` summary line, warnings answered, and every waiver with its reason.
- Every factual claim with its primary-source link.
- Which quotes were read through a summarising tool and still need a human look before publishing.
- The generated media credits list (`CREDITS.md`).

# Script development

1. Read the brand's confirmed facts, taste, pronunciation and missing shots, the concept log, the relevant
   `docs/style/playbooks/<kind>.md` and the scene kit's banned defaults once. Determine `kind` (ad, intro, knowledge)
   and `form` (short or long). Ask once if genuinely ambiguous. For knowledge videos follow
   `docs/style/knowledge-video.md`: save sources and record claims with `tools/sources.py` first (no `research.md`).
2. **Brief** (in `projects/<YYYY-MM-DD>-<slug>/script.json`; the app creates the file with a new project, otherwise create
   it as `{"version": 1, "status": "brief"}`): `kind`, `form`, and `brief` = `audience`, `need` (their pain or
   question), `promise`, `proof` (confirmed facts or recorded claims), one closing `action`, `targetSeconds`
   (playbook default unless the user gave a length), `format` (`1080x1920` or `1920x1080`). Ask once for any missing
   ad fact; never invent. Template (default `free`), voice, brand and music stay in `storyboard.json`.
3. **Directions (first stop).** Write 2-3 `directions` using different frameworks that suit the brief. Include `id`,
   `framework`, `hook`, `premise` and a concise Vietnamese `why` tied to the audience. For an original approach outside
   the playbook use `framework: "free"` and add a short Vietnamese `title`. Keep at least two distinct frameworks.
   When asked to add or combine directions, preserve earlier options and IDs, append the new option with a unique ID
   and wait for a separate choice. Set `status: "directions"` and run `python3 tools/script.py check projects/<slug>`.
   In Reel Studio use the final studio block's `recommended` field for the best direction ID and put the reason in that
   direction's `why`. In the terminal show the directions in Vietnamese. Stop for the owner's decision.
   - The user picks in chat ("chọn d2") -> `python3 tools/script.py choose projects/<slug> d2`.
   - The message "Tôi chọn hướng ..." comes from the app's button: the choice is already saved, do not run `choose`.
   - Skip this stop only when the user dictated the script or named the direction: set `framework` (`free` for a
     dictated script, transcribed faithfully) and `status: "writing"` yourself, with `directions: []`.
4. **Script (second stop):** write `throughline` (one visual object or idea through the whole video) and `beats`
   (`id`, `role`, `text` in normal spelling, `onScreen`, `visual`; `section` for long forms). One idea per beat.
   - Each beat carries `idea`, one id from `studio/src/scenes/idea-types.json` (the idea type that picks its scene
     template). Set it before approval; `check` errors on an unknown id and warns when it is missing. Retagging a beat
     changes the approval hash, so it needs renewed approval.
   - Knowledge videos: attach claims to beats and label advice or bridge beats
     (`python3 tools/sources.py link|unlink|label projects/<slug> ...`).
   - `python3 tools/script.py check projects/<slug>`: fix every error; fix or answer every warning.
   - Review the script yourself once against `docs/style/script-review.md`. Apply the findings together.
     Record the real reviewer and number of fixes via `python3 tools/script.py reviewed projects/<slug> --by <reviewer> --fixed <n>`
     and `python3 tools/script.py submit projects/<slug>`.
   - In the app point to Kịch bản and mention remaining warnings with reasons. Outside the app show a compact
     table of beat, role, text, on-screen text, visual and duration. Wait for approval.
   - Approval in chat ("duyệt") -> `python3 tools/script.py approve projects/<slug>`. The message "Tôi duyệt kịch bản."
     comes from the app's button: already saved, do not run `approve`.
   - Feedback -> `python3 tools/script.py revise projects/<slug>`, edit, then check, review, `reviewed`, `submit` again.
   - Never write `"review"`, `"approved"` or the `approved` block by hand, and never run `choose` / `approve`
     without the user's word. No style, scene or voice work before the script is approved.

# Script gate and per-type playbooks: design (2026-12-11)

Sub-project 1 of `docs/superpowers/specs/2026-12-11-video-quality-roadmap.md`.

## Goal

A video's script is chosen and approved by the owner before any scene is built, and the script is written from a
playbook for its video type. Three types: course ad, course introduction (new), knowledge sharing.

Why: the owner's recorded rejections are about scripts (weak opening idea, sentences that do not connect), and
today the first owner review happens after scenes are built. The course-introduction type has no guidance at all.

Scope decision (owner, 2026-12-11): this targets videos made from now on. Existing projects are not migrated.

## Owner decisions

| Question | Decision |
|---|---|
| Course introduction | A long landscape video (90-180 s) plus short vertical videos (30-60 s) cut from the same content |
| Knowledge sharing | Short vertical (45-90 s) and long landscape (3-8 min); covers tips, experience sharing, how-to guides, knowledge |
| Approval | Two stops: pick one of 2-3 directions, then approve the full script |
| Where | A "Kịch bản" view in the app with Chọn / Duyệt buttons; feedback through chat |
| Brief intake | Chat only. Claude recognises the type (the owner also names it). No new form fields |
| Storage | A structured `projects/<slug>/script.json` |

## Workflow

1. **Brief.** The agent reads the brand files, recognises `kind` and `form`, fills the brief, and asks once for any
   missing ad fact (CLAUDE.md rule 1). Status `brief`.
2. **Directions.** The agent writes 2-3 directions, each on a different framework of the playbook, and stops.
   Status `directions`. The owner picks one (button or chat).
3. **Script.** The agent writes the beats for the chosen direction (status `writing`), runs the check, gets a fresh
   reviewer (`worker-sonnet`; in Codex sessions Codex reviews directly) to judge it against
   `docs/style/script-review.md`, fixes the findings, then submits. Status `review`. The agent stops.
4. **Approval.** The owner approves (button or chat) or gives feedback. Feedback returns the script to `writing`
   (`revise`), and the agent goes through check, review and `submit` again.
5. **Build.** Only now: style, scenes, voice, audit, render, as today. Storyboard scene ids equal beat ids.

Directions may be skipped (empty list) when the owner dictates the script or names the direction; the single
approval stop remains.

After the build the storyboard is the source of truth for wording. Small wording edits made while reviewing a
render need no re-approval. A rewrite the owner asks for goes back through `script.json` (status `writing`).

## File contract: `projects/<slug>/script.json`

```json
{
  "version": 1,
  "kind": "ad | intro | knowledge",
  "form": "short | long",
  "derivedFrom": null,
  "brief": {
    "audience": "...", "need": "...", "promise": "...", "proof": ["..."], "action": "...",
    "targetSeconds": 40, "format": "1080x1920"
  },
  "status": "brief | directions | writing | review | approved",
  "directions": [{"id": "d1", "framework": "pain-solution", "hook": "...", "premise": "...", "why": "..."}],
  "chosen": "d1",
  "framework": "pain-solution",
  "throughline": "one sentence: the visual object or idea that runs through the whole video",
  "beats": [
    {"id": "hook", "role": "hook", "section": null, "text": "...", "onScreen": "...", "visual": "..."}
  ],
  "review": {"by": "worker-sonnet", "fixed": 2, "hash": "sha256..."},
  "approved": {"at": "2026-12-11T10:00:00+07:00", "by": "app | cli", "hash": "sha256..."}
}
```

- `brief.need` is the viewer's pain (ad), the question they have before enrolling (intro), or the question the
  video answers (knowledge).
- `beats[].text` uses normal spelling ("Facebook", "35%") so the owner can read it. The spoken spelling (`say`)
  is produced when the storyboard is written.
- `beats[].section` is a chapter title for long forms, null otherwise. It exists in the script only.
- `derivedFrom` names the long project a short video is cut from. A short project reuses the long project's
  components (`"<long-slug>/<Name>"`). A fuller series structure belongs to sub-project 4.
- `approved.hash` covers `kind`, `form`, `brief`, `framework`, `throughline` and `beats`. A script counts as
  approved only when `status` is `approved` and the hash matches the current content.

## Playbooks

Machine-readable part: `tools/reel/playbooks.py` (per kind and form: seconds range, hook word limit, frameworks
with their required roles in order). Prose part: `docs/style/playbooks/ad.md`, `intro.md`, `knowledge.md`
(when each framework fits, hook patterns, closing-action rules, a "Learned rules" section the agent appends to
when the owner's feedback applies to the whole type). A test asserts every framework id in the code appears in
the docs, so the two cannot drift.

| Kind, form | Seconds | Format | Frameworks (required roles in order) |
|---|---|---|---|
| ad, short | 25-45 | vertical; landscape on request | `pain-solution`: hook, pain, reason, solution, proof, offer, cta. `announce`: hook, who, what, offer, cta. `proof-first`: hook, proof, how, who, cta. `myth-truth`: hook, myth, truth, help, cta |
| intro, long | 90-180 | landscape | `curriculum-walk`: hook, who, modules, method, outcome, info, cta. `class-day`: hook, arrive, learn, practice, outcome, info, cta. `faq`: hook, question (4-5 times), info, cta |
| intro, short | 30-60 | vertical | `one-module`: hook, module, outcome, cta. `who-for`: hook, who, fit, cta. `one-question`: hook, question, answer, cta |
| knowledge, short | 45-90 | vertical | Tips: `quick-tip`: hook, situation, tip, how, result. `tips-list`: hook, tip (2-5 times), recap. Sharing: `lesson-learned`: hook, story, mistake, lesson. `viewpoint`: hook, claim, reason, example, recap. Guides: `steps`: hook, step (2-5 times), recap. Knowledge: `mistakes`: hook, mistake (2-4 times), recap. `myth-truth`: hook, myth, truth, recap. `concept-example`: hook, concept, example, recap |
| knowledge, long | 180-480 | landscape | `step-by-step`: hook, goal, step (3+ times, one section each), recap. `chapters`: hook, context, chapter (3-5 sections, each: idea, example, takeaway), recap. `case-study`: hook, context, problem, approach, lesson, recap |

Seconds are default ranges, not limits (see `brief.targetSeconds` below). The exact role patterns (optional roles such as `offer` and `info`, repeat counts) are in `tools/reel/playbooks.py`, which is the source of truth; this table is the readable summary. Every knowledge framework may end with an optional `cta` beat (soft: follow, or the centre's course). Any
framework may contain extra `bridge` beats. This is a starting set; frameworks are added when a video needs one.

## Check: `python3 tools/script.py check projects/<slug>`

Pure rules in `tools/reel/script.py`, no render and no TTS. Exit 1 on errors. Reports in Vietnamese.
A "word" is one token of `tools/reel/align.py` `tokens()` (for Vietnamese, one syllable).

Errors (block `submit` and Duyệt):
- the file fails the schema: unknown `kind`, `form` or `framework`, a framework that does not belong to the kind
  and form, a missing brief field, a duplicate or empty beat id;
- fewer than two directions on distinct frameworks when status is `directions` (unless directions are skipped);
- the first beat is not `hook`, or the last beat is neither the framework's closing role (its last required role)
  nor `cta`;
- for `ad` and `intro`: a phone number, price, date, percentage or URL in `text` or `onScreen` that is not a
  confirmed line of `brands/<brand>/facts.md` (the audit's token rules, `audit_rules.fact_findings`);
- in status `review`: the review record does not match the current content (edited after `submit`, or the status
  written by hand), so the owner cannot approve what no reviewer saw.

Warnings (shown next to the beat, do not block; the owner decides):
- a required role of the framework missing, out of order, or repeated outside its allowed count;
- hook over the playbook's word limit (8 words for short forms, 14 for long forms);
- estimated length more than 15% away from `brief.targetSeconds`, or `targetSeconds` outside the playbook range;
- a sentence over 14 words; a beat with more than two sentences; no `throughline`;
- for `knowledge`: a phone number, price, date, percentage, URL or other number found in neither `facts.md` nor
  `research.md`; for `ad` and `intro`: any other number found in neither (the audit rule `unsourced_number`).
  The audit keeps its own stricter rule for the built video; sub-project 2 ties claims to beats.

Structure and length rules are warnings because a good script may bend a framework, and the estimate is rough
until the voice is measured (`prepare` reports the real length against `targetSeconds` as today).

`brief.targetSeconds` is required and governs the length. The playbook range is the default the agent picks
from; a length the owner states (for example a 70 s introduction) overrides it. `form` then follows the length
nearest to a playbook range.

Roles that need facts (`offer`, `info`) are written only when `facts.md` has confirmed lines for them. Without
confirmed facts the agent leaves the role out and says so; it never invents them (rule 1).

Framework `free` is valid for every kind and form: no role rules and no hook-length warning. It is for scripts the
owner dictates (transcribed faithfully) and for videos no framework fits.

Length estimate: tokens divided by a speaking rate, plus the configured pause per beat. The plan measures the
rate from existing `timings.json` files per voice instead of guessing it; the check prints the estimate per beat
and in total.

Other commands of the same tool:
- `show <slug>`: the script, its check result and its `rev` as JSON (what the app reads).
- `choose <slug> <direction-id>`: sets `chosen` and `framework`, status `writing`.
- `reviewed <slug> --by <reviewer> --fixed <n>`: records that the current content was reviewed (stores its hash).
- `submit <slug>`: runs the check, refuses on errors or when no review is recorded for the current content,
  sets status `review`.
- `approve <slug>`: requires status `review` and a clean check; writes `approved` and status `approved`.

- `revise <slug>`: sets status `writing` and clears `approved` (owner feedback, or a rewrite after the build).

`choose` and `approve` are the owner's actions: the agent runs them only after the owner says so in chat.
`reviewed`, `submit` and `revise` are the agent's actions. The agent writes `brief` and `directions` content and those two
statuses directly, and sets `framework` with status `writing` directly when directions are skipped. It never
writes `review`, `approved` or the `approved` block by hand.

## Reviewer rubric: `docs/style/script-review.md`

What a tool cannot measure, judged by a fresh reviewer before `submit`. The agent applies the findings, then
records the review with `reviewed`; `submit` refuses without that record. The record shows the step was not
skipped; the quality of the review itself still rests on the rubric and the reviewer.
- each sentence continues or answers the previous one;
- everyday spoken Vietnamese, aimed at the brief's audience;
- the hook names a concrete situation, not a generic claim;
- ad: one promise, no over-commitment (existing ad-policy rule);
- intro: answers what a person about to enrol wants to know (for whom, what, how, outcome, practical info);
- knowledge: one main idea the viewer can repeat, advice marked as advice, a recap that restates the idea;
- `throughline` and the per-beat `visual` ideas form one continuous picture rather than unrelated cuts.

## Gate

`tools/reel/pipeline.py` `prepare()` with `synth=True` returns `{"ok": false, "stage": "script", ...}` before any
TTS when:
- `script.json` exists and is not approved (status or hash); or
- `script.json` is missing and the project has no voice clip in `audio/` yet.

A project without `script.json` that already has voice clips passes unchanged. Preview (`synth=False`) is never
gated. The app's voice and render jobs go through `prepare()`, so they inherit the gate and show its message.

Existing callers that voice a fresh project are the pipeline and worker tests (`tools/tests/test_pipeline.py`,
`test_worker.py`) and the Playwright flow "voice job then render" (the server unit tests use a fake worker and
never reach `prepare`). Their fixtures get an approved `script.json` through one shared helper per language (a
pytest fixture; the real CLI commands in Playwright), so they exercise the same gate as real projects.

The gate prevents a skipped step. It does not stop an agent that deliberately forges the approval; that still
rests on the skill rule above.

## App

Server:
- `POST /projects` also writes `script.json` with `{"version": 1, "status": "brief"}`.
- `GET /projects/:slug/script`: the script, the check result (errors, warnings, estimates), its `rev`, and the
  Vietnamese titles of roles and frameworks.
- `POST /projects/:slug/script/choose` `{id, rev}` and `POST /projects/:slug/script/approve` `{rev}`. `rev` is the hash of
  the whole file as the owner saw it (the approval hash does not cover `directions` or `status`). A `rev` that no
  longer matches returns 409 ("Kịch bản vừa thay đổi, hãy xem lại.").
- One implementation: the routes run `python3 tools/script.py <cmd> --json` as a short-lived process. They do not
  use the TTS worker (`tools/worker.py`), which serves one request at a time and would make the script view wait
  behind a voice job. No rule logic is duplicated in TypeScript.
- The chat system prompt (`app/server/chat/service.ts`) gains one sentence: the script tag format below, and that
  Chọn / Duyệt arrive as chat messages after the state is already saved.

Client (`app/src/screens/Editor/ScriptPane.tsx`, a Kịch bản / Video switch above the pane in `Editor.tsx`):
- The Editor shows either the script view or the video view. It opens on the script view until the script is
  approved and the storyboard has scenes. A project without `script.json` shows the video view and no switch.
- Sections: brief; direction cards with **Chọn**; the script table (text, on-screen text, visual idea, estimated
  seconds per beat and total, section headings for long forms); check findings next to the beat they concern;
  **Duyệt**, enabled only in status `review` with no errors (warnings stay visible and do not block).
- **Góp ý câu này** on each beat inserts `[kịch bản · câu <id>] ` into the chat input (same mechanism as
  `momentTag`).
- After Chọn or Duyệt succeeds, the client sends a chat message ("Tôi chọn hướng d2: ..." / "Tôi duyệt kịch bản")
  through the chat panel exactly as if the owner had typed it: same chat selection and same new-session behaviour
  as a typed message. If a chat turn is already running, the state stays saved and the message is placed in the
  input as a draft.
- When the owner works from a terminal session instead, the buttons still save the state; the agent sees the new
  status the next time it reads `script.json`, or the owner says "chọn d2" / "duyệt" there and the agent runs the
  command.
- The existing file watcher refreshes the view when the agent rewrites `script.json`.
- Layout follows the existing narrow layout (<= 850 px). The screen is designed with the `impeccable` skill during
  implementation and checked at 390 px and 1280 px.

## Guidance changes

- `.claude/skills/make-reel/SKILL.md`: three branches (ad, intro, knowledge) and the form; steps reordered to
  brief -> directions -> script -> approval -> style -> scenes; the brief moves from storyboard notes to
  `script.json`; the script-review step; the rule on `choose` / `approve`.
- `CLAUDE.md`: the `tools/script.py` commands and one rule: no scene work before the script is approved.
- `docs/style/knowledge-video.md` section 2 and `docs/style/scene-kit.md` section 4 point to the playbooks instead
  of repeating script rules.

## Error handling

| Case | Behaviour |
|---|---|
| `script.json` is not valid JSON or fails the schema | Check lists the problems; the script view shows them; Chọn / Duyệt are disabled |
| The agent rewrites the script while the owner presses Duyệt | 409, the view reloads, nothing is approved |
| The script changes after approval | Hash mismatch: the script counts as not approved; the gate message says to approve again |
| Chat busy when a button is pressed | State saved; the message waits as a draft |
| Missing ad fact | Check error naming the unconfirmed token; the agent asks the owner (rule 1) |

## Testing

- `tools/tests/test_script.py`: every check rule (one passing and one failing case each), the commands' state
  transitions, the hash, the length estimate.
- `tools/tests/test_pipeline.py`: the three gate cases (approved, unapproved, missing with and without audio) and
  that preview is not gated.
- `tools/tests/test_playbooks.py`: framework ids in code and docs match.
- `app/server/routes/script.test.ts`: GET, choose, approve, 409 on a stale hash, project creation writes the file.
- `app/src`: unit tests for the script tag and the view's state mapping; one Playwright flow with the fake Claude:
  directions appear, Chọn, the chat receives the message, script appears, Duyệt, status `approved`. The gate itself
  is covered by the pipeline tests and by the existing voice-and-render Playwright test.
- Acceptance: one real course-introduction script (long form) taken through the flow in the app: chat request,
  brief, directions, Chọn, script, Duyệt, gate releases, the build starts with the existing pipeline. The course
  and its facts come from the owner. How good the built video looks is judged in sub-project 3, not here.

## Out of scope

- Search and download tooling, structured claims tied to beats, media search (sub-project 2).
- New visual components, variety checks, building long videos well: chapter cards, pacing, TTS time
  (sub-project 3).
- Series and episode structure, screen-recording tooling (sub-project 4).
- Remote or phone access outside the local machine; multi-user chat.
- Any change to existing projects.

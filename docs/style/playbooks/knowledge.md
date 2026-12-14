# Playbook: knowledge sharing (`kind: "knowledge"`)

Tips, experience sharing, how-to guides and explanations. The viewer should leave with one thing they can repeat or do.
Sources come first: save sources and record claims with `tools/sources.py` as `docs/style/knowledge-video.md` requires before the script.

## Frameworks

### Form `short`: 45-90 s, vertical 1080x1920, hook up to 8 words

| Framework | Title | Roles | Use when |
|---|---|---|---|
| `quick-tip` | Một mẹo nhanh | `hook situation tip how result cta?` | Tips: one trick the viewer can use today. |
| `tips-list` | N mẹo | `hook tip{2,5} recap cta?` | Tips: two to five small tips around one job. |
| `lesson-learned` | Kinh nghiệm thật | `hook story mistake lesson cta?` | Sharing: a real mistake and what it taught, told in the first person. |
| `viewpoint` | Góc nhìn | `hook claim reason example recap cta?` | Sharing: an opinion with a reason and an example. Say that it is an opinion. |
| `steps` | Các bước làm | `hook step{2,5} recap cta?` | Guides: a short how-to with two to five steps. |
| `mistakes` | N lỗi thường gặp | `hook mistake{2,4} recap cta?` | Knowledge: common errors and the fix for each. |
| `myth-truth` | Hiểu lầm → sự thật | `hook myth truth recap cta?` | Knowledge: a widespread wrong belief and what the source actually says. |
| `concept-example` | Một khái niệm qua một ví dụ | `hook concept example recap cta?` | Knowledge: one term explained through one everyday example. |

### Form `long`: 180-480 s, landscape 1920x1080, hook up to 14 words

| Framework | Title | Roles | Use when |
|---|---|---|---|
| `step-by-step` | Hướng dẫn từng bước | `hook goal step{3,} recap cta?` | Guides: a full how-to, one section per step. May be built on screen recordings. |
| `chapters` | Giải thích theo chương | `hook context (idea example takeaway){3,5} recap cta?` | Knowledge: a topic that needs three to five parts, each with an idea, an example and a one-line takeaway. |
| `case-study` | Một tình huống thật | `hook context problem approach lesson recap cta?` | Sharing or knowledge: one real situation from start to finish. |

Role patterns: `a b` in order, `a?` optional, `a+` one or more, `a{2,5}` repeated, `(a b){3,5}` a repeated group. A `bridge` beat may sit anywhere.
The source of truth is `tools/reel/playbooks.py`; `python3 tools/script.py check projects/<slug>` reports where a script leaves its framework (a warning: bend the framework when the script is better for it, and say why). Framework `free` has no pattern: use it for a script the owner dictates, or when no framework fits.
Lengths are defaults. A length the owner states goes into `brief.targetSeconds` and wins.

## Hook
- A question the viewer has asked themselves, or a situation they lived. Not the topic's name ("Hôm nay nói về quảng cáo Facebook").
- Promise what they will be able to do or know by the end.

## By group
- Tips: the tip must work today, with what the viewer already has. Show the result of using it.
- Sharing: first person. Say that it is experience or opinion, never present it as a rule from a source.
- Guides: one action per step, each step starts with a verb, steps are numbered on screen. Long guides get one `section` per step.
- Knowledge: one main idea. Every factual sentence is linked to a claim; advice is labelled `advice`.

## Long form
- Give every beat a `section` (the chapter title). Each chapter ends on a one-line `takeaway`.
- Re-hook at each chapter start: say what this part answers.

## Closing
- `recap` restates the main idea in one sentence the viewer could repeat.
- `cta` is optional and soft (follow, or the centre's related course with confirmed facts only).

## Learned rules
Append a dated line when the owner's feedback applies to every knowledge video.

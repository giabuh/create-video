# Playbook: course introduction (`kind: "intro"`)

For a person who already considers the course. It answers what they would ask at the front desk; it does not push.
Usually made as a pair: one long landscape video, then short vertical videos cut from the same content.

## Frameworks

### Form `long`: 90-180 s, landscape 1920x1080, hook up to 14 words

| Framework | Title | Roles | Use when |
|---|---|---|---|
| `curriculum-walk` | Đi qua lộ trình | `hook who module+ method outcome info? cta` | The viewer already considers the course and wants to know what each part teaches. |
| `class-day` | Một buổi học | `hook arrive learn+ practice outcome info? cta` | Real footage covers a whole session: show how one lesson runs from arrival to result. |
| `faq` | Hỏi đáp | `hook question{4,5} info? cta` | The centre keeps getting the same four or five questions before enrolment. |

### Form `short`: 30-60 s, vertical 1080x1920, hook up to 8 words

| Framework | Title | Roles | Use when |
|---|---|---|---|
| `one-module` | Một phần của khóa | `hook module outcome cta` | One part of the course is interesting by itself. Cut from a `module` beat of the long video. |
| `who-for` | Khóa này dành cho ai | `hook who fit cta` | Viewers are unsure whether the course fits them. |
| `one-question` | Một câu hỏi đáp | `hook question answer cta` | One frequent question, answered in under a minute. |

Role patterns: `a b` in order, `a?` optional, `a+` one or more, `a{2,5}` repeated, `(a b){3,5}` a repeated group. A `bridge` beat may sit anywhere.
The source of truth is `tools/reel/playbooks.py`; `python3 tools/script.py check projects/<slug>` reports where a script leaves its framework (a warning: bend the framework when the script is better for it, and say why). Framework `free` has no pattern: use it for a script the owner dictates, or when no framework fits.
Lengths are defaults. A length the owner states goes into `brief.targetSeconds` and wins.

## What the viewer wants to know, in this order
1. Is this for me? (`who`: level, job, goal)
2. What will I learn? (`module`: one beat per part, named the way the centre names it)
3. How does a class run? (`method`, `arrive`, `learn`, `practice`: class size, practice on real work, the teacher's role)
4. What can I do afterwards? (`outcome`: an ability, not a promise of income or a job)
5. Practical details (`info`: schedule, fee, place)

## Hook
- Long form: say the course and who it is for in the first sentence (up to 14 words).
- Short form: one question or situation, 8 words or fewer.

## Facts
- `info` and every number come from confirmed lines of `facts.md`. Missing schedule, fee or address: ask the owner once, and leave `info` out when they have no answer. Never invent.
- Do not present a stranger from stock media as the centre's teacher or student.

## Long and short pair
- Write and get the long script approved first. Each short video is its own project with `derivedFrom: "<long-slug>"` in its `script.json`.
- A short video takes one slice (one module, one question, who it is for), keeps the long video's wording where it can, and reuses its scene components (`"<long-slug>/<Name>"`).

## Closing action
- One action (nhắn Zalo, gọi, đến lớp xem thử), from confirmed facts.

## Learned rules
Append a dated line when the owner's feedback applies to every course introduction.

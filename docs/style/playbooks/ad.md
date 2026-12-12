# Playbook: course ad (`kind: "ad"`)

A short video that makes one person stop, recognise their situation and contact the centre.

## Frameworks

### Form `short`: 25-45 s, vertical 1080x1920 (landscape when the owner asks), hook up to 8 words

| Framework | Title | Roles | Use when |
|---|---|---|---|
| `pain-solution` | Nỗi đau → giải pháp | `hook pain reason solution proof offer? cta` | The viewer has a daily pain the course removes. The default for people who do not know the centre. |
| `announce` | Tin khai giảng | `hook who what offer? cta` | A class is opening and the news is the message (month, place and offer are confirmed facts). |
| `proof-first` | Bằng chứng trước | `hook proof how who cta` | Strong real classroom footage or a confirmed result exists: show it before explaining. |
| `myth-truth` | Hiểu lầm → sự thật | `hook myth truth help cta` | A common belief stops people from enrolling ("phải giỏi công nghệ mới học được"). |

Role patterns: `a b` in order, `a?` optional, `a+` one or more, `a{2,5}` repeated, `(a b){3,5}` a repeated group. A `bridge` beat may sit anywhere.
The source of truth is `tools/reel/playbooks.py`; `python3 tools/script.py check projects/<slug>` reports where a script leaves its framework (a warning: bend the framework when the script is better for it, and say why). Framework `free` has no pattern: use it for a script the owner dictates, or when no framework fits.
Lengths are defaults. A length the owner states goes into `brief.targetSeconds` and wins.

## Hook
- Name a situation the viewer lived this week, in everyday words ("Đăng bài mỗi ngày mà chẳng ai nhắn?").
- Speak to one person ("bạn"), never to a crowd.
- A number may open the video only when it is a confirmed line of `facts.md`.
- Do not open with a greeting, with a generic claim ("Marketing rất quan trọng"), or with the centre's name (except in `announce`).

## Flow
- Each sentence continues or answers the one before it; open it with a linking word when that helps (Vì, Muốn, Và, Nhưng, Thế nên).
- One promise for the whole video. Proof is something real: the classroom, how the class runs, a confirmed fact.
- `throughline`: one visual object or idea that travels through every beat.

## Closing action
- One action only (nhắn Zalo, gọi, đến lớp), built from confirmed facts.
- `offer` only when `facts.md` has a confirmed offer. Otherwise leave the role out and tell the owner.
- No guarantee wording ("cam kết", "đảm bảo"), no exaggerated before/after.

## Learned rules
Append a dated line when the owner's feedback applies to every ad (video-specific feedback goes to `brands/<brand>/taste.md`).
- 2026-11-28: open like a seller talking to a customer, in everyday voice, from the viewer's pain.
- 2026-12-01: an opening built on a classroom exercise instead of the viewer's own situation was rejected as weak.
- 2026-12-02: sentences that do not connect were rejected ("đứt đoạn"). The picture should also stay on one object across beats.

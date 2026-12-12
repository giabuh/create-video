# Script Gate and Per-Type Playbooks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A video's script is picked (one of 2-3 directions) and approved by the owner in the app before any voice or scene work, and is written from a playbook for its type (ad, course introduction, knowledge).

**Architecture:** One new file contract, `projects/<slug>/script.json`. All rules live in Python (`tools/reel/playbooks.py`, `tools/reel/script.py`) behind one CLI (`tools/script.py`). `prepare()` refuses to synthesize voice until the script is approved. The app server shells out to the CLI (no rule logic in TypeScript); the Editor gets a script view with Chọn / Duyệt buttons that save state and then send a chat message.

**Tech Stack:** Python 3 + pytest (tools), Hono on Node 24 + Vitest (app/server), React 19 + TanStack Query + Vitest + Playwright (app/src), no new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-11-script-gate-and-playbooks-design.md`. Roadmap: `docs/superpowers/specs/2026-12-11-video-quality-roadmap.md`.

## Global Constraints

- Work on branch `script-gate`, created from `main` in the main checkout `/home/giabao/dev/create-video` (git-ignored media, voices and the TTS venv exist only there). The tree holds the owner's uncommitted work (`studio/src/templates/explainer/ExplainerCaptions.tsx`, `brands/hutech-sdh/`, `projects/2026-12-01-hd-sdh-*`): never stage, edit or delete it.
- Stage only your own files by explicit path and commit with the same pathspec (`git commit -m "..." -- <paths>`): other workers stage files in this tree at the same time. Never `git add -A`, `git add .` or a bare `git commit`.
- Commit messages: a single line, no body, no Co-Authored-By trailer.
- All UI copy and all messages the CLI prints are Vietnamese. Code, comments, docs under `docs/` and commit messages are English.
- No new npm or Python dependencies. Never edit `VieNeu-TTS/`.
- Existing projects are out of scope: do not migrate, edit or add files to any existing `projects/*` directory.
- Rule logic exists once, in Python. TypeScript never re-implements a check, the hash or a state change.
- Statuses, exactly: `brief`, `directions`, `writing`, `review`, `approved`. Kinds: `ad`, `intro`, `knowledge`. Forms: `short`, `long`.
- Prefix external programs with `rtk` when running shell commands (`rtk git status`, `rtk npm test`), per the repo owner's setup.
- Testing cadence: per task run only the tests named in that task. The full suite runs once, in Task 10. Do not run renders, TTS, or `prepare` on real projects.

## Task Order and Agents

| Task | Agent | Depends on | Can run with |
|---|---|---|---|
| 1 Playbook data | worker-sonnet | - | - |
| 2 Script core | worker-sonnet | 1 | - |
| 3 CLI | worker-sonnet | 2 | 4, 8 |
| 4 Gate in prepare | worker-sonnet | 2 | 3, 8 |
| 5 Server API | worker-sonnet | 3 | 8 |
| 6 Client data and chat auto-send | worker-sonnet | 5 | 8 |
| 7 Script view | worker-sonnet | 6 | 8 |
| 8 Playbook docs and guidance | main session | 1 (ids), 3 (command names) | 3-7 |
| 9 End-to-end tests | worker-sonnet | 4, 7 | - |
| 10 Final review and acceptance | main session | all | - |

Per-task review: worker-sonnet. No task is in a high-risk class (auth, payments, data deletion, concurrency).

## File Map

| File | Responsibility | Task |
|---|---|---|
| `tools/reel/playbooks.py` (new) | Lengths, hook limits, frameworks and role patterns per kind and form; role titles | 1 |
| `tools/reel/script.py` (new) | Check rules, estimate, hashes, state changes, `load_context`, `gate` | 2 |
| `tools/script.py` (new) | CLI over `reel/script.py`; JSON output for the app | 3 |
| `tools/reel/pipeline.py`, `tools/prepare.py` | Call the gate before TTS; print its message | 4 |
| `tools/tests/conftest.py`, `test_pipeline.py`, `test_worker.py` | `approve_script` fixture so voiced fixtures pass the gate | 4 |
| `app/server/scriptTool.ts` (new), `app/server/routes/script.ts` (new) | Run the CLI; GET script, POST choose / approve | 5 |
| `app/server/routes/projects.ts`, `app/server/app.ts`, `app/server/procs.ts`, `app/server/chat/service.ts`, `app/shared/types.ts` | Create `script.json` with a project; mount routes; export `collect`; prompt sentence; types | 5 |
| `app/src/api/script.ts` (new), `app/src/api/hooks.ts`, `app/src/api/events.ts`, `app/src/api/chat.ts`, `app/src/shell/ChatBody.tsx` | Queries and mutations; refresh on file change; send-now channel into the chat | 6 |
| `app/src/screens/Editor/scriptView.ts` (new) | Pure view helpers (tag, messages, default pane, findings per beat) | 6 |
| `app/src/screens/Editor/ScriptPane.tsx` + `.module.css` (new), `Editor.tsx`, `Editor.module.css` | The script view and the Kịch bản / Video switch | 7 |
| `docs/style/playbooks/{ad,intro,knowledge}.md`, `docs/style/script-review.md` (new), `.claude/skills/make-reel/SKILL.md`, `CLAUDE.md`, `docs/style/knowledge-video.md`, `docs/style/scene-kit.md`, `tools/tests/test_playbook_docs.py` (new) | Guidance the agent follows; doc and code ids kept in sync | 8 |
| `app/e2e/scriptFixture.ts` (new), `app/e2e/app.spec.ts`, `app/e2e-chat/script.spec.ts` (new) | Fixture approval for the voice test; the Chọn -> Duyệt flow | 9 |

## Review Focus

1. Editing any beat after approval must un-approve the script (hash mismatch) and block `prepare(synth=True)` with the "thay đổi sau khi duyệt" message (Task 2 and Task 4 tests).
2. `prepare(synth=False)` (preview) is never gated; a project with no `script.json` but existing `audio/*.wav` is never gated (Task 4 tests).
3. Pressing Duyệt on a version the owner did not see must fail with 409 and change nothing on disk (Task 3 `--rev`, Task 5 test).
4. Structure and length findings are warnings and never block Duyệt; schema, missing hook or closing, unconfirmed facts in ads and course introductions, and a script edited after `submit` (`review_stale`) are errors. A knowledge script that cites `research.md` is never blocked by the fact rule (Task 2 tests).
5. Chọn / Duyệt save first, then send the chat message; when a chat turn is running the message becomes a draft and nothing is lost (Task 6).

---

### Task 1: Playbook data

**Files:**
- Create: `tools/reel/playbooks.py`
- Test: `tools/tests/test_playbooks.py`

**Interfaces:**
- Consumes: nothing.
- Produces (used by Tasks 2, 3, 8):
  - `PLAYBOOKS: dict[tuple[str, str], dict]` keyed by `(kind, form)`; each value is `{"seconds": (lo, hi), "hookWords": int, "frameworks": {id: {"title": str, "roles": str}}}`.
  - `ROLE_TITLES: dict[str, str]` (Vietnamese label per role), `FREE = "free"`, `BRIDGE = "bridge"`.
  - `playbook(kind, form) -> dict | None`
  - `framework(kind, form, fid) -> dict | None` (`{"title": "Tự do", "roles": None}` for `free`)
  - `roles_match(roles: str, beat_roles: list[str]) -> bool`
  - `required_roles(roles: str) -> list[str]`, `closing_role(roles: str) -> str`

- [ ] **Step 1: Write the failing test**

Create `tools/tests/test_playbooks.py`:

```python
import re

from reel.playbooks import BRIDGE, FREE, PLAYBOOKS, ROLE_TITLES, closing_role, framework, required_roles, roles_match


def roles_of(kind, form, fid):
    return PLAYBOOKS[(kind, form)]["frameworks"][fid]["roles"]


def test_every_kind_and_form_has_frameworks_with_titled_roles():
    assert set(PLAYBOOKS) == {("ad", "short"), ("intro", "long"), ("intro", "short"), ("knowledge", "short"), ("knowledge", "long")}
    for pb in PLAYBOOKS.values():
        lo, hi = pb["seconds"]
        assert 0 < lo < hi and pb["hookWords"] in (8, 14) and pb["frameworks"]
        for fw in pb["frameworks"].values():
            assert fw["title"]
            assert all(role in ROLE_TITLES for role in re.findall(r"[a-z][a-z-]*", fw["roles"]))
            assert required_roles(fw["roles"])[0] == "hook"


def test_roles_match_order_optional_and_bridge():
    spec = roles_of("ad", "short", "pain-solution")
    assert roles_match(spec, "hook pain reason solution proof offer cta".split())
    assert roles_match(spec, "hook pain reason solution proof cta".split())  # offer is optional
    assert roles_match(spec, ["hook", "pain", BRIDGE, "reason", "solution", "proof", "cta"])  # bridges are ignored
    assert not roles_match(spec, "hook reason pain solution proof cta".split())  # out of order
    assert not roles_match(spec, "hook pain reason solution cta".split())  # proof missing


def test_roles_match_repeats_and_groups():
    faq = roles_of("intro", "long", "faq")
    assert roles_match(faq, ["hook"] + ["question"] * 4 + ["cta"])
    assert not roles_match(faq, ["hook"] + ["question"] * 3 + ["cta"])
    chapters = roles_of("knowledge", "long", "chapters")
    assert roles_match(chapters, ["hook", "context"] + ["idea", "example", "takeaway"] * 3 + ["recap"])
    assert not roles_match(chapters, ["hook", "context"] + ["idea", "example", "takeaway"] * 2 + ["recap"])
    assert roles_match(roles_of("knowledge", "long", "step-by-step"), ["hook", "goal"] + ["step"] * 6 + ["recap", "cta"])


def test_closing_role_and_framework_lookup():
    assert closing_role(roles_of("ad", "short", "pain-solution")) == "cta"
    assert closing_role(roles_of("knowledge", "short", "quick-tip")) == "result"
    assert closing_role(roles_of("knowledge", "short", "lesson-learned")) == "lesson"
    assert framework("ad", "short", "announce")["title"] == "Tin khai giảng"
    assert framework("ad", "short", FREE) == {"title": "Tự do", "roles": None}
    assert framework("ad", "short", "faq") is None
    assert framework("ad", "long", "announce") is None
```

- [ ] **Step 2: Run the test to see it fail**

Run: `uv run --with pytest python -m pytest tools/tests/test_playbooks.py -q`
Expected: FAIL at import with `ModuleNotFoundError: No module named 'reel.playbooks'`.

- [ ] **Step 3: Write the module**

Create `tools/reel/playbooks.py` with exactly this content (the role patterns are checked against the docs in Task 8, so do not reword them):

```python
"""Per-type script playbooks: default length, hook limit and frameworks.

A framework's `roles` is a pattern over beat roles: `a b` in order, `a?` optional, `a+` one or more,
`a{2,5}` repeated, `(a b){3,5}` a repeated group. Prose guidance: docs/style/playbooks/*.md
(tools/tests/test_playbooks.py keeps the ids in sync).
"""
import re

FREE = "free"      # valid for every kind and form: dictated scripts and videos no framework fits
BRIDGE = "bridge"  # an extra linking beat, allowed anywhere


def _fw(title: str, roles: str) -> dict:
    return {"title": title, "roles": roles}


PLAYBOOKS = {
    ("ad", "short"): {"seconds": (25, 45), "hookWords": 8, "frameworks": {
        "pain-solution": _fw("Nỗi đau → giải pháp", "hook pain reason solution proof offer? cta"),
        "announce": _fw("Tin khai giảng", "hook who what offer? cta"),
        "proof-first": _fw("Bằng chứng trước", "hook proof how who cta"),
        "myth-truth": _fw("Hiểu lầm → sự thật", "hook myth truth help cta"),
    }},
    ("intro", "long"): {"seconds": (90, 180), "hookWords": 14, "frameworks": {
        "curriculum-walk": _fw("Đi qua lộ trình", "hook who module+ method outcome info? cta"),
        "class-day": _fw("Một buổi học", "hook arrive learn+ practice outcome info? cta"),
        "faq": _fw("Hỏi đáp", "hook question{4,5} info? cta"),
    }},
    ("intro", "short"): {"seconds": (30, 60), "hookWords": 8, "frameworks": {
        "one-module": _fw("Một phần của khóa", "hook module outcome cta"),
        "who-for": _fw("Khóa này dành cho ai", "hook who fit cta"),
        "one-question": _fw("Một câu hỏi đáp", "hook question answer cta"),
    }},
    ("knowledge", "short"): {"seconds": (45, 90), "hookWords": 8, "frameworks": {
        "quick-tip": _fw("Một mẹo nhanh", "hook situation tip how result cta?"),
        "tips-list": _fw("N mẹo", "hook tip{2,5} recap cta?"),
        "lesson-learned": _fw("Kinh nghiệm thật", "hook story mistake lesson cta?"),
        "viewpoint": _fw("Góc nhìn", "hook claim reason example recap cta?"),
        "steps": _fw("Các bước làm", "hook step{2,5} recap cta?"),
        "mistakes": _fw("N lỗi thường gặp", "hook mistake{2,4} recap cta?"),
        "myth-truth": _fw("Hiểu lầm → sự thật", "hook myth truth recap cta?"),
        "concept-example": _fw("Một khái niệm qua một ví dụ", "hook concept example recap cta?"),
    }},
    ("knowledge", "long"): {"seconds": (180, 480), "hookWords": 14, "frameworks": {
        "step-by-step": _fw("Hướng dẫn từng bước", "hook goal step{3,} recap cta?"),
        "chapters": _fw("Giải thích theo chương", "hook context (idea example takeaway){3,5} recap cta?"),
        "case-study": _fw("Một tình huống thật", "hook context problem approach lesson recap cta?"),
    }},
}

ROLE_TITLES = {
    "hook": "Mở đầu", "pain": "Nỗi đau", "reason": "Lý do", "solution": "Giải pháp", "proof": "Bằng chứng",
    "offer": "Ưu đãi", "cta": "Kêu gọi", "who": "Dành cho ai", "what": "Học gì", "how": "Cách làm",
    "myth": "Hiểu lầm", "truth": "Sự thật", "help": "Lớp giúp gì", "module": "Phần học", "method": "Cách học",
    "outcome": "Kết quả sau khóa", "info": "Thông tin lớp", "arrive": "Đến lớp", "learn": "Học", "practice": "Thực hành",
    "question": "Hỏi đáp", "answer": "Trả lời", "fit": "Phù hợp", "situation": "Tình huống", "tip": "Mẹo",
    "result": "Kết quả", "recap": "Tóm tắt", "story": "Câu chuyện", "mistake": "Lỗi", "lesson": "Bài học",
    "claim": "Nhận định", "example": "Ví dụ", "step": "Bước", "concept": "Khái niệm", "goal": "Mục tiêu",
    "context": "Bối cảnh", "idea": "Ý chính", "takeaway": "Câu chốt", "problem": "Vấn đề", "approach": "Cách xử lý",
    BRIDGE: "Câu nối",
}

_WORD = re.compile(r"[a-z][a-z-]*")


def playbook(kind, form) -> dict | None:
    return PLAYBOOKS.get((kind, form))


def framework(kind, form, fid) -> dict | None:
    """The framework entry, a roles-free entry for `free`, or None when it does not belong to this kind and form."""
    pb = playbook(kind, form)
    if not pb:
        return None
    if fid == FREE:
        return {"title": "Tự do", "roles": None}
    return pb["frameworks"].get(fid)


def roles_match(roles: str, beat_roles: list[str]) -> bool:
    """True when the beats' roles (bridges ignored) follow the framework pattern."""
    pattern = _WORD.sub(lambda m: f"(?:{m[0]},)", roles).replace(" ", "")
    return re.fullmatch(pattern, "".join(f"{r}," for r in beat_roles if r != BRIDGE)) is not None


def required_roles(roles: str) -> list[str]:
    return [name for name, opt in re.findall(r"([a-z][a-z-]*)(\??)", roles) if not opt]


def closing_role(roles: str) -> str:
    return required_roles(roles)[-1]
```

- [ ] **Step 4: Run the test to see it pass**

Run: `uv run --with pytest python -m pytest tools/tests/test_playbooks.py -q`
Expected: `4 passed`.

- [ ] **Step 5: Commit**

```bash
rtk git add tools/reel/playbooks.py tools/tests/test_playbooks.py
rtk git commit -m "Playbooks: lengths, hook limits and framework role patterns per video kind and form" -- tools/reel/playbooks.py tools/tests/test_playbooks.py
```

---

### Task 2: Script core (check, estimate, hashes, state changes, gate)

**Files:**
- Create: `tools/reel/script.py`
- Test: `tools/tests/test_script.py`

**Interfaces:**
- Consumes (Task 1): `playbook`, `framework`, `roles_match`, `required_roles`, `closing_role` from `reel.playbooks`. Existing: `reel.align.tokens(text) -> list[str]`, `reel.audit_rules.fact_findings(texts, confirmed, research) -> list[dict]` (each finding has `rule` = `unconfirmed_fact` or `unsourced_number`, and `text`), `reel.facts.confirmed_lines(md) -> list[str]`, `reel.config.load_json(path)`.
- Produces (used by Tasks 3, 4):
  - `check(s: dict, confirmed: list[str], research: str, pause: float = 0.3) -> {"errors": [finding], "warnings": [finding], "estimate": {"beats": {id: seconds}, "total": seconds}, "hash": str, "approved": bool}`; a finding is `{"rule": str, "beat": str | None, "message": str}`.
  - `content_hash(s) -> str` (what an approval covers), `revision(s) -> str` (whole file), `is_approved(s) -> bool`, `estimate(s, pause) -> dict`.
  - State changes, each mutates and returns `s` or raises `ScriptError`: `choose(s, direction_id)`, `reviewed(s, by, fixed)`, `submit(s, result)`, `approve(s, result, by, now=None)`, `revise(s)`.
  - `load_context(proj: Path) -> {"confirmed": list[str], "research": str, "pause": float}` (keyword arguments for `check`).
  - `gate(proj: Path) -> str | None` (Vietnamese reason, or None when voice may be synthesized).
  - Fact rule by kind: for `ad` and `intro`, a phone number, price, date, percentage or URL that is not confirmed in `facts.md` is an error; for `knowledge`, anything found in neither `facts.md` nor `research.md` is a warning. In status `review`, a review record that does not match the current content is the error `review_stale`, so `approve` refuses a script that was edited after `submit` or whose status was written by hand.

The speaking rate `RATE = 3.6` tokens per second was measured on 2026-12-11 over the 154 voiced scenes that have `timings.json` (caption tokens divided by clip duration, voice `phuong`; 10th to 90th percentile 2.5 to 4.3).

- [ ] **Step 1: Write the failing tests**

Create `tools/tests/test_script.py`:

```python
import json
from datetime import datetime, timezone

import pytest

from reel import script as S

BEATS = [
    ("hook", "Đăng bài mỗi ngày mà vắng khách?"),
    ("pain", "Bạn chăm đăng bài bán hàng nhưng chẳng thấy ai nhắn tin hỏi."),
    ("reason", "Vì bài viết chỉ tới bạn bè quen, người cần mua không thấy."),
    ("solution", "Muốn bài tới đúng người cần mua, bạn cần biết chạy quảng cáo."),
    ("proof", "Ở lớp, bạn thực hành ngay trên sản phẩm của chính mình."),
    ("offer", "Đăng ký trong tháng này để nhận ưu đãi học phí."),
    ("cta", "Nhắn tin cho trung tâm ngay hôm nay để biết lịch khai giảng."),
]
CONFIRMED = ["- Giảm 35% học phí khi đăng ký trong tháng (status: đã xác nhận, source: user)"]


def base(status="writing"):
    """A clean ad script: no errors and no warnings."""
    return {
        "version": 1, "kind": "ad", "form": "short", "status": status,
        "brief": {"audience": "người bán hàng mới", "need": "đăng bài mà vắng khách", "promise": "biết chạy quảng cáo",
                  "proof": ["thực hành trên sản phẩm của mình"], "action": "nhắn tin cho trung tâm",
                  "targetSeconds": 25, "format": "1080x1920"},
        "directions": [
            {"id": "d1", "framework": "pain-solution", "hook": "Đăng bài mà vắng khách?", "premise": "Vì sao và cách sửa", "why": "nỗi đau rõ"},
            {"id": "d2", "framework": "announce", "hook": "Khai giảng lớp quảng cáo", "premise": "Tin lớp mới", "why": "ngắn gọn"},
        ],
        "chosen": "d1", "framework": "pain-solution", "throughline": "Một bài đăng đi xuyên suốt video",
        "beats": [{"id": role, "role": role, "text": text} for role, text in BEATS],
    }


def rules(findings):
    return [f["rule"] for f in findings]


def run(s, confirmed=(), research=""):
    return S.check(s, list(confirmed), research)


def in_review():
    """A script the agent handed over the real way: reviewed, then submitted."""
    s = base()
    S.reviewed(s, "worker-sonnet", 0)
    return S.submit(s, run(s))


def test_clean_script_has_no_findings_and_an_estimate():
    res = run(base())
    assert res["errors"] == [] and res["warnings"] == []
    assert res["estimate"]["total"] == pytest.approx(24.8) and res["estimate"]["beats"]["hook"] == pytest.approx(2.2)
    assert res["hash"] == S.content_hash(base()) and res["approved"] is False


def test_estimate_is_tokens_over_rate_plus_pause():
    s = {"beats": [{"id": "a", "text": "một hai ba bốn năm sáu bảy tám chín"}]}
    assert S.estimate(s, 0.3) == {"beats": {"a": 2.8}, "total": 2.8}  # 9 / 3.6 + 0.3


def test_schema_errors_stop_the_check():
    assert rules(run({"version": 2, "status": "brief"})["errors"]) == ["schema"]
    assert rules(run({"version": 1, "status": "done"})["errors"]) == ["schema"]
    s = base()
    s["kind"] = "promo"
    assert rules(run(s)["errors"]) == ["schema"]


def test_brief_status_is_not_checked_yet():
    assert run({"version": 1, "status": "brief"})["errors"] == []


def test_brief_fields_are_required_after_the_brief_stage():
    s = base()
    del s["brief"]["audience"]
    s["brief"]["proof"] = "x"
    s["brief"]["targetSeconds"] = 0
    assert rules(run(s)["errors"]) == ["brief", "brief", "brief"]


def test_target_outside_the_playbook_range_is_a_warning():
    s = base()
    s["brief"]["targetSeconds"] = 70
    res = run(s)
    assert res["errors"] == [] and set(rules(res["warnings"])) == {"length_range", "length"}


def test_directions_need_two_distinct_valid_frameworks():
    s = base("directions")
    assert run(s)["errors"] == []
    s["directions"][1]["framework"] = "pain-solution"
    assert "Cần ít nhất 2 hướng" in run(s)["errors"][0]["message"]
    s["directions"][1].update(framework="faq", id="d1")
    del s["directions"][0]["premise"]
    messages = " ".join(e["message"] for e in run(s)["errors"])
    assert "đủ id, framework, hook, premise" in messages and "không thuộc loại video này" in messages
    s = base("directions")
    s["directions"][1]["id"] = "d1"
    assert "bị trùng" in run(s)["errors"][0]["message"]


def test_beats_must_exist_and_be_well_formed():
    s = base()
    s["beats"] = []
    assert rules(run(s)["errors"]) == ["beats"]
    s = base()
    s["beats"][2]["text"] = " "
    assert "Câu thứ 3" in run(s)["errors"][0]["message"]
    s = base()
    s["beats"][1]["id"] = "hook"
    assert "bị trùng" in run(s)["errors"][0]["message"]


def test_first_beat_is_the_hook_and_last_is_the_closing():
    s = base()
    s["beats"][0]["role"] = "pain"
    assert "hook" in rules(run(s)["errors"])
    s = base()
    s["beats"] = s["beats"][:-1]  # ends on "offer"
    res = run(s)
    assert rules(res["errors"]) == ["closing"] and res["errors"][0]["beat"] == "offer"


def test_framework_order_and_hook_length_are_warnings():
    s = base()
    s["beats"][1], s["beats"][2] = s["beats"][2], s["beats"][1]
    res = run(s)
    assert res["errors"] == [] and rules(res["warnings"]) == ["roles"]
    s = base()
    del s["beats"][4]  # proof
    assert "Thiếu: proof" in run(s)["warnings"][0]["message"]
    s = base()
    s["beats"][0]["text"] = "Bạn đăng bài mỗi ngày mà vẫn vắng khách hỏi mua?"
    res = run(s)
    assert res["errors"] == [] and rules(res["warnings"]) == ["hook_long"] and res["warnings"][0]["beat"] == "hook"


def test_free_framework_has_no_structure_rules():
    s = base()
    s["framework"] = "free"
    s["beats"] = [{"id": "a", "role": "hook", "text": "Bạn đăng bài mỗi ngày mà vẫn vắng khách hỏi mua?"},
                  {"id": "b", "role": "pain", "text": "Chuyện này rất nhiều người bán hàng gặp."}]
    s["brief"]["targetSeconds"] = 6
    res = run(s)
    assert res["errors"] == [] and rules(res["warnings"]) == ["length_range"]
    s["framework"] = "faq"  # belongs to intro, not ad
    assert rules(run(s)["errors"]) == ["schema"]


def test_chosen_direction_is_required_when_directions_exist():
    s = base()
    s["chosen"] = None
    assert rules(run(s)["errors"]) == ["schema"]
    s["directions"] = []  # directions skipped: nothing to choose
    assert run(s)["errors"] == []


def test_facts_follow_the_audit_rules():
    s = base()
    s["beats"][5]["text"] = "Đăng ký trong tháng này để được giảm 35% học phí."
    res = run(s)
    assert rules(res["errors"]) == ["unconfirmed_fact"] and res["errors"][0]["beat"] == "offer"
    assert run(s, CONFIRMED)["errors"] == []
    s = base()
    s["beats"][4]["onScreen"] = "13 cơ sở"
    res = run(s)
    assert res["errors"] == [] and rules(res["warnings"]) == ["unsourced_number"]
    assert run(s, research="Trung tâm có 13 cơ sở.")["warnings"] == []


def test_knowledge_numbers_come_from_research_and_only_warn():
    s = base()
    s.update(kind="knowledge", framework="free", directions=[], chosen=None)
    s["beats"][2]["text"] = "Theo khảo sát, 68% người mua xem video trước khi quyết định."
    res = run(s)
    assert res["errors"] == [] and "unsourced_number" in rules(res["warnings"])
    res = run(s, research="- Khảo sát 2024: 68% người mua xem video trước khi mua (nguồn: example.org/report)")
    assert res["errors"] == [] and "unsourced_number" not in rules(res["warnings"])


def test_sentence_beat_throughline_and_length_warnings():
    s = base()
    s["beats"][4]["text"] = "Ở lớp, bạn được giảng viên kèm sát và thực hành ngay trên sản phẩm của chính mình."
    assert rules(run(s)["warnings"]) == ["sentence_long"]
    s = base()
    s["beats"][4]["text"] = "Ở lớp có thực hành. Có giảng viên kèm. Làm trên sản phẩm thật."
    assert rules(run(s)["warnings"]) == ["beat_long"]
    s = base()
    s["throughline"] = ""
    assert rules(run(s)["warnings"]) == ["throughline"]
    s = base()
    s["brief"]["targetSeconds"] = 40
    assert rules(run(s)["warnings"]) == ["length"]


def test_hash_covers_content_not_status_or_directions():
    a, b = base(), base()
    b["status"] = "review"
    b["directions"] = []
    assert S.content_hash(a) == S.content_hash(b) and S.revision(a) != S.revision(b)
    b["beats"][0]["text"] = "Khác"
    assert S.content_hash(a) != S.content_hash(b)


def test_choose_sets_the_framework_and_moves_to_writing():
    s = base("directions")
    s.update(chosen=None, framework=None)
    S.choose(s, "d2")
    assert (s["chosen"], s["framework"], s["status"]) == ("d2", "announce", "writing")
    with pytest.raises(S.ScriptError):
        S.choose(s, "d1")  # no longer in status directions
    with pytest.raises(S.ScriptError):
        S.choose(base("directions"), "d9")


def test_submit_needs_a_clean_check_and_a_review_of_the_current_content():
    s = base()
    with pytest.raises(S.ScriptError, match="reviewed"):
        S.submit(s, run(s))
    S.reviewed(s, "worker-sonnet", 2)
    s["beats"][0]["text"] = "Đăng bài hoài mà vắng khách?"  # edited after the review
    with pytest.raises(S.ScriptError, match="reviewed"):
        S.submit(s, run(s))
    S.reviewed(s, "worker-sonnet", 0)
    broken = base()
    broken["beats"] = []
    S.reviewed(broken, "worker-sonnet", 0)
    with pytest.raises(S.ScriptError, match="còn lỗi"):
        S.submit(broken, run(broken))
    S.submit(s, run(s))
    assert s["status"] == "review" and s["review"] == {"by": "worker-sonnet", "fixed": 0, "hash": S.content_hash(s)}


def test_approve_then_edit_then_revise():
    s = in_review()
    now = datetime(2026, 12, 11, 10, 0, tzinfo=timezone.utc)
    S.approve(s, run(s), "app", now=now)
    assert s["status"] == "approved" and s["approved"] == {"at": "2026-12-11T10:00:00+00:00", "by": "app", "hash": S.content_hash(s)}
    assert S.is_approved(s) and run(s)["approved"] is True
    s["beats"][0]["text"] = "Khác"
    assert not S.is_approved(s)
    S.revise(s)
    assert s["status"] == "writing" and "approved" not in s
    with pytest.raises(S.ScriptError):
        S.approve(base("writing"), run(base("writing")), "cli")
    with pytest.raises(S.ScriptError):
        S.revise(base("writing"))


def test_review_status_needs_a_review_of_the_current_content():
    s = in_review()
    assert run(s)["errors"] == []
    s["beats"][0]["text"] = "Đăng bài hoài mà vắng khách?"  # edited after submit, without revise
    assert rules(run(s)["errors"]) == ["review_stale"]
    with pytest.raises(S.ScriptError, match="còn lỗi"):
        S.approve(s, run(s), "app")
    by_hand = base("review")  # status written by hand: no review record
    with pytest.raises(S.ScriptError, match="còn lỗi"):
        S.approve(by_hand, run(by_hand), "cli")


def write(proj, s):
    (proj / "script.json").write_text(json.dumps(s, ensure_ascii=False), encoding="utf-8")


def test_gate(tmp_path):
    proj = tmp_path / "projects" / "p1"
    proj.mkdir(parents=True)
    assert "Chưa có kịch bản" in S.gate(proj)
    write(proj, base("review"))
    assert "chưa được duyệt" in S.gate(proj) and "review" in S.gate(proj)
    s = in_review()
    S.approve(s, run(s), "cli")
    write(proj, s)
    assert S.gate(proj) is None
    s["beats"][0]["text"] = "Khác"
    write(proj, s)
    assert "thay đổi sau khi duyệt" in S.gate(proj)
    (proj / "script.json").write_text("{bad", encoding="utf-8")
    assert "không đọc được" in S.gate(proj)
    (proj / "script.json").unlink()
    (proj / "audio").mkdir()
    (proj / "audio" / "s1-abc.wav").write_bytes(b"wav")
    assert S.gate(proj) is None  # voiced before the script gate existed


def test_load_context_reads_brand_facts_research_and_pause(tmp_path):
    proj = tmp_path / "projects" / "p1"
    proj.mkdir(parents=True)
    (tmp_path / "config.json").write_text(json.dumps({"defaults": {"brand": "demo"}, "tts": {"pauseAfter": 0.5}}), encoding="utf-8")
    (tmp_path / "brands" / "acme").mkdir(parents=True)
    (tmp_path / "brands" / "acme" / "facts.md").write_text("# Facts\n" + CONFIRMED[0] + "\n- Giá 1.000.000đ (status: chưa xác nhận)\n", encoding="utf-8")
    (proj / "storyboard.json").write_text(json.dumps({"brand": "acme", "scenes": []}), encoding="utf-8")
    (proj / "research.md").write_text("13 cơ sở", encoding="utf-8")
    assert S.load_context(proj) == {"confirmed": CONFIRMED, "research": "13 cơ sở", "pause": 0.5}
    (proj / "storyboard.json").unlink()
    (proj / "research.md").unlink()
    assert S.load_context(proj) == {"confirmed": [], "research": "", "pause": 0.5}  # default brand "demo" has no facts.md here
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `uv run --with pytest python -m pytest tools/tests/test_script.py -q`
Expected: FAIL at import with `ImportError: cannot import name 'script' from 'reel'`.

- [ ] **Step 3: Write the module**

Create `tools/reel/script.py` with exactly this content:

```python
"""Script contract (projects/<slug>/script.json): check rules, length estimate, approval hash, state changes, TTS gate.

Pure functions, except load_context() and gate() which read files. Messages are Vietnamese (shown in the app).
"""
import hashlib
import json
import re
from datetime import datetime
from pathlib import Path

from .align import tokens
from .audit_rules import fact_findings
from .config import load_json
from .facts import confirmed_lines
from .playbooks import closing_role, framework, playbook, required_roles, roles_match

STATUSES = ("brief", "directions", "writing", "review", "approved")
BRIEF_TEXT = ("audience", "need", "promise", "action", "format")
HASHED = ("kind", "form", "brief", "framework", "throughline", "beats")  # what an approval covers
RATE = 3.6  # caption tokens per second, measured 2026-12-11 over 154 voiced scenes (voice phuong)
LENGTH_TOLERANCE = 0.15
SENTENCE_MAX = 14
_SENTENCE = re.compile(r"(?<=[.!?…])\s+")


class ScriptError(Exception):
    """A state change that is not allowed; the message is shown to the user."""


def _digest(value) -> str:
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")).hexdigest()


def content_hash(s: dict) -> str:
    """Hash of the approved content: changes when the brief, framework, throughline or any beat changes."""
    return _digest({k: s.get(k) for k in HASHED})


def revision(s: dict) -> str:
    """Hash of the whole file: the app sends it back so a button never acts on a version the owner did not see."""
    return _digest(s)


def is_approved(s: dict) -> bool:
    return s.get("status") == "approved" and (s.get("approved") or {}).get("hash") == content_hash(s)


def estimate(s: dict, pause: float) -> dict:
    """Estimated seconds per beat and in total: tokens / RATE plus the pause after each beat."""
    beats = {b["id"]: round(len(tokens(b.get("text") or "")) / RATE + pause, 1)
             for b in s.get("beats") or [] if isinstance(b, dict) and isinstance(b.get("id"), str)}
    return {"beats": beats, "total": round(sum(beats.values()), 1)}


def _f(rule: str, message: str, beat: str | None = None) -> dict:
    return {"rule": rule, "beat": beat, "message": message}


def _brief(s: dict) -> dict:
    return s["brief"] if isinstance(s.get("brief"), dict) else {}


def _target(s: dict) -> float | None:
    t = _brief(s).get("targetSeconds")
    return t if isinstance(t, (int, float)) and not isinstance(t, bool) and t > 0 else None


def check(s: dict, confirmed: list[str], research: str, pause: float = 0.3) -> dict:
    """Errors block submit and approval; warnings are shown and the owner decides."""
    errors: list[dict] = []
    warnings: list[dict] = []
    est = estimate(s, pause) if isinstance(s.get("beats"), list) else {"beats": {}, "total": 0.0}

    def result() -> dict:
        return {"errors": errors, "warnings": warnings, "estimate": est, "hash": content_hash(s), "approved": is_approved(s)}

    status = s.get("status")
    if s.get("version") != 1 or status not in STATUSES:
        errors.append(_f("schema", 'script.json cần "version": 1 và "status" là một trong: ' + ", ".join(STATUSES) + "."))
        return result()
    if status == "brief":
        return result()
    pb = playbook(s.get("kind"), s.get("form"))
    if not pb:
        errors.append(_f("schema", f"Loại hoặc dạng video không hợp lệ: kind={s.get('kind')!r}, form={s.get('form')!r}."))
        return result()
    _check_brief(s, pb, errors, warnings)
    if status == "directions":
        _check_directions(s, pb, errors)
    else:
        _check_beats(s, pb, confirmed, research, est, errors, warnings)
    if status == "review" and (s.get("review") or {}).get("hash") != content_hash(s):
        # edited after submit (or "review" written by hand): the owner must not approve what no reviewer saw
        errors.append(_f("review_stale", "Kịch bản đã thay đổi sau khi nộp: cần quay lại viết (revise), chấm lại rồi nộp lại."))
    return result()


def _check_brief(s: dict, pb: dict, errors: list, warnings: list) -> None:
    brief = _brief(s)
    for k in BRIEF_TEXT:
        if not isinstance(brief.get(k), str) or not brief[k].strip():
            errors.append(_f("brief", f'Brief thiếu mục "{k}".'))
    if not isinstance(brief.get("proof"), list):
        errors.append(_f("brief", 'Brief thiếu mục "proof" (danh sách, có thể rỗng).'))
    t = _target(s)
    if t is None:
        errors.append(_f("brief", 'Brief thiếu "targetSeconds" (số giây mục tiêu).'))
    else:
        lo, hi = pb["seconds"]
        if not lo <= t <= hi:
            warnings.append(_f("length_range", f"Độ dài mục tiêu {t:g} giây nằm ngoài khoảng thường dùng {lo}-{hi} giây của loại này."))


def _check_directions(s: dict, pb: dict, errors: list) -> None:
    ds = s.get("directions") if isinstance(s.get("directions"), list) else []
    ok = [d for d in ds if isinstance(d, dict)
          and all(isinstance(d.get(k), str) and d[k].strip() for k in ("id", "framework", "hook", "premise"))]
    if len(ok) != len(ds):
        errors.append(_f("directions", "Mỗi hướng cần đủ id, framework, hook, premise."))
    if len({d["id"] for d in ok}) != len(ok):
        errors.append(_f("directions", "Mã hướng (id) bị trùng."))
    for d in ok:
        if not framework(s.get("kind"), s.get("form"), d["framework"]):
            errors.append(_f("directions", f'Hướng {d["id"]}: khung "{d["framework"]}" không thuộc loại video này.'))
    if len({d["framework"] for d in ok}) < 2:
        errors.append(_f("directions", "Cần ít nhất 2 hướng dùng 2 khung khác nhau."))


def _check_beats(s: dict, pb: dict, confirmed: list[str], research: str, est: dict, errors: list, warnings: list) -> None:
    fw = framework(s.get("kind"), s.get("form"), s.get("framework"))
    if not fw:
        errors.append(_f("schema", f'Khung "{s.get("framework")}" không thuộc loại video này.'))
    ds = s.get("directions") if isinstance(s.get("directions"), list) else []
    if ds and s.get("chosen") not in {d.get("id") for d in ds if isinstance(d, dict)}:
        errors.append(_f("schema", "Chưa chọn hướng (chosen) trong các hướng đã đề xuất."))
    beats = s.get("beats")
    if not isinstance(beats, list) or not beats:
        errors.append(_f("beats", "Kịch bản chưa có câu nào."))
        return
    bad = [i + 1 for i, b in enumerate(beats)
           if not isinstance(b, dict) or not all(isinstance(b.get(k), str) and b[k].strip() for k in ("id", "role", "text"))]
    if bad:
        errors.append(_f("beats", f"Câu thứ {', '.join(map(str, bad))} thiếu id, role hoặc text."))
        return
    ids = [b["id"] for b in beats]
    roles = [b["role"] for b in beats]
    if len(set(ids)) != len(ids):
        errors.append(_f("beats", "Mã câu (id) bị trùng."))
    if roles[0] != "hook":
        errors.append(_f("hook", 'Câu đầu tiên phải là câu mở đầu (role "hook").', ids[0]))
    spec = fw["roles"] if fw else None
    if spec:
        closing = closing_role(spec)
        if roles[-1] not in (closing, "cta"):
            errors.append(_f("closing", f'Câu cuối phải có role "{closing}" hoặc "cta" (đang là "{roles[-1]}").', ids[-1]))
        if not roles_match(spec, roles):
            missing = list(dict.fromkeys(r for r in required_roles(spec) if r not in roles))
            detail = f" Thiếu: {', '.join(missing)}." if missing else ""
            warnings.append(_f("roles", f'Kịch bản chưa theo đúng khung "{fw["title"]}" ({spec}).{detail}'))
        n = len(tokens(beats[0]["text"]))
        if n > pb["hookWords"]:
            warnings.append(_f("hook_long", f"Câu mở đầu dài {n} từ (nên tối đa {pb['hookWords']}).", ids[0]))
    # Ads and course introductions state the centre's own facts: phone, price, date, percentage and URL must be
    # confirmed in facts.md (the audit's rule). Knowledge videos cite research.md, and a missing source is a warning.
    knowledge = s.get("kind") == "knowledge"
    sources = confirmed + research.splitlines() if knowledge else confirmed
    for b in beats:
        texts = [(b["text"], b["id"], 0.0)]
        if isinstance(b.get("onScreen"), str):
            texts.append((b["onScreen"], b["id"], 0.0))
        for f in fact_findings(texts, sources, research):
            if f["rule"] == "unconfirmed_fact" and not knowledge:
                errors.append(_f("unconfirmed_fact", f'"{f["text"]}" chưa có trong facts.md đã xác nhận.', b["id"]))
            else:
                warnings.append(_f("unsourced_number", f'Số liệu "{f["text"]}" chưa có nguồn trong facts.md hoặc research.md.', b["id"]))
        sentences = [x for x in _SENTENCE.split(b["text"].strip()) if x]
        if len(sentences) > 2:
            warnings.append(_f("beat_long", "Câu này chứa hơn 2 câu nói; nên tách thành 2 cảnh.", b["id"]))
        long = [x for x in sentences if len(tokens(x)) > SENTENCE_MAX]
        if long:
            warnings.append(_f("sentence_long", f'Có câu dài hơn {SENTENCE_MAX} từ: "{long[0][:60]}".', b["id"]))
    if not (isinstance(s.get("throughline"), str) and s["throughline"].strip()):
        warnings.append(_f("throughline", "Chưa có mạch hình xuyên suốt (throughline)."))
    t = _target(s)
    if t is not None and abs(est["total"] - t) / t > LENGTH_TOLERANCE:
        warnings.append(_f("length", f"Ước lượng {est['total']:g} giây, lệch hơn 15% so với mục tiêu {t:g} giây."))


def _need(s: dict, *statuses: str) -> None:
    if s.get("status") not in statuses:
        raise ScriptError(f'Trạng thái hiện tại là "{s.get("status")}", cần: {" hoặc ".join(statuses)}.')


def _no_errors(result: dict, action: str) -> None:
    if result["errors"]:
        raise ScriptError(f"Kịch bản còn lỗi, chưa {action} được: " + "; ".join(e["message"] for e in result["errors"]))


def choose(s: dict, direction_id: str) -> dict:
    """The owner's pick: one of the proposed directions."""
    _need(s, "directions")
    d = next((d for d in s.get("directions") or [] if isinstance(d, dict) and d.get("id") == direction_id), None)
    if not d:
        raise ScriptError(f'Không có hướng "{direction_id}".')
    s.update(chosen=direction_id, framework=d.get("framework"), status="writing")
    return s


def reviewed(s: dict, by: str, fixed: int) -> dict:
    """Records that the current content went through the script reviewer (after its findings were applied)."""
    _need(s, "writing")
    s["review"] = {"by": by, "fixed": fixed, "hash": content_hash(s)}
    return s


def submit(s: dict, result: dict) -> dict:
    """The agent hands the script to the owner. `result` is check(s, ...) for the current content."""
    _need(s, "writing")
    _no_errors(result, "nộp")
    if (s.get("review") or {}).get("hash") != content_hash(s):
        raise ScriptError("Chưa ghi nhận chấm kịch bản cho nội dung hiện tại: cho reviewer chấm, sửa theo góp ý, rồi chạy `reviewed`.")
    s["status"] = "review"
    return s


def approve(s: dict, result: dict, by: str, now: datetime | None = None) -> dict:
    """The owner's approval. `result` is check(s, ...) for the current content."""
    _need(s, "review")
    _no_errors(result, "duyệt")
    s["status"] = "approved"
    s["approved"] = {"at": (now or datetime.now().astimezone()).isoformat(timespec="seconds"), "by": by, "hash": content_hash(s)}
    return s


def revise(s: dict) -> dict:
    """Back to writing: owner feedback, or a rewrite after the build."""
    _need(s, "review", "approved")
    s["status"] = "writing"
    s.pop("approved", None)
    return s


def load_context(proj: Path) -> dict:
    """Confirmed brand facts, research text and the configured pause for projects/<slug> (repo root = two levels up)."""
    proj = Path(proj)
    root = proj.parent.parent
    cfg = load_json(root / "config.json")
    sb_path = proj / "storyboard.json"
    sb = load_json(sb_path) if sb_path.is_file() else {}
    facts = root / "brands" / (sb.get("brand") or cfg["defaults"]["brand"]) / "facts.md"
    research = proj / "research.md"
    return {
        "confirmed": confirmed_lines(facts.read_text(encoding="utf-8")) if facts.is_file() else [],
        "research": research.read_text(encoding="utf-8") if research.is_file() else "",
        "pause": float((cfg.get("tts") or {}).get("pauseAfter", 0.3)),
    }


def gate(proj: Path) -> str | None:
    """Why this project may not synthesize voice yet, or None when it may."""
    proj = Path(proj)
    path = proj / "script.json"
    if not path.is_file():
        if any((proj / "audio").glob("*.wav")):
            return None  # voiced before the script gate existed
        return "Chưa có kịch bản: project này chưa có script.json. Viết kịch bản và chờ duyệt trước khi tạo giọng."
    try:
        s = load_json(path)
    except (ValueError, OSError) as e:
        return f"script.json không đọc được: {e}"
    if not isinstance(s, dict):
        return "script.json không đúng định dạng."
    if is_approved(s):
        return None
    if s.get("status") == "approved":
        return "Kịch bản đã thay đổi sau khi duyệt: cần duyệt lại trước khi tạo giọng."
    return f'Kịch bản chưa được duyệt (trạng thái: {s.get("status")}). Duyệt ở màn Kịch bản trong app, hoặc nói "duyệt" trong chat.'
```

- [ ] **Step 4: Run the tests to see them pass**

Run: `uv run --with pytest python -m pytest tools/tests/test_script.py tools/tests/test_playbooks.py -q`
Expected: `26 passed` (22 in `test_script.py`, 4 in `test_playbooks.py`).

- [ ] **Step 5: Commit**

```bash
rtk git add tools/reel/script.py tools/tests/test_script.py
rtk git commit -m "Script contract: check rules, length estimate, approval hash, state changes and the voice gate reason" -- tools/reel/script.py tools/tests/test_script.py
```

---

### Task 3: CLI `tools/script.py`

**Files:**
- Create: `tools/script.py`
- Test: `tools/tests/test_script_cli.py`

**Interfaces:**
- Consumes (Task 2): everything listed under Task 2 "Produces". Existing: `reel.config.load_json`, `reel.config.write_json(path, data)` (atomic write).
- Produces (used by Tasks 5, 8, 9):
  - Commands: `show`, `check`, `choose <id> [--rev R]`, `reviewed --by NAME --fixed N`, `submit`, `approve [--by app|cli] [--rev R]`, `revise`; each takes the project directory as first argument and an optional `--json`.
  - Exit codes: 0 ok, 1 failed, 2 usage, 3 the file changed since `--rev`.
  - With `--json`, one line on stdout. Success: `{"ok": true, "script": {...} | null, "check": {...} | null, "rev": "<sha256>" | null, "broken": "<message>" | null, "titles": {"roles": {...}, "frameworks": {...}}}`. Failure: `{"ok": false, "errors": ["<message>"], "conflict": true?}`.
  - The repo root is derived from the project path (`<root>/projects/<slug>`), so the tool works on a temp root in tests.
  - `CONFLICT = "Kịch bản vừa thay đổi, hãy xem lại."`

- [ ] **Step 1: Write the failing tests**

Create `tools/tests/test_script_cli.py`:

```python
import json

import pytest

import script as cli  # tools/script.py
from reel import script as S
from test_script import base


@pytest.fixture
def proj(tmp_path):
    (tmp_path / "config.json").write_text(json.dumps({"defaults": {"brand": "demo"}, "tts": {"pauseAfter": 0.3}}), encoding="utf-8")
    p = tmp_path / "projects" / "p1"
    p.mkdir(parents=True)
    return p


def put(proj, s):
    (proj / "script.json").write_text(json.dumps(s, ensure_ascii=False), encoding="utf-8")


def get(proj):
    return json.loads((proj / "script.json").read_text(encoding="utf-8"))


def call(capsys, *args):
    code = cli.main(["script.py", *args, "--json"])
    return code, json.loads(capsys.readouterr().out.strip().splitlines()[-1])


def test_show_handles_missing_and_broken_files(proj, capsys):
    code, out = call(capsys, "show", str(proj))
    assert code == 0 and out["script"] is None and out["broken"] is None and out["titles"]["roles"]["hook"] == "Mở đầu"
    (proj / "script.json").write_text("{bad", encoding="utf-8")
    code, out = call(capsys, "show", str(proj))
    assert code == 0 and out["script"] is None and "không đọc được" in out["broken"]
    code, out = call(capsys, "check", str(proj))
    assert code == 1 and out["ok"] is False


def test_full_flow_from_directions_to_approved(proj, capsys):
    s = base("directions")
    s.update(chosen=None, framework=None, beats=[])
    put(proj, s)
    code, out = call(capsys, "show", str(proj))
    assert code == 0 and out["check"]["errors"] == [] and out["titles"]["frameworks"]["pain-solution"] == "Nỗi đau → giải pháp"
    rev = out["rev"]
    assert call(capsys, "choose", str(proj), "d1", "--rev", "stale") == (3, {"ok": False, "errors": [cli.CONFLICT], "conflict": True})
    code, out = call(capsys, "choose", str(proj), "d1", "--rev", rev)
    assert code == 0 and out["script"]["status"] == "writing" and out["script"]["framework"] == "pain-solution"
    code, out = call(capsys, "check", str(proj))
    assert code == 1 and out["check"]["errors"][0]["rule"] == "beats"

    s = get(proj)
    s["beats"] = base()["beats"]
    put(proj, s)
    assert call(capsys, "check", str(proj))[0] == 0
    code, out = call(capsys, "submit", str(proj))
    assert code == 1 and "reviewed" in out["errors"][0]
    assert call(capsys, "reviewed", str(proj), "--by", "worker-sonnet", "--fixed", "1")[0] == 0
    code, out = call(capsys, "submit", str(proj))
    assert code == 0 and out["script"]["status"] == "review"
    assert call(capsys, "approve", str(proj), "--rev", "stale")[0] == 3
    code, out = call(capsys, "approve", str(proj), "--by", "app", "--rev", out["rev"])
    assert code == 0 and out["check"]["approved"] is True and get(proj)["approved"]["by"] == "app"
    assert S.gate(proj) is None
    code, out = call(capsys, "revise", str(proj))
    assert code == 0 and out["script"]["status"] == "writing" and "approved" not in get(proj)


def test_commands_fail_without_a_script_or_in_the_wrong_status(proj, capsys):
    code, out = call(capsys, "submit", str(proj))
    assert code == 1 and "Chưa có script.json" in out["errors"][0]
    put(proj, base("writing"))
    code, out = call(capsys, "approve", str(proj))
    assert code == 1 and "review" in out["errors"][0]
    assert get(proj)["status"] == "writing"  # nothing written on failure


def test_human_output_lists_findings(proj, capsys):
    s = base()
    s["beats"] = s["beats"][:-1]
    put(proj, s)
    assert cli.main(["script.py", "check", str(proj)]) == 1
    out = capsys.readouterr().out
    assert "Trạng thái: writing" in out and "LỖI [closing] câu offer" in out
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `uv run --with pytest python -m pytest tools/tests/test_script_cli.py -q`
Expected: FAIL at import with `ModuleNotFoundError: No module named 'script'`.

- [ ] **Step 3: Write the CLI**

Create `tools/script.py` with exactly this content, then `chmod +x tools/script.py`:

```python
#!/usr/bin/env python3
"""Script gate tool for projects/<slug>/script.json.

Usage: python3 tools/script.py <command> projects/<slug> [options] [--json]
  show                               the script, its check result and its revision (used by the app)
  check                              run the rules; exit 1 on errors
  choose <direction-id> [--rev R]    owner's action: pick a direction (status directions -> writing)
  reviewed --by NAME --fixed N       agent: record that the current content was reviewed
  submit                             agent: hand the script to the owner (status writing -> review)
  approve [--by app|cli] [--rev R]   owner's action: approve (status review -> approved)
  revise                             agent: back to writing after feedback
Exit codes: 0 ok, 1 failed, 2 usage, 3 the file changed since --rev.
"""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from reel import script as S  # noqa: E402
from reel.config import load_json, write_json  # noqa: E402
from reel.playbooks import ROLE_TITLES, playbook  # noqa: E402

CONFLICT = "Kịch bản vừa thay đổi, hãy xem lại."


def _titles(s: dict | None) -> dict:
    pb = playbook(s.get("kind"), s.get("form")) if s else None
    frameworks = {fid: fw["title"] for fid, fw in pb["frameworks"].items()} if pb else {}
    return {"roles": ROLE_TITLES, "frameworks": {**frameworks, "free": "Tự do"}}


def _payload(proj: Path, s: dict | None, broken: str | None = None) -> dict:
    result = S.check(s, **S.load_context(proj)) if s is not None else None
    return {"ok": True, "script": s, "check": result, "rev": S.revision(s) if s is not None else None,
            "broken": broken, "titles": _titles(s)}


def _print(args, payload: dict) -> None:
    if args.json:
        print(json.dumps(payload, ensure_ascii=False))
        return
    for e in payload.get("errors") or []:
        print(f"LỖI: {e}")
    if payload.get("broken"):
        print(f"LỖI: {payload['broken']}")
    result, s = payload.get("check"), payload.get("script")
    if not result or not s:
        return
    print(f"Trạng thái: {s.get('status')} | ước lượng {result['estimate']['total']:g} giây | đã duyệt: {'có' if result['approved'] else 'chưa'}")
    for level, items in (("LỖI", result["errors"]), ("CẢNH BÁO", result["warnings"])):
        for f in items:
            print(f"{level} [{f['rule']}]{' câu ' + f['beat'] if f['beat'] else ''}: {f['message']}")


def _fail(args, message: str, code: int = 1, **extra) -> int:
    _print(args, {"ok": False, "errors": [message], **extra})
    return code


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="script.py", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    parsers = {name: sub.add_parser(name) for name in ("show", "check", "choose", "reviewed", "submit", "approve", "revise")}
    for p in parsers.values():
        p.add_argument("project")
        p.add_argument("--json", action="store_true")
    parsers["choose"].add_argument("id")
    parsers["choose"].add_argument("--rev")
    parsers["reviewed"].add_argument("--by", required=True)
    parsers["reviewed"].add_argument("--fixed", type=int, required=True)
    parsers["approve"].add_argument("--by", choices=("app", "cli"), default="cli")
    parsers["approve"].add_argument("--rev")
    args = ap.parse_args(argv[1:])

    proj = (Path(args.project) if Path(args.project).is_absolute() else Path.cwd() / args.project).resolve()
    path = proj / "script.json"
    if not proj.is_dir():
        return _fail(args, f"Không có project: {proj}")
    s, broken = None, None
    if path.is_file():
        try:
            s = load_json(path)
            if not isinstance(s, dict):
                s, broken = None, "script.json không đúng định dạng (cần một object JSON)."
        except ValueError as e:
            broken = f"script.json không đọc được: {e}"
    if args.cmd == "show":
        _print(args, _payload(proj, s, broken))
        return 0
    if broken or s is None:
        return _fail(args, broken or "Chưa có script.json.")
    if args.cmd == "check":
        payload = _payload(proj, s)
        _print(args, payload)
        return 1 if payload["check"]["errors"] else 0
    if getattr(args, "rev", None) and args.rev != S.revision(s):
        return _fail(args, CONFLICT, code=3, conflict=True)
    try:
        if args.cmd == "choose":
            S.choose(s, args.id)
        elif args.cmd == "reviewed":
            S.reviewed(s, args.by, args.fixed)
        elif args.cmd == "revise":
            S.revise(s)
        else:
            result = S.check(s, **S.load_context(proj))
            if args.cmd == "submit":
                S.submit(s, result)
            else:
                S.approve(s, result, args.by)
    except S.ScriptError as e:
        return _fail(args, str(e))
    write_json(path, s)
    _print(args, _payload(proj, s))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
```

- [ ] **Step 4: Run the tests to see them pass**

Run: `uv run --with pytest python -m pytest tools/tests/test_script_cli.py tools/tests/test_script.py -q`
Expected: `26 passed` (4 in `test_script_cli.py`, 22 in `test_script.py`).

- [ ] **Step 5: Try it by hand on a scratch project (not a real one)**

```bash
mkdir -p /tmp/script-try/projects/demo && cp config.json /tmp/script-try/config.json
echo '{"version": 1, "status": "brief"}' > /tmp/script-try/projects/demo/script.json
python3 tools/script.py check /tmp/script-try/projects/demo
rm -rf /tmp/script-try
```

Expected output: `Trạng thái: brief | ước lượng 0 giây | đã duyệt: chưa`.

- [ ] **Step 6: Commit**

```bash
rtk git add tools/script.py tools/tests/test_script_cli.py
rtk git commit -m "tools/script.py: show, check, choose, reviewed, submit, approve and revise for script.json" -- tools/script.py tools/tests/test_script_cli.py
```

---

### Task 4: Gate in `prepare()`

**Files:**
- Modify: `tools/reel/pipeline.py` (imports at the top; `prepare()` right after the validation early return, currently lines 156-159)
- Modify: `tools/prepare.py` (the stage label dict in `main`, currently line 34)
- Modify: `tools/tests/conftest.py` (append a fixture), `tools/tests/test_pipeline.py` and `tools/tests/test_worker.py` (the `proj` fixtures), `tools/tests/test_pipeline.py` (append two tests)

**Interfaces:**
- Consumes (Task 2): `reel.script.gate(proj: Path) -> str | None`, `reel.script.content_hash(s) -> str`.
- Produces: `prepare(proj, synth=True)` returns `{"ok": False, "stage": "script", "errors": [reason], "stale": [], "totalSeconds": None, "targetSeconds": ...}` before any TTS when the gate gives a reason. The pytest fixture `approve_script` (returns `write(proj)`) for any test that voices a fresh project.
- No app change is needed for the refusal to reach the owner: the voice job (`prepare()` in `app/server/routes/projects.ts`) and the render job (`app/server/render.ts`) already fail with `r.errors.join('\n')`, so the job error is the gate's Vietnamese reason. The only callers with `synth=True` are `tools/worker.py` and `tools/prepare.py` without `--preview`; the app's preview (`tools/prepare.py --preview`) is not gated.

- [ ] **Step 1: Add the shared fixture**

Append to `tools/tests/conftest.py`:

```python


@pytest.fixture
def approve_script():
    """Returns write(proj): puts an approved script.json into a project dir so prepare(synth=True) passes the script gate."""
    import json

    from reel import script as S

    def write(proj):
        s = {
            "version": 1, "kind": "ad", "form": "short", "status": "approved", "framework": "free", "directions": [],
            "brief": {"audience": "a", "need": "n", "promise": "p", "proof": [], "action": "x", "targetSeconds": 25, "format": "1080x1920"},
            "throughline": "t", "beats": [{"id": "s1", "role": "hook", "text": "Xin chào các bạn"}],
        }
        s["approved"] = {"at": "2026-12-11T00:00:00+07:00", "by": "cli", "hash": S.content_hash(s)}
        (proj / "script.json").write_text(json.dumps(s, ensure_ascii=False), encoding="utf-8")

    return write
```

- [ ] **Step 2: Write the failing tests**

Append to `tools/tests/test_pipeline.py`:

```python


def test_script_gate_blocks_synthesis_until_approved(proj, monkeypatch):
    fake_raw(proj, monkeypatch, [])
    s = json.loads((proj / "script.json").read_text(encoding="utf-8"))
    s["status"] = "review"
    (proj / "script.json").write_text(json.dumps(s, ensure_ascii=False), encoding="utf-8")
    res = pipeline.prepare(proj, get_model=lambda: pytest.fail("the gate must stop before the model loads"), synth=True)
    assert not res["ok"] and res["stage"] == "script" and "chưa được duyệt" in res["errors"][0]
    assert not (proj / "timings.json").exists()
    assert pipeline.prepare(proj, synth=False)["ok"]  # preview is never gated


def test_script_gate_without_script_json(proj, monkeypatch):
    calls = []
    fake_raw(proj, monkeypatch, calls)
    (proj / "script.json").unlink()
    res = pipeline.prepare(proj, get_model=lambda: "model", synth=True)
    assert res["stage"] == "script" and "Chưa có kịch bản" in res["errors"][0] and calls == []
    (proj / "audio").mkdir(exist_ok=True)
    (proj / "audio" / "old-clip.wav").write_bytes(b"wav")  # voiced before the script gate existed
    assert pipeline.prepare(proj, get_model=lambda: "model", synth=True)["ok"]
```

In both `tools/tests/test_pipeline.py` and `tools/tests/test_worker.py`, change the `proj` fixture in two places:

```python
# before
def proj(tmp_path, monkeypatch):
# after
def proj(tmp_path, monkeypatch, approve_script):
```

```python
# before
    monkeypatch.setattr(pipeline, "ROOT", root)
# after
    approve_script(p)
    monkeypatch.setattr(pipeline, "ROOT", root)
```

- [ ] **Step 3: Run the tests to see the two new ones fail**

Run: `uv run --with pytest python -m pytest tools/tests/test_pipeline.py tools/tests/test_worker.py -q`
Expected: exactly 2 failures, `test_script_gate_blocks_synthesis_until_approved` (the `pytest.fail` from `get_model`, or `res["ok"]` is True) and `test_script_gate_without_script_json` (`res["stage"]` is not `"script"`). Every other test passes.

- [ ] **Step 4: Add the gate**

In `tools/reel/pipeline.py`, add the import next to the other `from .` imports:

```python
from .script import gate as script_gate
```

In `prepare()`, insert the gate between the validation early return and the brand lookup:

```python
    errs = validate(sb, cfg, ROOT)
    if errs:
        return {"ok": False, "stage": "validate", "errors": errs, "stale": [], "totalSeconds": None,
                "targetSeconds": sb.get("targetSeconds")}
    if synth:  # preview is never gated
        reason = script_gate(proj)
        if reason:
            return {"ok": False, "stage": "script", "errors": [reason], "stale": [], "totalSeconds": None,
                    "targetSeconds": sb.get("targetSeconds")}
    _, brand_id = resolve_names(cfg, sb)
```

In `tools/prepare.py`, extend the stage labels so the CLI names the gate:

```python
# before
        print({"validate": "Storyboard errors:", "anchor": "Motion anchors not found:"}.get(res["stage"], "TTS failed:"))
# after
        print({"validate": "Storyboard errors:", "anchor": "Motion anchors not found:", "script": "Script not approved:"}.get(res["stage"], "TTS failed:"))
```

- [ ] **Step 5: Run the tests to see them pass**

Run: `uv run --with pytest python -m pytest tools/tests/test_pipeline.py tools/tests/test_worker.py tools/tests/test_script.py -q`
Expected: all pass, 0 failures.

- [ ] **Step 6: Commit**

```bash
rtk git add tools/reel/pipeline.py tools/prepare.py tools/tests/conftest.py tools/tests/test_pipeline.py tools/tests/test_worker.py
rtk git commit -m "prepare: no voice synthesis until script.json is approved; preview and already-voiced projects pass" -- tools/reel/pipeline.py tools/prepare.py tools/tests/conftest.py tools/tests/test_pipeline.py tools/tests/test_worker.py
```

---

> **TypeScript in Tasks 5-7, 9:** the Python in Tasks 1-4 was run against this repo's test suite while the plan was written. The TypeScript below was written against the current sources but not compiled. Keep the names, routes, messages and behaviour exactly; fix compile-level details (an import path, a prop name) where the compiler disagrees, and say so in your report.

---

### Task 5: Server API

**Files:**
- Create: `app/server/scriptTool.ts`, `app/server/routes/script.ts`
- Test: `app/server/routes/script.test.ts`
- Modify: `app/server/procs.ts` (export `collect` and its `Out` type, currently lines 24-35), `app/server/app.ts` (mount the routes), `app/server/routes/projects.ts` (`POST /projects`, currently lines 78-106), `app/server/chat/service.ts` (`systemAppend`, lines 15-19), `app/shared/types.ts` (append types)

**Interfaces:**
- Consumes (Task 3): `python3 tools/script.py <cmd> <projectDir> [args] --json`, its JSON reply and exit code 3 for a stale `--rev`.
- Produces (used by Tasks 6, 7, 9):
  - `GET /api/projects/:slug/script` -> `ScriptPayload`
  - `POST /api/projects/:slug/script/choose` body `{id: string, rev: string}` -> `ScriptPayload`
  - `POST /api/projects/:slug/script/approve` body `{rev: string}` -> `ScriptPayload`
  - Errors: 409 `{error: "Kịch bản vừa thay đổi, hãy xem lại."}` for a stale `rev`; 400 `{error: <CLI message>}` when the CLI refuses; 404 unknown project.
  - `POST /api/projects` also writes `projects/<slug>/script.json` = `{"version": 1, "status": "brief"}`.
  - Types in `app/shared/types.ts`: `ScriptStatus`, `ScriptDirection`, `ScriptBeat`, `ScriptFile`, `ScriptFinding`, `ScriptCheck`, `ScriptPayload`.

- [ ] **Step 1: Add the shared types**

Append to `app/shared/types.ts`:

```ts
/** projects/<slug>/script.json (contract: docs/superpowers/specs/2026-12-11-script-gate-and-playbooks-design.md). */
export type ScriptStatus = 'brief' | 'directions' | 'writing' | 'review' | 'approved';
export type ScriptDirection = {id: string; framework: string; hook: string; premise: string; why?: string};
export type ScriptBeat = {id: string; role: string; section?: string | null; text: string; onScreen?: string; visual?: string};
export type ScriptFile = {
  version: 1; status: ScriptStatus; kind?: 'ad' | 'intro' | 'knowledge'; form?: 'short' | 'long'; derivedFrom?: string | null;
  brief?: {audience?: string; need?: string; promise?: string; proof?: string[]; action?: string; targetSeconds?: number; format?: string};
  directions?: ScriptDirection[]; chosen?: string | null; framework?: string | null; throughline?: string; beats?: ScriptBeat[];
  review?: {by: string; fixed: number; hash: string}; approved?: {at: string; by: 'app' | 'cli'; hash: string};
};
export type ScriptFinding = {rule: string; beat: string | null; message: string};
export type ScriptCheck = {errors: ScriptFinding[]; warnings: ScriptFinding[]; estimate: {beats: Record<string, number>; total: number}; hash: string; approved: boolean};
/** GET /api/projects/:slug/script. script null + broken null = the project has no script.json. */
export type ScriptPayload = {
  script: ScriptFile | null; check: ScriptCheck | null; rev: string | null; broken: string | null;
  titles: {roles: Record<string, string>; frameworks: Record<string, string>};
};
```

- [ ] **Step 2: Write the failing test**

Create `app/server/routes/script.test.ts` (it runs the real `python3 tools/script.py`; the test root from `makeTestRoot()` already has `config.json` and project `p1`):

```ts
import {execFileSync} from 'node:child_process';
import {readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {describe, expect, it} from 'vitest';
import {makeTestRoot} from '../testRoot.ts';
import {setup} from './testApp.ts';

const BRIEF = {audience: 'a', need: 'n', promise: 'p', proof: [], action: 'x', targetSeconds: 25, format: '1080x1920'};
const DIRECTIONS = [
  {id: 'd1', framework: 'pain-solution', hook: 'Đăng bài mà vắng khách?', premise: 'p1'},
  {id: 'd2', framework: 'announce', hook: 'Khai giảng lớp mới', premise: 'p2'},
];
const BEATS = [
  {id: 'hook', role: 'hook', text: 'Đăng bài mỗi ngày mà vắng khách?'},
  {id: 'cta', role: 'cta', text: 'Nhắn tin cho trung tâm ngay hôm nay.'},
];
const HEAD = {version: 1, kind: 'ad', form: 'short', brief: BRIEF};
const file = (root: string, slug = 'p1') => path.join(root, 'projects', slug, 'script.json');
const put = (root: string, s: unknown) => writeFile(file(root), JSON.stringify(s));
const get = async (root: string, slug = 'p1') => JSON.parse(await readFile(file(root, slug), 'utf8'));
// the agent's own commands (reviewed, submit) run through the real CLI
const TOOL = path.resolve(import.meta.dirname, '../../../tools/script.py');
const cli = (root: string, cmd: string, ...args: string[]) => execFileSync('python3', [TOOL, cmd, path.join(root, 'projects', 'p1'), ...args], {stdio: 'pipe'});

describe('script routes', () => {
  it('a project without script.json has no script; a broken file is reported', async () => {
    const root = await makeTestRoot();
    const {req} = setup();
    const none = await (await req('/api/projects/p1/script')).json();
    expect(none).toMatchObject({script: null, check: null, rev: null, broken: null});
    expect(none.titles.roles.hook).toBe('Mở đầu');
    await writeFile(file(root), '{bad');
    const bad = await (await req('/api/projects/p1/script')).json();
    expect(bad.script).toBeNull();
    expect(bad.broken).toContain('không đọc được');
    expect((await req('/api/projects/nope/script')).status).toBe(404);
  });

  it('creating a project writes a brief-stage script.json', async () => {
    const root = await makeTestRoot();
    const {req} = setup();
    expect((await req('/api/projects', {method: 'POST', json: {name: 'Video mới'}})).status).toBe(201);
    expect(await get(root, 'video-moi')).toEqual({version: 1, status: 'brief'});
    const p = await (await req('/api/projects/video-moi/script')).json();
    expect(p.script.status).toBe('brief');
    expect(p.check.errors).toEqual([]);
  });

  it('choose: a stale rev is a 409 and changes nothing; the right rev moves to writing', async () => {
    const root = await makeTestRoot();
    const {req} = setup();
    await put(root, {...HEAD, status: 'directions', directions: DIRECTIONS});
    const p = await (await req('/api/projects/p1/script')).json();
    expect(p.titles.frameworks['pain-solution']).toBe('Nỗi đau → giải pháp');
    const stale = await req('/api/projects/p1/script/choose', {method: 'POST', json: {id: 'd1', rev: 'a'.repeat(64)}});
    expect(stale.status).toBe(409);
    expect((await stale.json()).error).toBe('Kịch bản vừa thay đổi, hãy xem lại.');
    expect((await get(root)).status).toBe('directions');
    const ok = await req('/api/projects/p1/script/choose', {method: 'POST', json: {id: 'd1', rev: p.rev}});
    expect(ok.status).toBe(200);
    expect((await ok.json()).script).toMatchObject({status: 'writing', chosen: 'd1', framework: 'pain-solution'});
    expect((await req('/api/projects/p1/script/choose', {method: 'POST', json: {id: '--rev', rev: p.rev}})).status).toBe(400);
  });

  it('approve: only a submitted script, recorded as approved by the app', async () => {
    const root = await makeTestRoot();
    const {req} = setup();
    const WRITING = {...HEAD, status: 'writing', directions: [], framework: 'free', throughline: 't', beats: BEATS};
    const approve = async () => {
      const p = await (await req('/api/projects/p1/script')).json();
      return req('/api/projects/p1/script/approve', {method: 'POST', json: {rev: p.rev}});
    };
    await put(root, WRITING);
    const early = await approve();
    expect(early.status).toBe(400);
    expect((await early.json()).error).toContain('review');
    await put(root, {...WRITING, status: 'review'}); // status written by hand: no review record for this content
    const byHand = await approve();
    expect(byHand.status).toBe(400);
    expect((await byHand.json()).error).toContain('thay đổi sau khi nộp');
    await put(root, WRITING);
    cli(root, 'reviewed', '--by', 'test', '--fixed', '0');
    cli(root, 'submit');
    const ok = await approve();
    expect(ok.status).toBe(200);
    const body = await ok.json();
    expect(body.script.status).toBe('approved');
    expect(body.check.approved).toBe(true);
    expect((await get(root)).approved.by).toBe('app');
    expect((await req('/api/projects/p1/script/approve', {method: 'POST', json: {}})).status).toBe(400);
  });
});
```

- [ ] **Step 3: Run the test to see it fail**

Run: `cd app && rtk npx vitest run server/routes/script.test.ts`
Expected: FAIL, every request to `/api/projects/p1/script` returns 404 (route not mounted).

- [ ] **Step 4: Export `collect` from `app/server/procs.ts`**

Change the two declarations (nothing else in the file changes):

```ts
// before
type Out = {code: number | null; stdout: string; stderr: string};
function collect(command: string, args: string[]): Promise<Out> {
// after
export type Out = {code: number | null; stdout: string; stderr: string};
export function collect(command: string, args: string[]): Promise<Out> {
```

- [ ] **Step 5: Write `app/server/scriptTool.ts`**

```ts
import path from 'node:path';
import {safeJoin} from './paths.ts';
import {collect, parseLastJsonLine} from './procs.ts';
import type {ScriptPayload} from '../shared/types.ts';

// Absolute: the data root may be a temp dir (tests, REEL_ROOT); the tool derives the repo root from the project path.
const TOOL = path.resolve(import.meta.dirname, '..', '..', 'tools', 'script.py');
/** Exit code of tools/script.py when the file changed since --rev. */
export const SCRIPT_CONFLICT = 3;
export type ScriptReply = Partial<ScriptPayload> & {ok: boolean; errors?: string[]; conflict?: boolean};

/** Runs `tools/script.py <cmd> projects/<slug> ...args --json`. A short-lived process, never the TTS worker (it serves one request at a time). */
export async function runScript(cmd: string, slug: string, args: string[] = []): Promise<{code: number | null; reply: ScriptReply}> {
  const out = await collect('python3', [TOOL, cmd, safeJoin('projects', slug), ...args, '--json']);
  try {
    return {code: out.code, reply: parseLastJsonLine(out.stdout) as ScriptReply};
  } catch {
    const last = out.stderr.trim().split('\n').filter(Boolean).pop();
    return {code: out.code, reply: {ok: false, errors: [last ?? `script.py exited with code ${out.code}`]}};
  }
}
```

- [ ] **Step 6: Write `app/server/routes/script.ts`**

```ts
import {Hono} from 'hono';
import {runScript, SCRIPT_CONFLICT} from '../scriptTool.ts';
import type {ScriptReply} from '../scriptTool.ts';
import {withSlugLock} from '../slugLock.ts';
import type {ScriptPayload} from '../../shared/types.ts';
import {bodyOf, HttpError, needEditable, needProject} from './util.ts';
import type {Deps} from './util.ts';

const CONFLICT_MSG = 'Kịch bản vừa thay đổi, hãy xem lại.';
// Values become argv items of tools/script.py: never let one look like an option.
const field = (v: unknown, re: RegExp, what: string): string => {
  if (typeof v !== 'string' || !re.test(v)) throw new HttpError(400, `bad ${what}`);
  return v;
};
const ID_RE = /^[A-Za-z0-9_][A-Za-z0-9_-]{0,63}$/;
const REV_RE = /^[0-9a-f]{64}$/;
const payloadOf = (r: ScriptReply): ScriptPayload => ({
  script: r.script ?? null, check: r.check ?? null, rev: r.rev ?? null, broken: r.broken ?? null, titles: r.titles ?? {roles: {}, frameworks: {}},
});

/** An owner action from the app: the state is saved here; the client sends the chat message afterwards. */
async function act(slug: string, cmd: 'choose' | 'approve', args: string[]): Promise<ScriptPayload> {
  await needProject(slug);
  return withSlugLock(slug, async () => {
    await needEditable(slug);
    const {code, reply} = await runScript(cmd, slug, args);
    if (code === SCRIPT_CONFLICT) throw new HttpError(409, CONFLICT_MSG);
    if (!reply.ok) throw new HttpError(400, reply.errors?.join(' ') ?? 'Không thực hiện được.');
    return payloadOf(reply);
  });
}

export function scriptRoutes(_deps: Deps): Hono {
  const app = new Hono();
  app.get('/projects/:slug/script', async c => {
    const slug = c.req.param('slug');
    await needProject(slug);
    const {reply} = await runScript('show', slug);
    if (!reply.ok) throw new HttpError(500, reply.errors?.join(' ') ?? 'script tool failed');
    return c.json(payloadOf(reply));
  });
  app.post('/projects/:slug/script/choose', async c => {
    const b = await bodyOf(c);
    return c.json(await act(c.req.param('slug'), 'choose', [field(b.id, ID_RE, 'id'), '--rev', field(b.rev, REV_RE, 'rev')]));
  });
  app.post('/projects/:slug/script/approve', async c => {
    const b = await bodyOf(c);
    return c.json(await act(c.req.param('slug'), 'approve', ['--by', 'app', '--rev', field(b.rev, REV_RE, 'rev')]));
  });
  return app;
}
```

- [ ] **Step 7: Mount the routes, create the file with a project, extend the chat prompt**

`app/server/app.ts`: import `scriptRoutes` and add it to the list.

```ts
import {scriptRoutes} from './routes/script.ts';
// ...
  for (const r of [projectRoutes, scriptRoutes, libraryRoutes, uploadRoutes, voiceRoutes, settingsRoutes, jobRoutes, syncRoutes, chatRoutes, samplesRoutes]) api.route('/', r(deps));
```

`app/server/routes/projects.ts`, in `POST /projects`, right after the `storyboard.json` write:

```ts
    await writeFile(safeJoin('projects', slug, 'storyboard.json'), JSON.stringify(sb, null, 2) + '\n', {flag: 'wx'});
    // a new video starts at the script: the agent fills this in, prepare() refuses voice until it is approved
    await writeFile(safeJoin('projects', slug, 'script.json'), JSON.stringify({version: 1, status: 'brief'}, null, 2) + '\n', {flag: 'wx'});
```

`app/server/chat/service.ts`: append one more string to `systemAppend` (after the sentence about the `[cảnh ...]` tag, before the closing `;`):

```ts
  ` A tag like "[kịch bản · câu <id>]" points at that beat of the project's script.json.` +
  ` Messages "Tôi chọn hướng <id>: ..." and "Tôi duyệt kịch bản." come from the app's Chọn / Duyệt buttons after script.json was already updated: do not run choose or approve again, continue with the next step of the make-reel skill.`
```

Then run `rtk grep -rn "systemAppend\|Sửa chỗ này\|khung N" app/server --include=*.test.ts` and update any test that asserts the full prompt text.

- [ ] **Step 8: Run the tests**

Run: `cd app && rtk npx vitest run server/routes/script.test.ts server/routes/projects.test.ts server/chat && rtk npx tsc --noEmit`
Expected: all pass, no type errors.

- [ ] **Step 9: Commit**

```bash
rtk git add app/shared/types.ts app/server/procs.ts app/server/scriptTool.ts app/server/routes/script.ts app/server/routes/script.test.ts app/server/app.ts app/server/routes/projects.ts app/server/chat/service.ts
rtk git commit -m "App server: script routes (show, choose, approve) over tools/script.py; new projects start with script.json" -- app/shared/types.ts app/server/procs.ts app/server/scriptTool.ts app/server/routes/script.ts app/server/routes/script.test.ts app/server/app.ts app/server/routes/projects.ts app/server/chat/service.ts
```

---

### Task 6: Client data layer and chat auto-send

**Files:**
- Create: `app/src/api/script.ts`, `app/src/screens/Editor/scriptView.ts`
- Test: `app/src/screens/Editor/scriptView.test.ts`; add cases to `app/src/api/events.test.ts` and `app/src/api/chat.test.ts`
- Modify: `app/src/api/hooks.ts` (`qk`, line 11), `app/src/api/events.ts` (`keysForPath`, line 43), `app/src/api/chat.ts` (after `takeChatInsert`, line 75), `app/src/shell/ChatBody.tsx` (`submit`, lines 128-146, and one new effect after it)

**Interfaces:**
- Consumes (Task 5): the three routes and the `Script*` types.
- Produces (used by Task 7):
  - `qk.script(slug)`; `useScript(slug)` -> query of `ScriptPayload`; `useScriptAction(slug)` -> mutation taking `{action: 'choose'; id: string; rev: string} | {action: 'approve'; rev: string}`.
  - `sendChatText(text: string): void` in `app/src/api/chat.ts`: the mounted chat sends it now, or keeps it as a draft when it cannot send.
  - From `scriptView.ts`: `type Pane = 'script' | 'video'`, `STATUS_TEXT`, `scriptTag(beatId)`, `chooseMessage(direction)`, `APPROVE_MESSAGE`, `hasScript(payload)`, `defaultPane(payload, sceneCount)`, `canApprove(payload)`, `findingsFor(check, beatId | null)`.

- [ ] **Step 1: Write the failing tests**

Create `app/src/screens/Editor/scriptView.test.ts`:

```ts
import {describe, expect, it} from 'vitest';
import type {ScriptCheck, ScriptPayload} from '../../../shared/types.ts';
import {APPROVE_MESSAGE, canApprove, chooseMessage, defaultPane, findingsFor, hasScript, scriptTag} from './scriptView.ts';

const check = (over: Partial<ScriptCheck> = {}): ScriptCheck => ({errors: [], warnings: [], estimate: {beats: {}, total: 0}, hash: 'h', approved: false, ...over});
const payload = (over: Partial<ScriptPayload> = {}): ScriptPayload => ({
  script: {version: 1, status: 'review'}, check: check(), rev: 'r', broken: null, titles: {roles: {}, frameworks: {}}, ...over,
});

describe('script view helpers', () => {
  it('tags and messages', () => {
    expect(scriptTag('hook')).toBe('[kịch bản · câu hook] ');
    expect(chooseMessage({id: 'd2', framework: 'announce', hook: 'Khai giảng lớp mới', premise: 'p'})).toBe('Tôi chọn hướng d2: Khai giảng lớp mới');
    expect(APPROVE_MESSAGE).toBe('Tôi duyệt kịch bản.');
  });

  it('default pane: script until approved and built; video for projects without a script', () => {
    expect(defaultPane(undefined, 3)).toBe('video');
    expect(defaultPane(payload({script: null, check: null}), 3)).toBe('video');
    expect(defaultPane(payload({script: null, check: null, broken: 'hỏng'}), 3)).toBe('script');
    expect(defaultPane(payload(), 0)).toBe('script');
    expect(defaultPane(payload({check: check({approved: true})}), 0)).toBe('script'); // approved, nothing built yet
    expect(defaultPane(payload({check: check({approved: true})}), 4)).toBe('video');
    expect(hasScript(payload())).toBe(true);
    expect(hasScript(payload({script: null, check: null}))).toBe(false);
  });

  it('approve only in review with no errors; warnings do not block', () => {
    expect(canApprove(payload())).toBe(true);
    expect(canApprove(payload({check: check({warnings: [{rule: 'roles', beat: null, message: 'm'}]})}))).toBe(true);
    expect(canApprove(payload({check: check({errors: [{rule: 'closing', beat: 'x', message: 'm'}]})}))).toBe(false);
    expect(canApprove(payload({script: {version: 1, status: 'writing'}}))).toBe(false);
  });

  it('findings are grouped by beat, null = whole script', () => {
    const c = check({errors: [{rule: 'closing', beat: 'cta', message: 'e'}], warnings: [{rule: 'throughline', beat: null, message: 'w'}, {rule: 'hook_long', beat: 'hook', message: 'h'}]});
    expect(findingsFor(c, 'cta')).toEqual({errors: [{rule: 'closing', beat: 'cta', message: 'e'}], warnings: []});
    expect(findingsFor(c, null).warnings).toHaveLength(1);
    expect(findingsFor(null, 'hook')).toEqual({errors: [], warnings: []});
  });
});
```

Add to `app/src/api/events.test.ts`, inside `describe('keysForPath', ...)` (import `qk` from `./hooks.ts` if the file does not already):

```ts
  it('script.json refreshes only the script query', () => {
    expect(keysForPath('projects/p/script.json')).toEqual([qk.script('p')]);
  });
```

Add to `app/src/api/chat.test.ts` (extend the import from `./chat.ts` with `sendChatText, takeChatAutoSend`):

```ts
describe('auto-send queue', () => {
  it('is taken once', () => {
    sendChatText('Tôi duyệt kịch bản.');
    expect(takeChatAutoSend()).toBe('Tôi duyệt kịch bản.');
    expect(takeChatAutoSend()).toBe('');
  });
});
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `cd app && rtk npx vitest run src/screens/Editor/scriptView.test.ts src/api/events.test.ts src/api/chat.test.ts`
Expected: FAIL (missing module `./scriptView.ts`, missing exports `qk.script`, `sendChatText`).

- [ ] **Step 3: Query key and file-change mapping**

`app/src/api/hooks.ts`, add one key to `qk`:

```ts
  tries: ['tries'], drive: (slug: string) => ['drive', slug] as const, config: ['config'], brands: ['brands'], templates: ['templates'], jobs: ['jobs'],
  script: (slug: string) => ['script', slug] as const,
```

`app/src/api/events.ts`, the `projects` case of `keysForPath`:

```ts
// before
    case 'projects': return !p[1] ? [qk.projects] : NOISE.test(path) ? [] : [qk.project(p[1]), qk.projects];
// after
    case 'projects': return !p[1] ? [qk.projects] : NOISE.test(path) ? [] : p[2] === 'script.json' ? [qk.script(p[1])] : [qk.project(p[1]), qk.projects];
```

- [ ] **Step 4: `app/src/api/script.ts`**

```ts
import {useMutation, useQuery, useQueryClient, type UseMutationResult, type UseQueryResult} from '@tanstack/react-query';
import type {ScriptPayload} from '../../shared/types.ts';
import {api, type HttpError} from './client.ts';
import {qk} from './hooks.ts';

const enc = encodeURIComponent;
export type ScriptAction = {action: 'choose'; id: string; rev: string} | {action: 'approve'; rev: string};

export const useScript = (slug: string): UseQueryResult<ScriptPayload, HttpError> =>
  useQuery({queryKey: qk.script(slug), queryFn: ({signal}) => api<ScriptPayload>(`/projects/${enc(slug)}/script`, {signal})});

/** Chọn / Duyệt. On failure (409 = the agent rewrote the script meanwhile) the view reloads so the owner sees the current version. */
export function useScriptAction(slug: string): UseMutationResult<ScriptPayload, HttpError, ScriptAction> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({action, ...body}: ScriptAction) => api<ScriptPayload>(`/projects/${enc(slug)}/script/${action}`, {body}),
    onSuccess: (p) => { qc.setQueryData(qk.script(slug), p); },
    onError: () => { void qc.invalidateQueries({queryKey: qk.script(slug)}); },
  });
}
```

- [ ] **Step 5: `app/src/screens/Editor/scriptView.ts`**

```ts
import type {ScriptCheck, ScriptDirection, ScriptFinding, ScriptPayload, ScriptStatus} from '../../../shared/types.ts';

export type Pane = 'script' | 'video';

export const STATUS_TEXT: Record<ScriptStatus, string> = {
  brief: 'Claude đang viết brief', directions: 'Chờ bạn chọn hướng', writing: 'Claude đang viết kịch bản', review: 'Chờ bạn duyệt', approved: 'Đã duyệt',
};

/** Chat tag for one beat of the script, e.g. "[kịch bản · câu hook] ". */
export const scriptTag = (beatId: string): string => `[kịch bản · câu ${beatId}] `;
export const chooseMessage = (d: ScriptDirection): string => `Tôi chọn hướng ${d.id}: ${d.hook}`;
export const APPROVE_MESSAGE = 'Tôi duyệt kịch bản.';

export const hasScript = (p: ScriptPayload | undefined): boolean => !!p && (!!p.script || !!p.broken);

/** The script view while the script still needs the owner or nothing is built yet; projects without script.json stay on the video. */
export function defaultPane(p: ScriptPayload | undefined, sceneCount: number): Pane {
  if (!hasScript(p)) return 'video';
  return p?.check?.approved && sceneCount > 0 ? 'video' : 'script';
}

export const canApprove = (p: ScriptPayload): boolean => p.script?.status === 'review' && !!p.check && p.check.errors.length === 0;

/** Findings of one beat; null = findings about the whole script. */
export function findingsFor(check: ScriptCheck | null, beat: string | null): {errors: ScriptFinding[]; warnings: ScriptFinding[]} {
  const of = (list: ScriptFinding[]) => list.filter((f) => f.beat === beat);
  return {errors: of(check?.errors ?? []), warnings: of(check?.warnings ?? [])};
}
```

- [ ] **Step 6: The send-now channel**

`app/src/api/chat.ts`, after `takeChatInsert`:

```ts
// A message to send right away (the script view's Chọn / Duyệt). The chat body sends it, or keeps it as a draft when it cannot send now.
let autoSend = '';
export function sendChatText(text: string): void { autoSend = text; emit(); }
export const useChatAutoSend = (): string => useSyncExternalStore(subscribe, () => autoSend);
export function takeChatAutoSend(): string { const t = autoSend; autoSend = ''; if (t) emit(); return t; }
```

`app/src/shell/ChatBody.tsx`: import `takeChatAutoSend` and `useChatAutoSend` from `../api/chat.ts`. Replace `submit` so it can send a given text without touching the input, and add the effect right after it. Only the marked lines differ from the current function:

```ts
  const submit = async (direct?: string) => {                                   // changed: optional text to send as-is
    if (direct === undefined ? !canSend : locked || !acct) return;              // changed
    if (sendingNow.current) return;                                             // changed (split from the line above)
    const t = (direct ?? text).trim();                                          // changed
    sendingNow.current = true; setSending(true);
    try {
      let id = chatId;
      if (id === null) { id = (await create.mutateAsync({slug})).id; setPicked(id); }
      const n = id === chatId ? events.length : 0;
      const images: string[] = [];
      if (direct === undefined) for (const f of files) images.push(await uploadChatImage(id, f, uploadName(f)));   // changed: attachments belong to typed messages only
      await send.mutateAsync({id, text: t, images: images.length ? images : undefined, account: acct, model: mdl === 'default' ? undefined : mdl, effort: eff === 'default' ? undefined : eff, screen: pathname, slug});
      setWaiting({id, n});
      if (direct === undefined) { setText(''); setFiles([]); }                  // changed: keep what the user was typing
    } catch (e) {
      toast({title: 'Không gửi được', description: e instanceof Error ? e.message : String(e), tone: 'error'});
      if (direct !== undefined) setText((cur) => (cur ? `${cur}\n${direct}` : direct));   // new: never lose the message
    } finally { sendingNow.current = false; setSending(false); }
  };
  // Chọn / Duyệt in the script view: send now, or leave the message in the input when a turn is running or no account is ready.
  const auto = useChatAutoSend();
  useEffect(() => {
    if (!auto) return;
    const t = takeChatAutoSend();
    if (!t) return; // StrictMode re-run after the first one took the text
    if (locked || !acct) setText((cur) => (cur ? `${cur}\n${t}` : t));
    else void submit(t);
  }, [auto]); // eslint-disable-line react-hooks/exhaustive-deps
```

The two existing callers (`void submit()` on Enter and on the send button) stay as they are. If one of them passes `submit` directly as an event handler (`onClick={submit}`), wrap it (`onClick={() => void submit()}`) so the event is not taken for `direct`. The queue is taken once, like `takeChatInsert`, so only one mounted chat body sends it.

- [ ] **Step 7: Run the tests**

Run: `cd app && rtk npx vitest run src/screens/Editor/scriptView.test.ts src/api/events.test.ts src/api/chat.test.ts && rtk npx tsc --noEmit`
Expected: all pass, no type errors.

- [ ] **Step 8: Commit**

```bash
rtk git add app/src/api/script.ts app/src/api/hooks.ts app/src/api/events.ts app/src/api/events.test.ts app/src/api/chat.ts app/src/api/chat.test.ts app/src/shell/ChatBody.tsx app/src/screens/Editor/scriptView.ts app/src/screens/Editor/scriptView.test.ts
rtk git commit -m "App client: script query and actions, script view helpers, send-now channel into the chat" -- app/src/api/script.ts app/src/api/hooks.ts app/src/api/events.ts app/src/api/events.test.ts app/src/api/chat.ts app/src/api/chat.test.ts app/src/shell/ChatBody.tsx app/src/screens/Editor/scriptView.ts app/src/screens/Editor/scriptView.test.ts
```

---

### Task 7: Script view in the Editor

**Files:**
- Create: `app/src/screens/Editor/ScriptPane.tsx`, `app/src/screens/Editor/ScriptPane.module.css`
- Modify: `app/src/screens/Editor/Editor.tsx` (`EditorBody`, lines 40-95, and the skeleton in `EditorScreen`), `app/src/screens/Editor/Editor.module.css` (`.center` rules, lines 13 and 40)

**Interfaces:**
- Consumes (Task 6): `useScript`, `useScriptAction`, `sendChatText`, everything exported by `scriptView.ts`. Existing: `insertChatText` (`app/src/api/chat.ts`), `useEditor()` (`slug`, `storyboard`), `Button`, `Chip`, `ErrorState`, `Segmented`, `Skeleton`, `toast` from `app/src/ui/index.ts`.
- Produces (used by Task 9, which finds elements by these names; do not rename them in the design pass):
  - a `<section aria-label="Kịch bản">` containing the status text from `STATUS_TEXT`;
  - one button per direction named `Chọn hướng <id>` (visible text `Chọn`, `aria-label` with the id), shown only in status `directions`;
  - a button `Duyệt kịch bản`, shown only in status `review`, disabled unless `canApprove`;
  - a button `Góp ý câu này` per beat;
  - a `Segmented` with `aria-label="Phần đang xem"` and options `Kịch bản` / `Video`, rendered only when the project has a script.

- [ ] **Step 1: `ScriptPane.tsx`**

```tsx
import {Check, MessageSquarePlus} from 'lucide-react';
import {insertChatText, sendChatText} from '../../api/chat.ts';
import {useScript, useScriptAction, type ScriptAction} from '../../api/script.ts';
import {Button, Chip, ErrorState, Skeleton, toast} from '../../ui/index.ts';
import type {ScriptFinding} from '../../../shared/types.ts';
import {useEditor} from './EditorContext.tsx';
import {APPROVE_MESSAGE, STATUS_TEXT, canApprove, chooseMessage, findingsFor, scriptTag} from './scriptView.ts';
import s from './ScriptPane.module.css';

const BRIEF_ROWS: [key: 'audience' | 'need' | 'promise' | 'action', label: string][] = [
  ['audience', 'Người xem'], ['need', 'Điều họ đang gặp'], ['promise', 'Lời hứa'], ['action', 'Hành động cuối video'],
];
const KIND: Record<string, string> = {ad: 'Quảng cáo', intro: 'Giới thiệu khóa học', knowledge: 'Chia sẻ kiến thức'};
const FORM: Record<string, string> = {short: 'bản ngắn', long: 'bản dài'};
const secs = (n: number) => `${Math.round(n * 10) / 10} giây`;

function Findings({errors, warnings}: {errors: ScriptFinding[]; warnings: ScriptFinding[]}): React.JSX.Element | null {
  if (errors.length + warnings.length === 0) return null;
  return (
    <ul className={s.findings}>
      {errors.map((f, i) => <li key={`e${i}`} className={s.error}><b>Lỗi:</b> {f.message}</li>)}
      {warnings.map((f, i) => <li key={`w${i}`} className={s.warning}><b>Lưu ý:</b> {f.message}</li>)}
    </ul>
  );
}

/** The script of this video: brief, directions to pick from, beats to approve. Reads only; every edit goes through the chat. */
export function ScriptPane(): React.JSX.Element {
  const {slug} = useEditor();
  const q = useScript(slug);
  const act = useScriptAction(slug);
  if (q.isError) return <ErrorState title="Không tải được kịch bản" error={q.error} onRetry={() => void q.refetch()} />;
  if (!q.data) return <Skeleton width="100%" height="100%" radius={18} />;
  const p = q.data;
  if (!p.script) {
    return (
      <section className={s.pane} aria-label="Kịch bản">
        <p role="alert" className={s.error}>{p.broken ?? 'Dự án này chưa có kịch bản.'}</p>
        <p>Nhờ Claude sửa file kịch bản trong khung chat.</p>
      </section>
    );
  }
  const {script, check, titles} = p;
  const run = (v: ScriptAction, message: string) => act.mutate(v, {
    onSuccess: () => sendChatText(message), // saved first; the message tells the agent to continue
    onError: (e) => toast({title: e.status === 409 ? 'Kịch bản vừa thay đổi' : 'Không thực hiện được', description: e.message, tone: 'error'}),
  });
  const brief = script.brief ?? {};
  const directions = script.directions ?? [];
  const beats = script.beats ?? [];
  const choosing = script.status === 'directions';
  const fwTitle = (id: string | null | undefined) => (id ? titles.frameworks[id] ?? id : '');
  return (
    <section className={s.pane} aria-label="Kịch bản">
      <header className={s.head}>
        <h2 className={s.title}>Kịch bản</h2>
        <Chip>{STATUS_TEXT[script.status]}</Chip>
        {script.kind && <span className={s.meta}>{KIND[script.kind]}{script.form ? `, ${FORM[script.form]}` : ''}</span>}
        {check && beats.length > 0 && (
          <span className={s.meta}>Ước lượng {secs(check.estimate.total)}{brief.targetSeconds ? ` / mục tiêu ${brief.targetSeconds} giây` : ''}</span>
        )}
      </header>
      <Findings {...findingsFor(check, null)} />

      {script.status !== 'brief' || brief.audience ? (
        <section className={s.block} aria-label="Brief">
          <h3 className={s.h}>Brief</h3>
          <dl className={s.brief}>
            {BRIEF_ROWS.map(([k, label]) => brief[k] ? <div key={k}><dt>{label}</dt><dd>{brief[k]}</dd></div> : null)}
            {brief.proof?.length ? <div><dt>Bằng chứng</dt><dd>{brief.proof.join(' · ')}</dd></div> : null}
          </dl>
        </section>
      ) : <p className={s.meta}>Claude đang hỏi và điền brief trong khung chat.</p>}

      {directions.length > 0 && (
        <section className={s.block} aria-label="Các hướng">
          <h3 className={s.h}>{choosing ? 'Chọn một hướng' : 'Các hướng đã đề xuất'}</h3>
          <ul className={s.directions}>
            {directions.map((d) => (
              <li key={d.id} className={s.direction} data-chosen={script.chosen === d.id || undefined}>
                <div className={s.meta}>{d.id} · {fwTitle(d.framework)}</div>
                <p className={s.hook}>{d.hook}</p>
                <p>{d.premise}</p>
                {d.why && <p className={s.meta}>{d.why}</p>}
                {choosing && p.rev && (
                  <Button variant="primary" size="sm" aria-label={`Chọn hướng ${d.id}`} loading={act.isPending}
                    onClick={() => run({action: 'choose', id: d.id, rev: p.rev!}, chooseMessage(d))}>Chọn</Button>
                )}
                {script.chosen === d.id && <span className={s.chosen}><Check size={14} aria-hidden /> Đã chọn</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {beats.length > 0 && (
        <section className={s.block} aria-label="Lời kịch bản">
          <h3 className={s.h}>Lời kịch bản{script.framework ? ` · ${fwTitle(script.framework)}` : ''}</h3>
          {script.throughline && <p className={s.meta}><b>Mạch hình:</b> {script.throughline}</p>}
          <ol className={s.beats}>
            {beats.map((b, i) => (
              <li key={b.id} className={s.beat}>
                {b.section && b.section !== beats[i - 1]?.section && <h4 className={s.section}>{b.section}</h4>}
                <div className={s.beatHead}>
                  <span className={s.role}>{titles.roles[b.role] ?? b.role}</span>
                  {check?.estimate.beats[b.id] !== undefined && <span className={s.meta}>{secs(check.estimate.beats[b.id])}</span>}
                  <Button variant="ghost" size="sm" icon={<MessageSquarePlus size={14} aria-hidden />}
                    onClick={() => insertChatText(scriptTag(b.id))}>Góp ý câu này</Button>
                </div>
                <p className={s.text}>{b.text}</p>
                {b.onScreen && <p className={s.meta}><b>Chữ trên màn hình:</b> {b.onScreen}</p>}
                {b.visual && <p className={s.meta}><b>Hình:</b> {b.visual}</p>}
                <Findings {...findingsFor(check, b.id)} />
              </li>
            ))}
          </ol>
        </section>
      )}

      {script.status === 'review' && (
        <footer className={s.foot}>
          <Button variant="primary" disabled={!canApprove(p) || !p.rev} loading={act.isPending}
            onClick={() => p.rev && run({action: 'approve', rev: p.rev}, APPROVE_MESSAGE)}>Duyệt kịch bản</Button>
          <span className={s.meta}>{canApprove(p) ? 'Muốn sửa gì, bấm "Góp ý câu này" rồi nói trong chat.' : 'Còn lỗi cần Claude sửa trước khi duyệt.'}</span>
        </footer>
      )}
    </section>
  );
}
```

- [ ] **Step 2: `ScriptPane.module.css` (functional baseline; Step 5 refines it)**

```css
.pane { display: flex; flex-direction: column; gap: var(--sp-4); min-height: 0; overflow-y: auto; padding: var(--sp-4); background: var(--dock); border: 1px solid var(--edge); border-radius: 18px; }
.head { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-2) var(--sp-3); }
.title { margin: 0; font-size: var(--fs-lg); }
.h { margin: 0 0 var(--sp-2); font-size: var(--fs-sm); font-weight: 650; }
.meta { margin: 0; font-size: var(--fs-sm); opacity: 0.75; }
.block { display: flex; flex-direction: column; gap: var(--sp-2); }
.brief { display: grid; gap: var(--sp-2); margin: 0; }
.brief dt { font-size: var(--fs-sm); opacity: 0.75; }
.brief dd { margin: 0; }
.directions { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: var(--sp-3); margin: 0; padding: 0; list-style: none; }
.direction { display: flex; flex-direction: column; gap: var(--sp-2); padding: var(--sp-3); border: 1px solid var(--line); border-radius: 12px; }
.direction[data-chosen] { border-color: currentColor; }
.direction p { margin: 0; }
.hook { font-weight: 650; }
.chosen { display: inline-flex; align-items: center; gap: var(--sp-1); font-size: var(--fs-sm); }
.beats { display: flex; flex-direction: column; gap: var(--sp-3); margin: 0; padding: 0; list-style: none; }
.beat { display: flex; flex-direction: column; gap: var(--sp-1); padding-top: var(--sp-3); border-top: 1px solid var(--line); }
.beat p { margin: 0; }
.beatHead { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-2); }
.beatHead > :last-child { margin-left: auto; }
.role { font-size: var(--fs-sm); font-weight: 650; }
.section { margin: 0 0 var(--sp-1); font-size: var(--fs-sm); text-transform: uppercase; letter-spacing: 0.04em; }
.text { font-size: 1.05rem; line-height: 1.5; }
.findings { display: flex; flex-direction: column; gap: var(--sp-1); margin: 0; padding: 0; list-style: none; font-size: var(--fs-sm); }
.error { color: var(--danger); }
.warning { color: var(--warning); }
.foot { position: sticky; bottom: 0; display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-3); padding-top: var(--sp-3); background: var(--dock); border-top: 1px solid var(--line); }
```

All tokens above (`--sp-1..4`, `--fs-sm`, `--fs-lg`, `--line`, `--edge`, `--dock`, `--danger`, `--warning`) already exist in the app's CSS.

- [ ] **Step 3: The switch in `Editor.tsx`**

Add imports:

```tsx
import {useScript} from '../../api/script.ts';
import {ErrorState, Segmented, Skeleton} from '../../ui/index.ts'; // extend the existing import with Segmented
import {ScriptPane} from './ScriptPane.tsx';
import {defaultPane, hasScript, type Pane} from './scriptView.ts';
```

In `EditorBody`, read the script and keep the owner's own choice once they toggle:

```tsx
  const {detail, renderProps, slug, storyboard} = useEditor();
  const script = useScript(slug);
  const [picked, setPicked] = useState<Pane | null>(null);
  const pane = picked ?? defaultPane(script.data, storyboard.scenes.length);
```

The centre column is sized for the video (about 420 px wide for a vertical video on a 1280 px screen), which is too narrow to read a script. Give the script view more room unless the owner dragged the splitter. Replace the `previewWidth` line:

```tsx
  // before
  const previewWidth = Math.max(PREVIEW_MIN, workSize.height * ratio + 48);
  // after: the script is read, so it gets more than half of the width; the video keeps its height-fitted column
  const previewWidth = pane === 'script' ? Math.max(PREVIEW_MIN, workSize.width * 0.56) : Math.max(PREVIEW_MIN, workSize.height * ratio + 48);
```

(`pane` must be declared above this line; move the three new lines up if needed.)

Replace the center column:

```tsx
        // before
        <div className={s.center}><PreviewPane /></div>
        // after
        <div className={s.center}>
          {hasScript(script.data) && (
            <Segmented className={s.paneSwitch} size="sm" aria-label="Phần đang xem" value={pane} onChange={setPicked}
              options={[{value: 'script', label: 'Kịch bản'}, {value: 'video', label: 'Video'}]} />
          )}
          <div className={s.pane} data-pane={pane}>{pane === 'script' ? <ScriptPane /> : <PreviewPane />}</div>
        </div>
```

In `EditorScreen`'s loading skeleton, wrap the center skeleton the same way so the layout rule below still applies:

```tsx
          <div className={s.center}><div className={s.pane}><Skeleton width="100%" height="100%" radius={18} /></div></div>
```

- [ ] **Step 4: Layout rules in `Editor.module.css`**

The two rules that size the first child of `.center` now target the wrapper:

```css
/* before (line 13) */
.center > :first-child { flex: 1 1 0; min-height: 0; }
/* after */
.paneSwitch { flex: none; align-self: center; margin-bottom: var(--sp-2); }
.pane { display: flex; flex-direction: column; flex: 1 1 0; min-height: 0; }
.pane > * { flex: 1 1 0; min-height: 0; }

/* before (inside @media (max-width: 850px), line 40) */
  .center > :first-child { flex: none; height: max(454px, 59dvh); }
/* after */
  .pane { flex: none; height: max(454px, 59dvh); }
  .pane[data-pane='script'] { height: auto; }
  .pane[data-pane='script'] > * { flex: none; }
```

- [ ] **Step 5: Design pass**

Invoke the `impeccable` skill in `polish` mode on `ScriptPane.tsx` + `ScriptPane.module.css` (app screen, not a marketing page). Never run `npx impeccable login` or `impeccable hooks on`. Constraints for the pass: keep every name listed under "Produces", keep the reading order (status, brief, directions, beats, approve), use the app's existing tokens and `ui/` components, no new dependencies. The beat text is what the owner reads and approves: it must be the most readable element at 390 px.

- [ ] **Step 6: Look at it at 390 px and 1280 px**

Run a second copy of the app on spare ports (the owner's app may be running on 5316/5317), with a scratch project that is deleted afterwards:

```bash
cd app && REEL_API_PORT=5346 REEL_UI_PORT=5347 NO_OPEN=1 npm start   # in the background; wait for http://127.0.0.1:5347/api/health
curl -s -X POST http://127.0.0.1:5346/api/projects -H 'content-type: application/json' -d '{"name":"zz-script-view-check"}'
```

Write `app/.scratch/script-view/shot.mjs` (`app/.scratch/` is git-ignored):

```js
import {chromium} from '@playwright/test';
const [url, out] = process.argv.slice(2);
const browser = await chromium.launch();
for (const [width, height] of [[390, 844], [1280, 800]]) {
  const page = await browser.newPage({viewport: {width, height}});
  await page.goto(url);
  await page.getByRole('region', {name: 'Kịch bản', exact: true}).waitFor();
  await page.screenshot({path: `${out}-${width}.png`, fullPage: true});
  await page.close();
}
await browser.close();
```

Write `projects/zz-script-view-check/script.json` in status `directions` (kind `intro`, form `long`, 3 directions), then run `node .scratch/script-view/shot.mjs http://127.0.0.1:5347/p/zz-script-view-check .scratch/script-view/directions`. Then bring it to status `review` with 8 or more beats in 3 sections, one beat with a 30-word sentence and one with a number that is not in `facts.md` (through `python3 tools/script.py reviewed` and `submit`; the number makes `submit` refuse for `intro`, so add it after `submit` to see the error state too), and run the script again with the output prefix `.scratch/script-view/review`. Stop the second app and `rm -rf projects/zz-script-view-check`.

Open the four PNG files and check: nothing overflows horizontally at 390 px; at 1280 px the script column is at least 600 px wide and the chat is still usable; the Duyệt bar stays reachable; errors and warnings are readable next to their beat; the switch works and the video pane looks as before. List the four paths in your report.

- [ ] **Step 7: Run the tests**

Run: `cd app && rtk npx tsc --noEmit && rtk npx vitest run src/screens/Editor`
Expected: no type errors, all Editor tests pass.

- [ ] **Step 8: Commit**

```bash
rtk git add app/src/screens/Editor/ScriptPane.tsx app/src/screens/Editor/ScriptPane.module.css app/src/screens/Editor/Editor.tsx app/src/screens/Editor/Editor.module.css
rtk git commit -m "Editor: script view with Chọn and Duyệt, switch between script and video" -- app/src/screens/Editor/ScriptPane.tsx app/src/screens/Editor/ScriptPane.module.css app/src/screens/Editor/Editor.tsx app/src/screens/Editor/Editor.module.css
```

---

### Task 8: Playbook docs and guidance (main session)

**Files:**
- Create: `docs/style/playbooks/ad.md`, `docs/style/playbooks/intro.md`, `docs/style/playbooks/knowledge.md`, `docs/style/script-review.md`
- Test: `tools/tests/test_playbook_docs.py`
- Modify: `.claude/skills/make-reel/SKILL.md` (everything above the heading "## Existing building blocks"), `CLAUDE.md`, `docs/style/knowledge-video.md` (section 2), `docs/style/scene-kit.md` (section 4)

**Interfaces:**
- Consumes (Task 1): framework ids and role patterns in `tools/reel/playbooks.py`. (Task 3): the command names of `tools/script.py`.
- Produces: the guidance the agent follows; a test that fails when a framework exists in code but not in its playbook doc, or the role pattern differs.

- [ ] **Step 1: Write the failing test**

Create `tools/tests/test_playbook_docs.py`:

```python
from pathlib import Path

from reel.playbooks import PLAYBOOKS

DOCS = Path(__file__).resolve().parents[2] / "docs" / "style" / "playbooks"


def test_every_framework_is_described_with_the_same_role_pattern():
    for (kind, _form), pb in PLAYBOOKS.items():
        text = (DOCS / f"{kind}.md").read_text(encoding="utf-8")
        for fid, fw in pb["frameworks"].items():
            assert f"| `{fid}` | {fw['title']} | `{fw['roles']}` |" in text, f"{kind}.md: row for {fid} is missing or differs from playbooks.py"
```

Run: `uv run --with pytest python -m pytest tools/tests/test_playbook_docs.py -q`
Expected: FAIL with `FileNotFoundError` for `docs/style/playbooks/ad.md`.

- [ ] **Step 2: Write `docs/style/playbooks/ad.md`**

```markdown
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
```

- [ ] **Step 3: Write `docs/style/playbooks/intro.md`**

```markdown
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
```

- [ ] **Step 4: Write `docs/style/playbooks/knowledge.md`**

```markdown
# Playbook: knowledge sharing (`kind: "knowledge"`)

Tips, experience sharing, how-to guides and explanations. The viewer should leave with one thing they can repeat or do.
Sources come first: write `projects/<slug>/research.md` as `docs/style/knowledge-video.md` requires before the script.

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
- Knowledge: one main idea. Every factual sentence maps to a claim in `research.md`; advice is marked as advice.

## Long form
- Give every beat a `section` (the chapter title). Each chapter ends on a one-line `takeaway`.
- Re-hook at each chapter start: say what this part answers.

## Closing
- `recap` restates the main idea in one sentence the viewer could repeat.
- `cta` is optional and soft (follow, or the centre's related course with confirmed facts only).

## Learned rules
Append a dated line when the owner's feedback applies to every knowledge video.
```

- [ ] **Step 5: Write `docs/style/script-review.md`**

```markdown
# Script review (before the owner sees a script)

A fresh reviewer (`worker-sonnet`; in Codex sessions Codex reviews directly) reads `projects/<slug>/script.json`, the
playbook for its kind (`docs/style/playbooks/<kind>.md`), `brands/<brand>/taste.md` and the output of
`python3 tools/script.py check projects/<slug>`. The tool already measures structure, lengths and facts. Judge what it cannot:

1. **Continuity.** Does each sentence continue or answer the one before it? Quote every pair that jumps.
2. **Voice.** Everyday spoken Vietnamese for the audience in the brief. Flag written-style or slogan sentences.
3. **Hook.** Does it name a concrete situation this audience has lived? Flag generic openings.
4. **One idea.** State the video's main idea in one sentence. If you cannot, say so.
5. **By kind.**
   - ad: one promise; no guarantee wording; the closing action is a single step.
   - intro: answers for whom, what, how the class runs, what you can do afterwards, practical details.
   - knowledge: advice is marked as advice; every factual sentence has a claim in `research.md`; the recap restates the idea.
6. **Picture.** Do `throughline` and the per-beat `visual` ideas form one continuous picture, or unrelated cuts?
7. **Warnings.** For each warning of the check, say whether bending the rule is justified here.
8. **Owner's taste.** Does anything repeat a pattern the owner rejected in `taste.md` or the playbook's "Learned rules"?

Report: one line per finding with severity (nghiêm trọng / quan trọng / nhỏ), the beat id, and a rewritten sentence in
Vietnamese. End with `VERDICT: OK` or `VERDICT: NEEDS_FIXES`.

After applying the findings the author runs `python3 tools/script.py reviewed projects/<slug> --by <reviewer> --fixed <n>`
and then `submit`. `submit` refuses when no review is recorded for the current content.
```

- [ ] **Step 6: Run the doc test**

Run: `uv run --with pytest python -m pytest tools/tests/test_playbook_docs.py -q`
Expected: `1 passed`.

- [ ] **Step 7: Rewrite the steps of `.claude/skills/make-reel/SKILL.md`**

Replace everything from the top of the file down to (not including) the heading "## Existing building blocks" with the text below. The "Existing building blocks" section stays as it is.

```markdown
---
name: make-reel
description: Make or revise a course ad, a course-introduction video or a knowledge-sharing video (brief -> directions -> approved script -> style -> bespoke Remotion scenes -> audit -> voice -> render): vertical `free` videos by default, or vertical/landscape `explainer`. Use when the user asks for a reel, ad video, course introduction, knowledge, tips or how-to video, or a revision.
---

# Make a video

Follow CLAUDE.md rules. Steps:

0. **Read first:** `brands/<brand>/facts.md` (confirmed facts only), `taste.md`, `pronounce.md`, `wishlist.md`,
   `docs/style/concepts.md`, `docs/style/scene-kit.md`, `docs/style/expert-review.md`, `studio/src/kit/CATALOG.md`.
   - Recognise the video from the request: `kind` = `ad` (course ad), `intro` (course introduction) or `knowledge`
     (tips, sharing, how-to, explanation); `form` = `short` or `long`. Unsure -> ask once. Read
     `docs/style/playbooks/<kind>.md`.
   - For a **knowledge video**, also read `docs/style/knowledge-video.md` and write `projects/<slug>/research.md` first (primary sources, original-language quotes, access dates, verbatim vs summarising-tool flag).
   - For `explainer`, also read `docs/style/paper.md` (default look; `docs/style/explainer.md` for `clean`).
1. **Media:** if `inbox/` has files (including web media with `<file>.license.json` sidecars), run `python3 tools/ingest.py`
   and describe the new entries in `library/media-index.json` (`description`, `tags`, `goodRanges`, `visibleText`).
   Run `python3 tools/usage.py` before picking footage: fit beats freshness; among equal fits pick least-used.
   For closing scenes or ad proof, check `visibleText` so no unconfirmed hotline/URL sits on a wall banner.
2. **Brief** (in `projects/<YYYY-MM-DD>-<slug>/script.json`; the app creates the file with a new project, otherwise create
   it as `{"version": 1, "status": "brief"}`): `kind`, `form`, and `brief` = `audience`, `need` (their pain or
   question), `promise`, `proof` (confirmed facts or `research.md` claims), one closing `action`, `targetSeconds`
   (playbook default unless the user gave a length), `format` (`1080x1920` or `1920x1080`). Ask once for any missing
   ad fact; never invent. Template (default `free`), voice, brand and music stay in `storyboard.json`.
   **Music:** always set storyboard `music: {"file": ...}` yourself (user's call 2026-11-21); pick a track that fits the mood
   (least used among equal fits):
   `python3 -c "import json,glob,collections as c;print(c.Counter((json.load(open(f)).get('music') or {}).get('file') for f in glob.glob('projects/*/storyboard.json')))"`.
   No music only when the user asks for it.
3. **Directions (first stop):** write 2-3 `directions`, each on a different framework of the playbook (`id`, `framework`,
   `hook`, `premise`, `why`), set `status: "directions"`, run `python3 tools/script.py check projects/<slug>`, show the
   directions to the user in Vietnamese and stop.
   - The user picks in chat ("chọn d2") -> `python3 tools/script.py choose projects/<slug> d2`.
   - The message "Tôi chọn hướng ..." comes from the app's button: the choice is already saved, do not run `choose`.
   - Skip this stop only when the user dictated the script or named the direction: set `framework` (`free` for a
     dictated script, transcribed faithfully) and `status: "writing"` yourself, with `directions: []`.
4. **Script (second stop):** write `throughline` (one visual object or idea through the whole video) and `beats`
   (`id`, `role`, `text` in normal spelling, `onScreen`, `visual`; `section` for long forms). One idea per beat.
   - `python3 tools/script.py check projects/<slug>`: fix every error; fix or answer every warning.
   - Get a fresh `worker-sonnet` reviewer to judge the script against `docs/style/script-review.md` (Codex: review it
     yourself); apply the findings; then `python3 tools/script.py reviewed projects/<slug> --by <reviewer> --fixed <n>`
     and `python3 tools/script.py submit projects/<slug>`.
   - Show the script to the user (table: câu | vai trò | lời | chữ trên màn hình | hình | giây, plus the warnings you kept
     and why) and stop. In the app they read it in the "Kịch bản" view.
   - Approval in chat ("duyệt") -> `python3 tools/script.py approve projects/<slug>`. The message "Tôi duyệt kịch bản."
     comes from the app's button: already saved, do not run `approve`.
   - Feedback -> `python3 tools/script.py revise projects/<slug>`, edit, then check, review, `reviewed`, `submit` again.
   - Never write `"review"`, `"approved"` or the `approved` block by hand, and never run `choose` / `approve`
     without the user's word. No style, scene or voice work before the script is approved.
5. **Style first:** write `studio/src/videos/<slug>/STYLE.md` (type, palette,
   shape language, one texture, motion tokens, caption style, sound plan, one fresh signature idea not reused from
   `docs/style/concepts.md`, consistent with the script's `throughline`) and `studio/src/videos/<slug>/style.ts`
   (`export const K = makeTokens({...})`).
   Render one style frame, inspect it, and revise before building the rest of the scenes.
6. **Storyboard & bespoke scene components:** write `projects/<slug>/storyboard.json` (template `free` by default; no
   top-level `cta`, design the CTA as the final scene). One scene per beat with the same `id`; `say` is the beat's
   `text` spelled the way it is read (rule 4), `caption` the normal spelling; copy each beat's `visual` into the scene notes.
   Build components under `studio/src/videos/<slug>/` on `studio/src/kit` (`useKit`, `FitText`, `Footage`, `itemsAtShape`,
   `K` from `./style`). Several components -> dispatch parallel workers, one component each.
   Web-sourced images always render via `<Footage src={...} />` (automatic `<Credit>`). Log missing classroom shots in `wishlist.md`.
7. **Prepare:** `VieNeu-TTS/.venv/bin/python tools/prepare.py projects/<slug>` (it refuses with "Script not approved"
   until step 4 is done). Fix any validation or anchor errors.
   Over `targetSeconds` -> shorten `say` and rerun (only changed scenes re-synthesize).
8. **Audit & self-check:**
   - Run `python3 tools/audit.py projects/<slug>`. Fix every error (`0 lỗi`), answer every warning, and document any waiver
     (`audit.allow` with `reason`) to report to the user.
   - Render one still at the middle frame of each scene (2–3 for heavy-motion scenes, plus every `fit: "cover"` shot) and
     inspect every still.
   - Get a fresh `worker-sonnet` reviewer to check storyboard + still sheet + `audit.json` against `docs/style/expert-review.md`;
     fix findings before rendering.
9. **Render:** render `reel-v<N>.mp4` at full quality (no `--scale`). Run post-render checks (CLAUDE.md rule 7:
   `check.py` + `look.py`, `--platform/--safe tiktok` for vertical, `youtube` for landscape) and fix or report flags.
   Reply in Vietnamese with:
   - the absolute path (and tell the user to check in the app if running);
   - the `audit` line (`audit: <e> lỗi, <w> cảnh báo, <v> miễn`), answers to every warning, and every waiver with its reason;
   - a table (cảnh | lời đọc | hình | motion | giây) and total length;
   - for knowledge videos: claims with links, quotes still needing a human check, and credits (`CREDITS.md`).
10. **Iterate:** apply feedback per CLAUDE.md rule 2; log praise/rejections in `taste.md` (and banned defaults in
    `docs/style/scene-kit.md`, type-wide script lessons in the playbook's "Learned rules") and TTS fixes in `pronounce.md`.
    Small wording changes go straight into `storyboard.json`. A script rewrite goes back to step 4 (`revise`).
    Re-run prepare -> audit -> stills -> next `reel-v<N>`.
11. **Approve:** on approval, commit `storyboard.json` and `script.json` (no sync push of the mp4), then update
    `docs/style/concepts.md` (signature/concepts + verdict) and `wishlist.md`. A per-video primitive used well twice ->
    propose promoting it into `studio/src/kit/` (user decides).
```

- [ ] **Step 8: Update `CLAUDE.md`**

Line 3, first sentence:

```markdown
before: Course-promo ads and knowledge videos: real footage + web media + VieNeu-TTS voice + Remotion scene components.
after:  Course ads, course introductions and knowledge videos: real footage + web media + VieNeu-TTS voice + Remotion scene components.
```

Under "## Commands", insert this line directly above the `- Prepare:` line:

```markdown
- Script: `python3 tools/script.py check|choose|reviewed|submit|approve|revise projects/<slug>` (brief, directions and beats live in `projects/<slug>/script.json`; playbooks in `docs/style/playbooks/`; Prepare refuses voice until the script is approved).
```

Under "## Rules", in rule 11 add the playbooks to the list of learning files:

```markdown
before: `docs/style/scene-kit.md` (banned defaults).
after:  `docs/style/scene-kit.md` (banned defaults), `docs/style/playbooks/<kind>.md` "Learned rules" (script lessons that apply to a whole video type).
```

and append rule 12 after rule 11:

```markdown
12. Script first: no style, scene or voice work before `projects/<slug>/script.json` is approved. The user picks a direction and
   approves the script (app "Kịch bản" view, or "chọn <id>" / "duyệt" in chat); run `tools/script.py choose` / `approve` only on
   their word, never write `review` / `approved` by hand, and have the script reviewed (`docs/style/script-review.md`) before `submit`.
```

- [ ] **Step 9: Point the two older docs at the playbooks**

`docs/style/knowledge-video.md`, replace the body of "## 2. Script Rules" (the four bullets) with:

```markdown
Structure, hook and length rules are in `docs/style/playbooks/knowledge.md` and are checked by
`python3 tools/script.py check projects/<slug>`. Two rules stay here because they concern sources:
- The recap and every factual line use only claims from `research.md`.
- The closing action uses only confirmed facts from `brands/<brand>/facts.md`.
```

`docs/style/scene-kit.md`, replace the body of "## 4. Script Guardrails" (the two bullets) with:

```markdown
The script is written and approved before any scene exists: see `docs/style/playbooks/<kind>.md` and
`.claude/skills/make-reel/SKILL.md` steps 2-4. One scene per approved beat, same `id`.
```

- [ ] **Step 10: Check and commit**

Run: `uv run --with pytest python -m pytest tools/tests/test_playbook_docs.py tools/tests/test_playbooks.py -q` (expected: `5 passed`) and `rtk grep -rn "hook <= 8\|Hook <= 8" docs .claude/skills/make-reel CLAUDE.md` (expected: no match left outside `docs/superpowers/`).

```bash
rtk git add docs/style/playbooks/ad.md docs/style/playbooks/intro.md docs/style/playbooks/knowledge.md docs/style/script-review.md tools/tests/test_playbook_docs.py .claude/skills/make-reel/SKILL.md CLAUDE.md docs/style/knowledge-video.md docs/style/scene-kit.md
rtk git commit -m "Guidance: per-type script playbooks, script review rubric, script-first steps in make-reel and CLAUDE.md" -- docs/style/playbooks/ad.md docs/style/playbooks/intro.md docs/style/playbooks/knowledge.md docs/style/script-review.md tools/tests/test_playbook_docs.py .claude/skills/make-reel/SKILL.md CLAUDE.md docs/style/knowledge-video.md docs/style/scene-kit.md
```

---

### Task 9: End-to-end tests

**Files:**
- Create: `app/e2e/scriptFixture.ts`, `app/e2e-chat/script.spec.ts`
- Modify: `app/e2e/app.spec.ts` (`beforeAll`, lines 29-36)

**Interfaces:**
- Consumes (Task 3): the CLI. (Task 5): `POST /api/projects` writes `script.json`. (Task 7): the element names listed under Task 7 "Produces". Existing: `app/playwright.chat.config.ts` (baseURL `http://127.0.0.1:5337`); `app/e2e-chat/serve.mjs` starts the app on ports 5336 (API) / 5337 (UI) with the fake Claude CLI, whose reply contains `prompt=<the message>`; it serves the real repo root, so the test project is created under `projects/` and removed afterwards.
- Produces: `writeScript(root, slug, script)`, `submitScript(root, slug)`, `approveScript(root, slug)`, `DIRECTIONS_STAGE`, `WRITING_STAGE`.

- [ ] **Step 1: The fixture helper `app/e2e/scriptFixture.ts`**

```ts
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import path from 'node:path';

const TOOL = path.resolve(import.meta.dirname, '../../tools/script.py');
const BRIEF = {audience: 'người bán hàng mới', need: 'đăng bài mà vắng khách', promise: 'biết chạy quảng cáo', proof: [], action: 'nhắn tin cho trung tâm', targetSeconds: 25, format: '1080x1920'};
const DIRECTIONS = [
  {id: 'd1', framework: 'pain-solution', hook: 'Đăng bài mà vắng khách?', premise: 'Vì sao bài không tới người mua và cách sửa', why: 'nỗi đau rõ'},
  {id: 'd2', framework: 'announce', hook: 'Khai giảng lớp quảng cáo', premise: 'Tin lớp mới', why: 'ngắn gọn'},
];
const BEATS = ([
  ['hook', 'Đăng bài mỗi ngày mà vắng khách?'],
  ['pain', 'Bạn chăm đăng bài bán hàng nhưng chẳng thấy ai nhắn tin hỏi.'],
  ['reason', 'Vì bài viết chỉ tới bạn bè quen, người cần mua không thấy.'],
  ['solution', 'Muốn bài tới đúng người cần mua, bạn cần biết chạy quảng cáo.'],
  ['proof', 'Ở lớp, bạn thực hành ngay trên sản phẩm của chính mình.'],
  ['cta', 'Nhắn tin cho trung tâm ngay hôm nay để biết lịch khai giảng.'],
] as const).map(([role, text]) => ({id: role, role, text}));

/** What the agent writes at the first stop. */
export const DIRECTIONS_STAGE = {version: 1, kind: 'ad', form: 'short', status: 'directions', brief: BRIEF, directions: DIRECTIONS};
/** What the agent writes before submitting (no numbers: nothing depends on facts.md). */
export const WRITING_STAGE = {
  version: 1, kind: 'ad', form: 'short', status: 'writing', brief: BRIEF, directions: DIRECTIONS, chosen: 'd1', framework: 'pain-solution',
  throughline: 'Một bài đăng đi xuyên suốt video', beats: BEATS,
};

const dir = (root: string, slug: string) => path.join(root, 'projects', slug);
const run = (root: string, slug: string, cmd: string, ...args: string[]) => execFileSync('python3', [TOOL, cmd, dir(root, slug), ...args], {stdio: 'pipe'});

export function writeScript(root: string, slug: string, script: unknown): void {
  writeFileSync(path.join(dir(root, slug), 'script.json'), JSON.stringify(script, null, 2) + '\n');
}
/** The agent's part after writing: record the review, hand the script to the owner (status review). */
export function submitScript(root: string, slug: string): void {
  run(root, slug, 'reviewed', '--by', 'e2e', '--fixed', '0');
  run(root, slug, 'submit');
}
/** A project whose script went through the real commands up to approved, so voice jobs pass the gate. */
export function approveScript(root: string, slug: string): void {
  writeScript(root, slug, WRITING_STAGE);
  submitScript(root, slug);
  run(root, slug, 'approve');
}
```

- [ ] **Step 2: Let the existing voice test pass the gate**

`app/e2e/app.spec.ts`: import the helper and approve the scratch project's script at the end of `beforeAll`.

```ts
import {approveScript} from './scriptFixture.ts';
// ...
test.beforeAll(async () => {
  // ... existing body unchanged ...
  expect(put.ok).toBe(true);
  approveScript(ROOT, slug); // POST /projects created a brief-stage script.json; the "voice job then render" test needs it approved
});
```

- [ ] **Step 3: Write the flow test `app/e2e-chat/script.spec.ts`**

```ts
import {readFileSync, rmSync} from 'node:fs';
import path from 'node:path';
import {expect, test} from '@playwright/test';
import {DIRECTIONS_STAGE, WRITING_STAGE, submitScript, writeScript} from '../e2e/scriptFixture.ts';

const ROOT = path.resolve(import.meta.dirname, '../..');
const API = 'http://127.0.0.1:5336/api';
const slug = `e2e-script-${Date.now()}`;
const read = () => JSON.parse(readFileSync(path.join(ROOT, 'projects', slug, 'script.json'), 'utf8'));

test.afterAll(() => rmSync(path.join(ROOT, 'projects', slug), {recursive: true, force: true}));

test('script view: pick a direction, then approve the script', async ({page}) => {
  const r = await fetch(`${API}/projects`, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({name: slug})});
  expect(r.status).toBe(201);
  expect(read()).toEqual({version: 1, status: 'brief'});

  await page.goto(`/p/${slug}`);
  const view = page.getByRole('region', {name: 'Kịch bản', exact: true});
  await expect(view.getByText('Claude đang viết brief')).toBeVisible();
  const chat = page.locator('#editor-chat'); // the chat docked in the Editor

  writeScript(ROOT, slug, DIRECTIONS_STAGE); // the agent's first stop; the file watcher refreshes the view
  await expect(view.getByText('Chờ bạn chọn hướng')).toBeVisible();
  await expect(view.getByRole('button', {name: 'Duyệt kịch bản'})).toHaveCount(0);
  await expect(chat.getByRole('combobox', {name: 'Tài khoản Claude'})).not.toHaveText(''); // an account is selected; without one the message would stay a draft
  await view.getByRole('button', {name: 'Chọn hướng d1'}).click();
  await expect.poll(() => read().status).toBe('writing');
  expect(read().framework).toBe('pain-solution');
  await expect(chat.getByText(/prompt=Tôi chọn hướng d1: Đăng bài mà vắng khách\?/)).toBeVisible();

  writeScript(ROOT, slug, WRITING_STAGE); // the agent's second stop
  submitScript(ROOT, slug);
  await expect(view.getByText('Chờ bạn duyệt')).toBeVisible();
  await expect(view.getByText('Đăng bài mỗi ngày mà vắng khách?')).toBeVisible();
  await expect(page.getByLabel('Tin nhắn cho Claude')).toBeEnabled(); // the first turn has finished
  await view.getByRole('button', {name: 'Góp ý câu này'}).first().click();
  await expect(page.getByLabel('Tin nhắn cho Claude')).toHaveValue('[kịch bản · câu hook] ');
  await page.getByLabel('Tin nhắn cho Claude').fill('');
  await view.getByRole('button', {name: 'Duyệt kịch bản'}).click();
  await expect.poll(() => read().status).toBe('approved');
  expect(read().approved.by).toBe('app');
  await expect(chat.getByText(/prompt=Tôi duyệt kịch bản\./)).toBeVisible();
  await expect(view.getByText('Đã duyệt')).toBeVisible();
});
```

- [ ] **Step 4: Run both suites**

Run: `cd app && rtk npm run e2e:chat` (expected: 3 passed, the two existing chat tests and the new one) and `cd app && rtk npm run e2e` (expected: all pass; this one synthesizes real voice and renders, so it takes several minutes and needs the GPU free). If port 5316/5317 is busy, stop the running app first (`make stop`).

- [ ] **Step 5: Commit**

```bash
rtk git add app/e2e/scriptFixture.ts app/e2e/app.spec.ts app/e2e-chat/script.spec.ts
rtk git commit -m "E2E: script view flow with the fake Claude; voice test approves its script through the CLI" -- app/e2e/scriptFixture.ts app/e2e/app.spec.ts app/e2e-chat/script.spec.ts
```

---

### Task 10: Final review and acceptance (main session)

**Files:** none new. Reads the whole branch diff.

- [ ] **Step 1: Full suites**

```bash
uv run --with pytest python -m pytest tools/tests -q
cd studio && rtk npx tsc --noEmit && cd ..
cd app && rtk npm test && rtk npx tsc --noEmit && cd ..
```

Expected: everything passes. `npm run e2e` and `npm run e2e:chat` were run in Task 9; rerun `e2e:chat` only if Tasks 5-7 changed after it.

- [ ] **Step 2: Read the branch diff against the spec**

Run `rtk git diff main...script-gate --stat` then read the full diff. Check each item of "Review Focus" at the top of this plan, the spec's "Error handling" table row by row, and that no file of an existing `projects/*` directory or the owner's uncommitted files appears in the diff. Look at the four screenshots from Task 7. Fix small issues directly; send bigger ones back to a worker.

- [ ] **Step 3: Acceptance with the owner (needs the owner)**

In the running app (`make restart`), the owner creates a new project and asks in chat for a long course-introduction video of a course they choose. Walk the flow: brief (the agent asks only for missing facts), 2-3 directions on different frameworks, Chọn, script in the "Kịch bản" view with the check's findings, Duyệt, and "Tạo giọng" works. Before Duyệt, the "Tạo giọng" job must fail with the gate's reason ("Kịch bản chưa được duyệt…"); check that once. Record in the roadmap file whether each stop worked, and the owner's remarks on the script itself (those go to the playbook's "Learned rules" or `taste.md`). How good the built video looks is judged in sub-project 3, not here.

- [ ] **Step 4: Update the roadmap and hand over**

In `docs/superpowers/specs/2026-12-11-video-quality-roadmap.md` set sub-project 1's status to implemented (with the date), commit it, and ask the owner whether to merge `script-gate` into `main` (use superpowers:finishing-a-development-branch).

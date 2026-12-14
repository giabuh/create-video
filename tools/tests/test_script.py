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
IDEAS = {"hook": "opening", "pain": "statement", "reason": "statement", "solution": "concept", "proof": "proof", "offer": "offer", "cta": "cta"}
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
        "beats": [{"id": role, "role": role, "text": text, "idea": IDEAS[role]} for role, text in BEATS],
    }


def test_idea_type_is_validated_per_beat():
    s = base()
    for b in s["beats"]:
        b["idea"] = "steps"
    res = run(s)
    assert "bad_idea" not in rules(res["errors"]) and "missing_idea" not in rules(res["warnings"])
    s["beats"][2]["idea"] = "foo"
    bad = [f for f in run(s)["errors"] if f["rule"] == "bad_idea"]
    assert [f["beat"] for f in bad] == [s["beats"][2]["id"]]
    s["beats"][2]["idea"] = ""
    del s["beats"][3]["idea"]
    res = run(s)
    assert "bad_idea" not in rules(res["errors"])
    assert sorted(f["beat"] for f in res["warnings"] if f["rule"] == "missing_idea") == sorted([s["beats"][2]["id"], s["beats"][3]["id"]])


def test_unreadable_idea_types_add_one_warning(monkeypatch):
    monkeypatch.setattr(S, "IDEA_TYPES_FILE", S.IDEA_TYPES_FILE.with_name("missing-idea-types.json"))
    s = base()
    s["beats"][2]["idea"] = "foo"
    res = run(s)
    assert rules(res["warnings"]).count("idea_types_missing") == 1
    assert "bad_idea" not in rules(res["errors"])
    monkeypatch.undo()
    assert "idea_types_missing" not in rules(run(base())["warnings"])


def test_hash_changes_when_idea_changes():
    a, b = base(), base()
    a["beats"][1]["idea"] = "number"
    b["beats"][1]["idea"] = "compare"
    assert S.content_hash(a) != S.content_hash(b)


def test_idea_types_reads_the_shared_list():
    ids = [t["id"] for t in S.idea_types()]
    assert "steps" in ids and "cta" in ids and all(t["title"] for t in S.idea_types())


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
    s["beats"] = [{"id": "a", "role": "hook", "text": "Bạn đăng bài mỗi ngày mà vẫn vắng khách hỏi mua?", "idea": "opening"},
                  {"id": "b", "role": "pain", "text": "Chuyện này rất nhiều người bán hàng gặp.", "idea": "statement"}]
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


def test_malformed_hand_edits_are_findings_not_crashes():
    s = base()
    s["beats"][0]["text"] = 5
    assert rules(run(s)["errors"]) == ["beats"]
    s = base("review")
    s["review"] = "ok"
    assert "review_stale" in rules(run(s)["errors"])
    s = base("approved")
    s["approved"] = "yes"
    assert S.is_approved(s) is False and run(s)["approved"] is False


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
    ctx = S.load_context(proj)
    assert {k: ctx[k] for k in ("confirmed", "research", "pause")} == {"confirmed": CONFIRMED, "research": "13 cơ sở", "pause": 0.5}
    assert ctx["index"] == {} and ctx["text_of"]("any-12345678") is None  # no source store here
    (proj / "storyboard.json").unlink()
    (proj / "research.md").unlink()
    ctx = S.load_context(proj)
    assert {k: ctx[k] for k in ("confirmed", "research", "pause")} == {"confirmed": [], "research": "", "pause": 0.5}  # default brand "demo" has no facts.md here
    (tmp_path / "library").mkdir()
    (tmp_path / "library" / "sources-index.json").write_text("{bad", encoding="utf-8")
    ctx = S.load_context(proj)
    assert ctx["index"] is None and ctx["text_of"]("any-12345678") is None  # unreadable index: claims show as unchecked

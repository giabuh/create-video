import importlib.util
import json
from pathlib import Path

import pytest

import script as script_cli  # tools/script.py
from reel import script as S
from reel import sourcing as SG
from reel.config import write_json
from reel.sources import INDEX, STORE, SourceError
from test_audit_cli import _base_props, _run, _setup_project
from test_script import base, rules

SRC = "bao-cao-abcdef12"
QUOTE = "68% of buyers watch a product video before they buy"
TEXT = "Theo báo cáo, 68% người mua xem video sản phẩm trước khi mua."
SOURCE_TEXT = "Survey 2024.\nAbout 68% of buyers watch a product\nvideo before they buy anything online."


def knowledge(status="writing"):
    s = base(status)
    s.update(kind="knowledge", framework="free", directions=[], chosen=None)
    return s


def entry(sid=SRC, text_layer=True):
    return {"id": sid, "kind": "web", "title": "Báo cáo video", "url": "https://example.org/r", "publisher": "Example",
            "retrieved": "2026-12-14", "addedBy": "assistant", "sha256": "0" * 64, "pages": None, "chars": 10, "textLayer": text_layer}


def claim(cid="c1", source=SRC, quote=QUOTE, text=TEXT, beats=("reason",)):
    return {"id": cid, "source": source, "quote": quote, "text": text, "beats": list(beats)}


def run(s, index=None, texts=None, research=""):
    texts = {SRC: SOURCE_TEXT} if texts is None else texts
    index = {SRC: entry()} if index is None else index
    return drop_length(S.check(s, [], research, index=index, text_of=texts.get))


def drop_length(res):
    """The ad fixture is 25 s, outside the knowledge range: length warnings are not what these tests are about."""
    res["warnings"] = [w for w in res["warnings"] if w["rule"] not in ("length_range", "length")]
    return res


def labelled_all(s, except_=()):
    """Labels every beat except cta and the given ids, so only the rule under test speaks."""
    return {b["id"]: "advice" for b in s["beats"] if b["role"] != "cta" and b["id"] not in except_}


# --- rules -------------------------------------------------------------------------------------------------------

def test_knowledge_without_sourcing_warns_no_source_on_every_beat_but_cta():
    res = run(knowledge())
    assert res["errors"] == []
    flagged = [f["beat"] for f in res["warnings"] if f["rule"] == "no_source"]
    assert flagged == ["hook", "pain", "reason", "solution", "proof", "offer"]


def test_ad_without_sourcing_gets_no_new_finding():
    res = run(base())
    assert res["errors"] == [] and res["warnings"] == []


def test_claims_and_labels_cover_beats():
    s = knowledge()
    s["sourcing"] = {"sources": [SRC], "claims": [claim()], "labels": labelled_all(s, except_=("reason",))}
    res = run(s)
    assert res["errors"] == [] and res["warnings"] == []
    s["sourcing"]["labels"]["reason"] = "bridge"
    s["sourcing"]["claims"] = []
    assert run(s)["warnings"] == []


@pytest.mark.parametrize("sourcing,needle", [
    ("oops", "phải là một object"),
    ({"sources": "x"}, "danh sách mã nguồn"),
    ({"sources": ["khong-co-00000000"]}, "Không có nguồn mã khong-co-00000000"),
    ({"claims": {"c1": {}}}, "danh sách nhận định"),
    ({"claims": ["c1"]}, "không phải object"),
    ({"claims": [claim(), claim()]}, "c1 bị trùng"),
    ({"claims": [claim(source="khong-co-00000000")]}, "không có nguồn mã khong-co-00000000"),
    ({"claims": [claim(beats=("b9",))]}, "câu b9 không có"),
    ({"claims": [{**claim(), "beats": [["x"], {}]}]}, "danh sách mã câu"),
    ({"claims": [{**claim(), "beats": "reason"}]}, "danh sách mã câu"),
    ({"claims": [{**claim(), "id": ""}]}, "thiếu mã"),
    ({"claims": [claim(quote="quá ngắn")]}, "20 đến 300"),
    ({"claims": [claim(quote="x" * 301)]}, "20 đến 300"),
    ({"claims": [claim(text=" ")]}, "1 đến 300"),
    ({"claims": [{**claim(), "where": 5}]}, "where"),
    ({"labels": ["hook"]}, "sourcing.labels"),
    ({"labels": {"b9": "advice"}}, "câu b9 không có"),
    ({"labels": {"hook": "tip"}}, '"advice" hoặc "bridge"'),
])
def test_sourcing_shape_errors_are_findings_not_crashes(sourcing, needle):
    for s in (knowledge(), base()):  # any kind
        s["sourcing"] = sourcing
        res = run(s)
        errs = [e for e in res["errors"] if e["rule"] == "sourcing"]
        assert errs and any(needle in e["message"] for e in errs), res["errors"]


def test_quote_not_found_is_an_error_for_any_kind_and_blocks_submit_and_approve():
    for s in (knowledge(), base()):
        s["sourcing"] = {"claims": [claim(quote="72% of buyers watch a product video first")]}
        res = run(s)
        assert rules(res["errors"]) == ["quote_not_found"] and res["errors"][0]["beat"] == "reason"
        S.reviewed(s, "worker-opus", 0)
        with pytest.raises(S.ScriptError, match="còn lỗi"):
            S.submit(s, run(s))
    s = base()
    S.reviewed(s, "worker-opus", 0)
    S.submit(s, run(s))
    s["sourcing"] = {"claims": [claim(quote="72% of buyers watch a product video first")]}  # added after submit
    with pytest.raises(S.ScriptError, match="còn lỗi"):
        S.approve(s, run(s), "cli")


def test_quote_matching_is_normalised():
    s = knowledge()
    s["sourcing"] = {"claims": [claim(quote="68%  OF BUYERS watch a\nproduct video before they buy")],
                     "labels": labelled_all(s, except_=("reason",))}
    assert run(s)["errors"] == []


def test_quote_unchecked_when_no_text_layer_or_files_missing_or_index_unreadable():
    s = knowledge()
    s["sourcing"] = {"claims": [claim()], "labels": labelled_all(s, except_=("reason",))}
    cases = [run(s, index={SRC: entry(text_layer=False)}, texts={SRC: ""}),  # image or scanned PDF
             run(s, texts={}),  # files not on this machine
             drop_length(S.check(s, [], "", index=None, text_of=None))]  # index unreadable / old caller
    for res in cases:
        assert res["errors"] == [] and rules(res["warnings"]) == ["quote_unchecked"] and res["warnings"][0]["beat"] == "reason"
    s = base()
    s["sourcing"] = {"claims": [claim()]}
    assert run(s, texts={})["warnings"] == []  # quote_unchecked is for knowledge videos only


def test_warnings_do_not_block_submit_or_approve():
    s = knowledge()
    S.reviewed(s, "worker-opus", 0)
    res = run(s)
    assert res["errors"] == [] and "no_source" in rules(res["warnings"])
    S.submit(s, res)
    S.approve(s, run(s), "cli")
    assert S.is_approved(s)


def test_unsourced_number_is_silent_when_the_number_is_in_a_claim():
    s = knowledge()
    s["beats"][2]["text"] = "Theo khảo sát, 68% người mua xem video trước khi quyết định."
    s["sourcing"] = {"labels": labelled_all(s)}
    assert "unsourced_number" in rules(run(s)["warnings"])
    s["sourcing"]["claims"] = [claim(beats=())]
    assert run(s)["warnings"] == []  # number from the quote
    s["sourcing"]["claims"] = [claim(beats=(), quote="Most buyers watch a product video before they buy", text="68% người mua xem video.")]
    s["sourcing"]["claims"][0]["quote"] = "buyers watch a product\nvideo before they buy"
    assert run(s)["warnings"] == []  # number from the claim text


def test_claim_text_never_confirms_an_ad_fact():
    s = base()
    s["beats"][5]["text"] = "Đăng ký trong tháng này để được giảm 35% học phí."
    s["sourcing"] = {"claims": [claim(beats=(), quote="Giảm 35% học phí khi đăng ký trong tháng", text="Giảm 35% học phí.")]}
    res = run(s, texts={SRC: "Giảm 35% học phí khi đăng ký trong tháng này."})
    assert "unconfirmed_fact" in rules(res["errors"])


def test_sourcing_is_not_hashed():
    s = in_approved()
    s["sourcing"] = {"claims": [claim()], "labels": {"hook": "bridge"}}
    assert S.is_approved(s)


def in_approved():
    s = base()
    S.reviewed(s, "worker-opus", 0)
    S.submit(s, run(s))
    return S.approve(s, run(s), "cli")


# --- pure helpers ------------------------------------------------------------------------------------------------

def test_research_text_and_cited():
    s = {"sourcing": {"sources": ["a-1", SRC], "claims": [claim(), {"id": "c2", "source": "a-1", "quote": "q\n  q", "text": 5}, "junk"]}}
    assert SG.research_text(s) == f"{QUOTE}\n{TEXT}\nq q"
    assert SG.cited(s) == ["a-1", SRC]
    for junk in ({}, {"sourcing": "x"}, {"sourcing": {"claims": "x", "sources": 3}}):
        assert SG.research_text(junk) == "" and SG.cited(junk) == []


def test_add_claim_link_and_label():
    s = knowledge()
    assert SG.add_claim(s, source=SRC, quote=QUOTE, text=TEXT, beats=["reason"], where="tr. 3") == "c1"
    assert s["sourcing"]["claims"][0] == {"id": "c1", "source": SRC, "quote": QUOTE, "text": TEXT, "where": "tr. 3", "beats": ["reason"]}
    s["sourcing"]["claims"].append({"id": "c7", "source": SRC, "quote": QUOTE, "text": TEXT, "beats": []})
    assert SG.add_claim(s, source=SRC, quote=QUOTE, text=TEXT, beats=[]) == "c8"
    SG.link(s, "c8", ["pain", "pain", "proof"])
    assert s["sourcing"]["claims"][-1]["beats"] == ["pain", "proof"]
    SG.label(s, "hook", "bridge")
    SG.label(s, "offer", "advice")
    SG.label(s, "offer", "none")
    assert s["sourcing"]["labels"] == {"hook": "bridge"}
    for call, needle in ((lambda: SG.add_claim(s, source=SRC, quote="ngắn", text=TEXT, beats=[]), "20 đến 300"),
                         (lambda: SG.add_claim(s, source=SRC, quote=QUOTE, text="", beats=[]), "1 đến 300"),
                         (lambda: SG.add_claim(s, source=SRC, quote=QUOTE, text=TEXT, beats=["b9"]), "b9"),
                         (lambda: SG.link(s, "c99", ["hook"]), "c99"),
                         (lambda: SG.link(s, "c1", ["b9"]), "b9"),
                         (lambda: SG.label(s, "b9", "advice"), "b9"),
                         (lambda: SG.label(s, "hook", "tip"), "advice")):
        with pytest.raises(SourceError, match=needle):
            call()
    bad = knowledge()
    bad["sourcing"] = "x"
    with pytest.raises(SourceError, match="không phải object"):
        SG.add_claim(bad, source=SRC, quote=QUOTE, text=TEXT, beats=[])
    assert bad["sourcing"] == "x"


# --- CLI and files -----------------------------------------------------------------------------------------------

@pytest.fixture
def root(tmp_path):
    (tmp_path / "config.json").write_text(json.dumps({"defaults": {"brand": "demo"}, "tts": {"pauseAfter": 0.3}}), encoding="utf-8")
    (tmp_path / "projects" / "p1").mkdir(parents=True)
    put_source(tmp_path, SRC, SOURCE_TEXT)
    put_source(tmp_path, "anh-chup-11111111", "", text_layer=False)
    return tmp_path


def put_source(root: Path, sid: str, text: str, text_layer=True):
    (root / STORE / sid).mkdir(parents=True)
    (root / STORE / sid / "text.txt").write_text(text, encoding="utf-8")
    path = root / INDEX
    index = json.loads(path.read_text(encoding="utf-8")) if path.is_file() else {}
    index[sid] = entry(sid, text_layer)
    write_json(path, index)


def sources_cli(monkeypatch, root):
    spec = importlib.util.spec_from_file_location("sources_cli", Path(__file__).resolve().parents[1] / "sources.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    monkeypatch.setattr(mod, "ROOT", root)
    return mod


def script_of(root):
    return json.loads((root / "projects" / "p1" / "script.json").read_text(encoding="utf-8"))


def put_script(root, s):
    write_json(root / "projects" / "p1" / "script.json", s)


def test_cli_claim_link_label_keep_the_approval_and_the_rest_of_the_file(root, monkeypatch, capsys):
    cli = sources_cli(monkeypatch, root)
    s = in_approved()
    s["kind"] = "knowledge"  # hashed: approve again for this content
    s["approved"]["hash"] = S.content_hash(s)
    put_script(root, s)
    proj = str(root / "projects" / "p1")
    assert cli.main(["claim", proj, "--source", SRC, "--quote", QUOTE, "--text", TEXT, "--where", "đoạn 1", "--beat", "reason"]) == 0
    assert json.loads(capsys.readouterr().out) == {"id": "c1"}
    assert cli.main(["link", proj, "c1", "proof"]) == 0
    assert cli.main(["label", proj, "hook", "bridge"]) == 0
    capsys.readouterr()
    after = script_of(root)
    assert S.is_approved(after)
    assert {k: v for k, v in after.items() if k != "sourcing"} == s
    assert after["sourcing"] == {"claims": [{**claim(beats=("reason", "proof")), "where": "đoạn 1"}], "labels": {"hook": "bridge"}}
    assert cli.main(["claims", proj]) == 0
    assert json.loads(capsys.readouterr().out) == after["sourcing"]["claims"]


def test_cli_claim_refusals_leave_the_file_alone(root, monkeypatch, capsys):
    cli = sources_cli(monkeypatch, root)
    put_script(root, knowledge())
    before = (root / "projects" / "p1" / "script.json").read_bytes()
    proj = str(root / "projects" / "p1")
    cases = [
        (["--source", SRC, "--quote", "72% of buyers watch a product video first", "--text", TEXT], "không có trong nguồn"),
        (["--source", SRC, "--quote", "72% of buyers watch a product video first", "--text", TEXT, "--unchecked"], "không có trong nguồn"),
        (["--source", "anh-chup-11111111", "--quote", QUOTE, "--text", TEXT], "không có lớp chữ"),
        (["--source", "khong-co-00000000", "--quote", QUOTE, "--text", TEXT], "Không có nguồn mã"),
        (["--source", SRC, "--quote", QUOTE, "--text", TEXT, "--beat", "b9"], "b9"),
        (["--source", SRC, "--quote", "ngắn", "--text", TEXT], "20 đến 300"),
    ]
    for extra, needle in cases:
        assert cli.main(["claim", proj, *extra]) == 1
        err = capsys.readouterr().err
        assert needle in err and err.strip().count("\n") == 0, err
    for argv, needle in ((["link", proj, "c1", "hook"], "c1"), (["label", proj, "b9", "advice"], "b9")):
        assert cli.main(argv) == 1 and needle in capsys.readouterr().err
    assert (root / "projects" / "p1" / "script.json").read_bytes() == before


def test_cli_claim_with_a_hyphenated_line_break_passes_the_check_too(root, monkeypatch, capsys):
    cli = sources_cli(monkeypatch, root)
    put_source(root, "pdf-22222222", "Buyers want clear infor-\nmation about the product before they pay.")
    s = knowledge()
    s["sourcing"] = {"labels": labelled_all(s)}
    put_script(root, s)
    proj = root / "projects" / "p1"
    quote = "want clear infor-\nmation about the product"
    assert cli.main(["claim", str(proj), "--source", "pdf-22222222", "--quote", quote, "--text", "Người mua muốn thông tin rõ."]) == 0
    assert script_of(root)["sourcing"]["claims"][0]["quote"] == quote
    res = S.check(script_of(root), **S.load_context(proj))
    assert res["errors"] == [] and "quote_unchecked" not in rules(res["warnings"])


def test_index_entry_that_is_not_an_object_is_unchecked_not_a_crash():
    s = knowledge()
    s["sourcing"] = {"claims": [claim()], "labels": labelled_all(s, except_=("reason",))}
    res = run(s, index={SRC: "junk"})
    assert res["errors"] == [] and rules(res["warnings"]) == ["quote_unchecked"]


def test_link_ignores_malformed_existing_beats():
    s = knowledge()
    s["sourcing"] = {"claims": [{**claim(), "beats": [["x"], "reason"]}]}
    SG.link(s, "c1", ["proof"])
    assert s["sourcing"]["claims"][0]["beats"] == ["reason", "proof"]


def test_cli_unchecked_claim_and_missing_files(root, monkeypatch, capsys):
    cli = sources_cli(monkeypatch, root)
    put_script(root, knowledge())
    proj = str(root / "projects" / "p1")
    assert cli.main(["claim", proj, "--source", "anh-chup-11111111", "--quote", QUOTE, "--text", TEXT, "--unchecked"]) == 0
    (root / STORE / SRC / "text.txt").unlink()
    assert cli.main(["claim", proj, "--source", SRC, "--quote", QUOTE, "--text", TEXT]) == 1
    assert "chưa có trên máy này" in capsys.readouterr().err
    assert cli.main(["claim", proj, "--source", SRC, "--quote", QUOTE, "--text", TEXT, "--unchecked"]) == 0
    assert [c["id"] for c in script_of(root)["sourcing"]["claims"]] == ["c1", "c2"]


@pytest.mark.parametrize("content,needle", [("{bad", "Không đọc được"), ("[1]", "không đúng định dạng"), (None, "Chưa có")])
def test_cli_broken_script_is_one_line(root, monkeypatch, capsys, content, needle):
    cli = sources_cli(monkeypatch, root)
    path = root / "projects" / "p1" / "script.json"
    if content is not None:
        path.write_text(content, encoding="utf-8")
    proj = str(root / "projects" / "p1")
    for argv in (["claim", proj, "--source", SRC, "--quote", QUOTE, "--text", TEXT], ["claims", proj],
                 ["link", proj, "c1", "hook"], ["label", proj, "hook", "advice"]):
        assert cli.main(argv) == 1
        err = capsys.readouterr().err
        assert needle in err and err.strip().count("\n") == 0, err
    if content is not None:
        assert path.read_text(encoding="utf-8") == content


def test_cli_refuses_to_overwrite_a_malformed_sourcing(root, monkeypatch, capsys):
    cli = sources_cli(monkeypatch, root)
    s = knowledge()
    s["sourcing"] = ["not", "an", "object"]
    put_script(root, s)
    proj = str(root / "projects" / "p1")
    assert cli.main(["claim", proj, "--source", SRC, "--quote", QUOTE, "--text", TEXT]) == 1
    assert cli.main(["label", proj, "hook", "advice"]) == 1
    assert script_of(root) == s


def test_script_show_payload_lists_named_sources(root, capsys):
    s = knowledge()
    s["sourcing"] = {"sources": ["anh-chup-11111111", "khong-co-00000000"], "claims": [claim()]}
    put_script(root, s)
    assert script_cli.main(["script.py", "show", str(root / "projects" / "p1"), "--json"]) == 0
    out = json.loads(capsys.readouterr().out.strip().splitlines()[-1])
    assert set(out["sources"]) == {"anh-chup-11111111", SRC}
    assert out["sources"][SRC] == {"title": "Báo cáo video", "url": "https://example.org/r", "publisher": "Example",
                                   "kind": "web", "retrieved": "2026-12-14", "addedBy": "assistant"}
    rules_found = rules(out["check"]["errors"]) + rules(out["check"]["warnings"])
    assert "sourcing" in rules_found and "quote_not_found" not in rules_found
    (root / INDEX).write_text("{bad", encoding="utf-8")  # unreadable index: show still works, claims unchecked
    assert script_cli.main(["script.py", "show", str(root / "projects" / "p1"), "--json"]) == 0
    out = json.loads(capsys.readouterr().out.strip().splitlines()[-1])
    assert out["sources"] == {} and "quote_unchecked" in rules(out["check"]["warnings"])
    put_script(root, {**knowledge(), "sourcing": "x"})
    assert script_cli.main(["script.py", "show", str(root / "projects" / "p1"), "--json"]) == 0
    assert json.loads(capsys.readouterr().out.strip().splitlines()[-1])["sources"] == {}


def test_audit_number_rule_reads_claims(tmp_path):
    measure = {"fps": 30, "width": 1080, "height": 1920, "step": 6, "frames": [
        {"frame": 0, "media": [], "blocks": [{"text": "13 cơ sở", "x": 200, "y": 800, "w": 400, "h": 60,
                                              "fontSize": 48, "opacity": 1.0, "clipped": False}]}]}
    proj = _setup_project(tmp_path, props=_base_props(), measure=measure, media_index={})

    def warned():
        _run(proj, tmp_path)
        report = json.loads((proj / "audit.json").read_text(encoding="utf-8"))
        return "unsourced_number" in [f["rule"] for f in report["warnings"]]

    assert warned()
    (proj / "script.json").write_text("{bad", encoding="utf-8")
    assert warned()  # a broken script.json changes nothing for the audit
    write_json(proj / "script.json", {**knowledge(), "sourcing": {"claims": [claim(text="Trung tâm có 13 cơ sở.")]}})
    assert not warned()


# --- fix round 1 ---------------------------------------------------------------------------------------------------

def _audit_facts(tmp_path, text, script):
    measure = {"fps": 30, "width": 1080, "height": 1920, "step": 6, "frames": [
        {"frame": 0, "media": [], "blocks": [{"text": text, "x": 200, "y": 800, "w": 400, "h": 60,
                                              "fontSize": 48, "opacity": 1.0, "clipped": False}]}]}
    proj = _setup_project(tmp_path, props=_base_props(), measure=measure, media_index={})
    if script is not None:
        write_json(proj / "script.json", script)
    _run(proj, tmp_path)
    report = json.loads((proj / "audit.json").read_text(encoding="utf-8"))
    return [f["rule"] for f in report["errors"] + report["warnings"] if f["rule"] in ("unconfirmed_fact", "unsourced_number")]


PCT_CLAIM = {"claims": [claim(beats=(), quote="About 70% of buyers watch a product video first", text="70% người mua xem video trước.")]}
PHONE_CLAIM = {"claims": [claim(beats=(), quote="Call the hotline 0900 111 222 for the report", text="Gọi 0900 111 222.")]}


@pytest.mark.parametrize("text,script,expected", [
    ("70% người mua", {**knowledge(), "sourcing": PCT_CLAIM}, []),
    ("70% người mua", knowledge(), ["unconfirmed_fact"]),
    ("70% người mua", None, ["unconfirmed_fact"]),
    ("70% người mua", {**base(), "sourcing": PCT_CLAIM}, ["unconfirmed_fact"]),
    ("Gọi 0900 111 222", {**knowledge(), "sourcing": PHONE_CLAIM}, ["unconfirmed_fact"]),
])
def test_audit_knowledge_percent_cited_by_a_claim_is_not_unconfirmed(tmp_path, text, script, expected):
    assert _audit_facts(tmp_path, text, script) == expected


def test_script_check_treats_strict_tokens_like_the_audit():
    s = knowledge()
    s["beats"][2]["text"] = "Có 70% người mua xem video trước."
    s["sourcing"] = {"labels": labelled_all(s), **PCT_CLAIM}
    found = {SRC: PCT_CLAIM["claims"][0]["quote"] + " " + PHONE_CLAIM["claims"][0]["quote"]}
    assert run(s, texts=found)["errors"] == [] and run(s, texts=found)["warnings"] == []
    s["beats"][2]["text"] = "Gọi 0900 111 222 để nhận báo cáo."
    s["sourcing"] = {"labels": labelled_all(s), **PHONE_CLAIM}
    assert rules(run(s, texts=found)["warnings"]) == ["unsourced_number"]  # a phone is never confirmed by a claim
    a = base()
    a["beats"][4]["text"] = "Có 70% học viên đi làm ngay."
    a["sourcing"] = PCT_CLAIM
    assert rules(run(a, texts={SRC: PCT_CLAIM["claims"][0]["quote"]})["errors"]) == ["unconfirmed_fact"]


def test_unlink_and_label_none_clear_beats_that_no_longer_exist():
    s = knowledge()
    s["sourcing"] = {"claims": [claim(beats=("reason", "gone"))], "labels": {"old": "advice", "hook": "bridge"}}
    SG.unlink(s, "c1", ["gone"])
    SG.label(s, "old", "none")
    assert s["sourcing"]["claims"][0]["beats"] == ["reason"] and s["sourcing"]["labels"] == {"hook": "bridge"}
    for call, needle in ((lambda: SG.unlink(s, "c9", ["reason"]), "c9"), (lambda: SG.unlink(s, "c1", ["proof"]), "proof")):
        with pytest.raises(SourceError, match=needle):
            call()
    bare = knowledge()
    SG.label(bare, "old", "none")  # nothing to remove: no error
    assert bare["sourcing"] == {}


def test_cli_unlink_and_stale_label(root, monkeypatch, capsys):
    cli = sources_cli(monkeypatch, root)
    s = knowledge()
    s["sourcing"] = {"claims": [claim(beats=("reason", "gone"))], "labels": {"old": "advice"}}
    put_script(root, s)
    proj = str(root / "projects" / "p1")
    assert cli.main(["unlink", proj, "c1", "gone"]) == 0
    assert cli.main(["label", proj, "old", "none"]) == 0
    assert cli.main(["unlink", proj, "c1", "gone"]) == 1 and "gone" in capsys.readouterr().err
    assert script_of(root)["sourcing"] == {"claims": [claim(beats=("reason",))], "labels": {}}


def test_script_show_sources_fill_missing_strings(root, capsys):
    write_json(root / INDEX, {"thin-33333333": {"id": "thin-33333333", "kind": "pdf"}})
    put_script(root, {**knowledge(), "sourcing": {"sources": ["thin-33333333"]}})
    assert script_cli.main(["script.py", "show", str(root / "projects" / "p1"), "--json"]) == 0
    out = json.loads(capsys.readouterr().out.strip().splitlines()[-1])
    assert out["sources"] == {"thin-33333333": {"title": "", "publisher": "", "retrieved": "", "url": None, "kind": "pdf", "addedBy": "assistant"}}

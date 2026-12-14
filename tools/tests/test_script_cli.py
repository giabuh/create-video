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
    assert out["sources"] == {}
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


def test_show_sources_say_who_added_each(proj, capsys):
    s = base("review")
    s["sourcing"] = {"sources": ["tu-tao-11111111", "tro-ly-22222222", "khong-ro-33333333", "la-44444444"]}
    put(proj, s)
    lib = proj.parents[1] / "library"
    lib.mkdir()
    entry = {"kind": "web", "title": "T", "url": None, "publisher": "P", "retrieved": "2026-12-14"}
    (lib / "sources-index.json").write_text(json.dumps({
        "tu-tao-11111111": {**entry, "addedBy": "creator"}, "tro-ly-22222222": {**entry, "addedBy": "assistant"},
        "khong-ro-33333333": entry, "la-44444444": {**entry, "addedBy": "someone"},
    }), encoding="utf-8")
    code, out = call(capsys, "show", str(proj))
    assert code == 0
    assert {i: v["addedBy"] for i, v in out["sources"].items()} == {
        "tu-tao-11111111": "creator", "tro-ly-22222222": "assistant", "khong-ro-33333333": "assistant", "la-44444444": "assistant"}

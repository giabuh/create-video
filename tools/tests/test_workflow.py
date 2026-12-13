import json
from pathlib import Path
import subprocess
import sys

import pytest

from reel import script
from reel.config import write_json
from test_script import in_review, run


@pytest.fixture
def project(tmp_path):
    p = tmp_path / "projects" / "one"
    p.mkdir(parents=True)
    write_json(tmp_path / "config.json", {"defaults": {"brand": "demo"}})
    write_json(p / "storyboard.json", {"scenes": []})
    return p


def cli(p, command="show", *args, fail=False):
    proc = subprocess.run([sys.executable, str(Path(__file__).parents[1] / "workflow.py"), command, str(p), *args],
                          capture_output=True, text=True)
    assert proc.returncode == (1 if fail else 0), proc.stderr
    return json.loads(proc.stdout)


def approve(p):
    s = in_review()
    script.approve(s, run(s), "cli")
    write_json(p / "script.json", s)
    return s


def test_project_workflow_follows_gate_and_reopens_on_script_edit(project):
    p = project
    assert cli(p)["current"] == 1
    assert not (p / "workflow.json").exists()
    write_json(p / "script.json", in_review())
    result = cli(p)
    assert result["current"] == 2
    assert result["stages"][1]["status"] == "Chờ bạn duyệt"
    assert "24,8" in result["stages"][1]["summary"]
    cli(p, "task", "photo", "3", "doing", "--by", "codex", "--title", "Chọn ảnh", fail=True)
    s = approve(p)
    assert cli(p)["current"] == 3
    cli(p, "task", "photo", "3", "doing", "--by", "codex", "--title", "Chọn ảnh")
    cli(p, "task", "photo", "3", "done", "--by", "claude", "--note", "Đã chọn ảnh lớp", "--beat", "proof")
    rows = [t for t in cli(p)["stages"][2]["tasks"] if t.get("id") == "photo"]
    assert len(rows) == 1 and rows[0]["by"] == "claude" and rows[0]["beat"] == "proof"
    s["beats"][0]["text"] += " Đổi lời."
    write_json(p / "script.json", s)
    assert cli(p)["current"] == 2
    assert "duyệt" in cli(p, "check-export", fail=True)["error"]


def test_workflow_explains_order_and_links_to_both_lines(project):
    s = in_review()
    s.update(status="writing", framework="proof-first")
    write_json(project / "script.json", s)
    step = cli(project)["stages"][1]
    issue = next(i for i in step["issues"] if i["rule"] == "roles")
    assert (issue["beat"], issue["relatedBeat"]) == ("pain", "proof")
    assert "câu 2" in issue["message"] and "câu 5" in issue["message"]
    assert not step["completed"]


def test_audit_and_export_follow_the_exact_revision(project):
    p = project
    approve(p)
    write_json(p / "storyboard.json", {"scenes": [{"id": "hook", "duration": 3}]})
    assert cli(p)["current"] == 4
    rev = cli(p)["revision"]
    props_hash = script.revision({"scenes": []})
    write_json(p / "timings.json", {"scenes": {}, "revision": rev, "propsHash": props_hash})
    rev = script.revision([rev, props_hash])
    write_json(p / "render-props.json", {"scenes": []})
    cli(p, "check-export", fail=True)
    assert cli(p, "check-export", "--editor")["revision"] == rev
    write_json(p / "audit.json", {"revision": rev, "errors": [{"scene": "hook", "detail": "Lỗi chữ"}]})
    assert cli(p)["current"] == 5
    cli(p, "check-export", fail=True)
    cli(p, "check-export", "--editor", fail=True)
    write_json(p / "audit.json", {"revision": rev, "errors": [], "warnings": []})
    assert cli(p, "check-export")["revision"] == rev
    (p / "reel-v2.mp4").write_bytes(b"fixture")
    cli(p, "exported", "reel-v2", rev)
    assert cli(p)["current"] == 6
    component = p.parent.parent / "studio/src/videos" / p.name / "index.tsx"
    component.parent.mkdir(parents=True)
    component.write_text("// new animation", encoding="utf-8")
    assert cli(p)["current"] == 4
    cli(p, "check-export", fail=True)
    component.unlink()
    write_json(p / "render-props.json", {"scenes": [{"id": "changed"}]})
    assert cli(p)["current"] == 4
    cli(p, "check-export", fail=True)
    write_json(p / "render-props.json", {"scenes": []})
    write_json(p / "storyboard.json", {"scenes": [{"id": "hook", "duration": 4}]})
    assert cli(p)["current"] == 4
    cli(p, "check-export", fail=True)


def test_style_review_allows_logging_and_never_exports_while_paused(project):
    s = approve(project)
    state = {"reviewFrames": True}
    write_json(project / "workspace.json", state)
    before = cli(project)
    assert not before["canProduce"]
    cli(project, "task", "style", "3", "doing", "--by", "codex", "--title", "Làm khung hình mẫu")
    assert "khung hình" in cli(project, "check-export", fail=True)["error"]
    state.update(framesApproved=script.content_hash(s), notes=[{"text": "Một góp ý"}])
    write_json(project / "workspace.json", state)
    assert cli(project)["canProduce"]
    assert cli(project)["revision"] == before["revision"]
    state.update(paused=True, style="Giấy")
    write_json(project / "workspace.json", state)
    assert "tạm dừng" in cli(project, "check-export", "--editor", fail=True)["error"]
    assert cli(project)["revision"] != before["revision"]

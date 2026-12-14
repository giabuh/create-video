import json
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
AUDIT = ROOT / "tools" / "audit.py"
TIKTOK_SAFE = {"top": 0.10, "bottom": 0.22, "left": 0.05, "right": 0.14}


def _setup_project(tmp_path: Path, *, props=None, storyboard=None, measure=None, facts_md=None, media_index=None, research_md=None):
    proj = tmp_path / "projects" / "demo-vid"
    proj.mkdir(parents=True)
    (tmp_path / "brands" / "demo").mkdir(parents=True)
    (tmp_path / "library").mkdir(parents=True)
    (tmp_path / "config.json").write_text(json.dumps({"defaults": {"brand": "demo", "template": "free", "voice": "phuong"}}))
    if facts_md is not None:
        (tmp_path / "brands" / "demo" / "facts.md").write_text(facts_md, encoding="utf-8")
    if media_index is not None:
        (tmp_path / "library" / "media-index.json").write_text(json.dumps(media_index, ensure_ascii=False), encoding="utf-8")
    if research_md is not None:
        (proj / "research.md").write_text(research_md, encoding="utf-8")
    sb = storyboard if storyboard is not None else {"brand": "demo", "scenes": [{"id": "s1", "duration": 2, "media": []}]}
    (proj / "storyboard.json").write_text(json.dumps(sb, ensure_ascii=False), encoding="utf-8")
    if props is not None:
        (proj / "render-props.json").write_text(json.dumps(props, ensure_ascii=False), encoding="utf-8")
    if measure is not None:
        (proj / "audit-measure.json").write_text(json.dumps(measure, ensure_ascii=False), encoding="utf-8")
    return proj


def _run(proj: Path, root: Path, *extra: str) -> subprocess.CompletedProcess:
    env = {**os.environ, "REEL_ROOT": str(root)}
    return subprocess.run(
        [sys.executable, str(AUDIT), str(proj), "--no-render", *extra],
        capture_output=True,
        text=True,
        env=env,
    )


def _base_props(**over):
    p = {
        "template": "free",
        "fps": 30,
        "width": 1080,
        "height": 1920,
        "platform": "tiktok",
        "safe": TIKTOK_SAFE,
        "captionBand": 0.12,
        "totalSeconds": 2.0,
        "scenes": [{"id": "s1", "start": 0.0, "duration": 2.0, "captions": [], "media": [], "motion": []}],
        "cta": None,
    }
    p.update(over)
    return p


def _outside_measure():
    blk = {"text": "Tràn mép phải", "x": 700, "y": 400, "w": 300, "h": 60, "fontSize": 48, "opacity": 1.0, "clipped": False}
    return {
        "fps": 30,
        "width": 1080,
        "height": 1920,
        "step": 6,
        "frames": [
            {"frame": 0, "blocks": [blk], "media": []},
            {"frame": 6, "blocks": [blk], "media": []},
        ],
    }


def test_audit_exit_1_on_error(tmp_path):
    proj = _setup_project(tmp_path, props=_base_props(), measure=_outside_measure(), media_index={})
    res = _run(proj, tmp_path)
    assert res.returncode == 1, res.stdout + res.stderr
    data = json.loads((proj / "audit.json").read_text(encoding="utf-8"))
    assert len(data["errors"]) == 1
    assert data["errors"][0]["rule"] == "outside_safe"
    last_line = res.stdout.strip().splitlines()[-1]
    assert last_line.startswith("audit: 1 lỗi,")


def test_audit_waiver_listed(tmp_path):
    sb = {
        "brand": "demo",
        "scenes": [{"id": "s1", "duration": 2, "media": []}],
        "audit": {"allow": [{"rule": "outside_safe", "match": "Tràn mép phải", "reason": "intentional test"}]},
    }
    proj = _setup_project(tmp_path, props=_base_props(), storyboard=sb, measure=_outside_measure(), media_index={})
    res = _run(proj, tmp_path)
    assert res.returncode == 0, res.stdout + res.stderr
    data = json.loads((proj / "audit.json").read_text(encoding="utf-8"))
    assert data["errors"] == []
    assert len(data["waived"]) == 1
    assert data["waived"][0]["rule"] == "outside_safe"
    assert "Đã miễn" in res.stdout
    assert res.stdout.strip().splitlines()[-1].endswith("1 miễn")


def test_audit_old_props_exit_2(tmp_path):
    old_props = _base_props()
    del old_props["safe"]
    proj = _setup_project(tmp_path, props=old_props, measure=_outside_measure())
    res = _run(proj, tmp_path)
    assert res.returncode == 2
    combined = res.stdout + res.stderr
    assert "prepare.py" in combined
    assert "Traceback" not in combined


def test_audit_unknown_waiver_rule_exit_2(tmp_path):
    sb = {
        "brand": "demo",
        "scenes": [{"id": "s1", "duration": 2, "media": []}],
        "audit": {"allow": [{"rule": "made_up_rule", "match": "x", "reason": "nope"}]},
    }
    proj = _setup_project(tmp_path, props=_base_props(), storyboard=sb, measure=_outside_measure())
    res = _run(proj, tmp_path)
    assert res.returncode == 2
    combined = res.stdout + res.stderr
    assert "made_up_rule" in combined
    assert "Traceback" not in combined


def test_audit_writes_credits(tmp_path):
    # With a licensed web image -> CREDITS.md written
    sb = {
        "brand": "demo",
        "scenes": [{"id": "s1", "duration": 2, "motion": [{"component": "v/Hero", "props": {"img": "web.jpg"}}]}],
    }
    idx = {
        "web.jpg": {
            "type": "image",
            "width": 800,
            "height": 600,
            "author": "Jane",
            "license": "CC BY 2.0",
            "license_url": "https://creativecommons.org/licenses/by/2.0",
            "source_url": "https://commons.wikimedia.org/wiki/File:Web.jpg",
            "visibleText": [],
        }
    }
    measure = {
        "fps": 30,
        "width": 1080,
        "height": 1920,
        "step": 6,
        "frames": [
            {
                "frame": 0,
                "blocks": [{"text": "Ảnh: Jane · CC BY 2.0", "x": 60, "y": 400, "w": 320, "h": 40, "fontSize": 29, "opacity": 1.0, "clipped": False, "role": "credit", "creditFor": "web.jpg"}],
                "media": [{"src": "web.jpg", "x": 54, "y": 200, "w": 874, "h": 600, "opacity": 1.0}],
            }
        ],
    }
    proj = _setup_project(tmp_path, props=_base_props(), storyboard=sb, measure=measure, media_index=idx)
    res = _run(proj, tmp_path)
    assert res.returncode == 0, res.stdout + res.stderr
    credits = (proj / "CREDITS.md").read_text(encoding="utf-8")
    assert "- web.jpg: Jane, CC BY 2.0 (https://creativecommons.org/licenses/by/2.0). https://commons.wikimedia.org/wiki/File:Web.jpg" in credits

    # Without any licensed file -> no CREDITS.md
    tmp2 = tmp_path / "sub"
    proj2 = _setup_project(
        tmp2,
        props=_base_props(),
        storyboard={"brand": "demo", "scenes": [{"id": "s1", "duration": 2, "media": []}]},
        measure={"fps": 30, "width": 1080, "height": 1920, "step": 6, "frames": [{"frame": 0, "blocks": [], "media": [{"src": None, "x": 0, "y": 0, "w": 1080, "h": 1920, "opacity": 1.0}]}]},
        media_index={},
    )
    res2 = _run(proj2, tmp2)
    assert res2.returncode == 0
    assert not (proj2 / "CREDITS.md").exists()


def test_audit_caption_fact(tmp_path):
    sb = {
        "brand": "demo",
        "scenes": [{"id": "s1", "duration": 2, "caption": "Gọi ngay 0988 123 456 để đăng ký", "media": []}],
    }
    measure = {
        "fps": 30,
        "width": 1080,
        "height": 1920,
        "step": 6,
        "frames": [{"frame": 0, "blocks": [], "media": [{"src": None, "x": 0, "y": 0, "w": 1080, "h": 1920, "opacity": 1.0}]}],
    }
    proj = _setup_project(tmp_path, props=_base_props(), storyboard=sb, measure=measure, facts_md="", media_index={})
    res = _run(proj, tmp_path)
    assert res.returncode == 1
    data = json.loads((proj / "audit.json").read_text(encoding="utf-8"))
    assert any(e["rule"] == "unconfirmed_fact" and e["text"] == "0988123456" for e in data["errors"])


def test_audit_quotation_unlinked_reads_script(tmp_path):
    shot = {"type": "image", "width": 800, "height": 300, "license": "Quotation", "source_id": "bai-bao-11111111",
            "source_url": "https://bao.example/bai", "author": "Báo Thử", "visibleText": []}
    sb = {"brand": "demo", "scenes": [{"id": "s1", "duration": 2, "media": [],
                                       "motion": [{"component": "Quote", "props": {"src": "bai-bao-11111111-1.jpg"}}]}]}
    measure = {"fps": 30, "width": 1080, "height": 1920, "step": 6, "frames": [{"frame": 0, "blocks": [], "media": []}]}
    proj = _setup_project(tmp_path, props=_base_props(), storyboard=sb, measure=measure, media_index={"bai-bao-11111111-1.jpg": shot})

    def rules():
        _run(proj, tmp_path)
        return {e["rule"] for e in json.loads((proj / "audit.json").read_text(encoding="utf-8"))["errors"]}

    assert "quotation_unlinked" in rules()  # no script.json
    claim = {"id": "c1", "source": "bai-bao-11111111", "quote": "Theo khảo sát, tỷ lệ chuyển đổi tăng", "text": "t", "beats": []}
    (proj / "script.json").write_text(json.dumps({"kind": "knowledge", "sourcing": {"claims": [{**claim, "source": "khac-22222222"}]}}))
    assert "quotation_unlinked" in rules()
    (proj / "script.json").write_text(json.dumps({"kind": "knowledge", "sourcing": {"claims": [claim]}}))
    assert "quotation_unlinked" not in rules()

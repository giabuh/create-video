import json
import os

import pytest

import scenes as cli  # tools/scenes.py
from reel import script as S
from reel.scenes_index import lint_scene_source, load_scenes

IDEAS = ["opening", "statement", "number", "compare", "steps", "list", "quote", "concept", "proof", "place-time", "offer", "cta"]
META = {
    "id": "Alpha", "title": "Câu mở", "ideaTypes": ["opening"], "useWhen": "Một câu ngắn.", "avoidWhen": "Câu dài.",
    "needs": ["footage"], "formats": ["doc", "ngang"], "seconds": [3, 7],
    "layouts": [{"id": "low", "title": "Thấp"}, {"id": "up", "title": "Cao"}],
    "example": {"layout": "low", "text": "Một câu", "src": "@A"},
}
STYLES = [
    {"id": "bold", "title": "Đậm", "description": "Cho quảng cáo.", "defaultFor": ["ad"]},
    {"id": "calm", "title": "Nhẹ", "description": "Cho kiến thức.", "defaultFor": ["knowledge"]},
]


def dump(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")


@pytest.fixture
def root(tmp_path):
    dump(tmp_path / "studio/src/scenes/idea-types.json", [{"id": i, "title": i, "hint": ""} for i in IDEAS])
    dump(tmp_path / "studio/src/styles/styles.json", STYLES)
    dump(tmp_path / "config.json", {"defaults": {"brand": "demo", "template": "free", "voice": "v"},
                                    "video": {"fps": 30, "width": 1080, "height": 1920}})
    (tmp_path / "projects").mkdir()
    return tmp_path


def scene(root, name, **over):
    d = root / "studio/src/scenes" / name
    dump(d / "meta.json", {**META, "id": name, **over})
    (d / "index.tsx").write_text("export default {};\n")


def project(root, slug, layers=(), track=(), **sb):
    p = root / "projects" / slug
    dump(p / "storyboard.json", {"scenes": [{"id": "s1", "duration": 2, "motion": [{"component": c, "props": {"layout": "low"}} for c in layers]}],
                                 "motion": [{"component": c} for c in track], **sb})
    return p


def script(proj, ideas=("opening", "statement"), approved=True, kind="ad"):
    s = {"version": 1, "kind": kind, "form": "short", "status": "approved", "framework": "free", "directions": [],
         "brief": {"audience": "a", "need": "n", "promise": "p", "proof": [], "action": "x", "targetSeconds": 25, "format": "1080x1920"},
         "throughline": "t",
         "beats": [{"id": f"b{i + 1}", "role": "hook" if i == 0 else "body", "text": "Xin chào", **({"idea": idea} if idea else {})}
                   for i, idea in enumerate(ideas)]}
    if approved:
        s["approved"] = {"at": "2026-12-14T00:00:00+07:00", "by": "cli", "hash": S.content_hash(s)}
    else:
        s["status"] = "review"
    dump(proj / "script.json", s)


def state(root):
    return json.loads((root / "scene-library.json").read_text(encoding="utf-8"))


def put_state(root, templates, liked=()):
    dump(root / "scene-library.json", {"templates": templates, "likedRecipes": list(liked)})


def run(capsys, root, *args):
    """A command that takes --root, with --json: (exit code, parsed output)."""
    code = cli.main(["scenes.py", *args, "--root", str(root), "--json"])
    return code, json.loads(capsys.readouterr().out.strip().splitlines()[-1])


def run_project(capsys, *args):
    code = cli.main(["scenes.py", *args, "--json"])
    return code, json.loads(capsys.readouterr().out.strip().splitlines()[-1])


# ---- list -------------------------------------------------------------------------------------------------------

def test_list_shows_status_origin_and_use(root, capsys):
    scene(root, "Alpha")
    scene(root, "Beta", ideaTypes=["number", "statement"])
    put_state(root, {"Beta": {"status": "accepted", "origin": "p1", "at": "2026-12-01"}}, liked=["r1"])
    old, recent = project(root, "old", layers=["scene/Beta"]), project(root, "recent", track=["scene/Beta"])
    os.utime(old / "storyboard.json", (1000, 1000))
    os.utime(recent / "storyboard.json", (2000, 2000))
    code, out = run(capsys, root, "list")
    assert code == 0 and out["likedRecipes"] == ["r1"]
    a, b = out["templates"]
    assert (a["id"], a["status"], a["origin"], a["lastUsed"], a["usedBy"]) == ("Alpha", "pending", "seed", None, [])
    assert (b["id"], b["status"], b["origin"], b["lastUsed"], b["usedBy"]) == ("Beta", "accepted", "p1", "recent", ["recent", "old"])
    assert b["title"] == "Câu mở" and b["layouts"][0]["id"] == "low"


def test_list_filters_and_text(root, capsys):
    scene(root, "Alpha")
    scene(root, "Beta", ideaTypes=["number"])
    put_state(root, {"Beta": {"status": "accepted"}})
    assert [t["id"] for t in run(capsys, root, "list", "--status", "accepted")[1]["templates"]] == ["Beta"]
    assert [t["id"] for t in run(capsys, root, "list", "--idea", "opening")[1]["templates"]] == ["Alpha"]
    assert run(capsys, root, "list", "--status", "rejected")[1]["templates"] == []
    assert cli.main(["scenes.py", "list", "--root", str(root)]) == 0
    text = capsys.readouterr().out
    assert "pending\tAlpha" in text and "accepted\tBeta" in text
    code, out = run(capsys, root, "list", "--idea", "openning")  # a typo is an error, not an empty library
    assert code == 1 and "openning" in out["error"]


def test_list_reports_a_broken_meta(root, capsys):
    scene(root, "Alpha", needs=["video"])
    code, out = run(capsys, root, "list")
    assert code == 1 and out["ok"] is False and "Alpha" in out["error"]


# ---- accept / reject / restore ----------------------------------------------------------------------------------

def test_accept_writes_only_that_entry_and_is_idempotent(root, capsys):
    scene(root, "Alpha")
    scene(root, "Beta")
    code, out = run(capsys, root, "accept", "Alpha")
    assert code == 0 and out["changed"] is True and out["template"]["status"] == "accepted" and out["template"]["origin"] == "seed"
    assert list(state(root)["templates"]) == ["Alpha"]  # Beta keeps having no entry: defaults are never written back
    assert state(root)["templates"]["Alpha"]["at"]
    put_state(root, {"Alpha": {"status": "accepted", "origin": "p1", "reason": "", "at": "2026-01-01"}}, liked=["r1"])
    before = (root / "scene-library.json").read_bytes()
    code, out = run(capsys, root, "accept", "Alpha")
    assert code == 0 and out["changed"] is False and out["template"]["at"] == "2026-01-01"
    assert (root / "scene-library.json").read_bytes() == before


def test_accept_unknown_template_fails(root, capsys):
    code, out = run(capsys, root, "accept", "Ghost")
    assert code == 1 and "Ghost" in out["error"] and not (root / "scene-library.json").exists()


def test_reject_keeps_the_folder_and_the_registry(root, capsys):
    scene(root, "Alpha")
    put_state(root, {"Alpha": {"status": "pending", "origin": "p1"}})
    cli.write_scenes_index(root)
    index = (root / "studio/src/scenes/index.ts").read_bytes()
    code, out = run(capsys, root, "reject", "Alpha", "--reason", "chữ quá nhỏ")
    assert code == 0 and out["template"]["status"] == "rejected" and out["template"]["reason"] == "chữ quá nhỏ"
    assert state(root)["templates"]["Alpha"] == {"status": "rejected", "origin": "p1", "reason": "chữ quá nhỏ", "at": out["template"]["at"]}
    assert (root / "studio/src/scenes/Alpha/index.tsx").is_file() and (root / "studio/src/scenes/Alpha/meta.json").is_file()
    assert (root / "studio/src/scenes/index.ts").read_bytes() == index
    assert run(capsys, root, "reject", "Alpha")[1]["template"]["reason"] == "chữ quá nhỏ"  # a repeat keeps the reason


def test_restore_moves_rejected_back_to_pending(root, capsys):
    scene(root, "Alpha")
    scene(root, "Beta")
    put_state(root, {"Alpha": {"status": "rejected", "origin": "p1", "reason": "x"}, "Beta": {"status": "accepted"}})
    code, out = run(capsys, root, "restore", "Alpha")
    assert code == 0 and (out["template"]["status"], out["template"]["origin"], out["template"]["reason"]) == ("pending", "p1", "")
    code, out = run(capsys, root, "restore", "Beta")
    assert code == 1 and state(root)["templates"]["Beta"] == {"status": "accepted"}
    assert run(capsys, root, "accept", "Alpha")[1]["template"]["status"] == "accepted"


def test_a_broken_state_file_is_left_alone(root, capsys):
    scene(root, "Alpha")
    (root / "scene-library.json").write_text("{nope")
    for args in (("accept", "Alpha"), ("reject", "Alpha"), ("like", "r1")):
        assert run(capsys, root, *args)[0] == 1
    assert (root / "scene-library.json").read_text() == "{nope"


# ---- like / unlike ----------------------------------------------------------------------------------------------

def test_like_and_unlike(root, capsys):
    put_state(root, {"Alpha": {"status": "accepted"}})
    assert run(capsys, root, "like", "aurora-bloom")[1]["likedRecipes"] == ["aurora-bloom"]
    assert run(capsys, root, "like", "aurora-bloom")[1]["likedRecipes"] == ["aurora-bloom"]
    assert run(capsys, root, "like", "big-number")[1]["likedRecipes"] == ["aurora-bloom", "big-number"]
    assert run(capsys, root, "unlike", "aurora-bloom")[1]["likedRecipes"] == ["big-number"]
    assert run(capsys, root, "unlike", "aurora-bloom")[0] == 0
    assert state(root) == {"templates": {"Alpha": {"status": "accepted"}}, "likedRecipes": ["big-number"]}
    assert run(capsys, root, "like", "../x")[0] == 1


# ---- new --------------------------------------------------------------------------------------------------------

def test_new_scaffolds_a_valid_pending_template(root, capsys):
    project(root, "main")
    variant = project(root, "main-page-2")
    dump(variant / "variant.json", {"root": "main"})
    code, out = run(capsys, root, "new", "PriceTag", "--project", "main-page-2", "--idea", "offer", "--idea", "number")
    assert code == 0 and out["template"]["origin"] == "main" and out["template"]["status"] == "pending"
    meta = next(m for m in load_scenes(root) if m["id"] == "PriceTag")  # the scaffold passes the meta.json rules
    assert meta["ideaTypes"] == ["offer", "number"]
    source = (root / "studio/src/scenes/PriceTag/index.tsx").read_text(encoding="utf-8")
    assert lint_scene_source(source) == [] and "defineScene({component: PriceTag, schema})" in source and "useStyle()" in source
    for layout in meta["layouts"]:  # the schema's layout choice covers the layouts of meta.json
        assert f"'{layout['id']}'" in source
    assert state(root)["templates"]["PriceTag"]["origin"] == "main" and state(root)["templates"]["PriceTag"]["status"] == "pending"
    assert "'scene/PriceTag'" in (root / "studio/src/scenes/index.ts").read_text()
    assert run(capsys, root, "list", "--status", "pending")[1]["templates"][0]["id"] == "PriceTag"


@pytest.mark.parametrize("args,needle", [
    (("new", "priceTag", "--project", "main", "--idea", "offer"), "PascalCase"),
    (("new", "Alpha", "--project", "main", "--idea", "offer"), "Alpha"),
    (("new", "PriceTag", "--project", "ghost", "--idea", "offer"), "ghost"),
    (("new", "PriceTag", "--project", "main", "--idea", "nope"), "nope"),
])
def test_new_refuses(root, capsys, args, needle):
    project(root, "main")
    scene(root, "Alpha")
    code, out = run(capsys, root, *args)
    assert code == 1 and needle in out["error"]
    assert not (root / "studio/src/scenes/PriceTag").exists() and not (root / "scene-library.json").exists()


def test_new_leaves_no_folder_when_the_state_write_fails(root, capsys, monkeypatch):
    project(root, "main")
    real = cli.write_json

    def failing(path, data):
        if path.name == "scene-library.json":
            raise OSError("disk full")
        real(path, data)

    monkeypatch.setattr(cli, "write_json", failing)
    code, out = run(capsys, root, "new", "PriceTag", "--project", "main", "--idea", "offer")
    assert code == 1 and "disk full" in out["error"]
    assert not (root / "studio/src/scenes/PriceTag").exists() and not (root / "scene-library.json").exists()


def test_new_losing_a_race_keeps_the_winners_folder(root, capsys, monkeypatch):
    project(root, "main")
    real = cli._mutate

    def winner_first(r, change):  # a concurrent `new PriceTag` creates the folder after this call's checks
        d = root / "studio/src/scenes/PriceTag"
        d.mkdir(parents=True)
        (d / "index.tsx").write_text("winner")
        return real(r, change)

    monkeypatch.setattr(cli, "_mutate", winner_first)
    code, out = run(capsys, root, "new", "PriceTag", "--project", "main", "--idea", "offer")
    assert code == 1 and 'Đã có "PriceTag"' in out["error"]
    assert (root / "studio/src/scenes/PriceTag/index.tsx").read_text() == "winner"


@pytest.mark.parametrize("args", [(), ("list", "--status", "nope"), ("new", "PriceTag"), ("bogus",)])
def test_usage_errors_are_json_under_json(capsys, args):
    with pytest.raises(SystemExit) as e:
        cli.main(["scenes.py", *args, "--json"])
    assert e.value.code == 2
    out = json.loads(capsys.readouterr().out.strip().splitlines()[-1])
    assert out["ok"] is False and out["error"]


def test_usage_errors_stay_text_without_json(capsys):
    with pytest.raises(SystemExit) as e:
        cli.main(["scenes.py", "list", "--status", "nope"])
    assert e.value.code == 2
    cap = capsys.readouterr()
    assert cap.out == "" and "usage:" in cap.err


# ---- find -------------------------------------------------------------------------------------------------------

def test_find_offers_usable_templates_per_beat(root, capsys):
    scene(root, "Alpha")                                   # pending, seed
    scene(root, "Mine", ideaTypes=["statement"])           # pending, this project's root
    scene(root, "Theirs", ideaTypes=["statement"])         # pending, another project
    scene(root, "Gone", ideaTypes=["opening"])             # rejected
    scene(root, "Kept", ideaTypes=["opening", "statement"])  # accepted
    scene(root, "Wide", ideaTypes=["opening"], formats=["ngang"])
    put_state(root, {"Mine": {"origin": "main"}, "Theirs": {"origin": "other"}, "Gone": {"status": "rejected"},
                     "Kept": {"status": "accepted", "origin": "other"}})
    proj = project(root, "main-b", brand="demo")
    dump(proj / "variant.json", {"root": "main"})
    script(proj)
    older = project(root, "other", layers=["scene/Kept"], brand="demo", videoStyle="calm")
    newer = project(root, "other-2", layers=["scene/Kept"], brand="elsewhere", videoStyle="bold")
    sibling = project(root, "main", brand="demo", videoStyle="bold")  # same video (its root): not "another project"
    for i, p in enumerate((older, newer, sibling, proj)):
        os.utime(p / "storyboard.json", (1000 + i, 1000 + i))
    code, out = run_project(capsys, "find", str(proj))
    assert code == 0 and (out["project"], out["kind"], out["format"]) == ("main-b", "ad", "doc")
    b1, b2 = out["beats"]
    assert (b1["id"], b1["idea"], [t["id"] for t in b1["templates"]]) == ("b1", "opening", ["Alpha", "Kept"])
    assert (b2["id"], b2["idea"], [t["id"] for t in b2["templates"]]) == ("b2", "statement", ["Kept", "Mine"])
    kept = b1["templates"][1]
    assert kept == {"id": "Kept", "component": "scene/Kept", "status": "accepted", "title": "Câu mở", "layouts": META["layouts"],
                    "useWhen": "Một câu ngắn.", "avoidWhen": "Câu dài.", "needs": ["footage"], "lastUsed": "other-2"}
    assert b1["templates"][0]["lastUsed"] is None
    assert out["styles"] == [{"id": "bold", "title": "Đậm", "description": "Cho quảng cáo.", "default": True},
                             {"id": "calm", "title": "Nhẹ", "description": "Cho kiến thức.", "default": False}]
    assert out["lastStyle"] == "calm"


def test_find_filters_by_the_project_format(root, capsys):
    scene(root, "Tall", formats=["doc"])
    scene(root, "Wide", formats=["ngang"])
    proj = project(root, "p1", video={"width": 1920, "height": 1080})
    script(proj, ideas=("opening", "cta"), kind="knowledge")
    code, out = run_project(capsys, "find", str(proj))
    assert code == 0 and out["format"] == "ngang" and out["lastStyle"] is None
    assert [t["id"] for t in out["beats"][0]["templates"]] == ["Wide"]
    assert out["beats"][1]["templates"] == []  # nothing fits: not an error, the assistant builds one with "new"
    assert [s["default"] for s in out["styles"]] == [False, True]


def test_find_text_is_compact(root, capsys):
    scene(root, "Alpha", ideaTypes=["opening", "statement"])
    proj = project(root, "p1")
    script(proj, ideas=("opening", "statement", "statement", "cta"))
    assert cli.main(["scenes.py", "find", str(proj)]) == 0
    text = capsys.readouterr().out
    assert "b1 opening: Alpha" in text and "b3 statement: Alpha" in text and "--idea cta" in text
    assert text.count("dùng khi: Một câu ngắn.") == 1  # a template is described once, however many beats it fits
    assert "bold*" in text and "storyboard.videoStyle" in text and len(text.splitlines()) < 16


def test_find_needs_an_approved_script(root, capsys):
    scene(root, "Alpha")
    proj = project(root, "p1")
    code, out = run_project(capsys, "find", str(proj))
    assert code == 1 and "script.json" in out["error"]
    script(proj, approved=False)
    code, out = run_project(capsys, "find", str(proj))
    assert code == 1 and "duyệt" in out["error"]
    script(proj)
    s = json.loads((proj / "script.json").read_text(encoding="utf-8"))
    s["beats"][0]["text"] = "Đã sửa sau khi duyệt"
    dump(proj / "script.json", s)
    assert run_project(capsys, "find", str(proj))[0] == 1


@pytest.mark.parametrize("ideas", [("opening", None), ("opening", "nope")])
def test_find_needs_an_idea_on_every_beat(root, capsys, ideas):
    scene(root, "Alpha")
    proj = project(root, "p1")
    script(proj, ideas=ideas)
    code, out = run_project(capsys, "find", str(proj))
    assert code == 1 and "b2" in out["error"] and "b1" not in out["error"]
    assert cli.main(["scenes.py", "find", str(proj)]) == 1
    assert "b2" in capsys.readouterr().err


def test_find_survives_other_projects_broken_storyboards(root, capsys):
    scene(root, "Alpha")
    proj = project(root, "p1")
    script(proj)
    (root / "projects/bad").mkdir()
    (root / "projects/bad/storyboard.json").write_text("{nope")
    dump(root / "projects/odd/storyboard.json", {"scenes": "x", "motion": [3, {"component": 5}]})
    assert run_project(capsys, "find", str(proj))[0] == 0


def test_find_reports_a_broken_library(root, capsys):
    scene(root, "Alpha", layouts=[])
    proj = project(root, "p1")
    script(proj)
    code, out = run_project(capsys, "find", str(proj))
    assert code == 1 and "Alpha" in out["error"]


# ---- accept-used ------------------------------------------------------------------------------------------------

def test_accept_used_accepts_the_pending_templates_of_the_storyboard(root, capsys):
    for name in ("Alpha", "Beta", "Gone", "Done", "Unused"):
        scene(root, name)
    put_state(root, {"Beta": {"status": "pending", "origin": "p1"}, "Gone": {"status": "rejected", "reason": "x"},
                     "Done": {"status": "accepted", "at": "2026-01-01"}})
    proj = project(root, "p1", layers=["scene/Alpha", "scene/Gone", "scene/Done", "Other", "scene/Ghost"], track=["scene/Beta"])
    code, out = run_project(capsys, "accept-used", str(proj))
    assert code == 0 and out["accepted"] == ["Alpha", "Beta"]
    t = state(root)["templates"]
    assert t["Alpha"]["status"] == "accepted" and t["Alpha"]["origin"] == "seed"
    assert t["Beta"]["status"] == "accepted" and t["Beta"]["origin"] == "p1"
    assert t["Gone"] == {"status": "rejected", "reason": "x"} and t["Done"] == {"status": "accepted", "at": "2026-01-01"}
    assert "Unused" not in t and "Ghost" not in t
    before = (root / "scene-library.json").read_bytes()
    assert cli.main(["scenes.py", "accept-used", str(proj)]) == 0  # a second export changes nothing
    assert "Không có" in capsys.readouterr().out and (root / "scene-library.json").read_bytes() == before


def test_accept_used_reads_the_rendered_storyboard_not_the_live_one(root, capsys):
    scene(root, "Alpha")
    scene(root, "Beta")
    proj = project(root, "p1", layers=["scene/Alpha", "scene/Beta"])  # live file: Beta was added during the render
    snapshot = proj / "reel-v1.storyboard.json"
    dump(snapshot, {"scenes": [{"id": "s1", "duration": 2, "motion": [{"component": "scene/Alpha"}]}]})
    code, out = run_project(capsys, "accept-used", str(proj), "--storyboard", str(snapshot))
    assert code == 0 and out["accepted"] == ["Alpha"]
    assert list(state(root)["templates"]) == ["Alpha"]  # Beta was never exported: it stays pending
    code, out = run_project(capsys, "accept-used", str(proj), "--storyboard", str(proj / "ghost.json"))
    assert code == 1 and "ghost.json" in out["error"]


def test_bare_slug_gets_a_hint(root, capsys, monkeypatch):
    project(root, "p1")
    monkeypatch.chdir(root)
    code, out = run_project(capsys, "accept-used", "p1")
    assert code == 1 and "projects/<slug>" in out["error"]
    assert run_project(capsys, "accept-used", "projects/p1")[0] == 0


def test_accept_used_prints_what_it_accepted(root, capsys):
    scene(root, "Alpha")
    proj = project(root, "p1", layers=["scene/Alpha"])
    assert cli.main(["scenes.py", "accept-used", str(proj)]) == 0
    assert "Alpha" in capsys.readouterr().out


def test_accept_used_without_scene_templates_needs_no_library(tmp_path, capsys):
    proj = tmp_path / "projects/p1"  # a repo with no studio/ at all (the app's test roots)
    dump(proj / "storyboard.json", {"scenes": [{"id": "s1", "duration": 2}]})
    code, out = run_project(capsys, "accept-used", str(proj))
    assert code == 0 and out["accepted"] == [] and not (tmp_path / "scene-library.json").exists()


def test_accept_used_fails_without_a_storyboard(root, capsys):
    (root / "projects/p1").mkdir()
    assert run_project(capsys, "accept-used", str(root / "projects/p1"))[0] == 1
    assert run_project(capsys, "accept-used", str(root / "projects/ghost"))[0] == 1

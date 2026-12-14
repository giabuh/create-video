import json
import re
import shutil
from pathlib import Path

import pytest

from reel.scenes_index import SLUG, lint_scene_source, load_scenes, load_state, root_slug, scene_key, usable, write_scenes_index

REAL = Path(__file__).resolve().parents[2]
META = {
    "id": "Alpha", "title": "Tiêu đề", "ideaTypes": ["opening"], "useWhen": "x", "avoidWhen": "y",
    "needs": ["footage"], "formats": ["doc", "ngang"], "seconds": [3, 7],
    "layouts": [{"id": "low", "title": "Thấp"}, {"id": "up", "title": "Cao"}],
    "example": {"layout": "low", "text": "Một câu", "src": "@A"},
}


@pytest.fixture
def root(tmp_path):
    d = tmp_path / "studio/src/scenes"
    d.mkdir(parents=True)
    shutil.copy(REAL / "studio/src/scenes/idea-types.json", d / "idea-types.json")
    return tmp_path


def scene(root, folder, **over):
    meta = {**META, **over}
    d = root / "studio/src/scenes" / folder
    d.mkdir(parents=True, exist_ok=True)
    (d / "meta.json").write_text(json.dumps(meta))
    (d / "index.tsx").write_text("export default {};\n")
    return meta


def test_load_scenes_sorted_and_valid(root):
    scene(root, "Beta", id="Beta")
    scene(root, "Alpha")
    assert [m["id"] for m in load_scenes(root)] == ["Alpha", "Beta"]
    assert scene_key(load_scenes(root)[0]) == "scene/Alpha"


def test_load_scenes_empty(root):
    assert load_scenes(root) == []


@pytest.mark.parametrize("over,needle", [
    ({"ideaTypes": ["nope"]}, "idea type"),
    ({"ideaTypes": []}, "idea type"),
    ({"layouts": []}, "layouts"),
    ({"needs": ["video"]}, "needs"),
    ({"formats": ["vuong"]}, "formats"),
    ({"id": "Other"}, "folder"),
    ({"status": "accepted"}, "status"),
    ({"seconds": [7, 3]}, "seconds"),
    ({"example": {"layout": "ghost"}}, "example"),
    ({"layouts": [{"id": "a", "title": "A"}, {"id": "a", "title": "B"}], "example": {"layout": "a"}}, "layouts"),
    ({"layouts": [{"id": "a~b", "title": "A"}], "example": {"layout": "a~b"}}, "layouts ids"),
    ({"layouts": [{"id": "a/b", "title": "A"}], "example": {"layout": "a/b"}}, "layouts ids"),
])
def test_load_scenes_rejects(root, over, needle):
    scene(root, "Alpha", **over)
    with pytest.raises(ValueError, match=needle):
        load_scenes(root)


def test_load_scenes_rejects_bad_json(root):
    d = root / "studio/src/scenes/Alpha"
    d.mkdir()
    (d / "meta.json").write_text("{nope")
    with pytest.raises(ValueError, match="Alpha"):
        load_scenes(root)


def test_load_scenes_rejects_missing_component(root):
    scene(root, "Alpha")
    (root / "studio/src/scenes/Alpha/index.tsx").unlink()
    with pytest.raises(ValueError, match="index.tsx"):
        load_scenes(root)


def test_load_state_defaults(root):
    scene(root, "Alpha")
    st = load_state(root)
    assert st["likedRecipes"] == []
    assert st["templates"]["Alpha"] == {"status": "pending", "origin": "seed", "reason": "", "at": ""}
    (root / "scene-library.json").write_text(json.dumps({"templates": {"Alpha": {"status": "accepted", "at": "2026-12-14"}}, "likedRecipes": ["r1"]}))
    st = load_state(root)
    assert st["templates"]["Alpha"] == {"status": "accepted", "origin": "seed", "reason": "", "at": "2026-12-14"}
    assert st["likedRecipes"] == ["r1"]


def test_load_state_rejects_bad_status(root):
    scene(root, "Alpha")
    (root / "scene-library.json").write_text(json.dumps({"templates": {"Alpha": {"status": "maybe"}}}))
    with pytest.raises(ValueError, match="status"):
        load_state(root)


@pytest.mark.parametrize("raw", ["[]", '"x"', '{"templates": [1]}', '{"likedRecipes": 5}', '{"likedRecipes": "r1"}'])
def test_load_state_rejects_wrong_shape(root, raw):
    (root / "scene-library.json").write_text(raw)
    with pytest.raises(ValueError, match="scene-library.json"):
        load_state(root)


def test_load_state_does_not_alter_the_file_view(root):
    scene(root, "Alpha")
    (root / "scene-library.json").write_text(json.dumps({"templates": {}, "likedRecipes": []}))
    load_state(root)
    assert json.loads((root / "scene-library.json").read_text()) == {"templates": {}, "likedRecipes": []}


def test_usable(root):
    scene(root, "Alpha")
    st = lambda **e: {"templates": {"Alpha": e}}  # noqa: E731
    assert usable("Alpha", st(status="accepted", origin="p1"), "p2")
    assert usable("Alpha", st(status="pending", origin="seed"), "p2")
    assert usable("Alpha", {"templates": {}}, "p2")  # no entry = pending seed
    assert usable("Alpha", st(status="pending", origin="p2"), "p2")
    assert not usable("Alpha", st(status="pending", origin="p1"), "p2")
    assert not usable("Alpha", st(status="rejected", origin="seed"), "p2")
    assert not usable("Alpha", st(status="rejected", origin="p2"), "p2")


def test_root_slug_variant_resolves_to_root(tmp_path):
    main, var, odd = tmp_path / "projects/main", tmp_path / "projects/main-b", tmp_path / "projects/odd"
    for d in (main, var, odd):
        d.mkdir(parents=True)
    (var / "variant.json").write_text(json.dumps({"root": "main"}))
    (odd / "variant.json").write_text("{nope")
    assert root_slug(main) == "main" and root_slug(var) == "main" and root_slug(odd) == "odd"


def test_write_scenes_index(root):
    assert write_scenes_index(root) is True
    out = root / "studio/src/scenes/index.ts"
    assert "SCENES: Record<string, MotionDef> = {\n};" in out.read_text()
    assert write_scenes_index(root) is False
    scene(root, "Beta", id="Beta")
    scene(root, "Alpha")
    assert write_scenes_index(root) is True
    text = out.read_text()
    assert "import v0 from './Alpha';" in text and "import m1 from './Beta/meta.json';" in text
    assert "'scene/Alpha': {...v0, title: m0.title, description: m0.useWhen}," in text and "'scene/Beta': {...v1," in text
    assert "generated by tools/reel/scenes_index.py" in text
    meta = json.loads((root / "studio/src/motion-meta.json").read_text())
    assert {"name": "Alpha", "ownsExit": False, "slug": "scene"} in meta
    assert write_scenes_index(root) is False


@pytest.mark.parametrize("src,what", [
    ("<div style={{color: '#1E3A8A'}} />", "hex"),
    ("const c = \"#fff\";", "hex"),
    ("<div style={{fontFamily: 'Be Vietnam Pro'}} />", "fontFamily"),
    ("<p fontFamily=\"Arial\" />", "fontFamily"),
    ("import {RADIUS} from '../../motion/style';", "motion/style"),
])
def test_lint_scene_source_flags(src, what):
    assert any(what in found for found in lint_scene_source(src))


def test_lint_scene_source_allows_style_tokens():
    assert lint_scene_source("const s = useStyle();\n<div style={{color: s.color.ink, fontFamily: s.font.display}}>#1</div>\n"
                             "import {choice} from '../../motion/schema';") == []


def test_index_and_motion_meta_follow_folders_even_with_a_broken_meta(root):
    # registry (scenes/index.ts) and motion-meta.json always list the same folders; a broken meta.json never raises here
    from reel.videos_index import load_motion_meta, motion_key
    scene(root, "Alpha")
    scene(root, "Broken", id="Broken", ideaTypes=["nope"])
    assert write_scenes_index(root) is True
    text = (root / "studio/src/scenes/index.ts").read_text()
    assert "'scene/Alpha'" in text and "'scene/Broken'" in text
    assert {motion_key(e) for e in load_motion_meta(root)} == {"scene/Alpha", "scene/Broken"}
    with pytest.raises(ValueError, match="Broken"):
        load_scenes(root)
    shutil.rmtree(root / "studio/src/scenes/Alpha")
    (root / "studio/src/scenes/Broken/meta.json").unlink()  # a folder without meta.json is in neither
    assert write_scenes_index(root) is True
    assert "import" not in (root / "studio/src/scenes/index.ts").read_text().split("MotionDef} from")[1]
    assert load_motion_meta(root) == []


def test_real_scene_templates_are_valid():
    metas = load_scenes(REAL)
    sources = sorted((REAL / "studio/src/scenes").glob("*/index.tsx"))
    assert [f.parent.name for f in sources] == [m["id"] for m in metas]  # no component folder without a meta.json
    for f in sorted((REAL / "studio/src/scenes").rglob("*.tsx")):  # shared helpers follow the same token rule as templates
        found = lint_scene_source(f.read_text(encoding="utf-8"))
        assert found == [], f"{f.relative_to(REAL)}: {found}"
    for m in metas:
        src = (REAL / "studio/src/scenes" / m["id"] / "index.tsx").read_text(encoding="utf-8")
        for lay in m["layouts"]:  # the zod layout choice covers every layout id of meta.json
            assert f"'{lay['id']}'" in src, f"scene template {m['id']}: layout {lay['id']} missing from index.tsx"
    assert json.loads((REAL / "scene-library.json").read_text()).keys() == {"templates", "likedRecipes"}


def test_real_scene_index_and_meta_are_current(tmp_path):
    # the generated registry and motion-meta.json in the repo match what the sources produce now
    from reel.scenes_index import _index_text
    from reel.videos_index import load_motion_meta, motion_key
    ids = [m["id"] for m in load_scenes(REAL)]
    assert (REAL / "studio/src/scenes/index.ts").read_text(encoding="utf-8") == _index_text(ids), \
        "stale studio/src/scenes/index.ts: run 'cd tools && python3 -m reel.scenes_index'"
    assert {f"scene/{i}" for i in ids} <= {motion_key(e) for e in load_motion_meta(REAL)}


def test_real_styles_list():
    styles = json.loads((REAL / "studio/src/styles/styles.json").read_text(encoding="utf-8"))
    assert styles and len({s["id"] for s in styles}) == len(styles)
    index = (REAL / "studio/src/styles/index.ts").read_text(encoding="utf-8")
    for s in styles:
        assert set(s) == {"id", "title", "description", "defaultFor"} and set(s["defaultFor"]) <= {"ad", "knowledge"}
        assert SLUG.match(s["id"])  # the id is part of a preview clip's file name
        assert (REAL / "studio/src/styles" / f"{s['id']}.ts").is_file()
        assert re.search(rf"STYLES[^=]*=\s*\{{[^}}]*\b{s['id']}\b", index), f"style {s['id']} is not in STYLES"
    default = re.search(r"DEFAULT_STYLE = '([^']+)'", index).group(1)
    assert default in {s["id"] for s in styles}

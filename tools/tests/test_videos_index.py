import json

from reel.validate import validate
from reel.videos_index import write_videos_index


def video(root, slug, *names):
    d = root / "studio/src/videos" / slug
    d.mkdir(parents=True)
    body = "".join(f"  {n}: defineMotion({{}}),\n" for n in names)
    (d / "index.ts").write_text(f"export const MOTION = {{\n{body}}};\n")


def out(root):
    return (root / "studio/src/videos/index.ts").read_text()


def test_empty(tmp_path):
    write_videos_index(tmp_path)
    assert "VIDEO_MOTION: Record<string, MotionDef> = {\n};" in out(tmp_path)


def test_two_videos_same_name(tmp_path):
    video(tmp_path, "a", "Map")
    video(tmp_path, "b", "Map")
    write_videos_index(tmp_path)
    assert "'a/Map': v0.Map" in out(tmp_path) and "'b/Map': v1.Map" in out(tmp_path)


def test_idempotent(tmp_path):
    video(tmp_path, "a", "Map")
    assert write_videos_index(tmp_path) is True
    assert write_videos_index(tmp_path) is False


def test_per_slug_index(tmp_path):
    video(tmp_path, "a", "Map")
    video(tmp_path, "b", "Map", "Pin")
    write_videos_index(tmp_path)
    by = tmp_path / "studio/src/videos/.by-slug"
    b = (by / "b.ts").read_text()
    assert "from '../b'" in b and "'b/Map': v0.Map" in b and "'b/Pin': v0.Pin" in b
    assert "'../a'" not in b and "a/Map" not in b
    assert "from '../../motion/schema'" in b
    assert "import {MOTION" not in (by / ".none.ts").read_text()
    assert "from './a'" in out(tmp_path) and "from '../motion/schema'" in out(tmp_path)  # full index keeps its form
    (tmp_path / "studio/src/videos/b/index.ts").unlink()
    (tmp_path / "studio/src/videos/b").rmdir()
    assert write_videos_index(tmp_path) is True
    assert sorted(p.name for p in by.iterdir()) == [".none.ts", "a.ts"]


def test_validate_missing(tmp_path, cfg):
    for d in ["studio/src/templates/fast-cut", "brands/demo"]:
        (tmp_path / d).mkdir(parents=True)
    (tmp_path / "brands/demo/brand.json").write_text("{}")
    video(tmp_path, "x", "Yes")
    sb = lambda c: {"scenes": [{"id": "s1", "duration": 2, "motion": [{"component": c}]}]}
    assert not any("x/" in e for e in validate(sb("x/Yes"), cfg, tmp_path))
    assert any("x/Nope" in e for e in validate(sb("x/Nope"), cfg, tmp_path))


def test_motion_meta_file(tmp_path):
    (tmp_path / "studio/src/motion").mkdir(parents=True)
    (tmp_path / "studio/src/motion/registry.ts").write_text(
        "export const M = {\n  A: defineMotion({component: A, title: 'a'}),\n  B: defineMotion({component: B, ownsExit: true}),\n};\n")
    video(tmp_path, "x", "Map")
    write_videos_index(tmp_path)
    assert json.loads((tmp_path / "studio/src/motion-meta.json").read_text()) == [
        {"name": "A", "ownsExit": False, "slug": None}, {"name": "B", "ownsExit": True, "slug": None},
        {"name": "Map", "ownsExit": False, "slug": "x"}]


def test_motion_meta_covers_scene_templates(tmp_path):
    from reel.videos_index import load_motion_meta, motion_key
    (tmp_path / "studio/src/scenes/Alpha").mkdir(parents=True)
    (tmp_path / "studio/src/scenes/Alpha/index.tsx").write_text("export default defineScene({ownsExit: true});\n")
    (tmp_path / "studio/src/scenes/Plain").mkdir()
    (tmp_path / "studio/src/scenes/Plain/index.tsx").write_text("export default defineScene({});\n")
    (tmp_path / "studio/src/scenes/NoIndex").mkdir()
    (tmp_path / "studio/src/scenes/NoIndex/meta.json").write_text("{}")
    (tmp_path / "studio/src/scenes/NoMeta").mkdir()  # not registered in scenes/index.ts either
    (tmp_path / "studio/src/scenes/NoMeta/index.tsx").write_text("export default defineScene({});\n")
    for n in ("Alpha", "Plain"):
        (tmp_path / "studio/src/scenes" / n / "meta.json").write_text("{}")
    write_videos_index(tmp_path)
    meta = load_motion_meta(tmp_path)
    assert {motion_key(e): e["ownsExit"] for e in meta} == {"scene/Alpha": True, "scene/Plain": False}

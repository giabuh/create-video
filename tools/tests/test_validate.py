import json

import pytest

from reel.validate import check, lint_say, migrate, validate


@pytest.fixture
def root(tmp_path):
    for d in ["studio/src/templates/fast-cut", "studio/src/motion", "brands/demo", "voices", "library", "music"]:
        (tmp_path / d).mkdir(parents=True, exist_ok=True)
    for f in ["studio/src/motion/CountUp.tsx", "brands/demo/brand.json", "voices/phuong-short.wav",
              "voices/vy-short.wav", "library/a.mp4", "music/m.mp3"]:
        (tmp_path / f).write_bytes(b"x")
    (tmp_path / "studio/src/motion-meta.json").write_text(json.dumps(
        [{"name": n, "ownsExit": False, "slug": None} for n in ("CountUp", "BarChart", "LineChart", "Headline")]))
    return tmp_path


GOOD = [
    {"id": "s1", "say": "Xin chào", "media": [{"src": "a.mp4"}]},
    {"id": "s2", "duration": 2, "motion": [{"component": "CountUp", "props": {}}]},
]


def test_good_storyboard(root, cfg):
    assert validate({"scenes": GOOD, "music": {"file": "m.mp3"}}, cfg, root) == []


def test_reports_all_errors_at_once(root, cfg):
    sb = {"music": {"file": "nope.mp3"}, "scenes": [
        {"id": "s1", "say": "  ", "media": [{"src": "missing.mp4", "effect": "spin"}]},
        {"id": "s1", "motion": [{"component": "Nope"}]},
        {"say": "hi", "voice": "ghost", "media": [{"src": "a.mp4"}], "transition": "spin"},
        {"id": "s4", "overlay": {"text": "X", "position": "left"}},
    ]}
    text = "\n".join(validate(sb, cfg, root))
    for needle in ["music/nope.mp3", "s1: 'say' is empty", "library/missing.mp4", "effect 'spin'",
                   "s1: duplicate id", "'Nope'", "#3: missing id", "voice 'ghost'", "transition 'spin'",
                   "s4: needs 'media' or 'motion'", "s4: silent scene needs 'duration'", "position 'left'"]:
        assert needle in text, needle


def test_glitch_effect_accepted(root, cfg):
    sb = {"scenes": [{"id": "s1", "say": "x", "media": [{"src": "a.mp4", "effect": "glitch"}]}]}
    assert validate(sb, cfg, root) == []


def test_missing_template_and_brand(root, cfg):
    errs = validate({"template": "x", "brand": "y", "scenes": GOOD}, cfg, root)
    assert any("templates/x" in e for e in errs) and any("brands/y" in e for e in errs)


def test_speed_out_of_range(root, cfg):
    assert any("speed" in e for e in validate({"tts": {"speed": 3}, "scenes": GOOD}, cfg, root))


def test_missing_voice_ref(root, cfg):
    (root / "voices/phuong-short.wav").unlink()
    assert any("voices/phuong-short.wav" in e for e in validate({"scenes": GOOD}, cfg, root))


def test_empty_scenes(root, cfg):
    assert validate({"scenes": []}, cfg, root) == ["scenes: storyboard has no scenes"]


def test_motion_placement_and_loudness(root, cfg):
    cfg["tts"]["loudness"] = -50
    sb = {"scenes": [{"id": "s1", "say": "x", "media": [{"src": "a.mp4"}],
                      "motion": [{"component": "CountUp", "position": "left", "backdrop": "blur", "scale": 5}]}]}
    text = "\n".join(validate(sb, cfg, root))
    for needle in ["motion position 'left'", "motion backdrop 'blur'", "motion scale 5", "loudness -50"]:
        assert needle in text, needle


def test_flexible_layers_and_track(root, cfg):
    sb = {"scenes": [
        {"id": "s1", "duration": 2, "media": [{"src": "a.mp4"}], "motion": [
            {"component": "CountUp", "position": "free", "enter": "spin", "keyframes": [{"x": 3}], "colors": {"glow": "#fff"}, "at": "x"}]},
    ], "motion": [{"component": "CountUp", "start": {"scene": "nope"}, "end": "later", "box": {"x": 0, "y": 0, "w": 0, "h": 5}}]}
    text = "\n".join(validate(sb, cfg, root))
    for needle in ["needs a box", "enter must be", "keyframes must be", "colors may override", "at needs a spoken scene",
                   "track[0].start: unknown scene 'nope'", "track[0].end: seconds", "track[0]: box must be"]:
        assert needle in text, needle
    ok = {"scenes": [{"id": "s1", "say": "xin chào", "media": [{"src": "a.mp4"}], "motion": [
        {"component": "CountUp", "box": {"x": 5, "y": 5, "w": 40, "h": 20}, "enter": {"type": "pop", "duration": 0.4},
         "keyframes": [{"t": 0, "x": 0}, {"t": 1, "x": 5, "rotate": 10}], "at": {"word": "chào", "offset": -0.1}}]}],
          "motion": [{"component": "CountUp", "start": {"scene": "s1", "at": "xin"}, "end": "video"}]}
    assert validate(ok, cfg, root) == []


def test_brand_color_keys_accepted(root, cfg):
    sb = {"scenes": [{"id": "s1", "say": "x", "media": [{"src": "a.mp4"}],
                      "motion": [{"component": "CountUp", "colors": {"accent2": "#f00", "surface": "#fff"}}]}]}
    assert "colors may override" not in "\n".join(validate(sb, cfg, root))


def test_sfx_field_types(root, cfg):
    ok = [{"id": "s1", "say": "x", "media": [{"src": "a.mp4"}], "sfx": None,
           "motion": [{"component": "CountUp", "sfx": "whoosh-nope.mp3"}]}]
    assert validate({"scenes": ok}, cfg, root) == []
    bad = [{"id": "s1", "say": "x", "media": [{"src": "a.mp4"}], "sfx": 3,
            "motion": [{"component": "CountUp", "sfx": ["x"]}]}]
    errs = validate({"scenes": bad}, cfg, root)
    assert len([e for e in errs if "sfx" in e]) == 2


def test_chart_requires_source(root, cfg):
    (root / "studio/src/motion/BarChart.tsx").write_bytes(b"x")
    (root / "studio/src/motion/LineChart.tsx").write_bytes(b"x")
    bad = {"scenes": [{"id": "s1", "duration": 2, "motion": [
        {"component": "BarChart", "props": {"bars": ["a | 1"]}},
        {"component": "LineChart", "props": {"source": "  "}}]}],
        "motion": [{"component": "BarChart"}]}
    errs = validate(bad, cfg, root)
    assert "s1: motion[0] BarChart: props.source is required (Nguồn số liệu)" in errs
    assert "s1: motion[1] LineChart: props.source is required (Nguồn số liệu)" in errs
    assert "motion track[0] BarChart: props.source is required (Nguồn số liệu)" in errs
    ok = {"scenes": [{"id": "s1", "duration": 2, "motion": [
        {"component": "BarChart", "props": {"source": "GSO 2024"}}]}]}
    assert validate(ok, cfg, root) == []


def test_bg_must_be_light_or_dark(root, cfg):
    ok = {"scenes": [{"id": "s1", "duration": 2, "bg": "light", "motion": [{"component": "CountUp", "props": {}}]}]}
    assert validate(ok, cfg, root) == []
    ok["scenes"][0]["bg"] = "blue"
    assert any("bg 'blue'" in e for e in validate(ok, cfg, root))


def test_story_allows_text_card_scene_without_media(root, cfg):
    (root / "studio/src/templates/story").mkdir()
    sb = {"template": "story", "music": {"file": "m.mp3"}, "scenes": [{"id": "s1", "say": "Xin chào"}]}
    assert validate(sb, cfg, root) == []
    assert "s1: needs 'media' or 'motion'" in validate({**sb, "template": "fast-cut"}, cfg, root)


def test_media_frame_must_be_full_or_card(root, cfg):
    ok = {"scenes": [{"id": "s1", "say": "x", "media": [{"src": "a.mp4", "frame": "card"}]}]}
    assert not any("frame" in e for e in validate(ok, cfg, root))
    bad = {"scenes": [{"id": "s1", "say": "x", "media": [{"src": "a.mp4", "frame": "round"}]}]}
    assert any("frame 'round'" in e for e in validate(bad, cfg, root))


def test_punch(root, cfg):
    def run(punch):
        return validate({"scenes": [{"id": "s1", "say": "x", "caption": "Chỉ 87% học viên.", "punch": punch,
                                     "media": [{"src": "a.mp4"}]}]}, cfg, root)
    assert run(["87%", "học VIÊN"]) == []
    assert any("punch '8' is not in the caption" in e for e in run(["8"]))
    assert any("non-empty strings" in e for e in run(["", "x"])) and any("non-empty strings" in e for e in run("87%"))


def test_collage_layout(root, cfg):
    (root / "studio/src/templates/story").mkdir()
    m = [{"src": "a.mp4"}, {"src": "a.mp4"}]
    sb = {"template": "story", "music": {"file": "m.mp3"}, "scenes": [{"id": "s1", "say": "x", "layout": "collage", "media": m}]}
    assert validate(sb, cfg, root) == []
    sb["scenes"][0]["media"] = m[:1]
    assert any("needs 2-4 media" in e for e in validate(sb, cfg, root))
    sb["scenes"][0]["media"] = m * 3
    assert any("needs 2-4 media" in e for e in validate(sb, cfg, root))
    sb["scenes"][0].update(media=m, layout="grid")
    assert any("layout 'grid'" in e for e in validate(sb, cfg, root))
    sb["scenes"][0]["layout"] = "collage"
    assert any("only for the story template" in e for e in validate({**sb, "template": "fast-cut"}, cfg, root))


def test_new_transitions_mix_and_leak(root, cfg):
    def errs(**kw):
        return validate({"scenes": [{"id": "s1", "say": "x", "media": [{"src": "a.mp4"}], **kw}]}, cfg, root)
    for t in ["push", "cube", "wipe", "flip", "clockWipe", "mix"]:
        assert errs(transition=t) == [], t
    for t in ["push", "cube", "wipe", "flip", "clockWipe", "mix"]:
        assert any("mediaTransition" in e for e in errs(mediaTransition=t)), t
    assert errs(mediaTransition="slide") == []
    assert errs(leak=True) == []
    assert any("leak" in e for e in errs(leak="yes"))


def test_validate_platform_unknown(root, cfg):
    errs = validate({"platform": "nope", "scenes": GOOD}, cfg, root)
    assert len(errs) == 1 and "platform" in errs[0]
    assert validate({"platform": "reels", "scenes": GOOD}, cfg, root) == []


def test_validate_audit_allow(root, cfg):
    ok = {"scenes": GOOD, "audit": {"allow": [{"rule": "text_load", "match": "abc", "reason": "short list"}]}}
    assert validate(ok, cfg, root) == []
    no_reason = {"scenes": GOOD, "audit": {"allow": [{"rule": "text_load", "match": "abc"}]}}
    errs1 = validate(no_reason, cfg, root)
    assert errs1 and all("audit.allow" in e for e in errs1)
    empty_match = {"scenes": GOOD, "audit": {"allow": [{"rule": "text_load", "match": "  ", "reason": "ok"}]}}
    errs2 = validate(empty_match, cfg, root)
    assert errs2 and all("audit.allow" in e for e in errs2)


def test_validate_free_rejects_cta(root, cfg):
    (root / "studio/src/templates/free").mkdir(parents=True, exist_ok=True)
    sb = {"template": "free", "scenes": GOOD, "cta": {"title": "Đăng ký"}}
    errs = validate(sb, cfg, root)
    assert any("design the CTA as a scene" in e for e in errs)
    assert validate({"template": "free", "scenes": GOOD}, cfg, root) == []


def test_validate_prop_media_missing(root, cfg):
    import json
    (root / "library/media-index.json").write_text(json.dumps({"known.jpg": {"type": "image", "width": 100, "height": 100}}))
    bad = {"scenes": [{"id": "s1", "duration": 2, "motion": [{"component": "CountUp", "props": {"photo": "missing.jpg"}}]}]}
    errs = validate(bad, cfg, root)
    assert any('media "missing.jpg" is not in the library' in e for e in errs)
    ok = {"scenes": [{"id": "s1", "duration": 2, "motion": [{"component": "CountUp", "props": {"photo": "known.jpg"}}]}]}
    assert validate(ok, cfg, root) == []


def test_validate_web_media_in_scene_media(root, cfg):
    import json
    (root / "library/web.jpg").write_bytes(b"x")
    (root / "library/media-index.json").write_text(json.dumps({
        "web.jpg": {"type": "image", "width": 800, "height": 600, "source_url": "https://commons.wikimedia.org/a", "author": "A", "license": "CC0"},
    }))
    sb = {"scenes": [{"id": "s1", "duration": 2, "media": [{"src": "web.jpg"}]}]}
    errs = validate(sb, cfg, root)
    assert any("web-sourced media must be placed with the kit Footage primitive (it draws the credit)" in e for e in errs)


def test_lint_say_warns():
    w = lint_say({"scenes": [
        {"id": "a", "say": "Giá 999K"}, {"id": "b", "say": "học Zalo"}, {"id": "c", "say": "tăng 50%"},
        {"id": "d", "say": "Xin chào các bạn, khuyến nghị ngày mai", "caption": "Giá 999K 50%"}]})
    assert [x.split(":")[0] for x in w] == ["a", "a", "b", "c", "c"]
    assert "Zalo" in w[2] and "học" not in w[2]


def test_migrate():
    assert migrate({"scenes": []})["schemaVersion"] == 1
    assert migrate({"schemaVersion": 1, "scenes": []}) == {"schemaVersion": 1, "scenes": []}


def test_check_unknown_component_and_ok(root, cfg):
    bad = check({"scenes": [{"id": "s1", "duration": 2, "motion": [{"component": "Nope"}]}]}, cfg, root)
    assert any("Nope" in e for e in bad["errors"])
    assert check({"scenes": GOOD}, cfg, root) == {"errors": [], "warnings": []}


def test_lint_exempts_brand_pronounce_table(root, cfg):
    sb = {"scenes": [{"id": "s1", "say": "học Zalo", "media": [{"src": "a.mp4"}]}]}
    assert any("Zalo" in w for w in check(sb, cfg, root)["warnings"])
    (root / "brands/demo/pronounce.md").write_text("| viết | đọc |\n|---|---|\n| Zalo | da lô |\n", encoding="utf-8")
    assert check(sb, cfg, root)["warnings"] == []


def test_lint_say_nfc_normalizes():
    import unicodedata
    assert lint_say({"scenes": [{"id": "a", "say": unicodedata.normalize("NFD", "Xin chào các bạn")}]}) == []


def _scene_root(root, state=None):
    import shutil
    from pathlib import Path
    d = root / "studio/src/scenes/Alpha"
    d.mkdir(parents=True)
    shutil.copy(Path(__file__).resolve().parents[2] / "studio/src/scenes/idea-types.json", root / "studio/src/scenes/idea-types.json")
    (d / "meta.json").write_text(json.dumps({
        "id": "Alpha", "title": "T", "ideaTypes": ["opening"], "useWhen": "x", "avoidWhen": "y", "needs": ["none"],
        "formats": ["doc"], "seconds": [3, 7], "layouts": [{"id": "low", "title": "L"}], "example": {"layout": "low"}}))
    (d / "index.tsx").write_text("export default defineScene({});\n")
    (root / "studio/src/motion-meta.json").write_text(json.dumps([{"name": "Alpha", "ownsExit": False, "slug": "scene"}]))
    if state is not None:
        (root / "scene-library.json").write_text(json.dumps({"templates": {"Alpha": state}, "likedRecipes": []}))
    (root / "projects/p1").mkdir(parents=True)
    (root / "projects/p1-b").mkdir(parents=True)
    (root / "projects/p1-b/variant.json").write_text(json.dumps({"root": "p1"}))
    return {"scenes": [{"id": "s1", "duration": 2, "motion": [{"component": "scene/Alpha", "props": {"layout": "low"}}]}]}


def test_scene_template_pending_foreign_is_error(root, cfg):
    sb = _scene_root(root, {"status": "pending", "origin": "other"})
    errs = validate(sb, cfg, root, project=root / "projects/p1")
    assert any("scene/Alpha" in e and "other" in e for e in errs)
    assert not any("scene/Alpha" in e for e in validate(sb, cfg, root, project=root / "projects/other"))


@pytest.mark.parametrize("state", [None, {"status": "accepted", "origin": "other"}, {"status": "pending", "origin": "seed"},
                                    {"status": "pending", "origin": "p1"}])
def test_scene_template_usable_is_ok(root, cfg, state):
    sb = _scene_root(root, state)
    assert validate(sb, cfg, root, project=root / "projects/p1") == []
    assert validate(sb, cfg, root, project=root / "projects/p1-b") == []  # a variant resolves to its root


def test_scene_template_rejected_is_warning(root, cfg):
    sb = _scene_root(root, {"status": "rejected", "origin": "seed"})
    assert validate(sb, cfg, root, project=root / "projects/p1") == []
    r = check(sb, cfg, root, project=root / "projects/p1")
    assert r["errors"] == [] and len([w for w in r["warnings"] if "scene/Alpha" in w]) == 1
    warns = []  # the prepare path: validate() hands the warning over too
    assert validate(sb, cfg, root, root / "projects/p1", warns) == [] and len(warns) == 1 and "rejected" in warns[0]


@pytest.mark.parametrize("raw", ["[]", "{nope", '{"templates": {"Alpha": {"status": "maybe"}}}'])
def test_broken_scene_library_is_an_error_only_for_storyboards_with_scene_layers(root, cfg, raw):
    sb = _scene_root(root)
    (root / "scene-library.json").write_text(raw)
    errs = validate(sb, cfg, root, project=root / "projects/p1")
    assert len(errs) == 1 and errs[0].startswith("scene library: ")
    assert not any("scene library" in e for e in validate({"scenes": GOOD}, cfg, root, project=root / "projects/p1"))


def test_broken_scene_meta_is_an_error_only_for_storyboards_with_scene_layers(root, cfg):
    sb = _scene_root(root)
    (root / "studio/src/scenes/Alpha/meta.json").write_text("{nope")
    errs = validate(sb, cfg, root, project=root / "projects/p1")
    assert len(errs) == 1 and errs[0].startswith("scene library: ") and "Alpha" in errs[0]
    assert not any("scene library" in e for e in validate({"scenes": GOOD}, cfg, root, project=root / "projects/p1"))


def test_video_style_unknown_is_error(root, cfg):
    (root / "studio/src/styles").mkdir(parents=True)
    (root / "studio/src/styles/styles.json").write_text(json.dumps([{"id": "base", "title": "Base", "description": "d", "defaultFor": []}]))
    ok = {"scenes": GOOD, "videoStyle": "base"}
    assert validate(ok, cfg, root) == []
    errs = validate({**ok, "videoStyle": "ghost"}, cfg, root)
    assert len(errs) == 1 and "videoStyle" in errs[0] and "ghost" in errs[0]
    assert any("videoStyle" in e for e in validate({**ok, "videoStyle": 3}, cfg, root))
    assert validate({"scenes": GOOD}, cfg, root) == []

import json
from pathlib import Path

import pytest

from reel import pipeline

ROOT = Path(__file__).resolve().parents[2]


@pytest.fixture
def proj(tmp_path, monkeypatch, approve_script):
    """A throwaway repo root with config, brand, a template dir and one project."""
    root = tmp_path
    (root / "studio/src/templates/free").mkdir(parents=True)
    (root / "brands/demo").mkdir(parents=True)
    (root / "voices").mkdir()
    (root / "voices/phuong-short.wav").write_bytes(b"ref")
    (root / "library").mkdir()
    (root / "library/a.jpg").write_bytes(b"x")
    cfg = json.loads((ROOT / "config.json").read_text(encoding="utf-8"))
    (root / "config.json").write_text(json.dumps(cfg), encoding="utf-8")
    (root / "brands/demo/brand.json").write_text((ROOT / "brands/demo/brand.json").read_text(encoding="utf-8"), encoding="utf-8")
    p = root / "projects/p1"
    p.mkdir(parents=True)
    sb = {"scenes": [
        {"id": "s1", "say": "Xin chào các bạn", "caption": "Xin chào", "media": [{"src": "a.jpg"}]},
        {"id": "s2", "duration": 2, "media": [{"src": "a.jpg"}]},
    ]}
    (p / "storyboard.json").write_text(json.dumps(sb, ensure_ascii=False), encoding="utf-8")
    approve_script(p)
    monkeypatch.setattr(pipeline, "ROOT", root)
    monkeypatch.setattr(pipeline, "probe_duration", lambda path: 1.5)
    return p


def fake_synth(calls):
    """Stand-in for synth_to_file (voice auditions)."""
    def synth(model, say, ref, tts, out):
        calls.append(say)
        Path(out).parent.mkdir(parents=True, exist_ok=True)
        Path(out).write_bytes(b"wav")
        return 1.5
    return synth


def fake_raw(proj, monkeypatch, seeds):
    """Stand-ins for synth_raw + postprocess (no model, no ffmpeg); records the seed of every take."""
    def synth_raw(model, say, ref, tts, raw, seed=None):
        seeds.append((say, seed))
        Path(raw).write_bytes(b"wav")
    monkeypatch.setattr(pipeline, "synth_raw", synth_raw)
    monkeypatch.setattr(pipeline, "postprocess", lambda src, dst, tts: Path(dst).write_bytes(Path(src).read_bytes()))


def test_preview_marks_unsynthesized_scenes_stale_and_keeps_timings(proj, monkeypatch):
    monkeypatch.setattr(pipeline, "synth_to_file", lambda *a: pytest.fail("preview must not synthesize"))
    (proj / "timings.json").write_text(json.dumps({"scenes": {"s1": {"duration": 2.2}}, "totalSeconds": 0}), encoding="utf-8")
    before = (proj / "timings.json").read_text(encoding="utf-8")
    res = pipeline.prepare(proj, get_model=lambda: pytest.fail("no model in preview"), synth=False)
    assert res["ok"] and res["stale"] == ["s1"]
    props = json.loads((proj / "render-props.json").read_text(encoding="utf-8"))
    s1 = props["scenes"][0]
    assert s1["voice"] is None and s1["duration"] == pytest.approx(2.2 + 0.3)  # old duration + pauseAfter
    assert (proj / "timings.json").read_text(encoding="utf-8") == before


def test_preview_estimates_duration_without_old_timings(proj, monkeypatch):
    res = pipeline.prepare(proj, synth=False)
    s1 = json.loads((proj / "render-props.json").read_text(encoding="utf-8"))["scenes"][0]
    assert res["stale"] == ["s1"]
    assert s1["duration"] == pytest.approx(len("Xin chào các bạn") / pipeline.CHARS_PER_SECOND + 0.3, abs=1e-3)
    assert not (proj / "timings.json").exists()


def test_synth_writes_audio_timings_and_reports_progress(proj, monkeypatch):
    calls, progress = [], []
    fake_raw(proj, monkeypatch, calls)
    res = pipeline.prepare(proj, get_model=lambda: "model", synth=True, on_progress=lambda d, t, s: progress.append((d, t, s)))
    assert res["ok"] and res["stale"] == [] and [c[0] for c in calls] == ["Xin chào các bạn"] and res["warnings"] == []
    assert progress == [(0, 1, "s1"), (1, 1, "s1")]
    assert "mix" not in res and "target" not in res
    assert "mix" not in json.loads((proj / "timings.json").read_text(encoding="utf-8"))
    t = json.loads((proj / "timings.json").read_text(encoding="utf-8"))
    assert t["scenes"]["s1"]["duration"] == 1.5 and t["scenes"]["s2"] == {"duration": 2.0}
    # second run is fully cached: preview now has no stale scenes
    assert pipeline.prepare(proj, synth=False)["stale"] == []


def test_validation_errors_are_returned_not_raised(proj):
    sb = json.loads((proj / "storyboard.json").read_text(encoding="utf-8"))
    sb["scenes"][0]["media"] = [{"src": "missing.mp4"}]
    (proj / "storyboard.json").write_text(json.dumps(sb), encoding="utf-8")
    res = pipeline.prepare(proj, synth=False)
    assert not res["ok"] and res["stage"] == "validate" and any("missing.mp4" in e for e in res["errors"])


def test_try_variants_writes_tries_json(proj, monkeypatch):
    calls = []
    monkeypatch.setattr(pipeline, "synth_to_file", fake_synth(calls))
    rep = pipeline.try_variants("model", "phuong", "Câu thử", [{"speed": 1.05}, {"temperature": 0.6, "ref": "voices/phuong-short.wav"}])
    assert list(rep["variants"]) == ["A", "B"] and rep["variants"]["A"]["tts"]["speed"] == 1.05
    saved = json.loads((pipeline.ROOT / "voices/tries/tries.json").read_text(encoding="utf-8"))
    assert saved == rep and calls == ["Câu thử", "Câu thử"]


def _anchor(proj, at):
    sb = json.loads((proj / "storyboard.json").read_text(encoding="utf-8"))
    (proj.parents[1] / "studio/src/motion").mkdir(parents=True, exist_ok=True)  # prepare regenerates motion-meta.json from the registry
    (proj.parents[1] / "studio/src/motion/registry.ts").write_text("export const M = {\n  Text: defineMotion({component: Text}),\n};\n")
    sb["scenes"][0]["motion"] = [{"component": "Text", "props": {"text": "x"}, "at": at}]
    (proj / "storyboard.json").write_text(json.dumps(sb, ensure_ascii=False), encoding="utf-8")


def test_anchor_resolves_with_the_estimate_when_whisper_is_missing(proj, monkeypatch):
    _anchor(proj, "các bạn")
    fake_raw(proj, monkeypatch, [])
    res = pipeline.prepare(proj, get_model=lambda: "model", synth=True)
    assert res["ok"] and res["words"] == {"s1": "estimate"}
    m = json.loads((proj / "render-props.json").read_text(encoding="utf-8"))["scenes"][0]["motion"][0]
    assert 0.5 < m["start"] < 1.5  # 'các bạn' is the second half of 'Xin chào các bạn' (1.5 s)


def test_unknown_anchor_word_is_reported_not_raised(proj, monkeypatch):
    _anchor(proj, "không có")
    res = pipeline.prepare(proj, synth=False)
    assert not res["ok"] and res["stage"] == "anchor" and "'không có' not found" in res["errors"][0]


def _asr(monkeypatch, texts):
    """whisper 'hears' texts[i] on the i-th take."""
    it = iter(texts)
    monkeypatch.setattr(pipeline, "whisper_ready", lambda *a: True)
    monkeypatch.setattr(pipeline, "whisper_words", lambda *a: [{"w": w, "start": 0.1 * i, "end": 0.1 * i + 0.1} for i, w in enumerate(next(it).split())])


def test_failed_takes_retry_with_new_seeds_then_pass(proj, monkeypatch):
    seeds = []
    fake_raw(proj, monkeypatch, seeds)
    _asr(monkeypatch, ["blah", "xin", "Xin chào các bạn"])
    res = pipeline.prepare(proj, get_model=lambda: "model", synth=True)
    assert res["ok"] and res["warnings"] == [] and len({s for _, s in seeds}) == 3
    assert any(p.name.endswith(".words.json") for p in (proj / "audio").iterdir())
    assert not list((proj / "audio").glob("*.try*"))
    seeds.clear()
    assert pipeline.prepare(proj, get_model=lambda: pytest.fail("cached"), synth=True)["ok"] and seeds == []


def test_all_takes_failing_keeps_best_with_warning(proj, monkeypatch):
    seeds = []
    fake_raw(proj, monkeypatch, seeds)
    _asr(monkeypatch, ["blah", "xin chào", "x"])
    res = pipeline.prepare(proj, get_model=lambda: "model", synth=True)
    assert res["ok"] and len(seeds) == 3 and res["warnings"] == ["s1: giọng đọc có thể sai, đã thử 3 lần"]
    assert len(list((proj / "audio").glob("*.raw.wav"))) == 1
    # the warning survives a cached rerun
    assert pipeline.prepare(proj, synth=True)["warnings"] == res["warnings"]


def test_post_param_change_reuses_raw_take_but_say_and_seed_resynthesize(proj, monkeypatch):
    seeds = []
    fake_raw(proj, monkeypatch, seeds)
    pipeline.prepare(proj, get_model=lambda: "model", synth=True)
    assert len(seeds) == 1
    sb = json.loads((proj / "storyboard.json").read_text(encoding="utf-8"))

    def edit_scene(**kw):
        sb["scenes"][0].update(kw)
        (proj / "storyboard.json").write_text(json.dumps(sb, ensure_ascii=False), encoding="utf-8")
        pipeline.prepare(proj, get_model=lambda: "model", synth=True)

    edit_scene(tts={"speed": 1.1}, pauseAfter=0.5)
    edit_scene(tts={"speed": 1.1, "loudness": -14})
    assert len(seeds) == 1
    edit_scene(tts={"seed": 7})
    assert len(seeds) == 2
    edit_scene(say="Xin chào các bạn nhé", tts={"seed": 7})
    assert len(seeds) == 3


def test_pronounce_table_is_applied_to_say_not_caption(proj, monkeypatch):
    (proj.parents[1] / "brands/demo/pronounce.md").write_text("| a | b |\n|---|---|\n| Zalo | da lô |\n", encoding="utf-8")
    sb = json.loads((proj / "storyboard.json").read_text(encoding="utf-8"))
    sb["scenes"][0].update(say="Nhắn Zalo nhé", caption="Nhắn Zalo")
    (proj / "storyboard.json").write_text(json.dumps(sb, ensure_ascii=False), encoding="utf-8")
    seeds = []
    fake_raw(proj, monkeypatch, seeds)
    pipeline.prepare(proj, get_model=lambda: "model", synth=True)
    assert seeds[0][0] == "Nhắn da lô nhé"
    assert json.loads((proj / "render-props.json").read_text(encoding="utf-8"))["scenes"][0]["captions"][0]["text"].startswith("Nhắn Zalo")


def test_legacy_keyed_clip_is_reused_without_synthesis(proj, monkeypatch):
    from reel.cache import legacy_key
    from reel.config import apply_template, load_json, resolve_scene_voice
    sb = load_json(proj / "storyboard.json")
    v = resolve_scene_voice(apply_template(load_json(pipeline.ROOT / "config.json"), sb), sb, sb["scenes"][0])
    lk = legacy_key(b"ref", "Xin chào các bạn", v["tts"])
    (proj / "audio").mkdir()
    (proj / "audio" / f"s1-{lk}.wav").write_bytes(b"old voice")
    monkeypatch.setattr(pipeline, "synth_raw", lambda *a, **k: pytest.fail("must not synthesize"))
    res = pipeline.prepare(proj, get_model=lambda: pytest.fail("no model"), synth=True)
    assert res["ok"] and res["stale"] == [] and res["warnings"] == []
    props = json.loads((proj / "render-props.json").read_text(encoding="utf-8"))
    assert f"s1-{lk}.wav" in json.dumps(props)
    assert [p.name for p in (proj / "audio").iterdir()] == [f"s1-{lk}.wav"]


def test_word_timings_follow_the_pronounced_audio_but_keep_say_words(proj, monkeypatch):
    (proj.parents[1] / "brands/demo/pronounce.md").write_text("| a | b |\n|---|---|\n| Zalo | da lô |\n", encoding="utf-8")
    sb = json.loads((proj / "storyboard.json").read_text(encoding="utf-8"))
    sb["scenes"][0].update(say="Nhắn Zalo nhé", caption="Nhắn Zalo")
    (proj / "storyboard.json").write_text(json.dumps(sb, ensure_ascii=False), encoding="utf-8")
    fake_raw(proj, monkeypatch, [])
    _asr(monkeypatch, ["Nhắn da lô nhé"])
    assert pipeline.prepare(proj, get_model=lambda: "model", synth=True)["ok"]
    f = next((proj / "audio").glob("*.words.json"))
    ws = json.loads(f.read_text(encoding="utf-8"))["words"]
    assert [w["w"] for w in ws] == ["Nhắn", "Zalo", "nhé"]
    assert (ws[1]["start"], ws[1]["end"]) == (0.1, 0.3) and ws[2]["start"] == 0.3  # Zalo spans "da lô"; nhé is not shifted


def test_synthesis_error_on_retry_keeps_best_earlier_take(proj, monkeypatch):
    seeds = []
    fake_raw(proj, monkeypatch, seeds)
    ok_synth = pipeline.synth_raw

    def flaky(model, say, ref, tts, raw, seed=None):
        if len(seeds) == 1:
            raise RuntimeError("gpu hiccup")
        ok_synth(model, say, ref, tts, raw, seed)
    monkeypatch.setattr(pipeline, "synth_raw", flaky)
    _asr(monkeypatch, ["blah"])
    res = pipeline.prepare(proj, get_model=lambda: "model", synth=True)
    assert res["ok"] and len(res["warnings"]) == 2 and "gpu hiccup" in res["warnings"][1]
    assert not list((proj / "audio").glob("*.try*"))


def test_synthesis_error_on_first_take_still_fails_the_scene(proj, monkeypatch):
    def boom(*a, **k):
        raise RuntimeError("no gpu")
    monkeypatch.setattr(pipeline, "synth_raw", boom)
    res = pipeline.prepare(proj, get_model=lambda: "model", synth=True)
    assert not res["ok"] and "no gpu" in res["errors"][0]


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


def test_music_sync_recomputes_after_voice_timing_changes_and_respects_manual_edits(proj, monkeypatch):
    fake_raw(proj, monkeypatch, [])
    music = proj.parents[1] / "music"
    music.mkdir()
    (music / "pulse.mp3").touch()
    sb = json.loads((proj / "storyboard.json").read_text())
    sb["music"] = {"file": "pulse.mp3"}
    sb["scenes"][0]["pauseAfter"] = .3
    grid = {"duration": 4, "beats": [.4 + i*.5 for i in range(8)], "bpm": 120, "usable": True, "confidence": .8}
    monkeypatch.setattr(pipeline.music_beats, "measure", lambda path: grid)

    def prepare(synth):
        (proj / "storyboard.json").write_text(json.dumps(sb))
        result = pipeline.prepare(proj, get_model=lambda: "model", synth=synth)
        assert result["ok"], result
        return json.loads((proj / "render-props.json").read_text())

    old = prepare(True)
    assert "offsetFrames" not in old["music"]
    sb["music"]["syncBeats"] = True
    current = prepare(False)
    assert current["scenes"] == old["scenes"]
    assert current["music"]["offsetFrames"] == 3
    assert current["scenes"][1]["start"] in current["music"]["beats"]
    sb["scenes"][0]["tts"] = {"speed": 1.1}
    monkeypatch.setattr(pipeline, "probe_duration", lambda path: 1.3)
    faster = prepare(True)
    assert faster["scenes"][1]["start"] == 1.6
    assert faster["music"]["offsetFrames"] == 9
    sb["music"].update(syncBeats=False, offset=.5)
    manual = prepare(False)
    assert manual["music"]["offsetFrames"] == 15
    assert manual["scenes"] == faster["scenes"]


def _scene_folder(root, name, meta=None):
    d = root / "studio/src/scenes" / name
    d.mkdir(parents=True)
    (d / "index.tsx").write_text("export default defineScene({});\n")
    (d / "meta.json").write_text(json.dumps(meta if meta is not None else {
        "id": name, "title": "T", "ideaTypes": ["opening"], "useWhen": "x", "avoidWhen": "y", "needs": ["none"],
        "formats": ["doc"], "seconds": [3, 7], "layouts": [{"id": "low", "title": "L"}], "example": {"layout": "low"}}))
    idea = root / "studio/src/scenes/idea-types.json"
    if not idea.exists():
        idea.write_text((ROOT / "studio/src/scenes/idea-types.json").read_text(encoding="utf-8"), encoding="utf-8")
    return d


def _use_scene(proj, name):
    sb = json.loads((proj / "storyboard.json").read_text(encoding="utf-8"))
    sb["scenes"][1]["motion"] = [{"component": f"scene/{name}", "props": {"layout": "low"}}]
    (proj / "storyboard.json").write_text(json.dumps(sb, ensure_ascii=False), encoding="utf-8")


def test_prepare_registers_a_new_scene_template_folder(proj):
    root = proj.parents[1]
    _scene_folder(root, "Alpha")
    _use_scene(proj, "Alpha")
    res = pipeline.prepare(proj, synth=False)
    assert res["ok"], res["errors"]
    assert "'scene/Alpha': {...v0," in (root / "studio/src/scenes/index.ts").read_text()
    assert {"name": "Alpha", "ownsExit": False, "slug": "scene"} in json.loads((root / "studio/src/motion-meta.json").read_text())


def test_prepare_drops_a_deleted_scene_template_folder(proj):
    import shutil
    root = proj.parents[1]
    gone = _scene_folder(root, "Alpha")
    _scene_folder(root, "Beta")
    assert pipeline.prepare(proj, synth=False)["ok"]
    shutil.rmtree(gone)
    assert pipeline.prepare(proj, synth=False)["ok"]  # a project without scene layers keeps working
    index = (root / "studio/src/scenes/index.ts").read_text()
    assert "Alpha" not in index and "'scene/Beta': {...v0," in index
    assert [e["name"] for e in json.loads((root / "studio/src/motion-meta.json").read_text()) if e["slug"] == "scene"] == ["Beta"]
    _use_scene(proj, "Alpha")
    res = pipeline.prepare(proj, synth=False)
    assert not res["ok"] and res["stage"] == "validate" and any("scene/Alpha" in e and "not found" in e for e in res["errors"])


def test_prepare_with_a_broken_scene_meta_blocks_only_projects_that_use_scene_templates(proj):
    root = proj.parents[1]
    _scene_folder(root, "Alpha")
    _scene_folder(root, "Broken", meta={"id": "Broken"})
    assert pipeline.prepare(proj, synth=False)["ok"]
    _use_scene(proj, "Alpha")
    res = pipeline.prepare(proj, synth=False)
    assert not res["ok"] and res["stage"] == "validate" and any(e.startswith("scene library: ") and "Broken" in e for e in res["errors"])


def test_prepare_reports_a_rejected_scene_template_as_a_warning(proj):
    root = proj.parents[1]
    _scene_folder(root, "Alpha")
    (root / "scene-library.json").write_text(json.dumps({"templates": {"Alpha": {"status": "rejected", "origin": "seed"}}, "likedRecipes": []}))
    _use_scene(proj, "Alpha")
    res = pipeline.prepare(proj, synth=False)
    assert res["ok"] and any("scene/Alpha" in w and "rejected" in w for w in res["warnings"])

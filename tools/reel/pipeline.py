"""Engine steps shared by the CLIs (prepare.py, voice_try.py) and the app's TTS worker (worker.py)."""
import json
import os
from pathlib import Path

from . import music_beats
from .align import align_spoken, estimate_words, scene_words, whisper_ready, whisper_words
from .cache import cache_key, legacy_key, raw_key
from .config import ROOT, apply_template, load_json, resolve_names, resolve_scene_voice, resolve_video, write_json
from .script import gate as script_gate, revision as content_digest
from .shots import shots
from .props import AnchorError, build_render_props, sfx_files_for
from .pronounce import apply_pronounce, load_pronounce
from .tts import postprocess, probe_duration, synth_raw, synth_to_file
from .scenes_index import write_scenes_index
from .validate import validate
from .verify import CHARS_PER_SECOND, scene_seed, score_take  # CHARS_PER_SECOND also estimates scenes not synthesized yet
from .videos_index import write_videos_index
from .workflow import revision

MAX_TAKES = 3  # first take + 2 retries with the next seeds


SFX_EXTS = {".mp3", ".wav", ".m4a", ".ogg", ".aac"}


def _media_index() -> dict:
    """library/media-index.json; missing or unreadable -> {}."""
    try:
        return load_json(ROOT / "library" / "media-index.json")
    except (OSError, ValueError):
        return {}


def _media_sizes(index: dict | None = None) -> dict[str, tuple[int, int]]:
    """{library file: (width, height)} from library/media-index.json; missing or unreadable -> {} (framed media then assume a square)."""
    idx = _media_index() if index is None else index
    try:
        return {k: (v["width"], v["height"]) for k, v in idx.items() if "width" in v and "height" in v}
    except (KeyError, TypeError):
        return {}


def _sfx_peaks(files: list[str]) -> dict[str, float]:
    """Seconds from each sfx file's start to its loudest moment (a whoosh swells, a ting hits at once).
    Cached in .cache/sfx-peaks.json by name:mtime_ns:size (kept out of sfx/, which the app watches and Drive syncs)."""
    cache_path = ROOT / ".cache" / "sfx-peaks.json"
    try:
        cache = load_json(cache_path)
    except (OSError, ValueError):
        cache = {}
    loaded, fresh, out = dict(cache), {}, {}
    for f in files:
        st = (ROOT / "sfx" / f).stat()
        key = f"{f}:{st.st_mtime_ns}:{st.st_size}"
        if key not in cache:
            try:
                import librosa  # in the VieNeu venv prepare.py runs with
                import numpy as np
            except ImportError:
                return {}
            y, sr = librosa.load(ROOT / "sfx" / f, sr=22050, mono=True)
            rms = librosa.feature.rms(y=y, frame_length=1024, hop_length=256)[0]
            cache[key] = min(1.0, float(np.argmax(rms)) * 256 / sr) if len(rms) else 0.0
        fresh[key] = out[f] = cache[key]
    if fresh != loaded:  # new or dropped entries
        cache_path.parent.mkdir(exist_ok=True)
        write_json(cache_path, fresh)
    return out


def _warn_sfx(sb: dict, sfx: dict | None, files: list[str]) -> None:
    """A sfx value (configured or explicit) that matches no file just plays nothing; say so."""
    if not sfx:
        return
    layers = [m for sc in sb["scenes"] for m in (sc.get("motion") or []) + (sc.get("sounds") or [])] + list(sb.get("motion") or [])
    media = [m for sc in sb["scenes"] for m in (sc.get("media") or [])]
    owners = [*sb["scenes"], *layers, *media, sb.get("cta") or {}, *(sc.get("cutSound", {}) for sc in sb["scenes"])]
    values = [sfx.get("scene"), sfx.get("cta"), sfx.get("cut"), sfx.get("media"),
              *(sfx.get("motion") or {}).values(), *(x["sfx"] for x in owners if "sfx" in x)]
    for v in dict.fromkeys(v for v in values if isinstance(v, str) and v != "none"):
        if not sfx_files_for(v, files):
            print(f"warning: sfx '{v}' matches no file in sfx/ (plays nothing)")


def _make_take(get_model, cfg, sc, spoken, ref, tts, seed, raw: Path, out: Path):
    """Raw take cached as <id>-<rawkey>.raw.wav (+ .raw.json); only ffmpeg re-runs when post params change.
    New take: synthesize, post-process, verify (duration; whisper transcript when installed), retry with the next
    seed up to MAX_TAKES, keep the best. Returns (duration, warnings)."""
    meta = raw.with_suffix(".json")
    tmp_out = out.with_name(out.stem + ".tmp.wav")
    if raw.exists():
        postprocess(raw, tmp_out, tts)
        os.replace(tmp_out, out)
        try:
            warns = json.loads(meta.read_text(encoding="utf-8")).get("warnings", [])
        except (OSError, ValueError):
            warns = []
        return probe_duration(out), warns
    model = get_model()
    check = tts.get("verify", True)
    asr_ok = check and whisper_ready(ROOT, cfg)
    best = None  # (ok, similarity, n, dur, asr)
    try:
        return _take_loop(model, check, asr_ok, best, cfg, sc, spoken, ref, tts, seed, raw, out, meta)
    finally:  # an exception mid-way must not leave try files behind
        for f in (*raw.parent.glob(f"{raw.stem}.try*.tmp.wav"), *out.parent.glob(f"{out.stem}.try*.tmp.wav")):
            f.unlink(missing_ok=True)


def _take_loop(model, check, asr_ok, best, cfg, sc, spoken, ref, tts, seed, raw, out, meta):
    retry_err = None
    for n in range(MAX_TAKES if check else 1):
        traw, tproc = (raw.with_name(f"{raw.stem}.try{n}.tmp.wav"), out.with_name(f"{out.stem}.try{n}.tmp.wav"))
        try:
            synth_raw(model, spoken, ref, tts, traw, seed + n)
            postprocess(traw, tproc, tts)
        except Exception as e:
            traw.unlink(missing_ok=True)
            tproc.unlink(missing_ok=True)
            if best is None:
                raise
            retry_err = e  # a later take failed: keep the best earlier one
            break
        dur, asr = probe_duration(tproc), None
        if asr_ok:
            try:
                asr = whisper_words(ROOT, cfg, tproc)
            except Exception:  # ASR broken: duration-only verdict for this take
                pass
        ok, sim = score_take(spoken, " ".join(w["w"] for w in asr) if asr is not None else None, dur) if check else (True, 1.0)
        if best is None or (ok, sim) > best[:2]:
            for f in (best[5], best[6]) if best else ():
                f.unlink(missing_ok=True)
            best = (ok, sim, n, dur, asr, traw, tproc)
        else:
            traw.unlink(missing_ok=True)
            tproc.unlink(missing_ok=True)
        if ok:
            break
    ok, sim, n, dur, asr, traw, tproc = best
    warns = [] if ok else [f"{sc['id']}: giọng đọc có thể sai, đã thử {MAX_TAKES} lần"]
    if retry_err:
        warns.append(f"{sc['id']}: lần thử lại bị lỗi ({retry_err}), giữ bản tốt nhất trước đó")
    os.replace(traw, raw)
    os.replace(tproc, out)
    if asr:  # word timings come for free with the verification
        model_name = (cfg.get("align") or {}).get("model", "large-v3-turbo")
        out.with_name(out.stem + ".words.json").write_text(json.dumps(
            {"engine": f"whisper:{model_name}", "words": align_spoken(sc["say"], spoken, asr, dur)}, ensure_ascii=False), encoding="utf-8")
    meta.write_text(json.dumps({"seed": seed + n, "similarity": sim, "warnings": warns}, ensure_ascii=False), encoding="utf-8")
    return dur, warns


def prepare(proj: Path, get_model=None, synth: bool = True, on_progress=None) -> dict:
    """Validate, (optionally) synthesize, write render-props.json (+ timings.json when synth). Never raises on bad input."""
    proj = Path(proj)
    slug = proj.name
    rev = revision(proj) if synth else None
    sb = load_json(proj / "storyboard.json")
    cfg = apply_template(load_json(ROOT / "config.json"), sb)
    write_videos_index(ROOT)
    write_scenes_index(ROOT)  # the studio registry follows the scene folders, like motion-meta.json does
    scene_warns: list[str] = []
    errs = validate(sb, cfg, ROOT, proj, scene_warns)
    if errs:
        return {"ok": False, "stage": "validate", "errors": errs, "stale": [], "totalSeconds": None,
                "targetSeconds": sb.get("targetSeconds")}
    if synth:  # preview is never gated
        reason = script_gate(proj)
        if reason:
            return {"ok": False, "stage": "script", "errors": [reason], "stale": [], "totalSeconds": None,
                    "targetSeconds": sb.get("targetSeconds")}
    _, brand_id = resolve_names(cfg, sb)
    brand = load_json(ROOT / "brands" / brand_id / "brand.json")
    settings = resolve_video(cfg, brand, sb)
    old = load_json(proj / "timings.json").get("scenes", {}) if (proj / "timings.json").exists() else {}

    spoken = [sc["id"] for sc in sb["scenes"] if sc.get("say") is not None]
    models, audio, timings, failed, stale, scenes, warnings = [], {}, {}, [], [], [], scene_warns
    model_once = lambda: models[0] if models else models.append(get_model()) or models[0]  # load the model on first use only
    refs: dict[Path, bytes] = {}
    saids: dict[str, str] = {}
    pron = load_pronounce(ROOT / "brands" / brand_id / "pronounce.md")
    for sc in sb["scenes"]:
        if sc.get("say") is None:
            timings[sc["id"]] = {"duration": float(sc["duration"])}
            scenes.append(sc)
            continue
        v = resolve_scene_voice(cfg, sb, sc)
        ref = ROOT / v["ref"]
        if ref not in refs:
            refs[ref] = ref.read_bytes()
        said = apply_pronounce(sc["say"], pron)
        seed = scene_seed(sc["id"], v["tts"].get("seed"))
        rk = raw_key(refs[ref], said, v["tts"], seed)
        key = cache_key(rk, v["tts"], v["pauseAfter"])
        raw = proj / "audio" / f"{sc['id']}-{rk}.raw.wav"
        out = proj / "audio" / f"{sc['id']}-{key}.wav"
        if not out.exists():  # a clip made before raw takes existed keeps its voice: reuse as is, no synthesis or verify
            lk = legacy_key(refs[ref], sc["say"], v["tts"])
            if (proj / "audio" / f"{sc['id']}-{lk}.wav").exists():
                key, out = lk, proj / "audio" / f"{sc['id']}-{lk}.wav"
        saids[sc["id"]] = said
        if not synth and not out.exists():
            est = old.get(sc["id"], {}).get("duration") or len(sc["say"]) / CHARS_PER_SECOND
            stale.append(sc["id"])
            scenes.append({**sc, "duration": round(est + v["pauseAfter"], 3)})
            continue
        done = spoken.index(sc["id"])
        if on_progress:
            on_progress(done, len(spoken), sc["id"])
        try:
            if out.exists():
                o = old.get(sc["id"], {})
                dur = o["duration"] if o.get("cacheKey") == key and o.get("duration") else probe_duration(out)
                try:
                    warnings += json.loads(raw.with_suffix(".json").read_text(encoding="utf-8")).get("warnings", [])
                except (OSError, ValueError):
                    pass
            else:
                out.parent.mkdir(parents=True, exist_ok=True)
                dur, w = _make_take(model_once, cfg, sc, said, ref, v["tts"], seed, raw, out)
                warnings += w
        except Exception as e:  # report per scene; cached scenes stay valid
            failed.append(f"{sc['id']}: {e}")
            continue
        if on_progress:
            on_progress(done + 1, len(spoken), sc["id"])
        audio[sc["id"]] = {"src": f"projects/{slug}/audio/{out.name}", "duration": dur, "pauseAfter": v["pauseAfter"]}
        timings[sc["id"]] = {"duration": dur, "pauseAfter": v["pauseAfter"], "voice": v["voice"],
                             "ref": v["ref"], "tts": v["tts"], "cacheKey": key}
        scenes.append(sc)
    if failed:
        return {"ok": False, "stage": "tts", "errors": failed, "stale": stale, "totalSeconds": None,
                "targetSeconds": sb.get("targetSeconds")}

    # word timings: whisper (when installed, only for scenes something is anchored to), else an estimate
    needed = _anchored_scenes(sb)
    words, engines = {}, {}
    for sc in scenes:
        a = audio.get(sc["id"])
        if not a:
            if sc["id"] in stale:  # preview without audio yet: anchor on the estimated length
                words[sc["id"]], engines[sc["id"]] = estimate_words(sc["say"], sc["duration"]), "estimate (no voice yet)"
            continue
        try:
            words[sc["id"]], engines[sc["id"]] = scene_words(ROOT, cfg, ROOT / a["src"], sc["say"], a["duration"],
                                                             allow_asr=synth and sc["id"] in needed, spoken=saids[sc["id"]])  # ~30 s/clip on CPU: new takes already got words from verification
        except Exception as e:  # whisper missing/broken must never block a render: fall back to the estimate
            engines[sc["id"]] = f"estimate (whisper failed: {e})"
    try:
        sfx_files = sorted(f.name for f in (ROOT / "sfx").glob("*") if f.suffix.lower() in SFX_EXTS)
        idx = _media_index()
        props = build_render_props({**sb, "scenes": scenes}, settings, brand, audio, words, sfx_files,
                                   _sfx_peaks(sfx_files) if settings.get("sfx") else None, _media_sizes(idx), idx)
        _warn_sfx(sb, settings.get("sfx"), sfx_files)
    except AnchorError as e:
        return {"ok": False, "stage": "anchor", "errors": e.problems, "stale": stale, "totalSeconds": None,
                "targetSeconds": sb.get("targetSeconds")}
    music = settings.get("music")
    if music and ("syncBeats" in music or "offset" in music):
        grid = music_beats.measure(ROOT / "music" / music["file"])
        music_beats.align(props, music, grid)
    write_json(proj / "render-props.json", props)
    if synth:
        write_json(proj / "timings.json", {"scenes": timings, "totalSeconds": props["totalSeconds"],
                                          "revision": rev, "propsHash": content_digest(props)})
    return {"ok": True, "stage": None, "errors": [], "stale": stale, "totalSeconds": props["totalSeconds"],
            "targetSeconds": sb.get("targetSeconds"), "shots": shots(props["scenes"]), "warnings": warnings,
            "words": {k: v for k, v in engines.items() if k in needed}}


def _anchored_scenes(sb: dict) -> set:
    """Scene ids that some motion layer is anchored to by a spoken word."""
    out = {
        sc["id"]
        for sc in sb["scenes"]
        if any(
            m.get("at") not in (None, "") or m.get("until") not in (None, "") or bool((m.get("props") or {}).get("itemsAt"))
            for m in (sc.get("motion") or []) + (sc.get("sounds") or [])
        )
    }
    for m in sb.get("motion") or []:
        for k in ("start", "end"):
            v = m.get(k)
            if isinstance(v, dict) and v.get("at") not in (None, ""):
                out.add(v.get("scene"))
    return out


def try_variants(model, voice: str, text: str, variants: list[dict], on_progress=None) -> dict:
    """Synthesize `text` once per variant into voices/tries/<voice>-<A..>.wav and write voices/tries/tries.json."""
    cfg = load_json(ROOT / "config.json")
    if voice not in cfg["voices"]:
        raise ValueError(f"Unknown voice '{voice}'. Known: {', '.join(cfg['voices'])}")
    out_dir = ROOT / "voices/tries"
    report = {}
    for i, over in enumerate(variants):
        over = dict(over)
        ref = over.pop("ref", None)
        v = resolve_scene_voice(cfg, {}, {"voice": voice, "tts": over})
        ref = ref or v["ref"]
        letter = chr(65 + i)
        if on_progress:
            on_progress(i, len(variants), letter)
        out = out_dir / f"{voice}-{letter}.wav"
        dur = synth_to_file(model, text, ROOT / ref, v["tts"], out)
        report[letter] = {"file": f"voices/tries/{out.name}", "ref": ref, "tts": v["tts"], "seconds": round(dur, 2)}
    out_dir.mkdir(parents=True, exist_ok=True)
    result = {"voice": voice, "text": text, "variants": report}
    write_json(out_dir / "tries.json", result)
    if on_progress:
        on_progress(len(variants), len(variants), None)
    return result

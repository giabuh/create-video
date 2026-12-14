"""Storyboard validation. Reports every problem at once, keyed by scene id, before any model loads."""
import re
import unicodedata
from pathlib import Path

from .config import apply_template, load_json, pick, resolve_names, resolve_scene_voice
from .media_refs import prop_media
from .platform import platform_for
from .pronounce import load_pronounce
from .scenes_index import load_state, root_slug, usable
from .videos_index import load_motion_meta, motion_key

SCHEMA_VERSION = 1

EFFECTS = {"none", "zoom-in", "zoom-out", "pan-left", "pan-right", "glitch"}
MEDIA_TRANSITIONS = {"cut", "fade", "slide"}
TRANSITIONS = MEDIA_TRANSITIONS | {"push", "cube", "wipe", "flip", "clockWipe"}
POSITIONS = {"top", "center", "bottom"}
MOTION_POSITIONS = {"full", "top", "center", "bottom", "free"}
ANIMS = {"none", "fade", "slide-up", "slide-down", "slide-left", "slide-right", "pop", "zoom", "wipe", "blur"}
COLOR_KEYS = {"primary", "accent", "text", "background", "accent2", "surface"}
KEYFRAME_KEYS = {"t", "x", "y", "scale", "rotate", "opacity"}
BACKDROPS = {"auto", "scrim", "none"}


def validate(storyboard: dict, config: dict, root, project=None, warnings: list | None = None) -> list[str]:
    """Errors for a storyboard. `project` (projects/<slug>) lets a pending scene template of another project be told apart.
    `warnings`: a list that receives the non-blocking findings (a rejected scene template in use)."""
    root = Path(root)
    config = apply_template(config, storyboard)
    errs = []
    errs += _video_style_errors(storyboard, root)
    template, brand = resolve_names(config, storyboard)
    if not (root / "studio/src/templates" / template).is_dir():
        errs.append(f"template: studio/src/templates/{template} not found")
    if not (root / "brands" / brand / "brand.json").is_file():
        errs.append(f"brand: brands/{brand}/brand.json not found")
    if "platform" in storyboard and storyboard["platform"] is not None:
        plat = storyboard["platform"]
        if not isinstance(plat, str):
            errs.append(f"platform: must be a platform name string, got {type(plat).__name__}")
        else:
            try:
                platform_for(1080, 1920, plat)
            except ValueError as e:
                errs.append(f"platform: {e}")
    if template == "free" and storyboard.get("cta") is not None:
        errs.append("cta: template 'free' has no built-in CTA card — design the CTA as a scene")
    if "audit" in storyboard and storyboard["audit"] is not None:
        audit = storyboard["audit"]
        if not isinstance(audit, dict):
            errs.append("audit: must be an object")
        elif "allow" in audit and audit["allow"] is not None:
            allow = audit["allow"]
            if not isinstance(allow, list):
                errs.append("audit.allow: must be a list of {rule, match, reason}")
            else:
                for i, entry in enumerate(allow):
                    if not isinstance(entry, dict):
                        errs.append(f"audit.allow[{i}]: must be an object with rule, match, reason")
                        continue
                    for k in ("rule", "match", "reason"):
                        v = entry.get(k)
                        if not isinstance(v, str) or not v.strip():
                            errs.append(f"audit.allow[{i}].{k}: must be a non-empty string")
    music = storyboard.get("music")
    if music is not None:
        if not isinstance(music.get("syncBeats", False), bool) or not _num(music.get("offset", 0), 0, 60):
            errs.append("music: syncBeats must be boolean and offset within 0..60 seconds")
        if not music.get("file"):
            errs.append("music: missing 'file' (use null for no music)")
        elif not (root / "music" / music["file"]).is_file():
            errs.append(f"music: music/{music['file']} not found")
    scenes = storyboard.get("scenes") or []
    if not scenes:
        return errs + ["scenes: storyboard has no scenes"]

    idx_path = root / "library/media-index.json"
    try:
        media_index = load_json(idx_path) if idx_path.is_file() else {}
    except (OSError, ValueError):
        media_index = {}

    seen = set()
    for i, sc in enumerate(scenes):
        sid = sc.get("id") or f"#{i + 1}"
        if not sc.get("id"):
            errs.append(f"{sid}: missing id")
        elif sid in seen:
            errs.append(f"{sid}: duplicate id")
        seen.add(sid)

        say = sc.get("say")
        if say is not None and not str(say).strip():
            errs.append(f"{sid}: 'say' is empty")
        if say is None and not sc.get("duration"):
            errs.append(f"{sid}: silent scene needs 'duration' > 0")
        if not sc.get("media") and not sc.get("motion") and template != "story":  # story: no media = text card
            errs.append(f"{sid}: needs 'media' or 'motion'")
        punch = sc.get("punch")
        if punch is not None:
            if not isinstance(punch, list) or not all(isinstance(x, str) and x.strip() for x in punch):
                errs.append(f"{sid}: 'punch' must be a list of non-empty strings")
            else:
                toks = [_word_key(w) for w in (sc.get("caption") or sc.get("say") or "").split()]
                for ph in punch:
                    want = [_word_key(w) for w in ph.split()]
                    if not any(toks[i:i + len(want)] == want for i in range(len(toks) - len(want) + 1)):
                        errs.append(f"{sid}: punch '{ph}' is not in the caption")
        if say is not None:
            name = pick(sc.get("voice"), storyboard.get("voice"), config["defaults"]["voice"])
            if name not in config["voices"]:
                errs.append(f"{sid}: voice '{name}' not in config.voices")
            else:
                v = resolve_scene_voice(config, storyboard, sc)
                if not (root / v["ref"]).is_file():
                    errs.append(f"{sid}: voice reference {v['ref']} not found")
                speed = float(v["tts"].get("speed", 1.0))
                if not 0.5 <= speed <= 2.0:
                    errs.append(f"{sid}: speed {speed} outside 0.5-2.0")
                loud = v["tts"].get("loudness")
                if loud is not None and (isinstance(loud, bool) or not isinstance(loud, (int, float)) or not -30 <= loud <= -8):
                    errs.append(f"{sid}: loudness {loud} must be a LUFS number in -30..-8 (or null = off)")
                if not isinstance(v["tts"].get("trimSilence", True), bool):
                    errs.append(f"{sid}: trimSilence must be true or false")

        for m in sc.get("media") or []:
            src = m.get("src", "")
            if not (root / "library" / src).is_file():
                errs.append(f"{sid}: library/{m.get('src')} not found")
            elif (media_index.get(src) or {}).get("source_url"):
                errs.append(f"{sid}: web-sourced media must be placed with the kit Footage primitive (it draws the credit)")
            if not _num(m.get("playbackRate", 1), 0.25, 4):
                errs.append(f"{sid}: playbackRate must be within 0.25..4")
            if not _num(m.get("from", 0), 0):
                errs.append(f"{sid}: from must be nonnegative")
            if m.get("effect", "none") not in EFFECTS:
                errs.append(f"{sid}: effect '{m.get('effect')}' not in {sorted(EFFECTS)}")
            if m.get("frame", "full") not in ("full", "card"):
                errs.append(f"{sid}: frame '{m.get('frame')}' not in ['card', 'full']")
            if m.get("fit", "cover") != "cover":
                errs.append(f"{sid}: fit '{m.get('fit')}' must be 'cover'")
            f = m.get("focus", [0.5, 0.5])
            if not (isinstance(f, list) and len(f) == 2 and all(isinstance(x, (int, float)) and 0 <= x <= 1 for x in f)):
                errs.append(f"{sid}: focus must be [x, y] with both in 0..1")
        for i, mo in enumerate(sc.get("motion") or []):
            errs += _layer_errors(mo, f"{sid}: motion[{i}]", root, media_index)
            for k in ("at", "until"):
                if mo.get(k) not in (None, ""):
                    errs += _word_ref_errors(mo[k], f"{sid}: motion[{i}].{k}")
                    if say is None:
                        errs.append(f"{sid}: motion[{i}].{k} needs a spoken scene ('say')")
        for k, ok in (("transition", TRANSITIONS | {"mix"}), ("mediaTransition", MEDIA_TRANSITIONS)):
            if sc.get(k, "cut") not in ok:
                errs.append(f"{sid}: {k} '{sc.get(k)}' not in {sorted(ok)}")
        if "leak" in sc and not isinstance(sc["leak"], bool):
            errs.append(f"{sid}: leak must be true or false")
        if sc.get("bg", "dark") not in ("light", "dark"):
            errs.append(f"{sid}: bg '{sc.get('bg')}' not in ['dark', 'light']")
        if "layout" in sc:
            if sc["layout"] != "collage":
                errs.append(f"{sid}: layout '{sc['layout']}' not in ['collage']")
            elif template != "story":
                errs.append(f"{sid}: layout 'collage' is only for the story template")
            elif not 2 <= len(sc.get("media") or []) <= 4:
                errs.append(f"{sid}: layout 'collage' needs 2-4 media items")
        overlay = sc.get("overlay")
        if overlay and overlay.get("position", "top") not in POSITIONS:
            errs.append(f"{sid}: overlay position '{overlay.get('position')}' not in {sorted(POSITIONS)}")
        sounds = sc.get("sounds", [])
        if not isinstance(sounds, list):
            errs.append(f"{sid}: sounds must be a list")
            sounds = []
        for i, cue in enumerate(sounds):
            where = f"{sid}: sounds[{i}]"
            if not isinstance(cue, dict) or not isinstance(cue.get("sfx"), str) or not cue["sfx"]:
                errs.append(f"{where}: missing sfx")
                continue
            if "at" in cue:
                errs += _word_ref_errors(cue["at"], where)
                if not say:
                    errs.append(f"{where}: at requires speech")
            if not _num(cue.get("start", 0), 0):
                errs.append(f"{where}: invalid start")
        if "cutSound" in sc and not isinstance(sc["cutSound"], dict):
            errs.append(f"{sid}: invalid cutSound")
        for owner in [sc, sc.get("cutSound", {}), *sounds, *(sc.get("media") or [])]:
            if isinstance(owner, dict):
                errs += _mix_errors(owner, sid)
    if storyboard.get("cta"):
        errs += _mix_errors(storyboard["cta"], "cta")
    scene_errs, scene_warns = _scene_template_issues(storyboard, root, project)
    errs += scene_errs
    if warnings is not None:
        warnings += scene_warns
    ids = {sc.get("id") for sc in scenes}
    for i, mo in enumerate(storyboard.get("motion") or []):
        where = f"motion track[{i}]"
        errs += _layer_errors(mo, where, root, media_index)
        for k in ("start", "end"):
            v = mo.get(k)
            if v is None or isinstance(v, (int, float)) and not isinstance(v, bool) or (k == "end" and v == "video"):
                continue
            if not isinstance(v, dict):
                errs.append(f"{where}.{k}: seconds, {{\"scene\": id, ...}}" + (" or \"video\"" if k == "end" else ""))
                continue
            if v.get("scene") not in ids:
                errs.append(f"{where}.{k}: unknown scene '{v.get('scene')}'")
            if v.get("at") not in (None, ""):
                errs += _word_ref_errors(v["at"], f"{where}.{k}.at")
            if v.get("edge", "start") not in {"start", "end"}:
                errs.append(f"{where}.{k}.edge must be 'start' or 'end'")
    return errs


def migrate(sb: dict) -> dict:
    """Bring an older storyboard up to SCHEMA_VERSION (today: only stamps the version)."""
    sb.setdefault("schemaVersion", SCHEMA_VERSION)
    return sb


_SYLLABLE = re.compile(r"^(ngh|ng|nh|ph|th|tr|ch|gh|gi|kh|qu|[bcdghklmnpqrstvx])?[aeiouy]+(ng|nh|ch|[cmnpt])?$")


def _is_vietnamese(tok: str) -> bool:
    t = unicodedata.normalize("NFD", tok.lower().replace("đ", "d"))
    return bool(_SYLLABLE.match("".join(c for c in t if not unicodedata.combining(c))))


def lint_say(storyboard: dict, known: frozenset = frozenset()) -> list[str]:
    """Warnings (not errors) for spoken text the TTS will probably misread. `known`: lowercase words the brand pronounce table already fixes."""
    out = []
    for i, sc in enumerate(storyboard.get("scenes") or []):
        say = sc.get("say")
        if not isinstance(say, str):
            continue
        say = unicodedata.normalize("NFC", say)
        sid = sc.get("id") or f"#{i + 1}"
        if re.search(r"\d", say):
            out.append(f"{sid}: lời đọc có chữ số, hãy viết chữ ra như cách đọc")
        if re.search(r"[%+/&@]", say):
            out.append(f"{sid}: lời đọc có ký hiệu (% + / & @), hãy viết chữ ra như cách đọc")
        latin = [t for t in re.findall(r"[^\W\d_]+", say) if t.lower() not in known and ((len(t) > 1 and t.isupper()) or not _is_vietnamese(t))]
        if latin:
            out.append(f"{sid}: lời đọc có từ có thể đọc sai: {', '.join(dict.fromkeys(latin))}")
    return out


def check(storyboard: dict, config: dict, root, project=None) -> dict:
    """{errors, warnings} for the app's save-time validation."""
    sb = migrate(storyboard)
    # an empty storyboard is a valid draft while editing; prepare/render still reject it
    warnings: list[str] = []
    errors = [e for e in validate(sb, config, root, project, warnings) if e != "scenes: storyboard has no scenes"]
    _, brand = resolve_names(apply_template(config, sb), sb)
    known = frozenset(w.lower() for written, _ in load_pronounce(Path(root) / "brands" / brand / "pronounce.md")
                      for w in re.findall(r"[^\W\d_]+", written))
    return {"errors": errors, "warnings": lint_say(sb, known) + warnings}


def _video_style_errors(storyboard: dict, root: Path) -> list[str]:
    style = storyboard.get("videoStyle")
    if style is None:
        return []
    try:
        known = [s["id"] for s in load_json(root / "studio/src/styles/styles.json")]
    except (OSError, ValueError, KeyError, TypeError):
        known = []
    if not isinstance(style, str) or style not in known:
        return [f"videoStyle: unknown style {style!r} (studio/src/styles/styles.json: {', '.join(known) or 'none'})"]
    return []


def _scene_layers(storyboard: dict):
    """[(where, layer)] for every motion layer that uses a scene template (scene/<Id>)."""
    out = []
    for sc in storyboard.get("scenes") or []:
        for i, mo in enumerate(sc.get("motion") or []):
            out.append((f"{sc.get('id') or '?'}: motion[{i}]", mo))
    out += [(f"motion track[{i}]", mo) for i, mo in enumerate(storyboard.get("motion") or [])]
    return [(w, mo) for w, mo in out if isinstance(mo, dict) and str(mo.get("component", "")).startswith("scene/")]


def _scene_template_issues(storyboard: dict, root: Path, project=None) -> tuple[list[str], list[str]]:
    """(errors, warnings): a pending scene template of another project is an error, a rejected one a warning.
    Without `project` the owner of a pending template is unknown, so only rejected ones are reported."""
    layers = _scene_layers(storyboard)
    if not layers:
        return [], []
    try:
        state = load_state(root)
    except ValueError as e:
        return [f"scene library: {e}"], []
    slug = root_slug(project) if project is not None else None
    errs, warns = [], []
    for where, mo in layers:
        name = mo["component"].split("/", 1)[1]
        e = state["templates"].get(name) or {}
        if e.get("status") == "rejected":
            warns.append(f"{where}: scene template '{mo['component']}' was rejected in scene-library.json")
        elif slug is not None and not usable(name, state, slug):
            errs.append(f"{where}: scene template '{mo['component']}' is pending and belongs to project '{e.get('origin')}'")
    return errs, warns


def _word_key(w: str) -> str:
    w = unicodedata.normalize("NFC", w)  # same as wordKey in studio storyLayout.ts
    return re.sub(r"^[^\w%]+|[^\w%]+$", "", w).lower()


def _sfx_ok(v) -> bool:
    return v is None or isinstance(v, str)


def _num(v, lo=None, hi=None) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool) and (lo is None or v >= lo) and (hi is None or v <= hi)


def _word_ref_errors(v, where: str) -> list[str]:
    if isinstance(v, str) and v.strip():
        return []
    if isinstance(v, dict) and isinstance(v.get("word"), str) and v["word"].strip() \
            and _num(v.get("occurrence", 1), 1) and _num(v.get("offset", 0), -10, 10):
        return []
    return [f"{where}: a word/phrase, or {{\"word\", \"occurrence\"?, \"offset\"?}}"]


def _mix_errors(owner, where):
    mix = owner.get("sfxMix", {})
    if not isinstance(mix, dict) or not _num(mix.get("volume", 1), 0, 1) or not _num(mix.get("offset", 0)) or not _num(mix.get("hit", 0), 0):
        return [f"{where}: invalid sfxMix"]
    return [] if _sfx_ok(owner.get("sfx")) else [f"{where}: invalid sfx"]


def _layer_errors(mo: dict, where: str, root: Path, media_index: dict | None = None) -> list[str]:
    errs = _mix_errors(mo, where)
    comp = mo.get("component", "")
    if comp not in {motion_key(e) for e in load_motion_meta(root)}:
        errs.append(f"{where}: motion component '{comp}' not found (studio/src/motion-meta.json)")
    # shortcut: per-component check, upgrade to schema-driven validation if more components need required props
    if comp in ("BarChart", "LineChart", "Headline") and not str((mo.get("props") or {}).get("source") or "").strip():
        errs.append(f"{where} {comp}: props.source is required (Nguồn số liệu)")
    if mo.get("position", "full") not in MOTION_POSITIONS:
        errs.append(f"{where}: motion position '{mo.get('position')}' not in {sorted(MOTION_POSITIONS)}")
    box = mo.get("box")
    if box is not None and not (isinstance(box, dict) and all(_num(box.get(k), -50, 150) for k in ("x", "y")) and all(_num(box.get(k), 1, 200) for k in ("w", "h"))):
        errs.append(f"{where}: box must be {{x, y, w, h}} in percent of the frame")
    if mo.get("position") == "free" and box is None:
        errs.append(f"{where}: position 'free' needs a box")
    if mo.get("backdrop", "auto") not in BACKDROPS:
        errs.append(f"{where}: motion backdrop '{mo.get('backdrop')}' not in {sorted(BACKDROPS)}")
    if not _num(mo.get("scale", 1), 0.3, 2):
        errs.append(f"{where}: motion scale {mo.get('scale')} must be a number in 0.3-2")
    if not _num(mo.get("rotate", 0), -360, 360):
        errs.append(f"{where}: rotate must be degrees in -360..360")
    if not _num(mo.get("opacity", 1), 0, 1):
        errs.append(f"{where}: opacity must be 0..1")
    for k in ("enter", "exit"):
        a = mo.get(k)
        t = a if isinstance(a, str) else a.get("type", "fade") if isinstance(a, dict) else "none" if a is None else None
        if t not in ANIMS or isinstance(a, dict) and not _num(a.get("duration", 0.35), 0, 10):
            errs.append(f"{where}: {k} must be one of {sorted(ANIMS)} (or {{type, duration}})")
    kfs = mo.get("keyframes")
    if kfs is not None and not (isinstance(kfs, list) and all(isinstance(k, dict) and _num(k.get("t"), 0) and set(k) <= KEYFRAME_KEYS
                                                         and all(_num(k[x]) for x in k) for k in kfs)):
        errs.append(f"{where}: keyframes must be a list of {{t, x?, y?, scale?, rotate?, opacity?}}")
    cols = mo.get("colors")
    if cols is not None and not (isinstance(cols, dict) and set(cols) <= COLOR_KEYS and all(isinstance(v, str) for v in cols.values())):
        errs.append(f"{where}: colors may override {sorted(COLOR_KEYS)} with color strings")
    if mo.get("props") is not None and not isinstance(mo.get("props"), dict):
        errs.append(f"{where}: props must be an object")
    elif isinstance(mo.get("props"), dict):
        idx = media_index or {}
        for src in prop_media(mo["props"]):
            if src not in idx:
                errs.append(f'{where}: media "{src}" is not in the library')
    return errs

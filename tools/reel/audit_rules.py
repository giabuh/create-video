"""Pure audit rules over DOM measurements, facts.md, research.md and library/media-index.json."""
import re

from .facts import is_confirmed, loose_numbers, strict_tokens
from .sourcing import claims

ERROR_RULES = frozenset({
    "text_overflow",
    "off_canvas",
    "outside_safe",
    "overlap",
    "text_small",
    "unconfirmed_fact",
    "footage_unconfirmed_text",
    "missing_credit",
    "quotation_unlinked",
})
WARNING_RULES = frozenset({
    "line_unread",
    "text_load",
    "first_frame_empty",
    "unsourced_number",
    "footage_text_unknown",
})
ALL_RULES = ERROR_RULES | WARNING_RULES

VISIBLE_OPACITY = 0.6
SETTLED_TOL_PX = 2.0
EDGE_TOL_PX = 1.0
SIZE_FLOOR_FRAC = 0.026
LOAD_MAX_WORDS = 18


def _finding(rule: str, level: str, scene: str | None, time: float, text: str, detail: str) -> dict:
    return {
        "rule": rule,
        "level": level,
        "scene": scene,
        "time": round(float(time), 2),
        "text": text,
        "detail": detail,
    }


def _dedup(findings: list[dict]) -> list[dict]:
    best: dict[tuple, dict] = {}
    for f in findings:
        key = (f["rule"], f["text"], f["scene"])
        prev = best.get(key)
        if prev is None or f["time"] < prev["time"]:
            best[key] = f
    return sorted(best.values(), key=lambda f: (f["time"], f["rule"], f["text"]))


def scene_at(props: dict | None, seconds: float) -> str | None:
    """Return the scene id at `seconds`, 'cta' during the CTA card, or None."""
    if not props:
        return None
    scenes = props.get("scenes") or []
    end = 0.0
    for sc in scenes:
        start = float(sc["start"])
        dur = float(sc["duration"])
        end = max(end, start + dur)
        if start <= seconds < start + dur:
            return sc["id"]
    if props.get("cta") and seconds >= end:
        return "cta"
    return None


def _same_rect(a: dict, b: dict) -> bool:
    return (
        a.get("text") == b.get("text")
        and a.get("role") == b.get("role")
        and abs(a["x"] - b["x"]) <= SETTLED_TOL_PX
        and abs(a["y"] - b["y"]) <= SETTLED_TOL_PX
        and abs(a["w"] - b["w"]) <= SETTLED_TOL_PX
        and abs(a["h"] - b["h"]) <= SETTLED_TOL_PX
    )


def _intersects(a: dict, b: dict) -> bool:
    ix = min(a["x"] + a["w"], b["x"] + b["w"]) - max(a["x"], b["x"])
    iy = min(a["y"] + a["h"], b["y"] + b["h"]) - max(a["y"], b["y"])
    return ix > 1.0 and iy > 1.0


def layout_findings(measure: dict, safe: dict, props: dict | None = None) -> tuple[list[dict], list[dict]]:
    """Evaluate layout errors and warnings on an audit-measure dict. Returns (findings, decorative_blocks)."""
    fps = float(measure["fps"])
    width = float(measure["width"])
    height = float(measure["height"])
    step = int(measure["step"])
    frames = sorted(measure.get("frames") or [], key=lambda f: f["frame"])

    floor_px = SIZE_FLOOR_FRAC * min(width, height)
    sx0 = float(safe["left"]) * width
    sy0 = float(safe["top"]) * height
    sx1 = width * (1.0 - float(safe["right"]))
    sy1 = height * (1.0 - float(safe["bottom"]))

    raw: list[dict] = []
    decorative_by_key: dict[tuple[str, str | None], dict] = {}
    # Track contiguous visibility runs for line_unread: key -> [run_sample_indices]
    presence: dict[tuple[str, str | None], list[int]] = {}

    prev_vis: list[dict] = []
    prev_frame_num: int | None = None

    for idx, fr in enumerate(frames):
        fnum = int(fr["frame"])
        t = fnum / fps
        sc = scene_at(props, t)
        blocks = fr.get("blocks") or []
        media = fr.get("media") or []

        vis_blocks = [b for b in blocks if float(b.get("opacity", 1.0)) >= VISIBLE_OPACITY]
        vis_media = [m for m in media if float(m.get("opacity", 1.0)) >= VISIBLE_OPACITY]

        if fnum == 0 and not vis_blocks and not vis_media:
            raw.append(_finding("first_frame_empty", "warning", sc, t, "", "frame 0 has no visible text or media"))

        consecutive = prev_frame_num is not None and (fnum - prev_frame_num) <= step
        settled_non_dec: list[dict] = []
        load_words = 0

        for b in vis_blocks:
            text = (b.get("text") or "").strip()
            role = b.get("role")

            if role == "decorative":
                dkey = (text, sc)
                if dkey not in decorative_by_key:
                    decorative_by_key[dkey] = {"text": text, "scene": sc, "time": round(t, 2)}
                continue

            if b.get("clipped"):
                raw.append(_finding("text_overflow", "error", sc, t, text, f"clipped/overflow at ({b['x']},{b['y']} {b['w']}x{b['h']})"))

            if text and float(b.get("fontSize", 0.0)) < floor_px:
                raw.append(_finding("text_small", "error", sc, t, text, f"fontSize {b['fontSize']}px < floor {floor_px:.1f}px"))

            if role != "caption" and text:
                load_words += len(text.split())
                presence.setdefault((text, role), []).append(idx)

            is_settled = consecutive and any(_same_rect(b, pb) for pb in prev_vis)
            if is_settled:
                settled_non_dec.append(b)
                x, y, w, h = float(b["x"]), float(b["y"]), float(b["w"]), float(b["h"])
                if x < -EDGE_TOL_PX or y < -EDGE_TOL_PX or x + w > width + EDGE_TOL_PX or y + h > height + EDGE_TOL_PX:
                    raw.append(_finding("off_canvas", "error", sc, t, text, f"rect [{x:.0f},{y:.0f}..{x+w:.0f},{y+h:.0f}] outside canvas {width:.0f}x{height:.0f}"))
                if x < sx0 - EDGE_TOL_PX or y < sy0 - EDGE_TOL_PX or x + w > sx1 + EDGE_TOL_PX or y + h > sy1 + EDGE_TOL_PX:
                    raw.append(_finding("outside_safe", "error", sc, t, text, f"rect [{x:.0f},{y:.0f}..{x+w:.0f},{y+h:.0f}] outside safe [{sx0:.0f},{sy0:.0f}..{sx1:.0f},{sy1:.0f}]"))

        if load_words > LOAD_MAX_WORDS:
            raw.append(_finding("text_load", "warning", sc, t, f"{load_words} words", f"{load_words} non-caption words visible at once (> {LOAD_MAX_WORDS})"))

        for i in range(len(settled_non_dec)):
            for j in range(i + 1, len(settled_non_dec)):
                a, b = settled_non_dec[i], settled_non_dec[j]
                if _intersects(a, b):
                    label = f"{a.get('text', '')} / {b.get('text', '')}".strip(" /")
                    raw.append(_finding("overlap", "error", sc, t, label, f"blocks intersect at t={t:.2f}s"))

        prev_vis = vis_blocks
        prev_frame_num = fnum

    # line_unread: contiguous visible runs shorter than 0.5 + 0.3 * words
    dt = step / fps
    for (text, role), idxs in presence.items():
        if role in ("caption", "decorative", "logo"):
            continue
        words = len(text.split())
        needed = 0.5 + 0.3 * words
        runs: list[list[int]] = []
        for idx in idxs:
            if runs and idx == runs[-1][-1] + 1:
                runs[-1].append(idx)
            else:
                runs.append([idx])
        for run in runs:
            dur = len(run) * dt
            if dur < needed:
                t0 = int(frames[run[0]]["frame"]) / fps
                sc = scene_at(props, t0)
                raw.append(_finding("line_unread", "warning", sc, t0, text, f"visible {dur:.2f}s < needed {needed:.2f}s ({words} words)"))

    decorative = sorted(decorative_by_key.values(), key=lambda d: (d["time"], d["text"]))
    return _dedup(raw), decorative


def _number_in_sources(num: str, sources: list[str]) -> bool:
    pat = re.compile(rf"(?<!\d){re.escape(num)}(?!\d)")
    return any(pat.search(s) for s in sources)


SOURCED_KINDS = ("percent", "date")  # strict tokens a cited source may state in a knowledge video


def fact_findings(texts: list[tuple[str, str | None, float]], confirmed: list[str], research: str,
                  sourced: list[str] = ()) -> list[dict]:
    """Check strict facts against confirmed lines and loose numbers against confirmed + research.

    `sourced` holds cited lines (a knowledge video's claims): a percentage or date found there is not an unconfirmed
    fact. Phones, prices and URLs stay strict."""
    raw: list[dict] = []
    sources = list(confirmed) + ([research] if research else [])
    for text, scene, t in texts:
        if not text:
            continue
        for kind, norm in strict_tokens(text):
            if kind in SOURCED_KINDS and is_confirmed((kind, norm), list(sourced)):
                continue
            if not is_confirmed((kind, norm), confirmed):
                raw.append(_finding("unconfirmed_fact", "error", scene, t, norm, f"unconfirmed {kind} in: {text[:80]}"))
        for num in loose_numbers(text):
            if not _number_in_sources(num, sources):
                raw.append(_finding("unsourced_number", "warning", scene, t, num, f"unsourced number in: {text[:80]}"))
    return _dedup(raw)


def media_findings(uses: list[dict], media_index: dict, measure: dict, confirmed: list[str]) -> list[dict]:
    """Check footage visibleText and web-media attribution credits."""
    fps = float(measure.get("fps") or 30)
    frames = measure.get("frames") or []
    raw: list[dict] = []

    for use in uses:
        src = use["src"]
        scene = use.get("scene")
        ent = media_index.get(src)
        if ent is None:
            continue

        if "visibleText" not in ent:
            raw.append(_finding("footage_text_unknown", "warning", scene, 0.0, src, f"{src} has no visibleText in media-index.json"))
        else:
            for vt in ent.get("visibleText") or []:
                if not isinstance(vt, str):
                    continue
                for kind, norm in strict_tokens(vt):
                    if kind in ("phone", "url") and not is_confirmed((kind, norm), confirmed):
                        raw.append(_finding("footage_unconfirmed_text", "error", scene, 0.0, norm, f"{src}: visible {kind} {norm} not confirmed"))

        if ent.get("source_url"):
            seen_frames = [
                fr for fr in frames
                if any(
                    m.get("src") == src and float(m.get("opacity", 1.0)) >= VISIBLE_OPACITY
                    for m in (fr.get("media") or [])
                )
            ]
            if not seen_frames:
                raw.append(_finding("missing_credit", "error", scene, 0.0, src, f"{src}: web-sourced media never appeared with data-media-src"))
            else:
                for fr in seen_frames:
                    has_credit = any(
                        b.get("role") == "credit"
                        and b.get("creditFor") == src
                        and float(b.get("opacity", 1.0)) >= VISIBLE_OPACITY
                        for b in (fr.get("blocks") or [])
                    )
                    if not has_credit:
                        t = int(fr["frame"]) / fps
                        raw.append(_finding("missing_credit", "error", scene, t, src, f"{src}: visible without credit block"))

    return _dedup(raw)


def quotation_findings(uses: list[dict], media_index: dict, script: dict | None) -> list[dict]:
    """A source shot (licence Quotation) may only appear in a video whose script.json has a claim on its source.

    `script` None means the project has no script.json: every quotation image is then an error."""
    claimed = {c.get("source") for c in claims(script)} if isinstance(script, dict) else set()
    raw: list[dict] = []
    for use in uses:
        src = use["src"]
        ent = media_index.get(src)
        if not isinstance(ent, dict) or ent.get("license") != "Quotation":
            continue
        sid = ent.get("source_id")
        if script is None:
            detail = f"{src}: quotation image of source {sid} in a project without script.json"
        elif sid not in claimed:
            detail = f"{src}: script.json has no claim on source {sid}"
        else:
            continue
        raw.append(_finding("quotation_unlinked", "error", use.get("scene"), 0.0, src, detail))
    return _dedup(raw)


def apply_waivers(findings: list[dict], allow: list[dict]) -> tuple[list[dict], list[dict]]:
    """Split findings into (kept, waived); a waiver matches on equal rule and match substring in text or detail."""
    kept: list[dict] = []
    waived: list[dict] = []
    for f in findings:
        matched = next(
            (w for w in allow if w["rule"] == f["rule"] and (w["match"] in f["text"] or w["match"] in f["detail"])),
            None,
        )
        if matched is not None:
            waived.append({**f, "reason": matched["reason"]})
        else:
            kept.append(f)
    return kept, waived

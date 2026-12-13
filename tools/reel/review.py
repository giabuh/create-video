"""Make compact review sheets from the same frames as the full DOM audit."""
import base64
import hashlib
import json
import math
import re
from pathlib import Path

from .config import load_json, write_json


def review_plan(props: dict, step: int) -> list[dict]:
    """Prefer existing samples. Add a frame only if the shot is shorter than a sample gap."""
    fps = props["fps"]
    length = max(1, math.ceil(props["totalSeconds"] * fps))
    scenes = list(props["scenes"])
    if props.get("cta"):
        duration = props["cta"]["duration"]
        scenes.append({**props["cta"], "id": "CTA", "start": props["totalSeconds"] - duration})
    plan = []
    for sc in scenes:
        start = sc["start"]
        end = start + sc["duration"]
        picks = set()

        def pick(left, right):
            lo = max(0, round(left * fps))
            hi = min(length, round(right * fps))
            if hi <= lo:
                return
            mid = (lo + hi) // 2
            nearest = round(mid / step) * step
            picks.add(nearest if lo <= nearest < hi else mid)

        pick(start, end)
        for clip in sc.get("media", []):
            if clip.get("fit") == "cover" or len(sc["media"]) > 1:
                a = start + clip["start"]
                pick(a, min(a + clip["duration"], end))
        motion = sc.get("motion", [])
        if len(motion) > 1 or any(m.get("keyframes") or m.get("props", {}).get("itemTimes") for m in motion):
            pick(start, start + sc["duration"] / 2)
            pick(start + sc["duration"] / 2, end)
        # Bespoke footage often lives in motion props. The next shot may cover
        # the previous one before its nominal layer duration ends.
        shots = sorted((m for m in motion if m.get("props", {}).get("src")), key=lambda m: m.get("start", 0))
        for i, shot in enumerate(shots):
            left = start + shot.get("start", 0)
            right = min(end, left + shot.get("duration", sc["duration"]))
            if i + 1 < len(shots):
                right = min(right, start + shots[i + 1].get("start", 0))
            if not any(left <= frame / fps < right for frame in picks):
                pick(left, right)
        if picks:
            layers = [m for m in props.get("overlays", []) if m["start"] < end and m["start"] + m["duration"] > start]
            signature = json.dumps([sc, layers, props.get("look"), props.get("captions"), props.get("brand")], sort_keys=True)
            plan.append({
                "id": sc["id"], "signature": hashlib.sha256(signature.encode()).hexdigest(),
                "first": round(start * fps), "end": min(length, round(end * fps)), "picks": sorted(picks),
            })
    return plan


def _different(before, after):
    # Video decoding, GPU blending and JPEG rounding introduce small pixel differences.
    # Text, layout, media, timing and motion props are always checked independently.
    if not isinstance(before, str):
        return True
    try:
        old = base64.b64decode(before, validate=True)
    except ValueError:
        return True
    if len(old) != len(after) or not old:
        return True
    delta = [abs(a - b) for a, b in zip(old, after)]
    return max(delta) > 12 or sum(delta) > len(delta) * 1.5


def changed_scenes(plan, samples, previous, thumbnails):
    current = {}
    changed = []
    for sc in plan:
        key = sc["id"]
        h = hashlib.sha256(sc.get("signature", "").encode())
        for frame in range(sc["first"], sc["end"]):
            if frame in samples:
                h.update(json.dumps(samples[frame], sort_keys=True).encode())
        pixels = b"".join(thumbnails[f] for f in sc["picks"])
        entry = {"digest": h.hexdigest(), "colors": base64.b64encode(pixels).decode()}
        old = previous.get(key)
        if not isinstance(old, dict) or old.get("digest") != entry["digest"] or _different(old.get("colors"), pixels):
            changed.append(sc)
            current[key] = entry
        else:
            current[key] = old  # keep the baseline so small cumulative edits remain detectable
    return current, changed


def _pages(work, scenes, prefix, landscape, thumbnails=None):
    from PIL import Image, ImageDraw, ImageFont

    w, h, cols, rows = (480, 270, 3, 4) if landscape else (270, 480, 5, 3)
    tiles = [(sc["id"], frame) for sc in scenes for frame in sc["picks"]]
    pages = []
    for offset in range(0, len(tiles), cols * rows):
        batch = tiles[offset:offset + cols * rows]
        nrows = math.ceil(len(batch) / cols)
        ncols = math.ceil(len(batch) / nrows)
        page = Image.new("RGB", ((w + 8) * ncols, (h + 36) * nrows), "#14161b")
        draw = ImageDraw.Draw(page)
        try:
            font = ImageFont.truetype("DejaVuSans.ttf", 15)
        except OSError:
            font = ImageFont.load_default()
        for i, (label, frame) in enumerate(batch):
            x, y = (i % ncols) * (w + 8) + 4, (i // ncols) * (h + 36) + 4
            with Image.open(work / f"{frame}.jpg") as still:
                still.thumbnail((w, h))
                if thumbnails is not None:
                    thumbnails[frame] = still.convert("RGB").resize((40, 40)).tobytes()
                page.paste(still, (x + (w - still.width) // 2, y + (h - still.height) // 2))
            draw.text((x, y + h + 4), f"#{frame}  {label[:22]}", font=font, fill="white")
        name = f"reel-{prefix}-{len(pages) + 1:03d}.jpg"
        page.save(work / name, quality=90)
        pages.append(name)
    return pages


def publish(proj: Path, work: Path, plan: list, measure: dict, passed: bool) -> str:
    preview = proj / "preview"
    preview.mkdir(exist_ok=True)
    manifest = preview / ".reel-review.json"
    try:
        previous = load_json(manifest)
    except (ValueError, OSError):
        previous = {}
    landscape = measure["width"] > measure["height"]
    samples = {row["frame"]: row for row in measure["frames"]}
    thumbnails = {}
    full = _pages(work, plan, "review", landscape, thumbnails)
    current, changed = changed_scenes(plan, samples, previous if isinstance(previous, dict) else {}, thumbnails)
    subset = _pages(work, changed, "changed", landscape) if 0 < len(changed) < len(plan) else []
    for name in full + subset:
        (work / name).replace(preview / name)
    for old in preview.iterdir():
        if re.fullmatch(r"reel-(review|changed)-[0-9]{3,}\.jpg", old.name) and old.name not in full + subset:
            old.unlink()
    # Failed drafts must not hide their unresolved changes on the next attempt.
    if passed:
        write_json(manifest, current)
    removed = sorted(set(previous) - set(current)) if isinstance(previous, dict) else []
    if not changed and not removed:
        return f"Xem nhanh · 0/{len(plan)} cảnh đổi hình tại các khung đã lấy mẫu. Giữ bảng đầy đủ trong preview/."
    pages = subset or full
    focus = pages[0] + (f" … {pages[-1]}" if len(pages) > 1 else "")
    names = " (" + ", ".join(sc["id"] for sc in changed) + ")" if 0 < len(changed) <= 6 else ""
    return (f"Xem nhanh · {len(changed)}/{len(plan)} cảnh mới hoặc thay đổi{names} · preview/{focus}"
            + (" · Đã bỏ " + ", ".join(removed) if removed else ""))

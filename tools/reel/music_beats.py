"""Align the music bed to speech gaps without moving approved edits or voice cues."""
from bisect import bisect_left
import hashlib
import json
from pathlib import Path
import subprocess
import sys

from .config import ROOT, load_json, write_json


def measure(path: Path) -> dict | None:
    tool = ROOT / ".claude/skills/ffmpeg-skill/scripts/scenes.py"
    try:
        stat = path.stat()
        key = f"{path.name}:{stat.st_size}:{stat.st_mtime_ns}:{tool.stat().st_mtime_ns}"
        cache = ROOT / ".cache" / "beats" / (hashlib.sha256(key.encode()).hexdigest() + ".json")
        if cache.exists():
            try:
                return load_json(cache)
            except ValueError:
                pass
        proc = subprocess.run([sys.executable, str(tool), str(path), "--beats", "--json"],
                              capture_output=True, text=True, timeout=30, check=True)
        report = json.loads(proc.stdout)
        grid = report["beat_grid"]
        result = {"duration": report["duration"], "bpm": grid["tempo_bpm"],
                  "confidence": grid["confidence"], "usable": grid["usable"],
                  "beats": grid["supported_beats"]}
        try:
            cache.parent.mkdir(parents=True, exist_ok=True)
            write_json(cache, result)
        except OSError:
            pass
        return result
    except (OSError, ValueError, KeyError, TypeError, subprocess.SubprocessError):
        return None


def align(props: dict, settings: dict, grid: dict | None) -> None:
    music = props.get("music")
    if not music:
        return
    fps, total = props["fps"], props["totalSeconds"]
    manual = settings.get("offset", 0)
    if manual:
        music["offsetFrames"] = round(manual * fps)
    if not grid or not grid.get("duration") or grid["duration"] <= 0:
        return

    # A global music offset preserves the duration and edit points of every shot.
    # Search up to one beat for the phase with the most hits at the ends of pauses.
    length = grid["duration"]
    beats = sorted(b for b in grid["beats"] if 0 <= b < length)
    ceiling = min(1.0, length, 60 / (grid.get("bpm") or 60))
    extended = [b + k * length for k in range(int((total + max(ceiling, manual)) / length) + 1)
                for b in beats] if beats else []
    cuts = [s["start"] + s["duration"] for s in props["scenes"]
            if s["voice"] and s["duration"] - s["voice"]["duration"] >= 1 / fps
            and s["start"] + s["duration"] < total - .001]

    def quality(frames):
        score = 0
        for cut in cuts:
            target = cut + frames / fps
            i = bisect_left(extended, target)
            distance = min(abs(t - target) for t in extended[max(0, i - 1):i + 1])
            score += max(0, 1 - distance / .09)
        return score

    offset = round(manual * fps)
    if settings.get("syncBeats") and grid["usable"] and extended and cuts and not manual:
        offset = max(range(int(ceiling * fps) + 1), key=quality)
    music.update(offsetFrames=offset, beatConfidence=grid["confidence"], beatUsable=grid["usable"],
                 bpm=grid.get("bpm"), beats=[round(t - offset / fps, 4) for t in extended
                                             if 0 <= t - offset / fps < total])

"""Single source of platform safe-zone fractions, loaded from ffmpeg-skill's _platforms.py."""
from functools import lru_cache
import importlib.util

from .config import ROOT

CAPTION_BAND = 0.12  # fraction of frame height kept free above the safe bottom for two caption lines
_PLATFORMS_FILE = ROOT / ".claude/skills/ffmpeg-skill/scripts/_platforms.py"


@lru_cache(maxsize=1)
def _load_platforms():
    spec = importlib.util.spec_from_file_location("_ffmpeg_skill_platforms", _PLATFORMS_FILE)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"cannot load platform table from {_PLATFORMS_FILE}")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def platform_for(width: int, height: int, name: str | None = None) -> dict:
    """Resolve platform safe fractions and caption band for a video size and optional platform name."""
    mod = _load_platforms()
    raw = ("tiktok" if height > width else "youtube") if name is None else name
    resolved = mod.resolve(raw) if isinstance(raw, str) else None
    if not resolved or resolved not in mod.PLATFORMS:
        valid = ", ".join(mod.PLATFORM_CHOICES)
        raise ValueError(f"unknown platform '{raw}'; valid: {valid}")
    safe = {k: float(mod.PLATFORMS[resolved]["safe"][k]) for k in ("top", "bottom", "left", "right")}
    return {"platform": resolved, "safe": safe, "captionBand": CAPTION_BAND}

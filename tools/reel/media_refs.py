"""Find library media files referenced in scene media and arbitrarily nested motion layer props."""
from pathlib import Path

VIDEO_EXTS = frozenset({".mp4", ".mov", ".m4v", ".mkv", ".webm", ".avi", ".3gp"})
IMAGE_EXTS = frozenset({".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif"})
MEDIA_EXTS = VIDEO_EXTS | IMAGE_EXTS


def _is_media_name(val: str) -> bool:
    if not val or "://" in val or any(c.isspace() for c in val):
        return False
    return Path(val).suffix.lower() in MEDIA_EXTS


def prop_media(props) -> list[str]:
    """Every string value, at any depth in props, whose suffix is a media extension."""
    out: list[str] = []

    def walk(v) -> None:
        if isinstance(v, str):
            if _is_media_name(v):
                out.append(v)
        elif isinstance(v, dict):
            for val in v.values():
                walk(val)
        elif isinstance(v, list):
            for item in v:
                walk(item)

    walk(props)
    return out


def media_uses(storyboard: dict) -> list[dict]:
    """All media uses across scene media and scene/top-level motion layer props."""
    uses: list[dict] = []
    for sc in storyboard.get("scenes") or []:
        sid = sc.get("id")
        for m in sc.get("media") or []:
            src = m.get("src")
            if src:
                uses.append({"src": src, "scene": sid, "layer": None})
        for mo in sc.get("motion") or []:
            comp = mo.get("component")
            for src in prop_media(mo.get("props") or {}):
                uses.append({"src": src, "scene": sid, "layer": comp})
    for mo in storyboard.get("motion") or []:
        comp = mo.get("component")
        for src in prop_media(mo.get("props") or {}):
            uses.append({"src": src, "scene": None, "layer": comp})
    return uses

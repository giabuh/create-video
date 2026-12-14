#!/usr/bin/env python3
"""Normalize new media from inbox/ into library/ (+ thumbs, + media-index.json skeleton).

Usage: python3 tools/ingest.py
Videos -> H.264 yuv420p SDR 30 fps (short side <= 1080, rotation baked in). Photos (incl. HEIC) -> JPG.
Claude fills description/tags/goodRanges afterwards by viewing library/thumbs/<name>.jpg.
"""
import json
import re
import shutil
import subprocess
import sys
import unicodedata
from pathlib import Path

from reel.config import write_json

ROOT = Path(__file__).resolve().parents[1]
VIDEO = {".mp4", ".mov", ".m4v", ".mkv", ".webm", ".avi", ".3gp"}
IMAGE = {".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif"}
SCALE = "scale='if(lt(iw,ih),min(1080,iw),-2)':'if(lt(iw,ih),-2,min(1080,ih))'"
TONEMAP = ("zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=hable:desat=0,"
           "zscale=t=bt709:m=bt709:r=tv,format=yuv420p")
LICENSE_REQUIRED = ("source_url", "author", "license")
LICENSE_OPTIONAL = ("license_url", "retrieved")
_NC_ND = re.compile(r"(?:^|[^a-z])(?:nc|nd)(?:$|[^a-z])", re.I)
_ACCEPTED_LICENSES = (
    re.compile(r"^cc0(?:\b|$)", re.I),
    re.compile(r"^public\s+domain(?:\b|$)", re.I),
    re.compile(r"^cc\s+by(?:-sa)?\s+\d+\.\d+(?:\b|$)", re.I),
    re.compile(r"^pexels\s+license(?:\b|$)", re.I),
    re.compile(r"^pixabay\s+content\s+license(?:\b|$)", re.I),
)
QUOTATION = "Quotation"  # a source shot (tools/sources.py shot): needs source_id of a saved source
SOURCES_INDEX = "sources-index.json"  # in the library folder


class LicenseError(ValueError):
    """Sidecar licence file is unreadable, incomplete, or names a disallowed licence."""


def _sidecar_path(media: Path) -> Path | None:
    p1 = media.with_name(f"{media.name}.license.json")
    if p1.is_file():
        return p1
    p2 = media.with_suffix(".license.json")
    return p2 if p2.is_file() else None


def _quote_rects(value, name: str) -> list[list[float]]:
    if not isinstance(value, list):
        raise LicenseError(f"{name}: 'quoteRects' must be a list of [x, y, w, h]")
    out = []
    for r in value:
        if not (isinstance(r, list) and len(r) == 4 and all(isinstance(v, (int, float)) and not isinstance(v, bool) for v in r)):
            raise LicenseError(f"{name}: 'quoteRects' must be a list of [x, y, w, h]")
        x, y, w, h = r
        if not (0 <= x <= 1 and 0 <= y <= 1 and 0 < w and 0 < h and x + w <= 1 + 1e-6 and y + h <= 1 + 1e-6):
            raise LicenseError(f"{name}: 'quoteRects' boxes must lie inside 0..1")
        out.append(list(r))
    return out


def read_license(media: Path, sources_index: dict | None = None) -> dict | None:
    """Read and validate an adjacent .license.json sidecar, or None if none exists.

    `Quotation` (a source shot) is accepted only when its `source_id` is in `sources_index`
    (library/sources-index.json); its `source_id` and `quoteRects` are kept."""
    sc = _sidecar_path(media)
    if sc is None:
        return None
    try:
        raw = json.loads(sc.read_text(encoding="utf-8"))
    except (OSError, ValueError) as e:
        raise LicenseError(f"{sc.name}: invalid JSON ({e})") from e
    if not isinstance(raw, dict):
        raise LicenseError(f"{sc.name}: must be a JSON object")
    out: dict[str, str] = {}
    for k in LICENSE_REQUIRED:
        v = raw.get(k)
        if not isinstance(v, str) or not v.strip():
            raise LicenseError(f"{sc.name}: missing or empty '{k}'")
        out[k] = v.strip()
    for k in LICENSE_OPTIONAL:
        v = raw.get(k)
        if v is not None:
            if not isinstance(v, str):
                raise LicenseError(f"{sc.name}: '{k}' must be a string")
            if v.strip():
                out[k] = v.strip()
    lic = out["license"]
    if lic.casefold() == QUOTATION.casefold():
        sid = raw.get("source_id")
        if not isinstance(sid, str) or not sid or sid not in (sources_index or {}):
            raise LicenseError(f"{sc.name}: Quotation needs the source_id of a saved source (got {sid!r})")
        out.update(license=QUOTATION, source_id=sid, quoteRects=_quote_rects(raw.get("quoteRects", []), sc.name))
        return out
    if _NC_ND.search(lic):
        raise LicenseError(f"{sc.name}: NC/ND licence is not allowed ({lic!r})")
    if not any(pat.match(lic) for pat in _ACCEPTED_LICENSES):
        raise LicenseError(f"{sc.name}: unsupported licence ({lic!r})")
    return out


def slugify(name: str) -> str:
    s = unicodedata.normalize("NFKD", name.replace("đ", "d").replace("Đ", "D"))
    s = s.encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-") or "media"


def run(*args) -> None:
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *args], check=True)


def probe(path: Path) -> dict:
    out = subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)],
                         capture_output=True, text=True, check=True).stdout
    return json.loads(out)


def unique(library: Path, stem: str, ext: str) -> Path:
    p, n = library / f"{stem}{ext}", 2
    while p.exists():
        p, n = library / f"{stem}-{n}{ext}", n + 1
    return p


def normalize_video(src: Path, dst: Path) -> None:
    v = next(s for s in probe(src)["streams"] if s["codec_type"] == "video")
    hdr = v.get("color_transfer") in ("smpte2084", "arib-std-b67")
    vf = ",".join(([TONEMAP] if hdr else []) + [SCALE, "fps=30", "format=yuv420p"])
    run("-i", str(src), "-vf", vf, "-c:v", "libx264", "-preset", "medium", "-crf", "20",
        "-c:a", "aac", "-b:a", "128k", "-ac", "2", "-movflags", "+faststart", str(dst))


def normalize_image(src: Path, dst: Path) -> None:
    # shortcut: relies on ffmpeg applying EXIF orientation; check the first real portrait phone photo.
    try:
        run("-i", str(src), "-vf", "scale='min(2160,iw)':-2", "-frames:v", "1", "-q:v", "2", str(dst))
    except subprocess.CalledProcessError:
        if not shutil.which("heif-convert"):
            raise RuntimeError(f"cannot decode {src.name}; for HEIC install: sudo apt install libheif-examples")
        tmp = dst.with_suffix(".tmp.jpg")
        subprocess.run(["heif-convert", str(src), str(tmp)], check=True, capture_output=True)
        run("-i", str(tmp), "-vf", "scale='min(2160,iw)':-2", "-frames:v", "1", "-q:v", "2", str(dst))
        tmp.unlink()


def thumb(path: Path, kind: str, duration: float, dst: Path) -> None:
    dst.parent.mkdir(parents=True, exist_ok=True)
    if kind == "video":
        run("-i", str(path), "-vf", f"fps={6 / max(duration, 0.5):.4f},scale=480:-2,tile=3x2", "-frames:v", "1", str(dst))
    else:
        run("-i", str(path), "-vf", "scale=480:-2", "-frames:v", "1", str(dst))


def entry(path: Path, kind: str) -> dict:
    info = probe(path)
    v = next(s for s in info["streams"] if s["codec_type"] == "video")
    w, h = int(v["width"]), int(v["height"])
    dur = round(float(info["format"].get("duration", 0)), 2) if kind == "video" else None
    return {"type": kind, "duration": dur, "width": w, "height": h,
            "orientation": "portrait" if h > w else "landscape" if w > h else "square",
            "description": "", "tags": [], "goodRanges": [[0, dur]] if kind == "video" else []}


def ingest(inbox: Path, library: Path) -> list[str]:
    library.mkdir(parents=True, exist_ok=True)
    index_path = library / "media-index.json"
    index = json.loads(index_path.read_text(encoding="utf-8")) if index_path.exists() else {}
    done, added = inbox / "_done", []
    inbox.mkdir(parents=True, exist_ok=True)
    try:
        sources_index = json.loads((library / SOURCES_INDEX).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        sources_index = {}
    sources_index = sources_index if isinstance(sources_index, dict) else {}
    for src in sorted(p for p in inbox.iterdir() if p.is_file()):
        ext = src.suffix.lower()
        if ext == ".json":
            continue
        kind = "video" if ext in VIDEO else "image" if ext in IMAGE else None
        if kind is None:
            print(f"skip (unsupported): {src.name}")
            continue
        sidecar = _sidecar_path(src)
        try:
            lic = read_license(src, sources_index)
        except LicenseError as e:
            print(f"FAILED {src.name}: {e}")
            continue
        dst = unique(library, slugify(src.stem), ".mp4" if kind == "video" else ".jpg")
        try:
            (normalize_video if kind == "video" else normalize_image)(src, dst)
            ent = entry(dst, kind)
            if lic:
                ent.update(lic)
            index[dst.name] = ent
            thumb(dst, kind, index[dst.name]["duration"] or 0, library / "thumbs" / f"{dst.stem}.jpg")
        except Exception as e:  # leave the original in inbox, drop partial output
            dst.unlink(missing_ok=True)
            index.pop(dst.name, None)
            print(f"FAILED {src.name}: {e}")
            continue
        write_json(index_path, index)
        done.mkdir(exist_ok=True)
        shutil.move(str(src), unique(done, src.stem, src.suffix))
        if sidecar is not None and sidecar.exists():
            shutil.move(str(sidecar), unique(done, sidecar.stem, sidecar.suffix))
        added.append(dst.name)
        print(f"ok: {src.name} -> library/{dst.name}")
    return added


if __name__ == "__main__":
    names = ingest(ROOT / "inbox", ROOT / "library")
    print(f"{len(names)} new file(s). Next: describe description, tags, goodRanges and visibleText in library/media-index.json from library/thumbs/.")
    sys.exit(0)

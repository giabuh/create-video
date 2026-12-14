"""Licensed stock search and download: Pexels, Pixabay and Wikimedia Commons.

Mappers turn a decoded provider response into result rows (pure). `fetch_json` and `fetch_file` are the only
network calls; tests replace them. Searches are cached for 24 hours under .cache/stock/, and `get` downloads only
rows remembered from a recent search, only from the provider's own hosts.
"""
import hashlib
import html
import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date
from pathlib import Path

from ingest import _ACCEPTED_LICENSES, _NC_ND, IMAGE, VIDEO

SOURCES = ("pexels", "pixabay", "commons")
USER_AGENT = "ReelStudio/1.0 (local video tool)"
TTL = 24 * 3600
TEXT_MAX = 120
KEY_ENV = {"pexels": "PEXELS_API_KEY", "pixabay": "PIXABAY_API_KEY"}
KEYS_FILE = Path.home() / ".config/reel-studio/keys.json"
HOSTS = {  # exact host names a download or thumb may come from (https only)
    "pexels": {"images.pexels.com", "videos.pexels.com"},
    "pixabay": {"pixabay.com", "cdn.pixabay.com"},
    "commons": {"upload.wikimedia.org", "thumb.wikimedia.org"},
}
PEXELS_LICENSE = ("Pexels License", "https://www.pexels.com/license/")
PIXABAY_LICENSE = ("Pixabay Content License", "https://pixabay.com/service/license-summary/")
PUBLIC = ("ref", "source", "type", "width", "height", "duration", "author", "license", "page", "thumb")
NAMES = {"pexels": "Pexels", "pixabay": "Pixabay", "commons": "Wikimedia Commons"}
COMMONS_MIME = {"image": {"image/jpeg", "image/png", "image/webp"}, "video": {"video/webm"}}
MAX_DOWNLOAD = 1536 * 1024 * 1024


class StockError(Exception):
    """A user-facing failure (message in Vietnamese)."""


class FetchError(Exception):
    """A network call failed; `status` is the HTTP status or None. Never carries the URL (it may hold a key)."""

    def __init__(self, status: int | None, reason: str = ""):
        super().__init__(f"HTTP {status}" if status else reason)
        self.status = status


# ---------- network seams ----------

def fetch_json(url: str, headers: dict) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, **headers})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        raise FetchError(e.code) from None
    except (urllib.error.URLError, TimeoutError, OSError, ValueError) as e:
        raise FetchError(None, type(e).__name__) from None


class _HostGuard(urllib.request.HTTPRedirectHandler):
    def __init__(self, hosts: set[str]):
        self.hosts = hosts

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        check_host(newurl, self.hosts)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch_file(url: str, dest: Path, hosts: set[str]) -> None:
    """Stream url into dest; every redirect hop must stay on `hosts`."""
    opener = urllib.request.build_opener(_HostGuard(hosts))
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with opener.open(req, timeout=60) as r, open(dest, "wb") as f:
            total = 0
            while chunk := r.read(1 << 20):
                total += len(chunk)
                if total > MAX_DOWNLOAD:
                    raise StockError("Tệp quá lớn, đã dừng tải.")
                f.write(chunk)
    except urllib.error.HTTPError as e:
        raise FetchError(e.code) from None
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        raise FetchError(None, type(e).__name__) from None


# ---------- helpers ----------

def check_host(url: str, hosts: set[str]) -> None:
    try:
        u = urllib.parse.urlsplit(url or "")
        host = u.hostname
    except ValueError:
        host = None
        u = None
    if not u or u.scheme != "https" or u.username or u.password or host not in hosts:
        raise StockError(f"Từ chối tải từ máy chủ ngoài nhà cung cấp: {host or '?'}")


def clip(s) -> str:
    s = re.sub(r"\s+", " ", str(s or "")).strip()
    return s if len(s) <= TEXT_MAX else s[: TEXT_MAX - 1].rstrip() + "…"


def strip_html(s) -> str:
    return html.unescape(re.sub(r"<[^>]*>", " ", str(s or "")))


def license_ok(name: str) -> bool:
    """Same rule as tools/ingest.py read_license."""
    name = (name or "").strip()
    return bool(name) and not _NC_ND.search(name) and any(p.match(name) for p in _ACCEPTED_LICENSES)


def _row(source, id_, kind, w, h, dur, author, lic, lic_url, page, thumb, download) -> dict:
    return {"ref": f"{source}:{id_}", "source": source, "type": kind, "width": int(w or 0), "height": int(h or 0),
            "duration": dur if kind == "video" else None, "author": clip(author), "license": lic, "page": page,
            "thumb": thumb or None, "download": download, "license_url": lic_url}


def _orient(row: dict) -> str:
    w, h = row["width"], row["height"]
    return "portrait" if h > w else "landscape" if w > h else "square"


def public(row: dict) -> dict:
    return {k: row.get(k) for k in PUBLIC}


# ---------- mappers (pure) ----------

def pexels_rows(data: dict, kind: str) -> tuple[list[dict], int]:
    rows = []
    if kind == "video":
        for v in data.get("videos") or []:
            files = [f for f in v.get("video_files") or [] if f.get("file_type") == "video/mp4" and f.get("link")]
            if not files:
                continue
            big = [f for f in files if min(f.get("width") or 0, f.get("height") or 0) >= 1080]
            f = min(big, key=lambda f: f["width"] * f["height"]) if big else max(files, key=lambda f: (f.get("width") or 0) * (f.get("height") or 0))
            rows.append(_row("pexels", v["id"], "video", v.get("width"), v.get("height"), v.get("duration"),
                             (v.get("user") or {}).get("name"), *PEXELS_LICENSE, v.get("url"), v.get("image"), f["link"]))
    else:
        for p in data.get("photos") or []:
            src = p.get("src") or {}
            if not src.get("original"):
                continue
            rows.append(_row("pexels", p["id"], "image", p.get("width"), p.get("height"), None, p.get("photographer"),
                             *PEXELS_LICENSE, p.get("url"), src.get("medium") or src.get("tiny"), src["original"]))
    return rows, 0


def pixabay_rows(data: dict, kind: str) -> tuple[list[dict], int]:
    rows = []
    for h in data.get("hits") or []:
        if kind == "video":
            vids = h.get("videos") or {}
            v = next((vids[k] for k in ("large", "medium") if (vids.get(k) or {}).get("url")), None)
            if not v:
                continue
            rows.append(_row("pixabay", h["id"], "video", v.get("width"), v.get("height"), h.get("duration"), h.get("user"),
                             *PIXABAY_LICENSE, h.get("pageURL"), v.get("thumbnail"), v["url"]))
        elif h.get("largeImageURL"):
            rows.append(_row("pixabay", h["id"], "image", h.get("imageWidth"), h.get("imageHeight"), None, h.get("user"),
                             *PIXABAY_LICENSE, h.get("pageURL"), h.get("previewURL") or h.get("webformatURL"), h["largeImageURL"]))
    return rows, 0


def _meta(em: dict, key: str) -> str:
    v = (em.get(key) or {}).get("value")
    return "" if v is None else str(v).strip()


def commons_rows(data: dict, kind: str) -> tuple[list[dict], int]:
    """Keep files whose licence is accepted, not NonFree, without Restrictions and with a named creator."""
    pages = (data.get("query") or {}).get("pages") or {}
    pages = sorted(pages.values() if isinstance(pages, dict) else pages, key=lambda p: p.get("index", 0))
    rows, dropped = [], 0
    for p in pages:
        info = (p.get("imageinfo") or [None])[0]
        if not info or info.get("mime") not in COMMONS_MIME[kind]:
            continue  # wrong media type (svg, pdf, audio...): not a licence drop
        em = info.get("extmetadata") or {}
        lic = _meta(em, "LicenseShortName")
        nonfree = _meta(em, "NonFree").lower() not in ("", "false", "0")
        author = clip(strip_html(_meta(em, "Artist")))
        if not license_ok(lic) or nonfree or _meta(em, "Restrictions") or not author:
            dropped += 1
            continue
        dur = info.get("duration")
        rows.append(_row("commons", p["pageid"], kind, info.get("width"), info.get("height"),
                         round(float(dur), 2) if dur else None, author, clip(lic), _meta(em, "LicenseUrl") or None,
                         info.get("descriptionurl"), info.get("thumburl"), info.get("url")))
    return rows, dropped


MAPPERS = {"pexels": pexels_rows, "pixabay": pixabay_rows, "commons": commons_rows}


# ---------- requests ----------

def request_for(source: str, query: str, kind: str, orientation: str | None, limit: int, key: str | None):
    if source == "pexels":
        base = "https://api.pexels.com/v1/videos/search" if kind == "video" else "https://api.pexels.com/v1/search"
        q = {"query": query, "per_page": min(max(limit, 1), 80)}
        if orientation:
            q["orientation"] = orientation
        return f"{base}?{urllib.parse.urlencode(q)}", {"Authorization": key}
    if source == "pixabay":
        base = "https://pixabay.com/api/videos/" if kind == "video" else "https://pixabay.com/api/"
        q = {"key": key, "q": query[:100], "per_page": min(max(limit, 3), 200), "safesearch": "true"}
        if kind == "image":
            q["image_type"] = "photo"
        if orientation and kind == "image":  # the video endpoint has no orientation parameter
            q["orientation"] = {"portrait": "vertical", "landscape": "horizontal"}[orientation]
        return f"{base}?{urllib.parse.urlencode(q)}", {}
    q = {"action": "query", "format": "json", "generator": "search", "gsrnamespace": 6,
         "gsrsearch": f"{query} filetype:{'video' if kind == 'video' else 'bitmap'}", "gsrlimit": min(limit * 2, 50),
         "prop": "imageinfo", "iiprop": "url|size|mime|mediatype|extmetadata", "iiurlwidth": 320}
    return f"https://commons.wikimedia.org/w/api.php?{urllib.parse.urlencode(q)}", {}


def load_keys(env=None, path: Path = KEYS_FILE) -> dict:
    env = os.environ if env is None else env
    try:
        stored = json.loads(path.read_text(encoding="utf-8"))
        stored = stored if isinstance(stored, dict) else {}
    except (OSError, ValueError):
        stored = {}
    out = {}
    for src, var in KEY_ENV.items():
        v = env.get(var) or stored.get(var) or stored.get(src)
        if isinstance(v, str) and v.strip():
            out[src] = v.strip()
    return out


def _reason(source: str, err: FetchError) -> str:
    name = NAMES[source]
    if err.status == 429:
        return f"{name}: vượt giới hạn số lượt gọi (429), hãy thử lại sau."
    if err.status in (400, 401, 403) and source in KEY_ENV:
        return f"{name}: khóa API bị từ chối (HTTP {err.status}), kiểm tra {KEY_ENV[source]}."
    if err.status:
        return f"{name}: máy chủ trả lỗi HTTP {err.status}."
    return f"{name}: không kết nối được ({err})."


def _cache_read(path: Path, now: float):
    try:
        c = json.loads(path.read_text(encoding="utf-8"))
        return c["data"] if now - c["at"] < TTL else None
    except (OSError, ValueError, KeyError, TypeError):
        return None


def _write(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    tmp.replace(path)


def _sha(*parts) -> str:
    return hashlib.sha256(json.dumps(parts, ensure_ascii=False).encode("utf-8")).hexdigest()[:16]


def remember(cache_dir: Path, rows: list[dict], now: float) -> None:
    path = cache_dir / "refs.json"
    try:
        refs = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        refs = {}
    refs = {k: v for k, v in refs.items() if isinstance(v, dict) and now - v.get("at", 0) < TTL}
    refs.update({r["ref"]: {"at": now, "row": r} for r in rows})
    _write(path, refs)


def search(query: str, *, kind: str = "image", sources=SOURCES, orientation: str | None = None, limit: int = 12,
           cache_dir: Path, keys: dict, now: float | None = None) -> dict:
    now = time.time() if now is None else now
    results, skipped, dropped = [], [], 0
    for src in sources:
        key = keys.get(src)
        if src in KEY_ENV and not key:
            skipped.append({"source": src, "reason": f"{NAMES[src]}: chưa có khóa API (đặt {KEY_ENV[src]} "
                                                     f"hoặc ghi vào ~/.config/reel-studio/keys.json), bỏ qua."})
            continue
        cpath = cache_dir / "search" / f"{_sha(src, kind, query, orientation, limit)}.json"
        data = _cache_read(cpath, now)
        if data is None:
            url, headers = request_for(src, query, kind, orientation, limit, key)
            try:
                data = fetch_json(url, headers)
                if not isinstance(data, dict) or data.get("error"):  # MediaWiki reports errors with HTTP 200
                    raise FetchError(None, "API error")
            except FetchError as e:
                skipped.append({"source": src, "reason": _reason(src, e)})
                continue
            _write(cpath, {"at": now, "data": data})
        rows, d = MAPPERS[src](data, kind)
        dropped += d
        results += [r for r in rows if not orientation or _orient(r) == orientation][:limit]
    remember(cache_dir, results, now)
    sheet = contact_sheet(results, cache_dir, _sha(query, kind, list(sources), orientation, limit)) if results else None
    return {"results": [public(r) for r in results], "skipped": skipped, "dropped": dropped,
            "sheet": str(sheet) if sheet else None}


# ---------- contact sheet ----------

def contact_sheet(rows: list[dict], cache_dir: Path, name: str) -> Path | None:
    """One JPG grid of thumbs with the ref under each; None without Pillow or when no thumb could be fetched."""
    try:
        from PIL import Image, ImageDraw
    except ImportError:
        return None
    tiles = []
    for r in rows:
        url = r.get("thumb")
        if not url:
            continue
        dest = cache_dir / "thumbs" / f"{_sha(url)}.img"
        try:
            if not dest.is_file():
                check_host(url, HOSTS[r["source"]])
                dest.parent.mkdir(parents=True, exist_ok=True)
                fetch_file(url, dest, HOSTS[r["source"]])
            with Image.open(dest) as im:
                im = im.convert("RGB")
                im.thumbnail((240, 240))
                tiles.append((r["ref"], im.copy()))
        except Exception:  # a missing thumb only leaves a gap in the sheet
            if dest.exists():
                dest.unlink()
    if not tiles:
        return None
    cols, cw, ch = min(4, len(tiles)), 250, 272
    rows_n = -(-len(tiles) // cols)
    sheet = Image.new("RGB", (cols * cw, rows_n * ch), "white")
    draw = ImageDraw.Draw(sheet)
    for i, (ref, im) in enumerate(tiles):
        x, y = (i % cols) * cw, (i // cols) * ch
        sheet.paste(im, (x + (cw - im.width) // 2, y + 5 + (240 - im.height) // 2))
        draw.text((x + 6, y + 250), ref, fill="black")
    out = cache_dir / f"sheet-{name}.jpg"
    sheet.save(out, "JPEG", quality=85)
    return out


# ---------- download ----------

def get(ref: str, *, cache_dir: Path, inbox: Path, now: float | None = None) -> str:
    """Download a remembered search result into inbox/<source>-<id>.<ext> plus a licence sidecar; return the name."""
    now = time.time() if now is None else now
    m = re.fullmatch(r"(pexels|pixabay|commons):(\d+)", (ref or "").strip())
    if not m:
        raise StockError(f"Mã không hợp lệ: {clip(ref)} (dạng <nguồn>:<số>, ví dụ pexels:123).")
    source, id_ = m.groups()
    try:
        entry = json.loads((cache_dir / "refs.json").read_text(encoding="utf-8")).get(m.group(0))
    except (OSError, ValueError):
        entry = None
    if not isinstance(entry, dict) or now - entry.get("at", 0) >= TTL:
        raise StockError(f"Không thấy {m.group(0)} trong kết quả tìm trong 24 giờ qua; hãy chạy lại "
                         "python3 tools/stock.py search trước.")
    row = entry["row"]
    if not license_ok(row.get("license")) or not row.get("author") or not row.get("page"):
        raise StockError(f"{m.group(0)}: thiếu tác giả hoặc giấy phép không được chấp nhận.")
    url = row.get("download") or ""
    check_host(url, HOSTS[source])
    ext = Path(urllib.parse.urlsplit(url).path).suffix.lower()
    if ext not in (VIDEO if row.get("type") == "video" else IMAGE):
        raise StockError(f"{m.group(0)}: định dạng tệp không hỗ trợ ({ext or '?'}).")
    inbox.mkdir(parents=True, exist_ok=True)
    name = f"{source}-{id_}{ext}"
    dest, part = inbox / name, inbox / f"{name}.part"
    try:
        fetch_file(url, part, HOSTS[source])
        part.replace(dest)
    except FetchError as e:
        raise StockError(f"Tải {m.group(0)} thất bại: {e}.") from None
    finally:
        part.unlink(missing_ok=True)
    sidecar = {"source_url": row["page"], "author": row["author"], "license": row["license"],
               "retrieved": date.fromtimestamp(now).isoformat()}
    if row.get("license_url"):
        sidecar["license_url"] = row["license_url"]
    _write(inbox / f"{name}.license.json", sidecar)
    return name

"""Shared source store: saved documents in library/sources/<id>/ that scripts cite by id (spec section 1)."""
import fcntl
import hashlib
import json
import re
import shutil
import subprocess
import tempfile
import threading
import unicodedata
from contextlib import contextmanager
from datetime import date
from pathlib import Path

from reel.config import load_json, write_json

STORE = "library/sources"
INDEX = "library/sources-index.json"

ALLOWED_DIRS = ("inbox", "app/.data/chats")
KINDS = {".pdf": "pdf", ".png": "image", ".jpg": "image", ".jpeg": "image", ".webp": "image", ".txt": "text", ".md": "text"}
MAX_FILE = 50 * 1024 * 1024
TEXT_CAP = 400_000
LOAD_TIMEOUT_MS = 30_000
SUBPROCESS_TIMEOUT = 120  # seconds for each poppler or ffmpeg run on a file
# An image must start with its format's signature, so ffmpeg never guesses the format of an untrusted file.
_MAGIC = {".png": (b"\x89PNG\r\n\x1a\n",), ".jpg": (b"\xff\xd8\xff",), ".jpeg": (b"\xff\xd8\xff",)}
_DEMUXER = {".png": "png_pipe", ".jpg": "jpeg_pipe", ".jpeg": "jpeg_pipe", ".webp": "webp_pipe"}
FIND_MAX, FIND_WINDOW, SHOW_MAX = 8, 300, 4000
CAPTURE = Path(__file__).resolve().parents[1] / "capture.mjs"

CAPTURE_ERRORS = {
    "blocked": "Địa chỉ bị chặn: trang dẫn tới máy này hoặc mạng nội bộ.",
    "timeout": "Hết thời gian chờ trang tải.",
    "too_large": "Trang quá lớn (trên 5 MB).",
    "unreachable": "Không mở được trang (không kết nối được hoặc trang báo lỗi).",
    "bad_url": "Chỉ nhận địa chỉ http hoặc https.",
}

_ID_RE = re.compile(r"^[a-z0-9][a-z0-9-]*$")
_SCHEME_RE = re.compile(r"^[A-Za-z][A-Za-z0-9+.-]*:")
_HYPHEN_BREAK = re.compile(r"[-\u2010\u2011][^\S\n]*\n\s*")
_CHAR_MAP = {**{c: "'" for c in "\u2018\u2019\u201a\u201b\u2032"},
             **{c: '"' for c in "\u201c\u201d\u201e\u201f\u2033\u00ab\u00bb"},
             **{c: "-" for c in "\u2010\u2011\u2012\u2013\u2014\u2015\u2212"}}


class SourceError(Exception):
    """Message is Vietnamese and shown as is; `code` names a capture failure when there is one."""

    def __init__(self, message: str, code: str | None = None):
        super().__init__(message)
        self.code = code


def _fold(text: str) -> tuple[str, list[int]]:
    """normalize() without the NFC step, plus the index in `text` of every output character."""
    out: list[str] = []
    where: list[int] = []
    i, n = 0, len(text)
    while i < n:
        c = text[i]
        if c == "\u00ad":
            i += 1
            continue
        m = _HYPHEN_BREAK.match(text, i)
        if m:
            i = m.end()
            continue
        if c.isspace():
            j = i
            while j < n and (text[j].isspace() or text[j] == "\u00ad"):
                j += 1
            if out and out[-1] != " ":
                out.append(" ")
                where.append(i)
            i = j
            continue
        for ch in _CHAR_MAP.get(c, c).casefold():
            out.append(ch)
            where.append(i)
        i += 1
    if out and out[-1] == " ":
        out.pop()
        where.pop()
    return "".join(out), where


def normalize(text: str) -> str:
    return _fold(unicodedata.normalize("NFC", text))[0]


def has_quote(text: str, quote: str) -> bool:
    return normalize(quote) in normalize(text)


def load_index(root: Path) -> dict[str, dict]:
    path = Path(root) / INDEX
    if not path.exists():
        return {}
    try:
        index = load_json(path)
    except (OSError, ValueError):
        index = None
    if not isinstance(index, dict):
        raise SourceError(f"Không đọc được {INDEX}.")
    return index


def _entry(root: Path, source_id: str) -> dict:
    entry = load_index(root).get(source_id) if _ID_RE.match(source_id or "") else None
    if entry is None:
        raise SourceError(f"Không có nguồn mã {source_id}.")
    return entry


def source_text(root: Path, source_id: str) -> str | None:
    if not _ID_RE.match(source_id or "") or source_id not in load_index(root):
        return None
    path = Path(root) / STORE / source_id / "text.txt"
    return path.read_text(encoding="utf-8") if path.is_file() else None


def _text_of(root: Path, source_id: str) -> tuple[dict, str]:
    entry = _entry(root, source_id)
    text = source_text(root, source_id)
    if text is None:
        raise SourceError(f"Tệp của nguồn {source_id} không có trên máy này (chạy tools/sync.sh pull).")
    return entry, unicodedata.normalize("NFC", text)


def _slug(text: str) -> str:
    s = unicodedata.normalize("NFKD", text.replace("đ", "d").replace("Đ", "D"))
    s = re.sub(r"[^a-z0-9]+", "-", s.encode("ascii", "ignore").decode().lower()).strip("-")
    return s[:40].strip("-") or "nguon"


def _sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


@contextmanager
def _locked(root: Path):
    lock = Path(root) / f"{INDEX}.lock"
    lock.parent.mkdir(parents=True, exist_ok=True)
    with lock.open("w") as f:
        fcntl.flock(f, fcntl.LOCK_EX)
        yield


def _allowed_file(root: Path, target: str) -> Path:
    root = Path(root).resolve()
    path = Path(target)
    path = (path if path.is_absolute() else root / path).resolve()
    if not any(path.is_relative_to(root / d) for d in ALLOWED_DIRS):
        raise SourceError("Chỉ nhận tệp trong inbox/ hoặc tệp gửi qua khung chat.")
    if not path.is_file():
        raise SourceError(f"Không tìm thấy tệp {target}.")
    if path.suffix.lower() not in KINDS:
        raise SourceError("Loại tệp không hỗ trợ: chỉ nhận pdf, png, jpg, jpeg, webp, txt, md.")
    if path.stat().st_size > MAX_FILE:
        raise SourceError("Tệp quá lớn (trên 50 MB).")
    ext = path.suffix.lower()
    if ext in _DEMUXER:
        with path.open("rb") as f:
            head = f.read(12)
        ok = head[:4] == b"RIFF" and head[8:12] == b"WEBP" if ext == ".webp" else head.startswith(_MAGIC[ext])
        if not ok:
            raise SourceError(f"Tệp {path.name} không phải ảnh {ext[1:]} thật.")
    return path


def _run(cmd: list[str], **kw) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, capture_output=True, check=True, timeout=SUBPROCESS_TIMEOUT, **kw)


def _read_bounded(cmd: list[str], limit: int) -> bytes:
    """stdout of cmd, at most `limit` bytes; the process is killed once the limit is reached or time runs out."""
    proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    expired = threading.Event()

    def stop():
        expired.set()
        proc.kill()

    timer = threading.Timer(SUBPROCESS_TIMEOUT, stop)
    timer.start()
    chunks, size = [], 0
    try:
        while size < limit:
            chunk = proc.stdout.read(min(1 << 16, limit - size))
            if not chunk:
                break
            chunks.append(chunk)
            size += len(chunk)
        full = size >= limit
        if full:
            proc.kill()
        proc.wait()
    finally:
        timer.cancel()
        proc.stdout.close()
    if expired.is_set() and not full:
        raise subprocess.TimeoutExpired(cmd, SUBPROCESS_TIMEOUT)
    if not full and proc.returncode != 0:
        raise subprocess.CalledProcessError(proc.returncode, cmd)
    return b"".join(chunks)


def _pdf_info(path: Path) -> tuple[str, int | None]:
    """Title and page count from pdfinfo; ("", None) when pdfinfo cannot read the file."""
    try:
        info = _run(["pdfinfo", "-enc", "UTF-8", str(path)], text=True).stdout
    except (OSError, subprocess.CalledProcessError):
        return "", None
    title = re.search(r"^Title:\s*(.+)$", info, re.M)
    pages = re.search(r"^Pages:\s*(\d+)", info, re.M)
    return (title.group(1).strip() if title else ""), (int(pages.group(1)) if pages else None)


def _fill_from_file(path: Path, kind: str, tmp: Path) -> dict:
    """Copies the original into tmp, writes text.txt and preview.jpg; returns fields read from the file."""
    ext = path.suffix.lower()
    shutil.copyfile(path, tmp / f"original{ext}")
    original = tmp / f"original{ext}"
    fields = {"title": path.stem, "pages": None}
    try:
        if kind == "pdf":
            title, pages = _pdf_info(original)
            # UTF-8 is at most 4 bytes a character, so 4x the cap in bytes holds at least TEXT_CAP characters.
            raw = _read_bounded(["pdftotext", "-enc", "UTF-8", str(original), "-"], 4 * TEXT_CAP)
            text = raw.decode("utf-8", "replace")[:TEXT_CAP]
            fields["pages"] = pages if pages is not None else text.count("\f")
            fields["title"] = title or path.stem
            _run(["pdftoppm", "-jpeg", "-f", "1", "-l", "1", "-scale-to", "1280", "-singlefile", str(original), str(tmp / "preview")])
        elif kind == "image":
            text = ""
            _run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-protocol_whitelist", "file",
                  "-f", _DEMUXER[ext], "-i", str(original),
                  "-vf", "scale='min(1280,iw)':-2", "-frames:v", "1", str(tmp / "preview.jpg")])
        else:
            with original.open("rb") as f:
                text = f.read(4 * TEXT_CAP).decode("utf-8", "replace")[:TEXT_CAP]
    except subprocess.TimeoutExpired:
        raise SourceError(f"Xử lý tệp {path.name} quá lâu, đã dừng.") from None
    except (OSError, subprocess.CalledProcessError):
        raise SourceError(f"Không đọc được tệp {path.name}.") from None
    text = unicodedata.normalize("NFC", text)[:TEXT_CAP]
    (tmp / "text.txt").write_text(text, encoding="utf-8")
    fields["chars"] = len(text)
    fields["textLayer"] = bool(text.replace("\f", "").strip())
    return fields


def _capture(url: str, tmp: Path, allow_hosts: frozenset[str]) -> dict:
    opts = json.dumps({"allowHosts": sorted(allow_hosts), "timeoutMs": LOAD_TIMEOUT_MS})
    try:
        proc = subprocess.run(["node", str(CAPTURE), "snapshot", url, str(tmp)], input=opts, capture_output=True,
                              text=True, timeout=LOAD_TIMEOUT_MS / 1000 + 60)
    except subprocess.TimeoutExpired:
        raise SourceError(CAPTURE_ERRORS["timeout"], "timeout") from None
    except OSError:
        raise SourceError("Không chạy được node để lưu trang web.") from None
    if proc.returncode != 0:
        try:
            code = json.loads(proc.stdout.strip().splitlines()[-1])["error"]
        except (IndexError, ValueError, KeyError, TypeError):
            code = "unreachable"
        code = code if code in CAPTURE_ERRORS else "unreachable"
        raise SourceError(CAPTURE_ERRORS[code], code)
    meta = load_json(tmp / "meta.json")
    (tmp / "meta.json").unlink()
    text = unicodedata.normalize("NFC", (tmp / "text.txt").read_text(encoding="utf-8"))[:TEXT_CAP]
    (tmp / "text.txt").write_text(text, encoding="utf-8")
    return {"title": meta.get("title") or "", "publisher": meta.get("publisher") or None, "finalUrl": meta.get("finalUrl") or url,
            "pages": None, "chars": len(text), "textLayer": bool(text.strip())}


def add(root: Path, target: str, *, by: str = "assistant", title: str | None = None, refresh: bool = False,
        allow_hosts: frozenset[str] = frozenset()) -> dict:
    root = Path(root)
    if by not in ("creator", "assistant"):
        raise SourceError("--by chỉ nhận creator hoặc assistant.")
    is_url = bool(_SCHEME_RE.match(target))
    if is_url:
        if not refresh:
            same = [e for e in load_index(root).values() if e.get("url") == target]
            if same:
                return same[-1]
        kind, path = "web", None
    else:
        path = _allowed_file(root, target)
        kind = KINDS[path.suffix.lower()]
        sha = _sha256(path)
        same = [e for e in load_index(root).values() if e.get("sha256") == sha and e.get("kind") != "web"]
        if same:
            return same[-1]

    store = root / STORE
    store.mkdir(parents=True, exist_ok=True)
    tmp = Path(tempfile.mkdtemp(prefix=".tmp-", dir=store))
    try:
        if kind == "web":
            fields = _capture(target, tmp, allow_hosts)
            sha = _sha256(tmp / "original.mhtml")
            fallback = re.sub(r"^www\.", "", re.sub(r"^[a-z]+://", "", fields.pop("finalUrl")).split("/")[0].split(":")[0])
        else:
            fields = _fill_from_file(path, kind, tmp)
            fallback = path.stem
        name = (title or "").strip() or fields["title"].strip() or fallback
        source_id = f"{_slug(name)}-{sha[:8]}"
        entry = {"id": source_id, "kind": kind, "title": name, "url": target if kind == "web" else None,
                 "publisher": fields.get("publisher"), "retrieved": date.today().isoformat(), "addedBy": by,
                 "sha256": sha, "pages": fields["pages"], "chars": fields["chars"], "textLayer": fields["textLayer"]}
        with _locked(root):
            index = load_index(root)
            final = store / source_id
            if source_id in index and final.is_dir():
                return index[source_id]
            write_json(tmp / "source.json", entry)
            if final.exists():
                shutil.rmtree(final)
            tmp.rename(final)
            index[source_id] = entry
            write_json(root / INDEX, index)
        return entry
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def _pages(entry: dict, text: str) -> list[str]:
    if entry.get("kind") != "pdf":
        return [text]
    pages = text.split("\f")
    return pages[:-1] if len(pages) > 1 and pages[-1] == "" else pages


def find(root: Path, source_id: str, phrase: str) -> list[dict]:
    entry, text = _text_of(root, source_id)
    needle = normalize(phrase)
    if not needle:
        raise SourceError("Cụm từ cần tìm đang trống.")
    hits: list[dict] = []
    for number, page in enumerate(_pages(entry, text), start=1):
        folded, where = _fold(page)
        k = folded.find(needle)
        while k != -1 and len(hits) < FIND_MAX:
            start, end = where[k], where[k + len(needle) - 1] + 1
            pad = max(0, (FIND_WINDOW - (end - start)) // 2)
            lo = max(0, min(start - pad, len(page) - FIND_WINDOW))
            hits.append({"page": number if entry.get("kind") == "pdf" else None, "offset": start,
                         "text": page[lo:lo + FIND_WINDOW] if end - start < FIND_WINDOW else page[start:start + FIND_WINDOW]})
            k = folded.find(needle, k + len(needle))
        if len(hits) >= FIND_MAX:
            break
    return hits


def show(root: Path, source_id: str, *, page: int | None = None, start: int = 0) -> str:
    entry, text = _text_of(root, source_id)
    if start < 0:
        raise SourceError("--from phải là số không âm.")
    if page is not None:
        pages = _pages(entry, text)
        if entry.get("kind") != "pdf":
            raise SourceError("--page chỉ dùng cho nguồn PDF.")
        if not 1 <= page <= len(pages):
            raise SourceError(f"Nguồn {source_id} có {len(pages)} trang.")
        text = pages[page - 1]
    return text[start:start + SHOW_MAX]


# --- shot: a cited screenshot of the quoted passage (spec section 5) ---

SHOT_DPI = 144  # pdftoppm resolution: 2 pixels per PDF point, like the web shot's device scale 2
SHOT_PAD = 12  # points (PDF) of margin around the passage; CSS pixels for web are set in capture.mjs
SHOT_MAX_SPAN = 240  # points of context kept above and below the quote when its block is taller
BBOX_LIMIT = 20 * 1024 * 1024  # bytes of pdftotext -bbox-layout output read for one page
_XHTML = "{http://www.w3.org/1999/xhtml}"
NOT_FOUND = "Không tìm thấy đoạn trích trong nguồn {id}{where}. Dùng \"sources.py find {id} ...\" để lấy đúng nguyên văn."


def _not_found(source_id: str, page: int | None = None) -> SourceError:
    return SourceError(NOT_FOUND.format(id=source_id, where=f" (trang {page})" if page else ""), "quote_not_found")


def _norm_rect(x: float, y: float, w: float, h: float, cw: float, ch: float) -> list[float]:
    """[x, y, w, h] of a box inside a cw x ch image, as fractions clamped to 0..1."""
    x0, y0 = min(max(x / cw, 0.0), 1.0), min(max(y / ch, 0.0), 1.0)
    x1, y1 = min(max((x + w) / cw, 0.0), 1.0), min(max((y + h) / ch, 0.0), 1.0)
    return [round(x0, 4), round(y0, 4), round(x1 - x0, 4), round(y1 - y0, 4)]


def _pdf_words(pdf: Path, page: int) -> tuple[float, float, list[dict]]:
    """Page size in points and the page's words in reading order: {text, box, line, block}."""
    import xml.etree.ElementTree as ET  # the XML is pdftotext output made on this machine
    raw = _read_bounded(["pdftotext", "-enc", "UTF-8", "-f", str(page), "-l", str(page), "-bbox-layout", str(pdf), "-"], BBOX_LIMIT)
    root = ET.fromstring(raw)
    node = root.find(f".//{_XHTML}page")
    if node is None:
        return 0.0, 0.0, []
    words: list[dict] = []
    line_no = 0
    for block_no, block in enumerate(node.iter(f"{_XHTML}block")):
        bbox = tuple(float(block.get(k)) for k in ("xMin", "yMin", "xMax", "yMax"))
        for line in block.iter(f"{_XHTML}line"):
            line_no += 1
            for word in line.iter(f"{_XHTML}word"):
                words.append({"text": unicodedata.normalize("NFC", word.text or ""), "line": line_no, "block": bbox,
                              "box": tuple(float(word.get(k)) for k in ("xMin", "yMin", "xMax", "yMax"))})
    return float(node.get("width")), float(node.get("height")), words


def _locate_words(words: list[dict], quote: str) -> list[dict] | None:
    """The words that hold the normalised quote, folding the page text the same way as has_quote()."""
    parts: list[str] = []
    owner: list[int] = []
    for i, w in enumerate(words):
        if i:
            sep = "\n" if w["line"] != words[i - 1]["line"] else " "
            parts.append(sep)
            owner.append(i)
        parts.append(w["text"])
        owner.extend([i] * len(w["text"]))
    text = "".join(parts)
    folded, where = _fold(text)
    needle = normalize(quote)
    k = folded.find(needle) if needle else -1
    if k == -1:
        return None
    first, last = owner[where[k]], owner[where[k + len(needle) - 1]]
    return words[first:last + 1]


def _shot_pdf(entry: dict, pdf: Path, quote: str, page: int | None, root: Path, out: Path) -> list[list[float]]:
    source_id = entry["id"]
    if entry.get("textLayer") is False:
        raise SourceError(f"Nguồn {source_id} không có lớp chữ nên không tìm được đoạn trích; chụp lại trang làm ảnh rồi dùng --rect.")
    _, text = _text_of(root, source_id)
    pages = _pages(entry, text)
    total = entry.get("pages") or len(pages)
    if page is not None and not 1 <= page <= total:
        raise SourceError(f"Nguồn {source_id} có {total} trang.")
    candidates = [page] if page is not None else [n for n, t in enumerate(pages, 1) if has_quote(t, quote)]
    for number in candidates:
        width, height, words = _pdf_words(pdf, number)
        hit = _locate_words(words, quote)
        if not hit:
            continue
        x0 = min(w["block"][0] for w in hit)
        x1 = max(w["block"][2] for w in hit)
        qy0, qy1 = min(w["box"][1] for w in hit), max(w["box"][3] for w in hit)
        y0 = max(min(w["block"][1] for w in hit), qy0 - SHOT_MAX_SPAN)
        y1 = min(max(w["block"][3] for w in hit), qy1 + SHOT_MAX_SPAN)
        x0, y0 = max(0.0, min(x0, min(w["box"][0] for w in hit)) - SHOT_PAD), max(0.0, y0 - SHOT_PAD)
        x1, y1 = min(width, max(x1, max(w["box"][2] for w in hit)) + SHOT_PAD), min(height, y1 + SHOT_PAD)
        scale = SHOT_DPI / 72
        px, py = int(x0 * scale), int(y0 * scale)
        pw, ph = int(-(-x1 * scale // 1)) - px, int(-(-y1 * scale // 1)) - py
        _run(["pdftoppm", "-f", str(number), "-l", str(number), "-r", str(SHOT_DPI), "-x", str(px), "-y", str(py),
              "-W", str(pw), "-H", str(ph), "-png", "-singlefile", str(pdf), str(out.with_suffix(""))])
        lines: dict[int, list[float]] = {}
        for w in hit:  # one box per line, in reading order
            b = lines.setdefault(w["line"], list(w["box"]))
            b[0], b[1], b[2], b[3] = min(b[0], w["box"][0]), min(b[1], w["box"][1]), max(b[2], w["box"][2]), max(b[3], w["box"][3])
        return [_norm_rect(b[0] * scale - px, b[1] * scale - py, (b[2] - b[0]) * scale, (b[3] - b[1]) * scale, pw, ph)
                for b in lines.values()]
    raise _not_found(source_id, page)


def _image_size(path: Path) -> tuple[int, int]:
    ext = path.suffix.lower()
    info = _run(["ffprobe", "-v", "error", "-protocol_whitelist", "file", "-f", _DEMUXER[ext], "-select_streams", "v:0",
                 "-show_entries", "stream=width,height", "-of", "json", str(path)], text=True).stdout
    stream = json.loads(info)["streams"][0]
    return int(stream["width"]), int(stream["height"])


def _shot_image(original: Path, rect: tuple[int, int, int, int] | None, out: Path) -> list[list[float]]:
    # ffmpeg turns a photo upright from its EXIF orientation, so size and crop are read from that upright copy
    upright = out.with_name("upright.png")
    _run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-protocol_whitelist", "file", "-f", _DEMUXER[original.suffix.lower()],
          "-i", str(original), "-frames:v", "1", str(upright)])
    original = upright
    width, height = _image_size(original)
    if rect is None:
        x, y, w, h, rects = 0, 0, width, height, []
    else:
        rx, ry, rw, rh = rect
        if rw <= 0 or rh <= 0 or rx < 0 or ry < 0 or rx + rw > width or ry + rh > height:
            raise SourceError(f"--rect nằm ngoài ảnh ({width}x{height} điểm ảnh) hoặc có cạnh bằng 0.")
        pad = max(8, round(0.1 * max(rw, rh)))
        x, y = max(0, rx - pad), max(0, ry - pad)
        w, h = min(width, rx + rw + pad) - x, min(height, ry + rh + pad) - y
        rects = [_norm_rect(rx - x, ry - y, rw, rh, w, h)]
    _run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-protocol_whitelist", "file", "-f", _DEMUXER[original.suffix.lower()],
          "-i", str(original), "-vf", f"crop={w}:{h}:{x}:{y}", "-frames:v", "1", str(out)])
    return rects


def _shot_web(source_id: str, mhtml: Path, quote: str, out: Path) -> list[list[float]]:
    try:
        proc = subprocess.run(["node", str(CAPTURE), "shot", str(mhtml), quote, str(out)], input="{}", capture_output=True,
                              text=True, timeout=SUBPROCESS_TIMEOUT)
    except subprocess.TimeoutExpired:
        raise SourceError("Chụp trang đã lưu quá lâu, đã dừng.") from None
    except OSError:
        raise SourceError("Không chạy được node để chụp trang đã lưu.") from None
    try:
        result = json.loads(proc.stdout.strip().splitlines()[-1])
    except (IndexError, ValueError):
        result = {}
    if proc.returncode == 0 and isinstance(result, dict) and isinstance(result.get("rects"), list) and out.is_file():
        return [_norm_rect(*r, 1, 1) for r in result["rects"] if isinstance(r, list) and len(r) == 4
                and all(isinstance(v, (int, float)) for v in r)]
    if isinstance(result, dict) and result.get("error") == "quote_not_found":
        raise _not_found(source_id)
    raise SourceError(f"Không mở được bản lưu của trang {source_id}.")


def _next_name(root: Path, source_id: str) -> str:
    """inbox/<id>-<n>.png with n not used by an earlier shot (waiting in inbox, ingested, or in library)."""
    n = 1
    while any(p.exists() for p in (root / "inbox" / f"{source_id}-{n}.png", root / "inbox" / "_done" / f"{source_id}-{n}.png",
                                   root / "library" / f"{source_id}-{n}.jpg")):
        n += 1
    return f"{source_id}-{n}.png"


def shot(root: Path, source_id: str, quote: str, *, page: int | None = None,
         rect: tuple[int, int, int, int] | None = None) -> str:
    """Writes inbox/<id>-<n>.png of the quoted passage and its Quotation sidecar; returns the file name.

    Web: the block that holds the quote, from the offline snapshot. PDF: the region of the quote's words on the page.
    Image: the whole image, or the --rect region (pixels of the original) with a margin. Nothing is written on failure."""
    root = Path(root)
    entry = _entry(root, source_id)
    kind = entry.get("kind")
    if rect is not None and kind != "image":
        raise SourceError("--rect chỉ dùng cho nguồn ảnh.")
    if page is not None and kind != "pdf":
        raise SourceError("--page chỉ dùng cho nguồn PDF.")
    if kind not in ("web", "pdf", "image"):
        raise SourceError(f"Nguồn {source_id} là văn bản thuần, không có hình để chụp.")
    if kind != "image" and not normalize(quote or ""):
        raise SourceError("Đoạn trích đang trống.")
    folder = root / STORE / source_id
    originals = sorted(folder.glob("original.*")) if folder.is_dir() else []
    if not originals:
        raise SourceError(f"Tệp của nguồn {source_id} không có trên máy này (chạy tools/sync.sh pull).")
    original = originals[0]
    tmp = Path(tempfile.mkdtemp(prefix=".shot-", dir=root / STORE))
    try:
        out = tmp / "shot.png"
        try:
            if kind == "web":
                rects = _shot_web(source_id, original, quote, out)
            elif kind == "pdf":
                rects = _shot_pdf(entry, original, quote, page, root, out)
            else:
                if original.suffix.lower() not in _DEMUXER:
                    raise SourceError(f"Không đọc được ảnh của nguồn {source_id}.")
                rects = _shot_image(original, rect, out)
        except subprocess.TimeoutExpired:
            raise SourceError(f"Chụp nguồn {source_id} quá lâu, đã dừng.") from None
        except (OSError, ValueError, KeyError, IndexError, SyntaxError, subprocess.CalledProcessError):
            # SyntaxError covers xml.etree's ParseError on unreadable pdftotext output
            raise SourceError(f"Không chụp được nguồn {source_id}.") from None
        if not out.is_file():
            raise SourceError(f"Không chụp được nguồn {source_id}.")
        sidecar = {"source_url": entry.get("url") or f"{STORE}/{source_id}",
                   "author": (entry.get("publisher") or "").strip() or entry.get("title") or source_id,
                   "license": "Quotation", "retrieved": entry.get("retrieved") or date.today().isoformat(),
                   "source_id": source_id, "quoteRects": rects}
        inbox = root / "inbox"
        inbox.mkdir(parents=True, exist_ok=True)
        with _locked(root):
            name = _next_name(root, source_id)
            # the sidecar goes first, so an ingest running now never sees the image without its licence
            side = inbox / f"{name}.license.json"
            try:
                side.write_text(json.dumps(sidecar, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
                shutil.move(out, inbox / name)  # a rename, or a copy when inbox/ is on another disk
            except OSError:
                side.unlink(missing_ok=True)
                (inbox / name).unlink(missing_ok=True)
                raise SourceError(f"Không ghi được ảnh chụp nguồn {source_id} vào inbox/.") from None
        return name
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

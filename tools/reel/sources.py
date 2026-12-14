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

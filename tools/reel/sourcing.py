"""Sourcing in projects/<slug>/script.json: claims tied to verified quotes, labels, and their check rules (spec section 3).

Pure functions over the script dict. Not part of the approval hash: attaching a source after approval keeps the approval.
Messages are Vietnamese (shown in the app).
"""
import re
from typing import Callable

from .sources import SourceError, has_quote

LABELS = ("advice", "bridge")
QUOTE_LEN = (20, 300)
TEXT_LEN = (1, 300)
WHERE_MAX = 300
_CLAIM_ID = re.compile(r"^c(\d+)$")


def _f(rule: str, message: str, beat: str | None = None) -> dict:
    return {"rule": rule, "beat": beat, "message": message}


def _sourcing(script: dict) -> dict:
    return script["sourcing"] if isinstance(script.get("sourcing"), dict) else {}


def claims(script: dict) -> list[dict]:
    """The well-formed (object) claims of the script; [] when sourcing or its claims list is malformed."""
    items = _sourcing(script).get("claims")
    return [c for c in items if isinstance(c, dict)] if isinstance(items, list) else []


def _beat_ids(script: dict) -> list[str]:
    beats = script.get("beats")
    return [b["id"] for b in beats if isinstance(b, dict) and isinstance(b.get("id"), str)] if isinstance(beats, list) else []


def _str_len(value, lo: int, hi: int) -> bool:
    """A string whose length, with runs of whitespace counted once, is within [lo, hi]."""
    return isinstance(value, str) and lo <= len(" ".join(value.split())) <= hi


def cited(script: dict) -> list[str]:
    """Source ids the script names in sourcing.sources or in a claim, in order, without duplicates."""
    sources = _sourcing(script).get("sources")
    ids = (list(sources) if isinstance(sources, list) else []) + [c.get("source") for c in claims(script)]
    return list(dict.fromkeys(i for i in ids if isinstance(i, str)))


def research_text(script: dict) -> str:
    """The quotes and texts of all claims, one per line (read by the number rule)."""
    lines = []
    for c in claims(script):
        for k in ("quote", "text"):
            if isinstance(c.get(k), str) and c[k].strip():
                lines.append(" ".join(c[k].split()))
    return "\n".join(lines)


def _shape(sourcing, beat_ids: set[str], index: dict) -> list[str]:
    """Problems with the shape, ids and references of `sourcing`; empty when it is sound."""
    if not isinstance(sourcing, dict):
        return ['"sourcing" phải là một object.']
    out: list[str] = []
    sources = sourcing.get("sources", [])
    if not isinstance(sources, list) or not all(isinstance(i, str) for i in sources):
        out.append('"sourcing.sources" phải là danh sách mã nguồn.')
    else:
        out += [f"Không có nguồn mã {i} trong kho nguồn." for i in dict.fromkeys(sources) if i not in index]
    claims = sourcing.get("claims", [])
    if not isinstance(claims, list):
        out.append('"sourcing.claims" phải là danh sách nhận định.')
        claims = []
    seen: set[str] = set()
    for n, c in enumerate(claims, 1):
        if not isinstance(c, dict):
            out.append(f"Nhận định thứ {n} không phải object.")
            continue
        name = c.get("id")
        if not (isinstance(name, str) and name.strip()):
            name = f"thứ {n}"
            out.append(f"Nhận định {name} thiếu mã (id).")
        elif name in seen:
            out.append(f"Mã nhận định {name} bị trùng.")
        seen.add(name)
        if not isinstance(c.get("source"), str) or not c["source"]:
            out.append(f"Nhận định {name} thiếu mã nguồn (source).")
        elif c["source"] not in index:
            out.append(f"Nhận định {name}: không có nguồn mã {c['source']} trong kho nguồn.")
        if not _str_len(c.get("quote"), *QUOTE_LEN):
            out.append(f"Nhận định {name}: đoạn trích (quote) cần dài {QUOTE_LEN[0]} đến {QUOTE_LEN[1]} ký tự.")
        if not _str_len(c.get("text"), *TEXT_LEN):
            out.append(f"Nhận định {name}: nội dung (text) cần dài {TEXT_LEN[0]} đến {TEXT_LEN[1]} ký tự.")
        if c.get("where") is not None and not _str_len(c["where"], 0, WHERE_MAX):
            out.append(f"Nhận định {name}: vị trí (where) phải là chữ, tối đa {WHERE_MAX} ký tự.")
        beats = c.get("beats", [])
        if not isinstance(beats, list) or not all(isinstance(b, str) for b in beats):
            out.append(f"Nhận định {name}: \"beats\" phải là danh sách mã câu.")
        else:
            out += [f"Nhận định {name} gắn với câu {b} không có trong kịch bản." for b in dict.fromkeys(beats) if b not in beat_ids]
    labels = sourcing.get("labels", {})
    if not isinstance(labels, dict):
        out.append('"sourcing.labels" phải là object: mã câu -> "advice" hoặc "bridge".')
    else:
        for b, v in labels.items():
            if b not in beat_ids:
                out.append(f"Nhãn gắn với câu {b} không có trong kịch bản.")
            elif v not in LABELS:
                out.append(f'Nhãn của câu {b} phải là "advice" hoặc "bridge".')
    return out


def findings(script: dict, index: dict | None, text_of: Callable[[str], str | None]) -> tuple[list[dict], list[dict]]:
    """(errors, warnings) for the script's sourcing. `index` None means the source index could not be read."""
    errors: list[dict] = []
    warnings: list[dict] = []
    knowledge = script.get("kind") == "knowledge"
    beat_ids = _beat_ids(script)
    known = set(beat_ids)
    if "sourcing" in script:
        lookup = index if index is not None else _Everything()
        errors += [_f("sourcing", m) for m in _shape(script["sourcing"], known, lookup)]
        for c in claims(script):
            sid, quote = c.get("source"), c.get("quote")
            if not (isinstance(c.get("id"), str) and isinstance(sid, str) and sid in lookup and _str_len(quote, *QUOTE_LEN)):
                continue  # already reported by the shape check
            linked = c.get("beats") if isinstance(c.get("beats"), list) else []
            beat = next((b for b in linked if isinstance(b, str) and b in known), None)
            entry = index.get(sid) if index is not None else None
            entry = entry if isinstance(entry, dict) else None
            text = text_of(sid) if entry is not None and entry.get("textLayer") is not False else None
            if text is None:
                if knowledge:
                    why = ("không có lớp chữ" if entry is not None and entry.get("textLayer") is False
                           else "chưa có trên máy này hoặc kho nguồn không đọc được")
                    warnings.append(_f("quote_unchecked", f"Nhận định {c['id']}: chưa kiểm được đoạn trích vì nguồn {sid} {why}.", beat))
            elif not has_quote(text, quote):
                errors.append(_f("quote_not_found", f"Nhận định {c['id']}: đoạn trích không có trong nguồn {sid}. Sửa đoạn trích cho đúng nguyên văn.", beat))
    if knowledge:
        labels = _sourcing(script).get("labels")
        labelled = {b for b, v in labels.items() if v in LABELS} if isinstance(labels, dict) else set()
        claimed = {b for c in claims(script) if isinstance(c.get("beats"), list) for b in c["beats"] if isinstance(b, str)}
        for b in script.get("beats") if isinstance(script.get("beats"), list) else []:
            if isinstance(b, dict) and isinstance(b.get("id"), str) and b.get("role") != "cta" and b["id"] not in claimed | labelled:
                warnings.append(_f("no_source", 'Câu này chưa gắn nhận định có nguồn, cũng chưa đánh dấu là lời khuyên ("advice") hay câu nối ("bridge").', b["id"]))
    return errors, warnings


class _Everything:
    """Stands in for an unreadable index: every id counts as known, nothing can be looked up."""

    def __contains__(self, _key) -> bool:
        return True


def _sourcing_for_write(script: dict) -> dict:
    sourcing = script.setdefault("sourcing", {})
    if not isinstance(sourcing, dict):
        raise SourceError('"sourcing" trong script.json không phải object: sửa tay trước khi ghi thêm.')
    for key, empty in (("sources", list), ("claims", list), ("labels", dict)):
        if key in sourcing and not isinstance(sourcing[key], empty):
            raise SourceError(f'"sourcing.{key}" trong script.json sai định dạng: sửa tay trước khi ghi thêm.')
    return sourcing


def _need_beats(script: dict, beats: list[str]) -> None:
    unknown = [b for b in beats if b not in _beat_ids(script)]
    if unknown:
        raise SourceError(f"Kịch bản không có câu {', '.join(unknown)}.")


def validate_claim(quote: str, text: str, where: str | None = None) -> None:
    """Raises SourceError when a claim's quote, text or place is outside its length limits."""
    if not _str_len(quote, *QUOTE_LEN):
        raise SourceError(f"Đoạn trích cần dài {QUOTE_LEN[0]} đến {QUOTE_LEN[1]} ký tự.")
    if not _str_len(text, *TEXT_LEN):
        raise SourceError(f"Nội dung nhận định cần dài {TEXT_LEN[0]} đến {TEXT_LEN[1]} ký tự.")
    if where is not None and not _str_len(where, 0, WHERE_MAX):
        raise SourceError(f"Vị trí (where) tối đa {WHERE_MAX} ký tự.")


def add_claim(script: dict, *, source: str, quote: str, text: str, beats: list[str], where: str | None = None) -> str:
    """Appends a claim and returns its new id (c1, c2, ...). The caller has already checked the quote against the source."""
    sourcing = _sourcing_for_write(script)
    validate_claim(quote, text, where)
    # The quote is kept as given (a line break can join a hyphenated word in matching); the claim text is one line.
    quote, text = quote.strip(), " ".join(text.split())
    _need_beats(script, beats)
    items = sourcing.setdefault("claims", [])
    n = max((int(m.group(1)) for c in items if isinstance(c, dict) and isinstance(c.get("id"), str)
             for m in [_CLAIM_ID.match(c["id"])] if m), default=0) + 1
    claim = {"id": f"c{n}", "source": source, "quote": quote, "text": text}
    if where is not None and where.strip():
        claim["where"] = where.strip()
    claim["beats"] = list(dict.fromkeys(beats))
    items.append(claim)
    return claim["id"]


def link(script: dict, claim_id: str, beats: list[str]) -> None:
    """Attaches beats to an existing claim (beats already linked stay)."""
    sourcing = _sourcing_for_write(script)
    claim = next((c for c in sourcing.get("claims") or [] if isinstance(c, dict) and c.get("id") == claim_id), None)
    if claim is None:
        raise SourceError(f"Không có nhận định {claim_id}.")
    _need_beats(script, beats)
    current = [b for b in claim["beats"] if isinstance(b, str)] if isinstance(claim.get("beats"), list) else []
    claim["beats"] = list(dict.fromkeys(current + beats))


def unlink(script: dict, claim_id: str, beats: list[str]) -> None:
    """Detaches beats from a claim; a beat that no longer exists in the script can still be detached."""
    sourcing = _sourcing_for_write(script)
    claim = next((c for c in sourcing.get("claims") or [] if isinstance(c, dict) and c.get("id") == claim_id), None)
    if claim is None:
        raise SourceError(f"Không có nhận định {claim_id}.")
    current = claim["beats"] if isinstance(claim.get("beats"), list) else []
    missing = [b for b in beats if b not in current]
    if missing:
        raise SourceError(f"Nhận định {claim_id} không gắn với câu {', '.join(missing)}.")
    claim["beats"] = [b for b in current if b not in beats]


def label(script: dict, beat: str, value: str) -> None:
    """Marks a beat as advice or bridge; "none" removes the label, also for a beat that no longer exists."""
    if value not in (*LABELS, "none"):
        raise SourceError('Nhãn chỉ nhận "advice", "bridge" hoặc "none".')
    sourcing = _sourcing_for_write(script)
    if value == "none":
        if isinstance(sourcing.get("labels"), dict):
            sourcing["labels"].pop(beat, None)
        return
    _need_beats(script, [beat])
    sourcing.setdefault("labels", {})[beat] = value

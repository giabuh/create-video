"""Extract verifiable facts (phones, URLs, money, percents, dates, loose numbers) and match against facts.md."""
import re

_LIST_ITEM = re.compile(r"^\s*(?:[-*]|\d+\.)\s+")

_URL_RE = re.compile(
    r"""(?ix)
    (?:
        https?://(?:www\.)?[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9-]+)+(?:/[^\s<>"',;!?)]*)?
        |
        (?<![\w@./])(?:www\.)?[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*
        \.(?:com\.vn|edu\.vn|org\.vn|net\.vn|gov\.vn|com|vn|net|org|edu|gov|io|co|ai|app|dev|me|info|biz|tv|gg|page|link|shop|store|online|site|xyz|tech|academy)
        (?:/[^\s<>"',;!?)]*)?
        (?![\w])
    )
    """
)

_PHONE_RE = re.compile(
    r"(?<![\d\w.])(?:\+84[\s.-]?\d(?:[\s.-]?\d){7,9}|0\d(?:[\s.-]?\d){7,9})(?!\d)"
)

# shortcut: "1,5 triệu" does not match "1.500.000đ", upgrade when a real video needs it
_MONEY_RE = re.compile(
    r"(?i)(?<![\d\w])(\d+(?:[.,]\d+)*)\s*(vnđ|vnd|đ|₫|nghìn|ngàn|triệu|tr|k)(?![a-zA-Z0-9\u00C0-\u024F\u1E00-\u1EFF])"
)

_PERCENT_RE = re.compile(r"(?<![\d\w])(\d+(?:[.,]\d+)?)\s*%")

_DATE_WORD_RE = re.compile(r"(?i)\bngày\s+(\d{1,2})\s+tháng\s+(\d{1,2})(?:\s+năm\s+(\d{4}))?\b")
_DATE_SLASH_RE = re.compile(r"(?<!\d)(\d{1,2})/(\d{1,2})(?:/(\d{2,4}))?(?!\d)")
_TIME_COLON_RE = re.compile(r"(?<!\d)(\d{1,2}):(\d{2})(?!\d)")
_TIME_H_RE = re.compile(r"(?i)(?<!\d)(\d{1,2})h(\d{2})(?![\w])")

_LOOSE_RE = re.compile(r"(?<!\d)\d{2,}(?!\d)")


def confirmed_lines(facts_md: str) -> list[str]:
    """List-item lines containing `status: đã xác nhận` (header prose explaining the tag is excluded)."""
    return [
        line.strip()
        for line in facts_md.splitlines()
        if _LIST_ITEM.match(line) and "status: đã xác nhận" in line
    ]


def _norm_url(raw: str) -> str:
    s = raw.rstrip(".,;:!?)").lower()
    s = re.sub(r"^https?://", "", s)
    s = re.sub(r"^www\.", "", s)
    return s.rstrip("/")


def _norm_phone(raw: str) -> str | None:
    digits = re.sub(r"\D", "", raw)
    if raw.lstrip().startswith("+84"):
        digits = "0" + digits[2:]
    if not digits.startswith("0") or not (9 <= len(digits) <= 11):
        return None
    return digits


def _norm_money(num: str, unit: str) -> str:
    u = unit.lower()
    cleaned = re.sub(r"\.(?=\d{3}(?:\D|$))", "", num)
    if u in ("đ", "₫", "vnd", "vnđ"):
        cleaned = cleaned.replace(",", "")
    return f"{cleaned}{u}"


def _extract_with_spans(text: str) -> tuple[list[tuple[str, str]], list[tuple[int, int]]]:
    matches: list[tuple[int, int, str, str]] = []
    occupied: list[tuple[int, int]] = []

    def overlaps(a: int, b: int) -> bool:
        return any(not (b <= x or a >= y) for x, y in occupied)

    def add(a: int, b: int, kind: str, norm: str) -> None:
        if overlaps(a, b):
            return
        occupied.append((a, b))
        matches.append((a, b, kind, norm))

    for m in _URL_RE.finditer(text):
        add(m.start(), m.end(), "url", _norm_url(m.group(0)))

    for m in _PHONE_RE.finditer(text):
        norm = _norm_phone(m.group(0))
        if norm is not None:
            add(m.start(), m.end(), "phone", norm)

    for m in _MONEY_RE.finditer(text):
        add(m.start(), m.end(), "money", _norm_money(m.group(1), m.group(2)))

    for m in _PERCENT_RE.finditer(text):
        add(m.start(), m.end(), "percent", f"{m.group(1).replace(',', '.')}%")

    for m in _DATE_WORD_RE.finditer(text):
        d, mo, y = int(m.group(1)), int(m.group(2)), m.group(3)
        if 1 <= d <= 31 and 1 <= mo <= 12:
            norm = f"ngày {d} tháng {mo}" + (f" năm {y}" if y else "")
            add(m.start(), m.end(), "date", norm)

    for m in _DATE_SLASH_RE.finditer(text):
        d, mo, y = int(m.group(1)), int(m.group(2)), m.group(3)
        if 1 <= d <= 31 and 1 <= mo <= 12:
            norm = f"{m.group(1)}/{m.group(2)}" + (f"/{y}" if y else "")
            add(m.start(), m.end(), "date", norm)

    for m in _TIME_COLON_RE.finditer(text):
        h, mi = int(m.group(1)), int(m.group(2))
        if 0 <= h <= 23 and 0 <= mi <= 59:
            add(m.start(), m.end(), "date", f"{m.group(1)}:{m.group(2)}")

    for m in _TIME_H_RE.finditer(text):
        h, mi = int(m.group(1)), int(m.group(2))
        if 0 <= h <= 23 and 0 <= mi <= 59:
            add(m.start(), m.end(), "date", f"{m.group(1)}h{m.group(2)}".lower())

    matches.sort(key=lambda x: x[0])
    return [(k, v) for _, _, k, v in matches], occupied


def strict_tokens(text: str) -> list[tuple[str, str]]:
    """Return [(kind, normalised)] for phone, url, money, percent, and date tokens."""
    toks, _ = _extract_with_spans(text)
    return toks


def loose_numbers(text: str) -> list[str]:
    """Return other integers of two or more digits not already covered by strict_tokens."""
    _, occupied = _extract_with_spans(text)
    chars = list(text)
    for a, b in occupied:
        for i in range(a, b):
            chars[i] = " "
    masked = "".join(chars)
    return _LOOSE_RE.findall(masked)


def is_confirmed(token: tuple[str, str], confirmed: list[str]) -> bool:
    """True when token equals a strict token extracted from a confirmed line (never substring)."""
    allowed = {tok for line in confirmed for tok in strict_tokens(line)}
    return token in allowed

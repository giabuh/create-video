"""Brand pronunciation table (brands/<brand>/pronounce.md, rows "| viết | đọc | ghi chú |") applied to `say` only."""
import re
from pathlib import Path


def _cells(line: str) -> list[str]:
    return [c.strip().strip("`").strip() for c in line.strip().strip("|").split("|")]


def _is_sep(line: str) -> bool:
    return bool(line.strip().startswith("|") and re.fullmatch(r"[\s|:-]+", line.strip()))


def load_pronounce(path) -> list[tuple[str, str]]:
    """[(written, spoken)] from the markdown table; header, separator and incomplete rows are skipped; missing file -> []."""
    try:
        lines = Path(path).read_text(encoding="utf-8").splitlines()
    except OSError:
        return []
    out = []
    for i, line in enumerate(lines):
        if not line.strip().startswith("|") or _is_sep(line) or (i + 1 < len(lines) and _is_sep(lines[i + 1])):
            continue
        c = _cells(line)
        if len(c) >= 2 and c[0] and c[1]:
            out.append((c[0], c[1]))
    return out


def apply_pronounce(text: str, table: list[tuple[str, str]]) -> str:
    """Whole-word, case-insensitive, longest match first, single pass (replacements are never re-replaced)."""
    if not table:
        return text
    m = {}
    for w, s in table:
        m.setdefault(w.lower(), s)
    alt = "|".join(re.escape(w) for w in sorted(m, key=len, reverse=True))
    return re.sub(rf"(?<!\w)(?:{alt})(?!\w)", lambda x: m[x.group(0).lower()], text, flags=re.IGNORECASE)

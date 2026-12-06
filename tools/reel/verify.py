"""Is a synthesized take plausible? Duration band always; transcript similarity when whisper gave one."""
import re
import unicodedata
import zlib
from difflib import SequenceMatcher


# shortcut: rough Vietnamese speaking rate; the band is wide (0.5x-2x) so speed changes and pauses fit.
CHARS_PER_SECOND = 14
MIN_SIMILARITY = 0.8
MIN_ESTIMATE = 0.8  # seconds; one-word scenes would otherwise get an impossible band


def scene_seed(scene_id: str, base: int | None) -> int:
    """Stable per scene (crc32 of the id; python's hash() is salted per run); `tts.seed` shifts every scene."""
    return ((base or 0) + zlib.crc32(scene_id.encode("utf-8"))) % 2**31


_U = ["khong", "mot", "hai", "ba", "bon", "nam", "sau", "bay", "tam", "chin"]


def _read3(n: int, full: bool) -> str:
    """0..999 as unaccented Vietnamese words (accents are stripped before comparing anyway)."""
    h, t, u = n // 100, n // 10 % 10, n % 10
    w = [_U[h], "tram"] if h or full else []
    if t > 1:
        w += [_U[t], "muoi"]
    elif t == 1:
        w += ["muoi"]
    elif u and w:
        w += ["le"]
    if u:
        w += ["lam" if u == 5 and t else "mot" if u == 1 and t > 1 else _U[u]]
    return " ".join(w)


def read_number(digits: str) -> str:
    """Whisper writes numbers as digits; say spells them. Phone-like (leading 0 or 7+ digits): digit by digit."""
    if digits.startswith("0") and len(digits) > 1 or len(digits) >= 7:
        return " ".join(_U[int(d)] for d in digits)
    n = int(digits)
    if n == 0:
        return "khong"
    out, first = [], True
    for scale, name in ((10**6, "trieu"), (10**3, "nghin"), (1, "")):
        g = n // scale % 1000
        if g:
            out += [_read3(g, not first), name]
            first = False
    return " ".join(x for x in out if x)


def _flat(text: str) -> str:
    """Lowercase, no accents (ASR often misses tones), numbers read out, letters only."""
    s = unicodedata.normalize("NFD", text.lower().replace("đ", "d"))
    s = "".join(c for c in s if not unicodedata.combining(c))
    s = re.sub(r"(?<=\d)[.,](?=\d{3}\b)", "", s)  # 929.145 / 1,000 -> one number
    s = re.sub(r"\d+", lambda m: f" {read_number(m.group(0))} ", s)
    return re.sub(r"[^a-z]+", "", s)


def score_take(say: str, transcript: str | None, duration: float) -> tuple[bool, float]:
    """(ok, similarity). transcript None = no ASR available: duration check only (similarity 1.0).
    Similarity is per character on accent-free text, so a tone slip or "12" vs "mười hai" costs little and a garbled take a lot."""
    est = max(len(say) / CHARS_PER_SECOND, MIN_ESTIMATE)
    in_band = 0.5 * est <= duration <= 2 * est
    if transcript is None:
        return in_band, 1.0
    a, b = _flat(say), _flat(transcript)
    sim = SequenceMatcher(None, a, b, autojunk=False).ratio() if a and b else 0.0
    return in_band and sim >= MIN_SIMILARITY, round(sim, 3)

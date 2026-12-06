"""Is a synthesized take plausible? Duration band always; transcript similarity when whisper gave one."""
import zlib
from difflib import SequenceMatcher

from .align import norm, tokens

# shortcut: rough Vietnamese speaking rate; the band is wide (0.5x-2x) so speed changes and pauses fit.
CHARS_PER_SECOND = 14
MIN_SIMILARITY = 0.8
MIN_ESTIMATE = 0.8  # seconds; one-word scenes would otherwise get an impossible band


def scene_seed(scene_id: str, base: int | None) -> int:
    """Stable per scene (crc32 of the id; python's hash() is salted per run); `tts.seed` shifts every scene."""
    return ((base or 0) + zlib.crc32(scene_id.encode("utf-8"))) % 2**31


def score_take(say: str, transcript: str | None, duration: float) -> tuple[bool, float]:
    """(ok, similarity). transcript None = no ASR available: duration check only (similarity 1.0)."""
    est = max(len(say) / CHARS_PER_SECOND, MIN_ESTIMATE)
    in_band = 0.5 * est <= duration <= 2 * est
    if transcript is None:
        return in_band, 1.0
    a, b = [norm(w) for w in tokens(say)], [norm(w) for w in tokens(transcript)]
    sim = SequenceMatcher(None, a, b, autojunk=False).ratio() if a and b else 0.0
    return in_band and sim >= MIN_SIMILARITY, round(sim, 3)

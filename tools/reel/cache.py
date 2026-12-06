import hashlib
import json
from functools import lru_cache

from .config import TTS_KEYS

RAW_KEYS = (*TTS_KEYS, "seed")  # everything that changes what the model says; speed/trim/loudness only reshape the take


@lru_cache(maxsize=8)
def _ref_hasher(ref_bytes: bytes):  # same bytes object -> its hash is computed once per run
    h = hashlib.sha256()
    h.update(ref_bytes)
    h.update(b"\0")
    return h


def legacy_key(ref_bytes: bytes, say: str, tts: dict) -> str:
    """Key formula before raw takes existed: lets already-approved videos keep their audio files."""
    h = _ref_hasher(ref_bytes).copy()
    for part in (say.encode("utf-8"), json.dumps(tts, sort_keys=True).encode("utf-8")):
        h.update(part)
        h.update(b"\0")
    return h.hexdigest()[:12]


def raw_key(ref_bytes: bytes, say: str, tts: dict, seed: int) -> str:
    """Voice file + spoken text (after pronunciation) + sampling params + seed -> the raw take."""
    h = _ref_hasher(ref_bytes).copy()
    sampling = {k: tts[k] for k in RAW_KEYS if k in tts and k != "seed"}
    for part in (say.encode("utf-8"), json.dumps({**sampling, "seed": seed}, sort_keys=True).encode("utf-8")):
        h.update(part)
        h.update(b"\0")
    return h.hexdigest()[:12]


def cache_key(rawkey: str, tts: dict, pause_after: float = 0.0) -> str:
    """Raw take + post-processing (speed, trim, loudness, pause) -> the finished clip."""
    post = {k: tts.get(k) for k in ("speed", "trimSilence", "loudness")} | {"pauseAfter": pause_after}
    return hashlib.sha256((rawkey + json.dumps(post, sort_keys=True)).encode("utf-8")).hexdigest()[:12]

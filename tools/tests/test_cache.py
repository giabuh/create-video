from reel.cache import cache_key, legacy_key, raw_key

TTS = {"temperature": 0.8, "speed": 1, "loudness": -16}


def test_raw_key_sensitive_to_voice_text_sampling_seed_only():
    k = raw_key(b"ref", "xin chào", TTS, 1)
    assert len(k) == 12 and k == raw_key(b"ref", "xin chào", {**TTS, "speed": 2, "loudness": -10}, 1)
    assert k != raw_key(b"ref2", "xin chào", TTS, 1)
    assert k != raw_key(b"ref", "xin chao", TTS, 1)
    assert k != raw_key(b"ref", "xin chào", {**TTS, "temperature": 0.5}, 1)
    assert k != raw_key(b"ref", "xin chào", TTS, 2)


def test_cache_key_follows_post_params():
    k = cache_key("abc", TTS, 0.3)
    assert k != cache_key("abc", {**TTS, "speed": 1.1}, 0.3)
    assert k != cache_key("abc", TTS, 0.5)
    assert k != cache_key("abd", TTS, 0.3)

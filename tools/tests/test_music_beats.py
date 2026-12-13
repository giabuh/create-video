import copy
import math
import struct
import wave

from reel.music_beats import align, measure


def project():
    return {"fps": 30, "totalSeconds": 4, "music": {"src": "music/test.wav"},
            "scenes": [{"start": i, "duration": 1, "voice": {"duration": .8}} for i in range(4)]}


def grid():
    return {"duration": 2, "beats": [.2, .7, 1.2, 1.7], "confidence": .91, "usable": True, "bpm": 120}


def test_music_phase_hits_pauses_including_loops_without_moving_speech_or_cuts():
    p = project()
    before = copy.deepcopy(p["scenes"])
    align(p, {"syncBeats": True}, grid())
    assert p["music"]["offsetFrames"] == 6
    assert p["music"]["beats"] == [i/2 for i in range(8)]
    assert p["scenes"] == before


def test_only_reliable_pulses_with_a_pause_and_no_manual_offset():
    for overrides, settings, offset in [
        ({"usable": False}, {"syncBeats": True}, 0),
        ({"beats": []}, {"syncBeats": True}, 0),
        ({}, {"syncBeats": False, "offset": .4}, 12),
        ({}, {"syncBeats": True, "offset": .3}, 9),
    ]:
        p = project()
        align(p, settings, {**grid(), **overrides})
        assert p["music"]["offsetFrames"] == offset
    p = project()
    for sc in p["scenes"]:
        sc["voice"]["duration"] = 1
    align(p, {"syncBeats": True}, grid())
    assert p["music"]["offsetFrames"] == 0
    p["music"] = None
    align(p, {"syncBeats": True}, grid())
    assert p["music"] is None


def test_measure_click_track(tmp_path):
    path = tmp_path / "click.wav"
    with wave.open(str(path), "wb") as wav:
        wav.setparams((1, 2, 8000, 0, "NONE", ""))
        block = b"".join(struct.pack("<h", int(26000*math.sin(.55*i)) if 1600<=i<1840 else 0)
                         for i in range(4000))
        wav.writeframes(block*30)
    result = measure(path)
    assert result and result["usable"] and abs(result["bpm"] - 120) < 1
    assert all(abs(t % .5 - .2) < .025 for t in result["beats"])
    assert measure(path) == result

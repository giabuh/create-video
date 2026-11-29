import pytest

from reel.platform import CAPTION_BAND, platform_for


def test_platform_vertical_default():
    res = platform_for(1080, 1920)
    assert res["platform"] == "tiktok"
    assert res["safe"] == {"top": 0.10, "bottom": 0.22, "left": 0.05, "right": 0.14}
    assert res["captionBand"] == CAPTION_BAND == 0.12


def test_platform_landscape_default():
    res = platform_for(1920, 1080)
    assert res["platform"] == "youtube"
    assert res["safe"] == {"top": 0.05, "bottom": 0.05, "left": 0.05, "right": 0.05}
    assert res["captionBand"] == 0.12


def test_platform_alias_resolves():
    res = platform_for(1080, 1920, "ig")
    assert res["platform"] == "reels"
    assert res["safe"]["bottom"] == 0.20


def test_platform_unknown_raises():
    with pytest.raises(ValueError) as exc:
        platform_for(1080, 1920, "nope")
    msg = str(exc.value)
    assert "nope" in msg
    assert "tiktok" in msg and "youtube" in msg

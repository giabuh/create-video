from reel.verify import score_take, scene_seed


def test_score_take():
    say = "xin chào các bạn đến với khóa học"
    assert score_take(say, say, 2.0) == (True, 1.0)
    assert score_take(say, "", 2.0)[0] is False
    assert score_take(say, None, 2.0) == (True, 1.0)  # no whisper: duration only
    assert score_take(say, None, 0.5)[0] is False and score_take(say, None, 9.0)[0] is False
    assert score_take(say, "xin chào bạn", 2.0)[0] is False
    assert score_take(say, "Xin chào, các bạn đến với khóa học!", 2.0)[0] is True  # norm drops case and punctuation


def test_scene_seed_stable_and_distinct():
    assert scene_seed("s1", None) == scene_seed("s1", None) != scene_seed("s2", None)
    assert scene_seed("s1", 5) != scene_seed("s1", None)


def test_real_take_with_digits_and_a_tone_slip_passes():
    # measured on a real VieNeu take + whisper large-v3-turbo (2026-12-06)
    say = "Lớp quảng cáo Facebook khai giảng vào tháng mười hai."
    ok, sim = score_take(say, "Lớp quảng cáo Facebook khai giãn vào tháng 12.", 2.56)
    assert ok and sim >= 0.9


def test_garbled_take_fails():
    say = "Lớp quảng cáo Facebook khai giảng vào tháng mười hai."
    ok, _ = score_take(say, "Cảm ơn các bạn đã theo dõi video", 2.56)
    assert not ok


def test_read_number():
    from reel.verify import read_number
    assert read_number("12") == "muoi hai"
    assert read_number("105") == "mot tram le nam"
    assert read_number("25") == "hai muoi lam"
    assert read_number("999000") == "chin tram chin muoi chin nghin"
    assert read_number("0876") == "khong tam bay sau"

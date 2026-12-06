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

import pytest

from reel.review import changed_scenes, publish, review_plan


def test_motion_footage_includes_each_short_cut():
    cuts = [0, 1.16, 3.3, 5.52, 7.62]
    plan = review_plan({"fps": 30, "totalSeconds": cuts[-1], "scenes": [
        {"id": "help", "start": 0, "duration": cuts[-1], "motion": [
            {"start": t, "duration": cuts[-1] - t, "props": {"src": "class.mp4"}} for t in cuts[:-1]
        ]},
    ]}, 6)
    for a, b in zip(cuts, cuts[1:]):
        assert any(a <= f / 30 < b for f in plan[0]["picks"])


def test_review_covers_short_scene_cover_cuts_motion_and_cta():
    plan = review_plan({"fps": 30, "totalSeconds": 5, "cta": {"duration": 1}, "scenes": [
        {"id": "short", "start": 0, "duration": .1},
        {"id": "two", "start": .1, "duration": .1},
        {"id": "show", "start": .2, "duration": 3.8, "motion": [{"keyframes": [1]}],
         "media": [{"fit": "cover", "start": 0, "duration": .3}, {"start": .3, "duration": 3.5}]},
    ]}, 6)
    assert [sc['id'] for sc in plan] == ['short', 'two', 'show', 'CTA']
    for sc in plan:
        assert sc['picks'] and all(sc['first'] <= f < sc['end'] for f in sc['picks'])
    assert any(6 <= f < 15 for f in plan[2]['picks'])
    assert len(plan[2]['picks']) >= 3


def test_changed_scenes_detects_a_transition_even_when_midpoint_matches():
    plan = [{"id": "a", "first": 0, "end": 12, "picks": [6]}, {"id": "b", "first": 12, "end": 24, "picks": [18]}]
    samples = {0: 'start', 6: 'left', 12: 'transition', 18: 'right'}
    pixels = {6: b'aaa', 18: b'bbb'}
    prior, first = changed_scenes(plan, samples, {}, pixels)
    assert first == plan
    assert changed_scenes(plan, samples, prior, {6: b'aab', 18: b'bbc'})[1] == []
    assert changed_scenes(plan, samples, prior, {6: b'axx', 18: b'bbb'})[1] == [plan[0]]
    assert changed_scenes(plan, {**samples, 12: 'new'}, prior, pixels)[1] == [plan[1]]


def test_failed_draft_keeps_baseline_and_unrelated_previews(tmp_path):
    Image = pytest.importorskip('PIL.Image')
    work = tmp_path / 'work'
    work.mkdir()
    plan = [{"id": str(i), "first": i, "end": i + 1, "picks": [i]} for i in range(3)]
    for i in range(3):
        Image.new('RGB', (360, 200), 'blue').save(work / f'{i}.jpg')
    def run(samples, passed):
        frames = [{"frame": i, "blocks": [x]} for i, x in enumerate(samples)]
        return publish(tmp_path, work, plan, {"width": 360, "height": 200, "frames": frames}, passed)
    assert '3/3' in run('abc', True)
    preview = tmp_path / 'preview'
    (preview / 'safe.png').write_bytes(b'keep')
    assert '1/3' in run('axc', False)
    assert '1/3' in run('axc', True)
    with Image.open(preview / 'reel-changed-001.jpg') as sheet:
        assert sheet.width == 488
    assert '0/3' in run('axc', True)
    assert not (preview / 'reel-changed-001.jpg').exists()
    assert (preview / 'safe.png').read_bytes() == b'keep'

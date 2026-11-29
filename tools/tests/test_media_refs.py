from reel.media_refs import media_uses, prop_media


def test_prop_media_nested():
    props = {"a": "x.jpg", "b": [{"c": "y.mp4"}], "t": "không phải file", "u": "https://example.org/z.jpg"}
    assert prop_media(props) == ["x.jpg", "y.mp4"]


def test_media_uses_scene_and_layers():
    sb = {
        "scenes": [
            {
                "id": "s1",
                "media": [{"src": "clip.mp4"}],
                "motion": [
                    {"component": "v/Hero", "props": {"photo": "web.jpg", "nested": {"bg": "bg.png"}}},
                ],
            }
        ],
        "motion": [
            {"component": "v/Overlay", "props": {"img": "badge.webp"}},
        ],
    }
    assert media_uses(sb) == [
        {"src": "clip.mp4", "scene": "s1", "layer": None},
        {"src": "web.jpg", "scene": "s1", "layer": "v/Hero"},
        {"src": "bg.png", "scene": "s1", "layer": "v/Hero"},
        {"src": "badge.webp", "scene": None, "layer": "v/Overlay"},
    ]

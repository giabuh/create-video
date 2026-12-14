from reel.audit_rules import (
    ALL_RULES,
    ERROR_RULES,
    apply_waivers,
    quotation_findings,
    fact_findings,
    layout_findings,
    media_findings,
    scene_at,
)

TIKTOK_SAFE = {"top": 0.10, "bottom": 0.22, "left": 0.05, "right": 0.14}


def _blk(text="Xin chào", x=100, y=400, w=300, h=60, fontSize=48, opacity=1.0, clipped=False, role=None, creditFor=None):
    b = {"text": text, "x": x, "y": y, "w": w, "h": h, "fontSize": fontSize, "opacity": opacity, "clipped": clipped}
    if role is not None:
        b["role"] = role
    if creditFor is not None:
        b["creditFor"] = creditFor
    return b


def _measure(frames, fps=30, width=1080, height=1920, step=6):
    return {"fps": fps, "width": width, "height": height, "step": step, "frames": frames}


def test_outside_safe_settled_vs_moving():
    # Settled block reaching x = 1000 (> 1080 * 0.86 = 928.8) -> outside_safe
    b = _blk(text="Tràn phải", x=700, y=400, w=300, h=60)
    m = _measure([{"frame": 0, "blocks": [b], "media": []}, {"frame": 6, "blocks": [b], "media": []}])
    findings, _ = layout_findings(m, TIKTOK_SAFE)
    assert any(f["rule"] == "outside_safe" and f["level"] == "error" for f in findings)

    # Moving block (different rect each sample) -> no outside_safe
    b1 = _blk(text="Tràn phải", x=700, y=400, w=300, h=60)
    b2 = _blk(text="Tràn phải", x=680, y=400, w=300, h=60)
    m2 = _measure([{"frame": 0, "blocks": [b1], "media": []}, {"frame": 6, "blocks": [b2], "media": []}])
    findings2, _ = layout_findings(m2, TIKTOK_SAFE)
    assert not any(f["rule"] == "outside_safe" for f in findings2)


def test_off_canvas_settled():
    b = _blk(text="Ra ngoài", x=900, y=400, w=250, h=60)
    m = _measure([{"frame": 0, "blocks": [b], "media": []}, {"frame": 6, "blocks": [b], "media": []}])
    findings, _ = layout_findings(m, TIKTOK_SAFE)
    assert any(f["rule"] == "off_canvas" and f["level"] == "error" for f in findings)


def test_overlap_settled_and_opacity_threshold():
    a = _blk(text="Khối một", x=100, y=400, w=300, h=80, opacity=1.0)
    b = _blk(text="Khối hai", x=200, y=440, w=300, h=80, opacity=1.0)
    m = _measure([{"frame": 0, "blocks": [a, b], "media": []}, {"frame": 6, "blocks": [a, b], "media": []}])
    findings, _ = layout_findings(m, TIKTOK_SAFE)
    assert any(f["rule"] == "overlap" and f["level"] == "error" for f in findings)

    # Opacity 0.5 (< 0.6) -> no overlap
    b_fade = {**b, "opacity": 0.5}
    m_fade = _measure([{"frame": 0, "blocks": [a, b_fade], "media": []}, {"frame": 6, "blocks": [a, b_fade], "media": []}])
    findings_fade, _ = layout_findings(m_fade, TIKTOK_SAFE)
    assert not any(f["rule"] == "overlap" for f in findings_fade)


def test_decorative_exempt_and_listed():
    dec = _blk(text="01", x=900, y=10, w=250, h=120, fontSize=120, role="decorative")
    m = _measure([{"frame": 0, "blocks": [dec], "media": []}, {"frame": 6, "blocks": [dec], "media": []}])
    findings, decorative = layout_findings(m, TIKTOK_SAFE)
    assert not any(f["rule"] in ("outside_safe", "off_canvas", "overlap") for f in findings)
    assert any(d["text"] == "01" for d in decorative)


def test_text_small_threshold():
    small = _blk(text="Quá nhỏ", fontSize=27)
    m1 = _measure([{"frame": 0, "blocks": [small], "media": []}])
    f1, _ = layout_findings(m1, TIKTOK_SAFE)
    assert any(f["rule"] == "text_small" and f["level"] == "error" for f in f1)

    ok = _blk(text="Đủ lớn", fontSize=28.1)
    m2 = _measure([{"frame": 0, "blocks": [ok], "media": []}])
    f2, _ = layout_findings(m2, TIKTOK_SAFE)
    assert not any(f["rule"] == "text_small" for f in f2)


def test_text_overflow_even_unsettled():
    b = _blk(text="Bị cắt", clipped=True)
    m = _measure([{"frame": 0, "blocks": [b], "media": []}])
    findings, _ = layout_findings(m, TIKTOK_SAFE)
    assert any(f["rule"] == "text_overflow" and f["level"] == "error" for f in findings)


def test_line_unread_and_caption_exempt():
    b = _blk(text="Ba từ nhanh")
    m = _measure([{"frame": 0, "blocks": [b], "media": []}, {"frame": 6, "blocks": [b], "media": []}])
    findings, _ = layout_findings(m, TIKTOK_SAFE)
    assert any(f["rule"] == "line_unread" and f["level"] == "warning" for f in findings)

    cap = _blk(text="Ba từ phụ", role="caption")
    m_cap = _measure([{"frame": 0, "blocks": [cap], "media": []}, {"frame": 6, "blocks": [cap], "media": []}])
    findings_cap, _ = layout_findings(m_cap, TIKTOK_SAFE)
    assert not any(f["rule"] == "line_unread" for f in findings_cap)


def test_text_load_over_18_words():
    words19 = " ".join(f"từ{i}" for i in range(19))
    b = _blk(text=words19)
    m = _measure([{"frame": 0, "blocks": [b], "media": []}])
    findings, _ = layout_findings(m, TIKTOK_SAFE)
    assert any(f["rule"] == "text_load" and f["level"] == "warning" for f in findings)

    # Captions excluded from text_load
    cap = _blk(text=words19, role="caption")
    m_cap = _measure([{"frame": 0, "blocks": [cap], "media": []}])
    findings_cap, _ = layout_findings(m_cap, TIKTOK_SAFE)
    assert not any(f["rule"] == "text_load" for f in findings_cap)


def test_first_frame_empty():
    m_empty = _measure([{"frame": 0, "blocks": [], "media": []}])
    f1, _ = layout_findings(m_empty, TIKTOK_SAFE)
    assert any(f["rule"] == "first_frame_empty" and f["level"] == "warning" for f in f1)

    m_media = _measure([{"frame": 0, "blocks": [], "media": [{"src": "a.mp4", "x": 0, "y": 0, "w": 1080, "h": 1920, "opacity": 1.0}]}])
    f2, _ = layout_findings(m_media, TIKTOK_SAFE)
    assert not any(f["rule"] == "first_frame_empty" for f in f2)


def test_fact_findings_strict_and_loose():
    confirmed = ["- Hotline: 0900 111 222 — `status: đã xác nhận`"]
    research = "Theo báo cáo có 45 bước kiểm duyệt."
    texts = [
        ("Gọi 0900 111 222 hoặc 0911 222 333", "s1", 1.0),
        ("Có 45 bước và 99 mẹo nhỏ", "s2", 2.0),
    ]
    findings = fact_findings(texts, confirmed, research)
    assert any(f["rule"] == "unconfirmed_fact" and f["level"] == "error" and "0911222333" in f["text"] for f in findings)
    assert not any(f["rule"] == "unconfirmed_fact" and "0900111222" in f["text"] for f in findings)
    assert any(f["rule"] == "unsourced_number" and f["level"] == "warning" and f["text"] == "99" for f in findings)
    assert not any(f["rule"] == "unsourced_number" and f["text"] == "45" for f in findings)


def test_fact_findings_sourced_lines_confirm_only_percent_and_date():
    sourced = ["Khảo sát: 70% người mua xem video, công bố ngày 12/3/2024, hotline 0911 222 333."]
    texts = [("70% người mua, ngày 12/3/2024", "s1", 1.0), ("Gọi 0911 222 333", "s2", 2.0)]
    found = [(f["rule"], f["text"]) for f in fact_findings(texts, [], "", sourced)]
    assert [r for r, _ in found] == ["unconfirmed_fact"] and "0911222333" in found[0][1]
    assert sum(f["rule"] == "unconfirmed_fact" for f in fact_findings(texts, [], "")) == 3


def test_media_findings_rules():
    confirmed = ["- Hotline: 0900 111 222 — `status: đã xác nhận`"]
    index = {
        "banner.mp4": {"type": "video", "visibleText": ["Hotline 0988 777 666", "vidu.vn"]},
        "unknown.mp4": {"type": "video"},
        "web1.jpg": {"type": "image", "source_url": "https://commons.wikimedia.org/a", "visibleText": []},
        "web2.jpg": {"type": "image", "source_url": "https://commons.wikimedia.org/b", "visibleText": []},
        "web3.jpg": {"type": "image", "source_url": "https://commons.wikimedia.org/c", "visibleText": []},
    }
    uses = [
        {"src": "banner.mp4", "scene": "s1", "layer": None},
        {"src": "unknown.mp4", "scene": "s2", "layer": None},
        {"src": "web1.jpg", "scene": "s3", "layer": "L1"},
        {"src": "web2.jpg", "scene": "s4", "layer": "L2"},
        {"src": "web3.jpg", "scene": "s5", "layer": "L3"},
    ]
    # Frame 0: web1.jpg shown WITH credit for web2.jpg (wrong file!) -> missing_credit for web1.jpg
    # Frame 6: web2.jpg shown WITH credit for web2.jpg -> OK
    # web3.jpg never appears in any sample as tagged media -> missing_credit for web3.jpg
    m = _measure([
        {
            "frame": 0,
            "blocks": [_blk(text="Ảnh: B", role="credit", creditFor="web2.jpg")],
            "media": [{"src": "web1.jpg", "x": 0, "y": 0, "w": 1080, "h": 1000, "opacity": 1.0}],
        },
        {
            "frame": 6,
            "blocks": [_blk(text="Ảnh: B", role="credit", creditFor="web2.jpg")],
            "media": [{"src": "web2.jpg", "x": 0, "y": 0, "w": 1080, "h": 1000, "opacity": 1.0}],
        },
    ])
    findings = media_findings(uses, index, m, confirmed)
    assert any(f["rule"] == "footage_unconfirmed_text" and f["level"] == "error" and "0988777666" in f["text"] for f in findings)
    assert any(f["rule"] == "footage_unconfirmed_text" and f["level"] == "error" and "vidu.vn" in f["text"] for f in findings)
    assert any(f["rule"] == "footage_text_unknown" and f["level"] == "warning" and "unknown.mp4" in f["text"] for f in findings)
    assert any(f["rule"] == "missing_credit" and f["level"] == "error" and "web1.jpg" in f["text"] for f in findings)
    assert any(f["rule"] == "missing_credit" and f["level"] == "error" and "web3.jpg" in f["text"] for f in findings)
    assert not any(f["rule"] == "missing_credit" and "web2.jpg" in f["text"] for f in findings)


def test_apply_waivers_and_scene_at():
    findings = [
        {"rule": "text_load", "level": "warning", "scene": "s1", "time": 1.0, "text": "20 words", "detail": "20 words visible"},
        {"rule": "outside_safe", "level": "error", "scene": "s2", "time": 3.0, "text": "Tràn", "detail": "x=1000"},
    ]
    allow = [{"rule": "text_load", "match": "20 words", "reason": "recap list"}]
    kept, waived = apply_waivers(findings, allow)
    assert len(kept) == 1 and kept[0]["rule"] == "outside_safe"
    assert len(waived) == 1 and waived[0]["rule"] == "text_load" and waived[0]["reason"] == "recap list"

    props = {"scenes": [{"id": "s1", "start": 0.0, "duration": 2.5}, {"id": "s2", "start": 2.5, "duration": 3.0}], "cta": {"duration": 2.0}}
    assert scene_at(props, 0.0) == "s1"
    assert scene_at(props, 2.5) == "s2"
    assert scene_at(props, 6.0) == "cta"


def test_quotation_unlinked():
    index = {
        "bai-1.jpg": {"type": "image", "license": "Quotation", "source_id": "bai-bao-11111111", "source_url": "https://bao.example"},
        "bai-2.jpg": {"type": "image", "license": "Quotation", "source_id": "khac-22222222", "source_url": "https://khac.example"},
        "web.jpg": {"type": "image", "license": "CC BY 2.0", "source_url": "https://commons.wikimedia.org/a"},
    }
    uses = [{"src": "bai-1.jpg", "scene": "s1", "layer": "SourceShot"}, {"src": "bai-2.jpg", "scene": "s2", "layer": "SourceShot"},
            {"src": "web.jpg", "scene": "s3", "layer": None}, {"src": "bai-1.jpg", "scene": "s1", "layer": "Other"}]
    script = {"sourcing": {"sources": ["khac-22222222"],  # listed but never claimed: not enough
                           "claims": [{"id": "c1", "source": "bai-bao-11111111", "quote": "q" * 20, "text": "t", "beats": []}]}}
    found = quotation_findings(uses, index, script)
    assert [(f["rule"], f["level"], f["text"], f["scene"]) for f in found] == [("quotation_unlinked", "error", "bai-2.jpg", "s2")]
    assert "khac-22222222" in found[0]["detail"]
    # no script.json: every quotation image is an error; other media never is
    assert sorted(f["text"] for f in quotation_findings(uses, index, None)) == ["bai-1.jpg", "bai-2.jpg"]
    assert quotation_findings([uses[2]], index, None) == []
    assert "quotation_unlinked" in ERROR_RULES and "quotation_unlinked" in ALL_RULES
    kept, waived = apply_waivers(found, [{"rule": "quotation_unlinked", "match": "bai-2.jpg", "reason": "ảnh minh họa"}])
    assert kept == [] and waived[0]["reason"] == "ảnh minh họa"

from reel.facts import confirmed_lines, is_confirmed, loose_numbers, strict_tokens


def test_strict_tokens_phones():
    toks = strict_tokens("Gọi 0900.111.222 hoặc +84 900 111 222")
    assert toks == [("phone", "0900111222"), ("phone", "0900111222")]
    assert strict_tokens("Liên hệ 0900-111-222 ngay") == [("phone", "0900111222")]


def test_strict_tokens_urls():
    toks = strict_tokens("vidu.vn và https://www.fb.com/trang-vi-du/")
    assert toks == [("url", "vidu.vn"), ("url", "fb.com/trang-vi-du")]
    # non-URLs with dots must not match
    assert strict_tokens("TP.HCM học file a.jpg và 7.5 điểm") == []


def test_strict_tokens_money_percent_date():
    assert strict_tokens("giảm 30%") == [("percent", "30%")]
    assert strict_tokens("1.500.000đ") == [("money", "1500000đ")]
    assert strict_tokens("500k") == [("money", "500k")]
    assert strict_tokens("20/12") == [("date", "20/12")]
    assert strict_tokens("19h30") == [("date", "19h30")]
    assert strict_tokens("08:30") == [("date", "08:30")]
    assert strict_tokens("ngày 5 tháng 12") == [("date", "ngày 5 tháng 12")]
    # "20 khóa" must not match as "20k"
    assert strict_tokens("20 khóa học") == []


def test_loose_numbers():
    assert loose_numbers("3 lỗi, 120 học viên") == ["120"]
    # Numbers already part of strict tokens (phones, money, dates, percent) are not loose
    assert loose_numbers("Gọi 0900 111 222 giảm 30% lúc 19h30 ngày 20/12 giá 500k") == []


def test_confirmed_lines_and_equality():
    md = (
        "Khi user nói dữ kiện mới: thêm với `status: đã xác nhận`.\n"
        "- Hotline: 0900 111 222 — `status: đã xác nhận`\n"
        "- Web: vidu.vn — `status: chưa xác nhận`\n"
    )
    conf = confirmed_lines(md)
    assert len(conf) == 1
    assert "0900 111 222" in conf[0]
    assert is_confirmed(("phone", "0900111222"), conf) is True
    assert is_confirmed(("phone", "090011122"), conf) is False  # prefix must not match
    assert is_confirmed(("url", "vidu.vn"), conf) is False

    # Header sentence alone yields no confirmed line
    assert confirmed_lines("Giải thích `status: đã xác nhận` ở đầu file.\n") == []

from reel.pronounce import apply_pronounce, load_pronounce

MD = """# t

| Từ / cụm gốc | Viết trong `say` | Ghi chú |
|---|---|---|
| Zalo | da lô | x |
| Facebook Ads | phây búc ét | |
| | rỗng | |
"""


def test_table_parse_and_apply(tmp_path):
    p = tmp_path / "pronounce.md"
    p.write_text(MD, encoding="utf-8")
    t = load_pronounce(p)
    assert t == [("Zalo", "da lô"), ("Facebook Ads", "phây búc ét")]
    assert apply_pronounce("Gọi zalo, Zalong và FACEBOOK ads", t) == "Gọi da lô, Zalong và phây búc ét"
    assert load_pronounce(tmp_path / "none.md") == []

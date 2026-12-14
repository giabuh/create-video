import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from ingest import read_license  # noqa: E402
from reel import stock as S  # noqa: E402

FIX = Path(__file__).parent / "fixtures" / "stock"
KEYS = {"pexels": "PX-SECRET", "pixabay": "PB-SECRET"}


def fx(name):
    return json.loads((FIX / f"{name}.json").read_text(encoding="utf-8"))


class Net:
    """Stands in for the network: answers by provider and kind, records every call."""

    def __init__(self, answers=None, files=None):
        self.answers = answers or {}
        self.calls, self.files = [], []
        self.file_bytes = files

    def json(self, url, headers):
        self.calls.append((url, headers))
        src = "pexels" if "pexels" in url else "pixabay" if "pixabay" in url else "commons"
        kind = "video" if "video" in url.split("?")[0] or "filetype%3Avideo" in url else "image"
        a = self.answers.get((src, kind))
        if isinstance(a, Exception):
            raise a
        return a if a is not None else {}

    def file(self, url, dest, hosts):
        self.files.append(url)
        if self.file_bytes is None:
            raise S.FetchError(404)
        Path(dest).write_bytes(self.file_bytes)


@pytest.fixture
def net(monkeypatch):
    n = Net({("pexels", "image"): fx("pexels_photos"), ("pexels", "video"): fx("pexels_videos"),
             ("pixabay", "image"): fx("pixabay_images"), ("pixabay", "video"): fx("pixabay_videos"),
             ("commons", "image"): fx("commons_images")})
    monkeypatch.setattr(S, "fetch_json", n.json)
    monkeypatch.setattr(S, "fetch_file", n.file)
    return n


def test_pexels_mapping():
    rows, dropped = S.pexels_rows(fx("pexels_photos"), "image")
    assert dropped == 0 and [r["ref"] for r in rows] == ["pexels:3184360", "pexels:5212345"]
    r = rows[0]
    assert (r["type"], r["width"], r["height"], r["duration"]) == ("image", 4000, 6000, None)
    assert r["license"] == "Pexels License" and r["license_url"] == "https://www.pexels.com/license/"
    assert r["page"] == "https://www.pexels.com/photo/people-in-a-classroom-3184360/"
    assert r["download"].endswith("pexels-photo-3184360.jpeg") and r["thumb"].startswith("https://images.pexels.com/")
    v = S.pexels_rows(fx("pexels_videos"), "video")[0][0]
    assert (v["ref"], v["type"], v["duration"], v["author"]) == ("pexels:8617236", "video", 14, "Mikhail Nilov")
    assert v["download"].endswith("hd_1080_1920_25fps.mp4")  # smallest file with a 1080 short side
    assert v["thumb"].endswith("preview-0.jpg")


def test_pixabay_mapping():
    r = S.pixabay_rows(fx("pixabay_images"), "image")[0][0]
    assert (r["ref"], r["width"], r["height"], r["author"]) == ("pixabay:195893", 4000, 2250, "Josch13")
    assert r["license"] == "Pixabay Content License" and r["download"] == "https://pixabay.com/get/ed6a99fd0a76647_1280.jpg"
    assert r["page"] == "https://pixabay.com/photos/blossom-bloom-flower-195893/"
    v1, v2 = S.pixabay_rows(fx("pixabay_videos"), "video")[0]
    assert v1["download"].endswith("_large.mp4") and (v1["width"], v1["height"], v1["duration"]) == (3840, 2160, 12)
    assert v2["download"].endswith("473-medium.mp4")  # empty large url falls back to medium


def test_commons_mapping_drops_unaccepted_licences():
    rows, dropped = S.commons_rows(fx("commons_images"), "image")
    assert [r["ref"] for r in rows] == ["commons:113138149", "commons:19792555"]  # search order (index)
    # NC, NonFree, Restrictions, no licence, no artist: dropped and counted; the svg is filtered, not counted
    assert dropped == 5
    r = rows[1]
    assert r["author"] == "Marie-Lan Nguyen & co" and r["license"] == "CC BY 2.5"
    assert r["license_url"] == "https://creativecommons.org/licenses/by/2.5"
    assert r["download"].startswith("https://upload.wikimedia.org/") and r["page"].startswith("https://commons.wikimedia.org/wiki/File:")


def test_text_fields_cut_to_120_chars():
    r = S.pexels_rows(fx("pexels_photos"), "image")[0][0]
    assert len(r["author"]) <= 120 and r["author"].startswith("Fox X")
    data = fx("commons_images")
    em = data["query"]["pages"]["113138149"]["imageinfo"][0]["extmetadata"]
    em["LicenseShortName"]["value"] = "CC0 " + "y" * 300
    em["Artist"]["value"] = "<b>" + "z" * 300 + "</b>"
    c = next(r for r in S.commons_rows(data, "image")[0] if r["ref"] == "commons:113138149")
    assert len(c["license"]) <= 120 and len(c["author"]) <= 120 and c["license"].startswith("CC0 y")


def test_search_without_key_skips_source_and_others_answer(net, tmp_path):
    out = S.search("lớp học", sources=["pexels", "pixabay", "commons"], cache_dir=tmp_path,
                   keys={"pixabay": "PB-SECRET"})
    assert [s["source"] for s in out["skipped"]] == ["pexels"]
    assert "PEXELS_API_KEY" in out["skipped"][0]["reason"]
    assert {r["source"] for r in out["results"]} == {"pixabay", "commons"}
    assert out["dropped"] == 5
    assert not any("pexels" in u for u, _ in net.calls)
    assert set(out["results"][0]) == set(S.PUBLIC)


def test_rate_limit_lands_in_skipped_in_vietnamese(net, tmp_path):
    net.answers[("pexels", "image")] = S.FetchError(429)
    out = S.search("lớp học", cache_dir=tmp_path, keys=KEYS)
    sk = {s["source"]: s["reason"] for s in out["skipped"]}
    assert "429" in sk["pexels"] and "thử lại" in sk["pexels"]
    assert {r["source"] for r in out["results"]} == {"pixabay", "commons"}
    assert len(list((tmp_path / "search").glob("*.json"))) == 2  # the 429 reply is not cached


def test_keys_never_in_output_or_cache(net, tmp_path):
    net.answers[("pixabay", "image")] = S.FetchError(400)
    out = S.search("q", cache_dir=tmp_path, keys=KEYS)
    blob = json.dumps(out) + "".join(p.read_text() for p in tmp_path.rglob("*.json"))
    assert "SECRET" not in blob
    assert ("https://api.pexels.com/v1/search?query=q&per_page=12", {"Authorization": "PX-SECRET"}) in net.calls


def test_request_urls():
    url, h = S.request_for("pexels", "a b", "video", "portrait", 5, "K")
    assert url.startswith("https://api.pexels.com/v1/videos/search?") and h == {"Authorization": "K"}
    url, _ = S.request_for("pixabay", "a", "video", "portrait", 5, "K")
    assert url.startswith("https://pixabay.com/api/videos/?") and "orientation" not in url
    url, _ = S.request_for("pixabay", "a", "image", "portrait", 5, "K")
    assert "orientation=vertical" in url and "image_type=photo" in url


def test_commons_api_error_is_skipped_not_cached(net, tmp_path):
    net.answers[("commons", "image")] = {"error": {"code": "badvalue", "info": "x"}}
    out = S.search("q", sources=["commons"], cache_dir=tmp_path, keys={})
    assert out["skipped"][0]["source"] == "commons" and not (tmp_path / "search").exists()


def test_redirect_to_foreign_host_refused():
    guard = S._HostGuard(S.HOSTS["pexels"])
    with pytest.raises(S.StockError):
        guard.redirect_request(None, None, 302, "Found", {}, "https://evil.example/x.jpg")


def test_search_cached_for_24_hours(net, tmp_path):
    first = S.search("q", sources=["commons"], cache_dir=tmp_path, keys={}, now=1000.0)
    n = len(net.calls)
    again = S.search("q", sources=["commons"], cache_dir=tmp_path, keys={}, now=1000.0 + 23 * 3600)
    assert len(net.calls) == n and again["results"] == first["results"]
    assert list((tmp_path / "search").glob("*.json"))
    S.search("q", sources=["commons"], cache_dir=tmp_path, keys={}, now=1000.0 + 25 * 3600)
    assert len(net.calls) == n + 1


def test_orientation_filter(net, tmp_path):
    out = S.search("q", sources=["commons"], orientation="portrait", cache_dir=tmp_path, keys={})
    assert [r["ref"] for r in out["results"]] == ["commons:113138149"]


def test_network_error_is_skipped(net, tmp_path):
    net.answers[("commons", "image")] = S.FetchError(None, "URLError")
    out = S.search("q", sources=["commons"], cache_dir=tmp_path, keys={})
    assert out["results"] == [] and out["skipped"][0]["source"] == "commons" and out["sheet"] is None


def test_get_writes_sidecar_ingest_accepts(net, tmp_path):
    cache, inbox = tmp_path / "cache", tmp_path / "inbox"
    net.file_bytes = b"img"
    S.search("q", sources=["commons", "pexels"], cache_dir=cache, keys=KEYS, now=2_000_000_000.0)
    name = S.get("commons:19792555", cache_dir=cache, inbox=inbox, now=2_000_000_000.0)
    assert name == "commons-19792555.jpg" and (inbox / name).read_bytes() == b"img"
    lic = read_license(inbox / name)
    assert lic == {"source_url": "https://commons.wikimedia.org/wiki/File:Grande_salle.jpg",
                   "author": "Marie-Lan Nguyen & co", "license": "CC BY 2.5",
                   "license_url": "https://creativecommons.org/licenses/by/2.5", "retrieved": "2033-05-18"}
    name2 = S.get("pexels:3184360", cache_dir=cache, inbox=inbox, now=2_000_000_000.0)
    assert name2 == "pexels-3184360.jpeg" and read_license(inbox / name2)["license"] == "Pexels License"
    assert not list(inbox.glob("*.part"))


def test_get_refuses_foreign_host(net, tmp_path):
    rows, _ = S.pexels_rows(fx("pexels_photos"), "image")
    for bad in ("https://evil.example/x.jpg", "https://images.pexels.com.evil.example/x.jpg",
                "http://images.pexels.com/x.jpg", "https://user@evil.example/x.jpg"):
        S.remember(tmp_path, [{**rows[0], "download": bad}], 100.0)
        with pytest.raises(S.StockError, match="Từ chối"):
            S.get("pexels:3184360", cache_dir=tmp_path, inbox=tmp_path / "inbox", now=100.0)
    assert net.files == [] and not (tmp_path / "inbox").exists()


def test_get_needs_recent_search_and_valid_ref(net, tmp_path):
    with pytest.raises(S.StockError, match="search"):
        S.get("pexels:1", cache_dir=tmp_path, inbox=tmp_path / "inbox")
    with pytest.raises(S.StockError):
        S.get("pexels:../../x", cache_dir=tmp_path, inbox=tmp_path / "inbox")
    rows, _ = S.pexels_rows(fx("pexels_photos"), "image")
    S.remember(tmp_path, rows, 100.0)
    with pytest.raises(S.StockError, match="search"):
        S.get("pexels:3184360", cache_dir=tmp_path, inbox=tmp_path / "inbox", now=100.0 + 25 * 3600)


def test_failed_download_leaves_nothing(net, tmp_path):
    rows, _ = S.pexels_rows(fx("pexels_photos"), "image")
    S.remember(tmp_path, rows, 100.0)
    with pytest.raises(S.StockError):
        S.get("pexels:3184360", cache_dir=tmp_path, inbox=tmp_path / "inbox", now=100.0)
    assert list((tmp_path / "inbox").iterdir()) == []


def test_contact_sheet_written_under_cache(net, tmp_path):
    Image = pytest.importorskip("PIL.Image")
    import io
    buf = io.BytesIO()
    Image.new("RGB", (64, 48), "red").save(buf, "JPEG")
    net.file_bytes = buf.getvalue()
    out = S.search("q", sources=["commons"], cache_dir=tmp_path, keys={})
    sheet = Path(out["sheet"])
    assert sheet.is_file() and sheet.parent == tmp_path and sheet.suffix == ".jpg"
    assert all(u.startswith("https://thumb.wikimedia.org/") for u in net.files)


def test_sheet_null_when_thumbs_fail(net, tmp_path):
    out = S.search("q", sources=["commons"], cache_dir=tmp_path, keys={})  # file_bytes None -> every thumb fails
    assert out["sheet"] is None and len(out["results"]) == 2


def test_load_keys(tmp_path):
    p = tmp_path / "keys.json"
    p.write_text(json.dumps({"PIXABAY_API_KEY": "b", "pexels": "file"}))
    assert S.load_keys({"PEXELS_API_KEY": "env"}, p) == {"pexels": "env", "pixabay": "b"}
    assert S.load_keys({}, tmp_path / "missing.json") == {}

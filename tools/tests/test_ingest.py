import json
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from ingest import LicenseError, ingest, read_license, slugify  # noqa: E402


def ff(*args):
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *args], check=True)


def test_slugify():
    assert slugify("Học viên Lớp Đặc biệt (1)") == "hoc-vien-lop-dac-biet-1"


def test_ingest_normalizes_and_indexes(tmp_path):
    inbox, lib = tmp_path / "inbox", tmp_path / "library"
    inbox.mkdir()
    ff("-f", "lavfi", "-i", "testsrc2=size=1920x1080:rate=25", "-t", "2", "-c:v", "libx264", str(inbox / "Lớp học.MOV"))
    ff("-f", "lavfi", "-i", "testsrc=size=720x1280:rate=60", "-t", "2", "-c:v", "libx264", str(inbox / "doc.mp4"))
    ff("-f", "lavfi", "-i", "gradients=size=800x600", "-frames:v", "1", str(inbox / "anh.png"))
    (inbox / "notes.txt").write_text("skip me")

    names = ingest(inbox, lib)

    assert sorted(names) == ["anh.jpg", "doc.mp4", "lop-hoc.mp4"]
    idx = json.loads((lib / "media-index.json").read_text(encoding="utf-8"))
    assert idx["lop-hoc.mp4"]["orientation"] == "landscape" and idx["doc.mp4"]["orientation"] == "portrait"
    assert idx["anh.jpg"]["type"] == "image" and idx["lop-hoc.mp4"]["description"] == ""
    assert abs(idx["lop-hoc.mp4"]["duration"] - 2.0) < 0.2
    probe = json.loads(subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                                       "stream=codec_name,r_frame_rate,pix_fmt", "-of", "json", str(lib / "doc.mp4")],
                                      capture_output=True, text=True, check=True).stdout)["streams"][0]
    assert probe == {"codec_name": "h264", "r_frame_rate": "30/1", "pix_fmt": "yuv420p"}
    for n in names:
        assert (lib / "thumbs" / f"{Path(n).stem}.jpg").is_file()
    assert (inbox / "_done" / "doc.mp4").is_file() and (inbox / "notes.txt").is_file()

    idx["doc.mp4"]["description"] = "kept"
    (lib / "media-index.json").write_text(json.dumps(idx), encoding="utf-8")
    ff("-f", "lavfi", "-i", "testsrc=size=720x1280:rate=30", "-t", "1", "-c:v", "libx264", str(inbox / "doc.mp4"))
    assert ingest(inbox, lib) == ["doc-2.mp4"]  # name collision -> suffix; old entry untouched
    assert json.loads((lib / "media-index.json").read_text(encoding="utf-8"))["doc.mp4"]["description"] == "kept"


def _tiny_jpg(path: Path):
    ff("-f", "lavfi", "-i", "gradients=size=320x240", "-frames:v", "1", str(path))


def test_ingest_sidecar_fields(tmp_path):
    inbox, lib = tmp_path / "inbox", tmp_path / "library"
    inbox.mkdir()
    img = inbox / "photo.png"
    _tiny_jpg(img)
    sidecar = inbox / "photo.png.license.json"
    sidecar.write_text(json.dumps({
        "source_url": "https://commons.wikimedia.org/wiki/File:Example.jpg",
        "author": "Jane Doe",
        "license": "CC BY 2.0",
        "license_url": "https://creativecommons.org/licenses/by/2.0",
        "retrieved": "2026-11-29",
        "extra_ignored": "nope",
    }), encoding="utf-8")

    names = ingest(inbox, lib)
    assert names == ["photo.jpg"]
    idx = json.loads((lib / "media-index.json").read_text(encoding="utf-8"))
    ent = idx["photo.jpg"]
    assert ent["license"] == "CC BY 2.0"
    assert ent["author"] == "Jane Doe"
    assert ent["source_url"] == "https://commons.wikimedia.org/wiki/File:Example.jpg"
    assert ent["license_url"] == "https://creativecommons.org/licenses/by/2.0"
    assert ent["retrieved"] == "2026-11-29"
    assert "extra_ignored" not in ent
    assert "visibleText" not in ent
    assert not sidecar.exists() and (inbox / "_done" / "photo.png.license.json").is_file()


def test_ingest_rejects_nc(tmp_path, capsys):
    inbox, lib = tmp_path / "inbox", tmp_path / "library"
    inbox.mkdir()
    _tiny_jpg(inbox / "bad.png")
    (inbox / "bad.png.license.json").write_text(json.dumps({
        "source_url": "https://example.org/bad.jpg",
        "author": "Author",
        "license": "CC BY-NC 4.0",
    }), encoding="utf-8")
    _tiny_jpg(inbox / "good.png")
    (inbox / "good.png.license.json").write_text(json.dumps({
        "source_url": "https://example.org/good.jpg",
        "author": "Author",
        "license": "CC0 1.0",
    }), encoding="utf-8")

    names = ingest(inbox, lib)
    out = capsys.readouterr().out
    assert names == ["good.jpg"]
    assert (inbox / "bad.png").is_file() and (inbox / "bad.png.license.json").is_file()
    idx = json.loads((lib / "media-index.json").read_text(encoding="utf-8"))
    assert "bad.jpg" not in idx and "good.jpg" in idx
    assert "skip (unsupported)" not in out


def test_ingest_bad_sidecar(tmp_path):
    inbox, lib = tmp_path / "inbox", tmp_path / "library"
    inbox.mkdir()
    _tiny_jpg(inbox / "broken.png")
    (inbox / "broken.png.license.json").write_text("{not valid json", encoding="utf-8")
    _tiny_jpg(inbox / "noauthor.png")
    (inbox / "noauthor.png.license.json").write_text(json.dumps({
        "source_url": "https://example.org/x.jpg",
        "license": "CC BY 4.0",
    }), encoding="utf-8")
    _tiny_jpg(inbox / "ok.png")

    names = ingest(inbox, lib)
    assert names == ["ok.jpg"]
    assert (inbox / "broken.png").is_file() and (inbox / "broken.png.license.json").is_file()
    assert (inbox / "noauthor.png").is_file() and (inbox / "noauthor.png.license.json").is_file()
    idx = json.loads((lib / "media-index.json").read_text(encoding="utf-8"))
    assert list(idx.keys()) == ["ok.jpg"]


def test_ingest_plain_file_unchanged(tmp_path):
    inbox, lib = tmp_path / "inbox", tmp_path / "library"
    inbox.mkdir()
    _tiny_jpg(inbox / "plain.png")
    assert ingest(inbox, lib) == ["plain.jpg"]
    idx = json.loads((lib / "media-index.json").read_text(encoding="utf-8"))
    assert set(idx["plain.jpg"].keys()) == {"type", "duration", "width", "height", "orientation", "description", "tags", "goodRanges"}


def _quotation(inbox: Path, name: str, **over) -> Path:
    img = inbox / name
    _tiny_jpg(img)
    side = {"source_url": "https://bao.example/bai", "author": "Báo Thử", "license": "Quotation", "retrieved": "2026-12-01",
            "source_id": "bai-bao-11111111", "quoteRects": [[0.1, 0.2, 0.5, 0.1], [0, 0.35, 0.3, 0.1]], **over}
    (inbox / f"{name}.license.json").write_text(json.dumps(side), encoding="utf-8")
    return img


def test_ingest_quotation_needs_a_saved_source(tmp_path, capsys):
    inbox, lib = tmp_path / "inbox", tmp_path / "library"
    inbox.mkdir()
    lib.mkdir()
    (lib / "sources-index.json").write_text(json.dumps({"bai-bao-11111111": {"id": "bai-bao-11111111"}}), encoding="utf-8")
    _quotation(inbox, "bai-bao-11111111-1.png")
    _quotation(inbox, "la-1.png", source_id="khong-co-12345678")
    names = ingest(inbox, lib)
    assert names == ["bai-bao-11111111-1.jpg"]
    ent = json.loads((lib / "media-index.json").read_text(encoding="utf-8"))["bai-bao-11111111-1.jpg"]
    assert ent["license"] == "Quotation" and ent["source_id"] == "bai-bao-11111111"
    assert ent["quoteRects"] == [[0.1, 0.2, 0.5, 0.1], [0, 0.35, 0.3, 0.1]]
    assert (inbox / "la-1.png").is_file() and "khong-co-12345678" in capsys.readouterr().out


def test_read_license_quotation_rules(tmp_path):
    index = {"bai-bao-11111111": {}}
    ok = _quotation(tmp_path, "a.png")
    assert read_license(ok, index)["source_id"] == "bai-bao-11111111"
    for i, over in enumerate([{"source_id": "khong-co-12345678"}, {"source_id": None}, {"quoteRects": [[0.5, 0.5, 0.6, 0.1]]},
                              {"quoteRects": [[0, 0, 1]]}, {"quoteRects": "x"}, {"quoteRects": [[0, 0, -0.1, 0.1]]}]):
        bad = _quotation(tmp_path, f"b{i}.png", **over)
        try:
            read_license(bad, index)
        except LicenseError:
            continue
        raise AssertionError(f"accepted {over}")
    try:
        read_license(ok)  # no source index at all
    except LicenseError:
        pass
    else:
        raise AssertionError("Quotation accepted without a source index")
    other = _quotation(tmp_path, "c.png", license="CC BY 4.0")
    assert "source_id" not in read_license(other, {}) and "quoteRects" not in read_license(other, {})

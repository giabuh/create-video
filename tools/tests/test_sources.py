import importlib.util
import json
import os
import re
from pathlib import Path

import pytest

from reel import sources as S

ID_RE = re.compile(r"^[a-z0-9-]+-[0-9a-f]{8}$")


def make_pdf(path: Path, pages: list[list[str]]) -> Path:
    """A minimal PDF with a Helvetica text layer, one line per entry."""
    n = len(pages)
    kids = " ".join(f"{4 + 2 * i} 0 R" for i in range(n))
    objs = [b"<< /Type /Catalog /Pages 2 0 R >>", f"<< /Type /Pages /Kids [{kids}] /Count {n} >>".encode(),
            b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"]
    for i, lines in enumerate(pages):
        stream = ("BT /F1 12 Tf 72 720 Td 16 TL " + " ".join(f"({line}) Tj T*" for line in lines) + " ET").encode("latin-1")
        objs.append(f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> "
                    f"/Contents {5 + 2 * i} 0 R >>".encode())
        objs.append(b"<< /Length %d >>\nstream\n" % len(stream) + stream + b"\nendstream")
    out, offsets = bytearray(b"%PDF-1.4\n"), []
    for k, obj in enumerate(objs, 1):
        offsets.append(len(out))
        out += b"%d 0 obj\n" % k + obj + b"\nendobj\n"
    xref = len(out)
    out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objs) + 1) + b"".join(b"%010d 00000 n \n" % o for o in offsets)
    out += b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objs) + 1, xref)
    path.write_bytes(bytes(out))
    return path


@pytest.fixture
def root(tmp_path):
    (tmp_path / "inbox").mkdir()
    return tmp_path


def put(root: Path, name: str, content: str | bytes, folder: str = "inbox") -> Path:
    path = root / folder / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(content if isinstance(content, bytes) else content.encode("utf-8"))
    return path


def test_add_text_file_saves_store_and_index(root):
    put(root, "ghi-chu.md", "Quảng cáo  Facebook\ncần nhắm đúng người mua.")
    e = S.add(root, "inbox/ghi-chu.md", by="creator")
    assert ID_RE.match(e["id"]) and e["id"].startswith("ghi-chu-")
    assert e["kind"] == "text" and e["url"] is None and e["addedBy"] == "creator" and e["textLayer"] is True
    assert e["chars"] == len("Quảng cáo  Facebook\ncần nhắm đúng người mua.")
    folder = root / S.STORE / e["id"]
    assert (folder / "original.md").is_file() and (folder / "text.txt").is_file()
    assert json.loads((folder / "source.json").read_text(encoding="utf-8")) == e
    assert S.load_index(root) == {e["id"]: e}
    assert [p.name for p in (root / S.STORE).iterdir()] == [e["id"]]  # no temporary folder left


def test_same_file_twice_returns_same_id(root):
    put(root, "a.txt", "một nội dung")
    put(root, "b.txt", "một nội dung")
    first = S.add(root, "inbox/a.txt")
    assert S.add(root, str(root / "inbox" / "a.txt"))["id"] == first["id"]
    assert S.add(root, "inbox/b.txt")["id"] == first["id"]  # same bytes under another name
    assert list(S.load_index(root)) == [first["id"]]


def test_title_option_and_slug(root):
    put(root, "x.txt", "abc")
    e = S.add(root, "inbox/x.txt", title="Chính sách quảng cáo Đặc biệt")
    assert e["title"] == "Chính sách quảng cáo Đặc biệt"
    assert e["id"].startswith("chinh-sach-quang-cao-dac-biet-")


def test_pdf_with_text_layer(root):
    make_pdf(root / "inbox" / "bao-cao.pdf", [["Trang mot gioi thieu."], ["Ket qua cho thay infor-", "mation duoc chia se rong."]])
    e = S.add(root, "inbox/bao-cao.pdf")
    assert e["kind"] == "pdf" and e["pages"] == 2 and e["textLayer"] is True and e["chars"] > 0
    folder = root / S.STORE / e["id"]
    assert (folder / "original.pdf").is_file() and (folder / "preview.jpg").is_file()
    text = S.source_text(root, e["id"])
    assert text.count("\f") == 2
    assert S.has_quote(text, "Ket qua cho thay information duoc chia se")
    hits = S.find(root, e["id"], "KET QUA cho thay")
    assert len(hits) == 1 and hits[0]["page"] == 2
    page2 = text.split("\f")[1]
    assert page2[hits[0]["offset"]:].startswith("Ket qua")
    assert "Ket qua cho thay" in hits[0]["text"]
    assert S.show(root, e["id"], page=2).startswith("Ket qua")
    with pytest.raises(S.SourceError):
        S.show(root, e["id"], page=3)


def test_image_only_pdf_has_no_text_layer(root):
    from PIL import Image
    Image.new("RGB", (200, 100), "white").save(root / "inbox" / "scan.pdf")
    e = S.add(root, "inbox/scan.pdf")
    assert e["kind"] == "pdf" and e["textLayer"] is False and e["pages"] == 1


def test_image(root):
    from PIL import Image
    Image.new("RGB", (64, 48), "red").save(root / "inbox" / "bieu-do.png")
    e = S.add(root, "inbox/bieu-do.png")
    assert e["kind"] == "image" and e["textLayer"] is False and e["chars"] == 0
    folder = root / S.STORE / e["id"]
    assert (folder / "original.png").is_file() and (folder / "preview.jpg").is_file()


@pytest.mark.parametrize("name", ["gia.png", "gia.jpg", "gia.webp"])
def test_file_that_is_not_the_image_its_extension_says_is_refused(root, monkeypatch, name):
    put(root, name, "#EXTM3U\nhttp://127.0.0.1/secret\n")
    ran = []
    monkeypatch.setattr(S.subprocess, "run", lambda *a, **k: ran.append(a))
    with pytest.raises(S.SourceError, match="không phải ảnh"):
        S.add(root, f"inbox/{name}")
    assert ran == [] and S.load_index(root) == {}


def test_real_jpeg_and_webp_are_accepted(root):
    from PIL import Image
    Image.new("RGB", (32, 32), "blue").save(root / "inbox" / "a.jpg")
    Image.new("RGB", (32, 32), "green").save(root / "inbox" / "b.webp")
    assert S.add(root, "inbox/a.jpg")["kind"] == S.add(root, "inbox/b.webp")["kind"] == "image"


def test_pdf_text_over_cap_stops_reading_early(root, monkeypatch):
    import subprocess
    pdf = make_pdf(root / "inbox" / "dai.pdf", [[f"Dong {p} {i} " + "chu " * 20 for i in range(40)] for p in range(20)])
    whole = subprocess.run(["pdftotext", "-enc", "UTF-8", str(pdf), "-"], capture_output=True, check=True).stdout
    monkeypatch.setattr(S, "TEXT_CAP", 500)
    read = []
    real = S._read_bounded
    monkeypatch.setattr(S, "_read_bounded", lambda cmd, limit: read.append(real(cmd, limit)) or read[-1])
    e = S.add(root, "inbox/dai.pdf")
    assert e["chars"] == 500 and len(S.source_text(root, e["id"])) == 500
    assert e["pages"] == 20  # from pdfinfo, not from the cut text
    assert len(read[0]) <= 4 * 500 < len(whole)


@pytest.mark.parametrize("tool,name", [("pdftotext", "a.pdf"), ("pdfinfo", "a.pdf"), ("ffmpeg", "a.png")])
def test_hung_tool_becomes_source_error(root, monkeypatch, tmp_path_factory, tool, name):
    from PIL import Image
    if name.endswith(".pdf"):
        make_pdf(root / "inbox" / name, [["Mot trang."]])
    else:
        Image.new("RGB", (8, 8)).save(root / "inbox" / name)
    bin_dir = tmp_path_factory.mktemp("bin")
    fake = bin_dir / tool
    fake.write_text("#!/bin/sh\nexec sleep 30\n")
    fake.chmod(0o755)
    monkeypatch.setenv("PATH", f"{bin_dir}{os.pathsep}{os.environ['PATH']}")
    monkeypatch.setattr(S, "SUBPROCESS_TIMEOUT", 0.5)
    with pytest.raises(S.SourceError, match="quá lâu"):
        S.add(root, f"inbox/{name}")
    assert S.load_index(root) == {} and not any((root / S.STORE).iterdir())


def test_chat_attachment_folder_is_allowed(root):
    put(root, "note.txt", "đính kèm", folder="app/.data/chats/images/c1")
    assert S.add(root, "app/.data/chats/images/c1/note.txt")["kind"] == "text"


@pytest.mark.parametrize("make", ["outside", "absolute", "symlink", "dotdot"])
def test_path_outside_allowed_folders_is_refused(root, make):
    secret = put(root, "secret.txt", "bí mật", folder="other")
    target = {"outside": "other/secret.txt", "absolute": str(secret), "dotdot": "inbox/../other/secret.txt",
              "symlink": "inbox/link.txt"}[make]
    if make == "symlink":
        os.symlink(secret, root / "inbox" / "link.txt")
    with pytest.raises(S.SourceError, match="inbox"):
        S.add(root, target)
    assert not (root / S.STORE).exists() or not any((root / S.STORE).iterdir())


def test_extension_outside_list_is_refused(root):
    put(root, "tai-lieu.docx", b"PK")
    with pytest.raises(S.SourceError, match="pdf, png"):
        S.add(root, "inbox/tai-lieu.docx")


def test_file_over_50mb_is_refused(root):
    with (root / "inbox" / "lon.txt").open("wb") as f:
        f.truncate(S.MAX_FILE + 1)
    with pytest.raises(S.SourceError, match="50 MB"):
        S.add(root, "inbox/lon.txt")


def test_show_caps_at_4000_and_from(root):
    put(root, "dai.txt", "".join(str(i % 10) for i in range(10_000)))
    e = S.add(root, "inbox/dai.txt")
    assert len(S.show(root, e["id"])) == 4000
    assert S.show(root, e["id"], start=9_998) == "89"
    with pytest.raises(S.SourceError):
        S.show(root, e["id"], page=1)  # pages are for PDF sources


def test_find_limits_and_passage_window(root):
    put(root, "lap.txt", ("x" * 500 + " Chi phí quảng cáo ") * 12)
    e = S.add(root, "inbox/lap.txt")
    hits = S.find(root, e["id"], "chi phí QUẢNG cáo")
    assert len(hits) == 8
    assert all(h["page"] is None and len(h["text"]) <= 300 and "Chi phí quảng cáo" in h["text"] for h in hits)
    assert S.find(root, e["id"], "không có ở đây") == []


@pytest.mark.parametrize("text,quote,expected", [
    ("Tỷ lệ chuyển đổi TĂNG mạnh.", "tỷ lệ chuyển đổi tăng", True),
    ("Tỷ lệ   chuyển\n\tđổi tăng", "tỷ lệ chuyển đổi tăng", True),
    ("Họ nói \u201cquảng cáo hiệu quả\u201d và \u2018rẻ\u2019 \u2014 thật", '"quảng cáo hiệu quả" và \'rẻ\' - thật', True),
    ("dữ liệu thông tin infor-\nmation và khác", "thông tin information và", True),
    ("chữ mềm infor\u00admation", "information", True),
    ("Tỷ lệ chuyển đổi tăng", "tỷ lệ chuyển đổi giảm", False),
    ("Hoa\u0300 (decomposed)", "Hoà", True),
])
def test_has_quote(text, quote, expected):
    assert S.has_quote(text, quote) is expected


def test_normalize():
    assert S.normalize("  A\u2013B\u00a0 \u201cC\u201d  ") == 'a-b "c"'


def test_unknown_id_raises(root):
    for call in (lambda: S.find(root, "khong-co-12345678", "x"), lambda: S.show(root, "khong-co-12345678"),
                 lambda: S.show(root, "../../etc")):
        with pytest.raises(S.SourceError, match="Không có nguồn"):
            call()
    assert S.source_text(root, "khong-co-12345678") is None


def test_source_text_none_when_files_missing(root):
    put(root, "a.txt", "nội dung")
    e = S.add(root, "inbox/a.txt")
    assert S.source_text(root, e["id"]) == "nội dung"
    import shutil
    shutil.rmtree(root / S.STORE / e["id"])
    assert S.source_text(root, e["id"]) is None
    with pytest.raises(S.SourceError, match="không có trên máy này"):
        S.show(root, e["id"])


def test_load_index_missing_file(root):
    assert S.load_index(root) == {}


def _cli(monkeypatch, root):
    spec = importlib.util.spec_from_file_location("sources_cli", Path(__file__).resolve().parents[1] / "sources.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    monkeypatch.setattr(mod, "ROOT", root)
    return mod


def test_cli_add_find_show_and_errors(root, monkeypatch, capsys):
    cli = _cli(monkeypatch, root)
    put(root, "a.txt", "Câu trích dẫn quan trọng ở đây.")
    assert cli.main(["add", "inbox/a.txt", "--by", "creator"]) == 0
    added = json.loads(capsys.readouterr().out)
    assert set(added) == {"id", "kind", "title", "chars", "textLayer"}
    assert cli.main(["find", added["id"], "trích dẫn"]) == 0
    out = capsys.readouterr().out
    assert out.startswith(cli.HEADER + "\n") and "quan trọng" in out
    assert cli.main(["show", added["id"]]) == 0
    assert capsys.readouterr().out == cli.HEADER + "\nCâu trích dẫn quan trọng ở đây.\n"
    assert cli.main(["list"]) == 0
    assert list(json.loads(capsys.readouterr().out)) == [added["id"]]
    proj = root / "projects" / "p1"
    proj.mkdir(parents=True)
    (proj / "script.json").write_text(json.dumps({"sourcing": {"sources": [added["id"]], "claims": [{"source": "mat-00000000"}]}}))
    assert cli.main(["list", str(proj)]) == 0
    listed = json.loads(capsys.readouterr().out)
    assert listed[added["id"]]["kind"] == "text" and listed["mat-00000000"]["missing"] is True
    assert cli.main(["show", "khong-co-12345678"]) == 1
    err = capsys.readouterr().err
    assert err.strip().count("\n") == 0 and "Không có nguồn" in err

"""Web capture through tools/capture.mjs against local servers only (never a real website)."""
import json
import socket
import subprocess
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest

from reel import sources as S

REPO = Path(__file__).resolve().parents[2]
PAGE = ("<!doctype html><html><head><title>Trang thử nghiệm</title><meta charset='utf-8'>"
        "<meta property='og:site_name' content='Báo Thử'></head><body><h1>Tiêu đề lớn</h1>"
        "<p>Nội dung hiển thị cho người đọc.</p><div style='display:none'>Phần bị ẩn đi</div>"
        "<script>var bienBiMat = 'mã script';</script></body></html>").encode("utf-8")


def _chromium_missing() -> str | None:
    probe = ("const m = await import(process.argv[1]); const fs = await import('node:fs');"
             "if (!fs.existsSync(m.chromium.executablePath())) process.exit(3);")
    try:
        r = subprocess.run(["node", "--input-type=module", "-e", probe, str(REPO / "node_modules/playwright/index.mjs")],
                           capture_output=True, timeout=30)
    except (OSError, subprocess.TimeoutExpired) as e:
        return f"node unavailable: {e}"
    return None if r.returncode == 0 else "Playwright Chromium is not installed (npx playwright install chromium)"


pytestmark = pytest.mark.skipif(bool(_chromium_missing()), reason=_chromium_missing() or "")


class Handler(BaseHTTPRequestHandler):
    other_port = 0

    def log_message(self, *args):
        pass

    def do_GET(self):
        if self.path == "/":
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(PAGE)))
            self.end_headers()
            self.wfile.write(PAGE)
        elif self.path == "/redirect":
            self.send_response(302)
            self.send_header("Location", f"http://127.0.0.1:{self.other_port}/")
            self.send_header("Content-Length", "0")
            self.end_headers()
        elif self.path == "/big":  # no Content-Length: the cap must count streamed bytes
            self.send_response(200)
            self.send_header("Content-Type", "text/html")
            self.end_headers()
            chunk = b"<p>" + b"a" * 65_536 + b"</p>"
            try:
                for _ in range(6 * 1024 * 1024 // len(chunk) + 2):
                    self.wfile.write(chunk)
            except OSError:
                pass
        else:
            self.send_error(404)


@pytest.fixture
def servers():
    silent = socket.socket()  # accepts connections and never answers
    silent.bind(("127.0.0.1", 0))
    silent.listen(8)
    Handler.other_port = silent.getsockname()[1]
    httpd = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    yield httpd.server_address[1], silent.getsockname()[1]
    httpd.shutdown()
    httpd.server_close()
    silent.close()


def allow(port: int) -> frozenset[str]:
    return frozenset({f"127.0.0.1:{port}"})


def store_is_empty(root: Path) -> bool:
    store = root / S.STORE
    return not store.exists() or not any(store.iterdir())


def test_allowed_local_page_is_captured(tmp_path, servers):
    port, _ = servers
    url = f"http://127.0.0.1:{port}/"
    e = S.add(tmp_path, url, allow_hosts=allow(port))
    assert e["kind"] == "web" and e["title"] == "Trang thử nghiệm" and e["publisher"] == "Báo Thử" and e["url"] == url
    assert e["id"].startswith("trang-thu-nghiem-") and e["textLayer"] is True
    folder = tmp_path / S.STORE / e["id"]
    text = (folder / "text.txt").read_text(encoding="utf-8")
    assert "Nội dung hiển thị cho người đọc." in text and "Tiêu đề lớn" in text
    assert "Phần bị ẩn đi" not in text and "bienBiMat" not in text
    assert (folder / "original.mhtml").read_text(errors="replace").lstrip().startswith("From:")
    assert (folder / "preview.jpg").read_bytes()[:3] == b"\xff\xd8\xff"
    assert not (folder / "meta.json").exists()
    assert sorted(p.name for p in (tmp_path / S.STORE).iterdir()) == [e["id"]]
    # the same URL again returns the saved snapshot without a new capture
    assert S.add(tmp_path, url)["id"] == e["id"]


def _fails(root: Path, url: str, code: str, **kw):
    with pytest.raises(S.SourceError) as info:
        S.add(root, url, **kw)
    assert info.value.code == code
    assert str(info.value) == S.CAPTURE_ERRORS[code]
    assert store_is_empty(root) and S.load_index(root) == {}


def test_loopback_without_allow_list_is_blocked(tmp_path, servers):
    port, _ = servers
    _fails(tmp_path, f"http://127.0.0.1:{port}/", "blocked")
    _fails(tmp_path, f"http://localhost:{port}/", "blocked")


@pytest.mark.parametrize("host", ["169.254.169.254", "10.0.0.1", "192.168.1.1", "[::1]", "0.0.0.0"])
def test_private_address_literals_go_through_the_proxy(tmp_path, servers, monkeypatch, host):
    port, _ = servers
    monkeypatch.setattr(S, "LOAD_TIMEOUT_MS", 3000)  # a direct connection would end as timeout or unreachable
    _fails(tmp_path, f"http://{host}:{port}/", "blocked")
    _fails(tmp_path, f"https://{host}/", "blocked")


def test_redirect_to_another_loopback_port_is_blocked(tmp_path, servers):
    port, _ = servers
    _fails(tmp_path, f"http://127.0.0.1:{port}/redirect", "blocked", allow_hosts=allow(port))


@pytest.mark.parametrize("url", ["file:///etc/hostname", "data:text/html,<p>xin chào</p>", "ftp://example.com/a"])
def test_non_http_url_is_bad_url(tmp_path, url):
    _fails(tmp_path, url, "bad_url")


def test_response_over_cap_is_too_large(tmp_path, servers):
    port, _ = servers
    _fails(tmp_path, f"http://127.0.0.1:{port}/big", "too_large", allow_hosts=allow(port))


def test_address_filter():
    cases = {"8.8.8.8": False, "172.66.147.243": False, "2606:4700:10::ac42:93f3": False, "::ffff:8.8.8.8": False,
             "172.32.0.1": False, "100.128.0.1": False,
             "127.0.0.1": True, "10.2.3.4": True, "172.16.0.1": True, "172.31.255.255": True, "192.168.1.1": True,
             "169.254.169.254": True, "100.64.0.1": True, "0.0.0.0": True, "::1": True, "::": True,
             "::ffff:127.0.0.1": True, "::ffff:7f00:1": True, "fd00::1": True, "fe80::1%eth0": True, "not-an-ip": True}
    script = ("const {isBlockedAddress} = await import(process.argv[1]);"
              "console.log(JSON.stringify(process.argv.slice(2).map(isBlockedAddress)));")
    out = subprocess.run(["node", "--input-type=module", "-e", script, (REPO / "tools/capture.mjs").as_uri(), *cases],
                         capture_output=True, text=True, check=True).stdout
    assert dict(zip(cases, json.loads(out))) == cases


def test_server_that_never_answers_is_timeout(tmp_path, servers, monkeypatch):
    _, silent = servers
    monkeypatch.setattr(S, "LOAD_TIMEOUT_MS", 2000)
    _fails(tmp_path, f"http://127.0.0.1:{silent}/", "timeout", allow_hosts=allow(silent))

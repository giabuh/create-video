#!/usr/bin/env python3
"""Search and download licensed stock media (Pexels, Pixabay, Wikimedia Commons).

Usage:
  python3 tools/stock.py search "<query>" [--type image|video] [--source pexels,pixabay,commons]
                                          [--orientation portrait|landscape] [--limit N]
  python3 tools/stock.py get <source>:<id>     # -> inbox/<source>-<id>.<ext> + .license.json; then tools/ingest.py
Keys: PEXELS_API_KEY / PIXABAY_API_KEY from the environment, else ~/.config/reel-studio/keys.json.
--limit is per source. Searches are cached 24 hours under .cache/stock/.
"""
import argparse
import json
import sys
from pathlib import Path

from reel import stock

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / ".cache" / "stock"


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="Licensed stock media search and download")
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("search")
    s.add_argument("query")
    s.add_argument("--type", choices=("image", "video"), default="image")
    s.add_argument("--source", default=",".join(stock.SOURCES))
    s.add_argument("--orientation", choices=("portrait", "landscape"))
    s.add_argument("--limit", type=int, default=12)
    g = sub.add_parser("get")
    g.add_argument("ref")
    a = ap.parse_args(argv)
    try:
        if a.cmd == "search":
            sources = [x.strip() for x in a.source.split(",") if x.strip()]
            bad = [x for x in sources if x not in stock.SOURCES]
            if bad or not sources:
                raise stock.StockError(f"Nguồn không hợp lệ: {', '.join(bad) or '(trống)'}; chọn trong {', '.join(stock.SOURCES)}.")
            if not a.query.strip() or a.limit < 1:
                raise stock.StockError("Cần từ khóa tìm kiếm và --limit từ 1 trở lên.")
            out = stock.search(a.query.strip(), kind=a.type, sources=sources, orientation=a.orientation,
                               limit=min(a.limit, 50), cache_dir=CACHE, keys=stock.load_keys())
            print(json.dumps(out, ensure_ascii=False, indent=1))
        else:
            print(stock.get(a.ref, cache_dir=CACHE, inbox=ROOT / "inbox"))
    except stock.StockError as e:
        print(str(e), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())

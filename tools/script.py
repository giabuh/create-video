#!/usr/bin/env python3
"""Script gate tool for projects/<slug>/script.json.

Usage: python3 tools/script.py <command> projects/<slug> [options] [--json]
  show                               the script, its check result and its revision (used by the app)
  check                              run the rules; exit 1 on errors
  choose <direction-id> [--rev R]    owner's action: pick a direction (status directions -> writing)
  reviewed --by NAME --fixed N       agent: record that the current content was reviewed
  submit                             agent: hand the script to the owner (status writing -> review)
  approve [--by app|cli] [--rev R]   owner's action: approve (status review -> approved)
  revise                             agent: back to writing after feedback
  edit <target> <id> <field> <json>  replace one field after an owner edit, invalidating stale review
Exit codes: 0 ok, 1 failed, 2 usage, 3 the file changed since --rev.
"""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from reel import script as S  # noqa: E402
from reel.sourcing import cited  # noqa: E402
from reel.config import load_json, write_json  # noqa: E402
from reel.playbooks import ROLE_TITLES, playbook  # noqa: E402

CONFLICT = "Kịch bản vừa thay đổi, hãy xem lại."


def _titles(s: dict | None) -> dict:
    pb = playbook(s.get("kind"), s.get("form")) if s else None
    frameworks = {fid: fw["title"] for fid, fw in pb["frameworks"].items()} if pb else {}
    return {"roles": ROLE_TITLES, "frameworks": {**frameworks, "free": "Tự do"}}


def _sources(s: dict | None, index: dict | None) -> dict:
    """Title, url, publisher, kind, retrieved date and who added it, for every known source the script names."""
    if not s or not index:
        return {}
    def info(e: dict) -> dict:
        text = {k: e[k] if isinstance(e.get(k), str) else "" for k in ("title", "publisher", "retrieved")}
        return {**text, "url": e["url"] if isinstance(e.get("url"), str) else None, "kind": e.get("kind"),
                "addedBy": "creator" if e.get("addedBy") == "creator" else "assistant"}

    return {i: info(index[i]) for i in cited(s) if isinstance(index.get(i), dict)}


def _payload(proj: Path, s: dict | None, broken: str | None = None) -> dict:
    ctx = S.load_context(proj) if s is not None else None
    result = S.check(s, **ctx) if s is not None else None
    return {"ok": True, "script": s, "check": result, "rev": S.revision(s) if s is not None else None,
            "broken": broken, "titles": _titles(s), "sources": _sources(s, ctx and ctx["index"])}


def _print(args, payload: dict) -> None:
    if args.json:
        print(json.dumps(payload, ensure_ascii=False))
        return
    for e in payload.get("errors") or []:
        print(f"LỖI: {e}")
    if payload.get("broken"):
        print(f"LỖI: {payload['broken']}")
    result, s = payload.get("check"), payload.get("script")
    if not result or not s:
        return
    print(f"Trạng thái: {s.get('status')} | ước lượng {result['estimate']['total']:g} giây | đã duyệt: {'có' if result['approved'] else 'chưa'}")
    for level, items in (("LỖI", result["errors"]), ("CẢNH BÁO", result["warnings"])):
        for f in items:
            print(f"{level} [{f['rule']}]{' câu ' + f['beat'] if f['beat'] else ''}: {f['message']}")


def _fail(args, message: str, code: int = 1, **extra) -> int:
    _print(args, {"ok": False, "errors": [message], **extra})
    return code


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="script.py", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    parsers = {name: sub.add_parser(name) for name in ("show", "check", "choose", "reviewed", "submit", "approve", "revise", "edit")}
    for p in parsers.values():
        p.add_argument("project")
        p.add_argument("--json", action="store_true")
    parsers["choose"].add_argument("id")
    parsers["choose"].add_argument("--rev")
    parsers["edit"].add_argument("target", choices=("beats", "directions"))
    parsers["edit"].add_argument("id")
    parsers["edit"].add_argument("field")
    parsers["edit"].add_argument("value", type=json.loads)
    parsers["edit"].add_argument("--rev", required=True)
    parsers["reviewed"].add_argument("--by", required=True)
    parsers["reviewed"].add_argument("--fixed", type=int, required=True)
    parsers["approve"].add_argument("--by", choices=("app", "cli"), default="cli")
    parsers["approve"].add_argument("--rev")
    args = ap.parse_args(argv[1:])

    proj = (Path(args.project) if Path(args.project).is_absolute() else Path.cwd() / args.project).resolve()
    path = proj / "script.json"
    if not proj.is_dir():
        return _fail(args, f"Không có project: {proj}")
    s, broken = None, None
    if path.is_file():
        try:
            s = load_json(path)
            if not isinstance(s, dict):
                s, broken = None, "script.json không đúng định dạng (cần một object JSON)."
        except ValueError as e:
            broken = f"script.json không đọc được: {e}"
    if args.cmd == "show":
        _print(args, _payload(proj, s, broken))
        return 0
    if broken or s is None:
        return _fail(args, broken or "Chưa có script.json.")
    if args.cmd == "check":
        payload = _payload(proj, s)
        _print(args, payload)
        return 1 if payload["check"]["errors"] else 0
    if getattr(args, "rev", None) and args.rev != S.revision(s):
        return _fail(args, CONFLICT, code=3, conflict=True)
    try:
        if args.cmd == "edit":
            fields = {"directions": ("hook", "premise"), "beats": ("text", "visual", "onScreen")}
            if args.field not in fields[args.target] or not isinstance(args.value, str) or not args.value.strip():
                return _fail(args, "Nội dung chỉnh sửa không hợp lệ.")
            row = next((r for r in s.get(args.target, []) if r.get("id") == args.id), None)
            if row is None or (args.target == "directions" and s["status"] != "directions"):
                return _fail(args, "Mục này đã thay đổi. Hãy mở lại kịch bản.")
            if args.target == "beats" and s["status"] != "writing":
                S.revise(s)
            row[args.field] = args.value.strip()
            s.pop("review", None)
        elif args.cmd == "choose":
            S.choose(s, args.id)
        elif args.cmd == "reviewed":
            S.reviewed(s, args.by, args.fixed)
        elif args.cmd == "revise":
            S.revise(s)
        else:
            result = S.check(s, **S.load_context(proj))
            if args.cmd == "submit":
                S.submit(s, result)
            else:
                S.approve(s, result, args.by)
    except S.ScriptError as e:
        return _fail(args, str(e))
    write_json(path, s)
    _print(args, _payload(proj, s))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))

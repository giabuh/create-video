#!/usr/bin/env python3
"""Read project progress or update one agent task. Never grants owner approval."""
import argparse
import fcntl
import json
import os
import re
import sys
from pathlib import Path

from reel import script
from reel.config import write_json
from reel.workflow import draft_revision, read, revision, show

TASK_FIELDS = ("title", "why", "note", "beat", "scene")


def run(args):
    p = Path(args.project).resolve()
    if not p.is_dir():
        raise ValueError("Không tìm thấy dự án.")
    if args.command == "show":
        return show(p)
    if args.command == "check-export" or (args.command == "task" and args.stage >= 3):
        reason = script.gate(p, log_only=args.command == 'task')
        if reason:
            raise ValueError(reason)
    if args.command == "check-export":
        rev = draft_revision(p, revision(p))
        audit = read(p, "audit.json")
        if not rev:
            raise ValueError("Cần cập nhật bản nháp trước khi xuất.")
        # A direct Render click can export the owner's manual preview. Agents always need a checked draft.
        if (audit or not args.editor) and (audit.get("revision") != rev or audit.get("errors")):
            raise ValueError("Hãy chạy make draft và xử lý lỗi cho bản hiện tại trước khi xuất.")
        return {"revision": rev}

    # Serialize app/terminal read-modify-write without creating a lockfile in the project.
    lock = os.open(p, os.O_RDONLY)
    try:
        fcntl.flock(lock, fcntl.LOCK_EX)
        data = read(p, "workflow.json")
        if args.command == "exported":
            if not re.fullmatch(r"reel-v[0-9]+", args.version) or not (p / (args.version + ".mp4")).is_file():
                raise ValueError("Không tìm thấy bản render.")
            data.setdefault("exports", {})[args.version] = args.revision
        else:
            tasks = data.setdefault("tasks", [])
            old = next((t for t in tasks if t["id"] == args.id and t["stage"] == args.stage), {})
            if not (args.title or old.get("title")):
                raise ValueError("Việc mới cần --title.")
            row = {**old, "id": args.id, "stage": args.stage, "state": args.state, "by": args.by,
                   "revision": revision(p), "script": script.content_hash(read(p, "script.json"))}
            for field in TASK_FIELDS:
                if getattr(args, field) is not None:
                    row[field] = getattr(args, field)
            if old:
                tasks.remove(old)
            tasks.append(row)
        write_json(p / "workflow.json", data)
    finally:
        os.close(lock)
    return {"ok": True}


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    sub = ap.add_subparsers(dest="command", required=True)
    commands = {c: sub.add_parser(c) for c in ("show", "task", "check-export", "exported")}
    for cmd in commands.values():
        cmd.add_argument("project")
    t = commands["task"]
    t.add_argument("id")
    t.add_argument("stage", type=int, choices=range(1, 7))
    t.add_argument("state", choices=("doing", "blocked", "done"))
    t.add_argument("--by", required=True, choices=("codex", "claude"))
    for field in TASK_FIELDS:
        t.add_argument("--" + field)
    commands["check-export"].add_argument("--editor", action="store_true")
    commands["exported"].add_argument("version")
    commands["exported"].add_argument("revision")
    try:
        print(json.dumps(run(ap.parse_args()), ensure_ascii=False))
    except (OSError, ValueError, KeyError, TypeError) as error:
        print(json.dumps({"error": str(error)}, ensure_ascii=False))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())

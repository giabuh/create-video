#!/usr/bin/env python3
"""Scene template library: find, add, accept and reject scene templates (studio/src/scenes/<Id>/).

Usage: python3 tools/scenes.py <command> [options] [--json]
  list [--status S] [--idea T]              every scene template with its status, origin and last use
  find projects/<slug>                      per beat of the approved script: the scene templates that fit; plus the video styles
  new <Id> --project <slug> --idea T [...]  scaffold studio/src/scenes/<Id>/ as pending, owned by that project's root
  accept <Id> | reject <Id> [--reason "..."] | restore <Id>   creator decisions (restore: rejected -> pending)
  like <recipeId> | unlike <recipeId>       liked scene recipes
  accept-used projects/<slug> [--storyboard FILE]
                                            after a full render: accept the pending scene templates the rendered storyboard
                                            uses (FILE = the storyboard as rendered; default: the project's storyboard.json)
Creator state lives in scene-library.json at the repo root; meta.json holds design facts only.
find and accept-used work on the repo that holds the project; the other commands take --root (default: this repo).
Exit codes: 0 ok, 1 failed, 2 usage.
"""
import argparse
import fcntl
import json
import os
import re
import shutil
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from reel import script as S  # noqa: E402
from reel.config import apply_template, deep_merge, load_json, resolve_names, write_json  # noqa: E402
from reel.scenes_index import (  # noqa: E402
    DEFAULT_ENTRY, ID, STATE_FILE, STATUSES, load_scenes, load_state, root_slug, scene_key, usable, write_scenes_index)
from reel.videos_index import scene_folders  # noqa: E402

REPO = Path(__file__).resolve().parents[1]
RECIPE_ID = re.compile(r"^[a-z0-9][a-z0-9-]*$")

SKELETON = """// Scene template __ID__. Contract, token rule and the still-check loop: studio/src/scenes/README.md.
import React from 'react';
import {AbsoluteFill} from 'remotion';
import {choice, text, z, type MotionProps} from '../../motion/schema';
import {useStyle} from '../../styles';
import {defineScene} from '../define';

// layout ids and titles mirror "layouts" in meta.json
const schema = z.object({
  layout: choice('Bố cục', ['main', 'alt'], 'main', {main: 'Chữ ở giữa', alt: 'Chữ ở dưới'}),
  text: text('Chữ'),
});

const __ID__: React.FC<MotionProps<typeof schema>> = ({layout, text: line, area}) => {
  const s = useStyle();
  return (
    <AbsoluteFill style={{
      background: s.color.ground, alignItems: 'center', justifyContent: layout === 'alt' ? 'flex-end' : 'center', padding: area.width * 0.08,
    }}>
      <div style={{
        color: s.color.ink, fontFamily: s.font.display, fontWeight: s.font.displayWeight,
        fontSize: area.width * 0.07, lineHeight: 1.2, textAlign: 'center',
      }}>{line}</div>
    </AbsoluteFill>
  );
};

export default defineScene({component: __ID__, schema});
"""


class Fail(Exception):
    """The command cannot be done; the message is shown to the user."""


def _meta_skeleton(name: str, ideas: list[str]) -> dict:
    return {
        "id": name, "title": f"{name} (chưa đặt tên)", "ideaTypes": ideas,
        "useWhen": "Chưa mô tả.", "avoidWhen": "Chưa mô tả.",
        "needs": ["none"], "formats": ["doc", "ngang"], "seconds": [3, 7],
        "layouts": [{"id": "main", "title": "Chữ ở giữa"}, {"id": "alt", "title": "Chữ ở dưới"}],
        "example": {"layout": "main", "text": "Một câu ví dụ ngắn"},
    }


# ---- state file -------------------------------------------------------------------------------------------------

def _read_raw(root: Path) -> dict:
    """scene-library.json as written (no defaults added): what a mutation edits and writes back."""
    f = root / STATE_FILE
    try:
        raw = load_json(f) if f.is_file() else {}
    except ValueError as e:
        raise Fail(f"{STATE_FILE} không đọc được: {e}") from e
    if not isinstance(raw, dict) or not isinstance(raw.setdefault("templates", {}), dict) \
            or not isinstance(raw.setdefault("likedRecipes", []), list):
        raise Fail(f"{STATE_FILE} không đúng định dạng.")
    return raw


def _mutate(root: Path, change):
    """Read-modify-write under a lock (app clicks and the export hook can overlap). change(raw) returns
    (result, changed); the file is written only when changed."""
    lock = os.open(root, os.O_RDONLY)
    try:
        fcntl.flock(lock, fcntl.LOCK_EX)
        raw = _read_raw(root)
        result, changed = change(raw)
        if changed:
            write_json(root / STATE_FILE, raw)
        return result
    finally:
        os.close(lock)


def _entry(raw: dict, name: str) -> dict:
    e = raw["templates"].get(name)
    return {**DEFAULT_ENTRY, **(e if isinstance(e, dict) else {})}


def _need_template(root: Path, name: str) -> None:
    if not any(d.name == name for d in scene_folders(root)):
        raise Fail(f'Không có mẫu cảnh "{name}" (studio/src/scenes/{name}/).')


def _today() -> str:
    return date.today().isoformat()


def set_status(root: Path, name: str, command: str, reason: str = "") -> dict:
    """accept / reject / restore one scene template; returns {"template": {id, status, origin, reason, at}, "changed"}."""
    _need_template(root, name)

    def change(raw):
        cur = _entry(raw, name)
        if command == "accept":
            new = cur if cur["status"] == "accepted" else {**cur, "status": "accepted", "reason": ""}
        elif command == "reject":
            new = {**cur, "status": "rejected", "reason": reason or (cur["reason"] if cur["status"] == "rejected" else "")}
        elif cur["status"] == "accepted":
            raise Fail(f'Mẫu cảnh "{name}" đã được chấp nhận; chỉ khôi phục được mẫu đã loại.')
        else:
            new = cur if cur["status"] == "pending" else {**cur, "status": "pending", "reason": ""}
        changed = new != cur
        if changed:
            raw["templates"][name] = {**new, "at": _today()}
        return {"template": {"id": name, **_entry(raw, name)}, "changed": changed}, changed

    return _mutate(root, change)


def set_like(root: Path, recipe: str, liked: bool) -> dict:
    if not RECIPE_ID.match(recipe):
        raise Fail(f'Mã công thức dựng cảnh không hợp lệ: "{recipe}".')

    def change(raw):
        likes = raw["likedRecipes"]
        if (recipe in likes) == liked:
            return {"likedRecipes": likes}, False
        raw["likedRecipes"] = likes + [recipe] if liked else [r for r in likes if r != recipe]
        return {"likedRecipes": raw["likedRecipes"]}, True

    return _mutate(root, change)


# ---- storyboards ------------------------------------------------------------------------------------------------

def used_ids(storyboard: dict) -> set[str]:
    """Ids of the scene templates a storyboard uses (motion layers with component scene/<Id>)."""
    scenes = storyboard.get("scenes") if isinstance(storyboard.get("scenes"), list) else []
    track = storyboard.get("motion") if isinstance(storyboard.get("motion"), list) else []
    layers = [m for sc in scenes if isinstance(sc, dict) and isinstance(sc.get("motion"), list) for m in sc["motion"]] + track
    return {m["component"].split("/", 1)[1] for m in layers
            if isinstance(m, dict) and isinstance(m.get("component"), str) and m["component"].startswith("scene/")}


def _storyboards(root: Path) -> list[tuple[str, dict]]:
    """(slug, storyboard) of every project, most recently edited storyboard first; unreadable ones are skipped."""
    rows = []
    for f in root.glob("projects/*/storyboard.json"):
        try:
            data, mtime = load_json(f), f.stat().st_mtime
        except (OSError, ValueError):
            continue
        if isinstance(data, dict):
            rows.append((mtime, f.parent.name, data))
    return [(slug, data) for _, slug, data in sorted(rows, key=lambda r: (r[0], r[1]), reverse=True)]


def _used_by(boards: list[tuple[str, dict]]) -> dict[str, list[str]]:
    """{scene template id: project slugs that use it, most recent first}."""
    out: dict[str, list[str]] = {}
    for slug, data in boards:
        for name in used_ids(data):
            out.setdefault(name, []).append(slug)
    return out


def _library(root: Path) -> tuple[list[dict], dict]:
    try:
        return load_scenes(root), load_state(root)
    except (OSError, ValueError, TypeError) as e:
        raise Fail(f"Thư viện mẫu cảnh có lỗi: {e}") from e


# ---- commands ---------------------------------------------------------------------------------------------------

def list_templates(root: Path, status: str | None = None, idea: str | None = None) -> dict:
    known = [t["id"] for t in S.idea_types(root)]
    if idea and idea not in known:
        raise Fail(f"Kiểu ý không hợp lệ: {idea} (danh sách: {', '.join(known) or 'không đọc được'}).")
    scenes, state = _library(root)
    used = _used_by(_storyboards(root))
    rows = []
    for m in scenes:
        e = state["templates"][m["id"]]
        if (status and e["status"] != status) or (idea and idea not in m["ideaTypes"]):
            continue
        by = used.get(m["id"], [])
        rows.append({**m, **e, "lastUsed": by[0] if by else None, "usedBy": by})
    return {"templates": rows, "likedRecipes": state["likedRecipes"]}


def _script(proj: Path, root: Path) -> dict:
    """The approved script of a project, every beat carrying a known idea type."""
    try:
        s = load_json(proj / "script.json")
    except OSError as e:
        raise Fail("Chưa có script.json: viết kịch bản và chờ duyệt trước khi chọn mẫu cảnh.") from e
    except ValueError as e:
        raise Fail(f"script.json không đọc được: {e}") from e
    if not isinstance(s, dict) or not S.is_approved(s):
        raise Fail("Kịch bản chưa được duyệt (hoặc đã đổi sau khi duyệt): duyệt kịch bản trước khi chọn mẫu cảnh.")
    known = [t["id"] for t in S.idea_types(root)]
    if not known:
        raise Fail("Không đọc được danh sách kiểu ý (studio/src/scenes/idea-types.json).")
    beats = [b for b in s.get("beats") or [] if isinstance(b, dict)]
    bad = [str(b.get("id")) for b in beats if b.get("idea") not in known]
    if bad:
        raise Fail(f"Câu chưa có kiểu ý (idea) hợp lệ: {', '.join(bad)}. Đặt idea cho từng câu ({', '.join(known)}) rồi duyệt lại.")
    return {**s, "beats": beats}


def find(proj: Path) -> dict:
    root = proj.parent.parent
    s = _script(proj, root)
    try:
        cfg = load_json(root / "config.json")
        sb = load_json(proj / "storyboard.json") if (proj / "storyboard.json").is_file() else {}
        video = deep_merge(apply_template(cfg, sb)["video"], sb.get("video"))
        fmt = "ngang" if video["width"] > video["height"] else "doc"
        brand = resolve_names(cfg, sb)[1]
        styles = [{"id": st["id"], "title": st["title"], "description": st["description"], "default": s.get("kind") in st["defaultFor"]}
                  for st in load_json(root / "studio/src/styles/styles.json")]
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as e:
        raise Fail(f"Không đọc được cấu hình, storyboard hoặc danh sách phong cách video: {e!r}") from e
    scenes, state = _library(root)
    boards = _storyboards(root)
    used = _used_by(boards)
    own = root_slug(proj)

    def offer(m: dict) -> dict:
        by = used.get(m["id"], [])
        return {"id": m["id"], "component": scene_key(m), "status": state["templates"][m["id"]]["status"], "title": m["title"],
                "layouts": m["layouts"], "useWhen": m["useWhen"], "avoidWhen": m["avoidWhen"], "needs": m["needs"],
                "lastUsed": by[0] if by else None}

    fits = [m for m in scenes if fmt in m["formats"] and usable(m["id"], state, own)]
    beats = [{"id": b.get("id"), "idea": b["idea"], "templates": [offer(m) for m in fits if b["idea"] in m["ideaTypes"]]} for b in s["beats"]]
    last_style = next((d["videoStyle"] for slug, d in boards
                       if root_slug(root / "projects" / slug) != own and _brand(cfg, d) == brand
                       and isinstance(d.get("videoStyle"), str) and d["videoStyle"]), None)
    return {"project": proj.name, "kind": s.get("kind"), "format": fmt, "beats": beats, "styles": styles, "lastStyle": last_style}


def _brand(cfg: dict, storyboard: dict):
    try:
        return resolve_names(cfg, storyboard)[1]
    except (KeyError, TypeError):
        return None


def new(root: Path, name: str, project: str, ideas: list[str]) -> dict:
    if not ID.match(name):
        raise Fail(f'Tên mẫu cảnh "{name}" phải viết kiểu PascalCase (chữ và số, bắt đầu bằng chữ hoa).')
    scenes_dir = root / "studio/src/scenes"
    if any(d.name.lower() == name.lower() for d in scenes_dir.glob("*")):
        raise Fail(f'Đã có "{name}" trong studio/src/scenes/.')
    proj = root / "projects" / Path(project).name
    if not proj.is_dir():
        raise Fail(f"Không có project: {proj}")
    known = [t["id"] for t in S.idea_types(root)]
    unknown = [i for i in ideas if i not in known]
    if unknown or not known:
        raise Fail(f"Kiểu ý không hợp lệ: {', '.join(unknown) or '-'} (danh sách: {', '.join(known) or 'không đọc được'}).")
    entry = {"status": "pending", "origin": root_slug(proj), "reason": "", "at": _today()}

    folder = scenes_dir / name
    created = False

    def change(raw):
        nonlocal created
        try:
            folder.mkdir()
        except FileExistsError as e:  # a concurrent `new` made it first: that folder is not ours to remove
            raise Fail(f'Đã có "{name}" trong studio/src/scenes/.') from e
        created = True
        write_json(folder / "meta.json", _meta_skeleton(name, list(dict.fromkeys(ideas))))
        (folder / "index.tsx").write_text(SKELETON.replace("__ID__", name), encoding="utf-8")
        raw["templates"][name] = entry
        return None, True

    try:
        _mutate(root, change)
    except BaseException:
        # without its state entry the folder would count as pending/seed, usable by every project
        if created:
            shutil.rmtree(folder, ignore_errors=True)
        raise
    write_scenes_index(root)
    return {"template": {"id": name, **entry}, "folder": f"studio/src/scenes/{name}"}


def accept_used(proj: Path, storyboard: Path | None = None) -> dict:
    """`storyboard` is the storyboard as it was rendered (the app's reel-vN.storyboard.json snapshot): the project's
    live storyboard.json may have been edited during the render, and what was never exported must not be accepted."""
    root = proj.parent.parent
    src = storyboard or proj / "storyboard.json"
    try:
        sb = load_json(src)
    except (OSError, ValueError) as e:
        raise Fail(f"{src.name} không đọc được: {e}") from e
    names = sorted(used_ids(sb)) if isinstance(sb, dict) else []
    if not names:  # also: a repo without studio/src/scenes
        return {"accepted": []}
    existing = {d.name for d in scene_folders(root)}

    def change(raw):
        accepted = [n for n in names if n in existing and _entry(raw, n)["status"] == "pending"]
        for n in accepted:
            raw["templates"][n] = {**_entry(raw, n), "status": "accepted", "reason": "", "at": _today()}
        return {"accepted": accepted}, bool(accepted)

    return _mutate(root, change)


# ---- output -----------------------------------------------------------------------------------------------------

def _print_list(out: dict) -> None:
    for t in out["templates"]:
        print(f"{t['status']}\t{t['id']}\t{','.join(t['ideaTypes'])}\t{','.join(t['formats'])}\t{t['title']}"
              f"\tnguồn {t['origin']}\tdùng gần nhất {t['lastUsed'] or '-'}" + (f"\tlý do: {t['reason']}" if t["reason"] else ""))
    if not out["templates"]:
        print("(không có mẫu cảnh nào)")


def _print_find(out: dict) -> None:
    print(f"{out['project']} | loại {out['kind']} | khổ {out['format']}")
    print("Câu (mã câu, kiểu ý: các mẫu cảnh hợp)")
    shown: dict[str, dict] = {}
    for b in out["beats"]:
        names = [t["id"] for t in b["templates"]]
        shown.update((t["id"], t) for t in b["templates"])
        hint = f"chưa có mẫu hợp -> python3 tools/scenes.py new <Id> --project {out['project']} --idea {b['idea']}"
        print(f"  {b['id']} {b['idea']}: {', '.join(names) or hint}")
    print('Mẫu cảnh (lớp motion "component": "scene/<Id>", props.layout)')
    for t in shown.values():
        layouts = ", ".join(f"{x['id']} ({x['title']})" for x in t["layouts"])
        pending = " [đang chờ duyệt: cần xem khung hình bằng mắt]" if t["status"] == "pending" else ""
        print(f"  {t['id']}{pending}: {t['title']} | bố cục: {layouts} | cần: {', '.join(t['needs'])} | dùng gần nhất: {t['lastUsed'] or '-'}")
        print(f"    dùng khi: {t['useWhen']}")
        print(f"    tránh khi: {t['avoidWhen']}")
    print(f"Phong cách video (ghi mã đã chọn vào storyboard.videoStyle; * = mặc định cho loại {out['kind']};"
          f" video gần nhất của thương hiệu này dùng: {out['lastStyle'] or '-'})")
    for st in out["styles"]:
        print(f"  {st['id']}{'*' if st['default'] else ''}: {st['title']}. {st['description']}")


def _project(arg: str) -> Path:
    proj = (Path(arg) if Path(arg).is_absolute() else Path.cwd() / arg).resolve()
    if not proj.is_dir():
        raise Fail(f"Không có project: {proj} (truyền đường dẫn, ví dụ projects/<slug>).")
    return proj


def main(argv: list[str]) -> int:
    want_json = "--json" in argv[1:]

    class Parser(argparse.ArgumentParser):
        def error(self, message):  # usage errors: exit 2, as a JSON error object under --json
            if not want_json:
                super().error(message)
            print(json.dumps({"ok": False, "error": f"{self.prog}: {message}"}, ensure_ascii=False))
            sys.exit(2)

    ap = Parser(prog="scenes.py", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    names = ("list", "find", "new", "accept", "reject", "restore", "like", "unlike", "accept-used")
    p = {n: sub.add_parser(n) for n in names}
    for n, parser in p.items():
        parser.add_argument("--json", action="store_true")
        if n not in ("find", "accept-used"):
            parser.add_argument("--root", type=Path, default=REPO, help="repo root (default: this repo)")
    p["list"].add_argument("--status", choices=STATUSES)
    p["list"].add_argument("--idea")
    for n in ("find", "accept-used"):
        p[n].add_argument("project")
    for n in ("new", "accept", "reject", "restore", "like", "unlike"):
        p[n].add_argument("id")
    p["new"].add_argument("--project", required=True)
    p["new"].add_argument("--idea", action="append", required=True)
    p["reject"].add_argument("--reason", default="")
    p["accept-used"].add_argument("--storyboard", type=Path)
    args = ap.parse_args(argv[1:])
    root = args.root.resolve() if hasattr(args, "root") else None
    try:
        if args.cmd == "list":
            out = list_templates(root, args.status, args.idea)
        elif args.cmd == "find":
            out = find(_project(args.project))
        elif args.cmd == "new":
            out = new(root, args.id, args.project, args.idea)
        elif args.cmd in ("accept", "reject", "restore"):
            out = set_status(root, args.id, args.cmd, args.reason.strip() if args.cmd == "reject" else "")
        elif args.cmd in ("like", "unlike"):
            out = set_like(root, args.id, args.cmd == "like")
        else:
            out = accept_used(_project(args.project), args.storyboard)
    except (Fail, OSError) as e:
        if args.json:
            print(json.dumps({"ok": False, "error": str(e)}, ensure_ascii=False))
        else:
            print(f"LỖI: {e}", file=sys.stderr)
        return 1
    if args.json:
        print(json.dumps({"ok": True, **out}, ensure_ascii=False))
    elif args.cmd == "list":
        _print_list(out)
    elif args.cmd == "find":
        _print_find(out)
    elif args.cmd == "new":
        t = out["template"]
        print(f"Đã tạo {out['folder']}/ (đang chờ duyệt, nguồn {t['origin']}). Tiếp theo: đọc studio/src/scenes/README.md,"
              f" thiết kế index.tsx, điền meta.json, rồi xem thử bằng: node tools/samples.mjs --only scene/{t['id']}")
    elif args.cmd in ("accept", "reject", "restore"):
        t = out["template"]
        print(f"{t['id']}: {t['status']}" + ("" if out["changed"] else " (không đổi)"))
    elif args.cmd in ("like", "unlike"):
        print("Công thức đã thích: " + (", ".join(out["likedRecipes"]) or "-"))
    else:
        print("Đã chấp nhận mẫu cảnh: " + ", ".join(out["accepted"]) if out["accepted"]
              else "Không có mẫu cảnh chờ duyệt nào trong video này.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))

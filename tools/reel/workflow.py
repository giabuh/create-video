"""Project-wide progress. Evidence comes from the script gate, prepared inputs and versioned results."""
import hashlib
import re
from pathlib import Path

from . import script
from .config import load_json
from .playbooks import BRIDGE, ROLE_TITLES, framework

TITLES = ("Chọn hướng", "Kịch bản", "Hình ảnh & giọng đọc", "Dựng cảnh", "Kiểm tra bản nháp", "Xuất video")
HINTS = ("Xác định người xem, mục tiêu và hướng kể.", "Viết lời đọc, chữ và ý tưởng hình cho từng câu.",
         "Chọn tư liệu, thiết kế hình mẫu và chuẩn bị giọng đọc.", "Ghép hình, lời đọc, phụ đề và chuyển cảnh.",
         "Kiểm tra bản nháp trước khi xuất.", "Xuất MP4 và kiểm tra phiên bản mới.")


def read(proj, name):
    path = proj / name
    if not path.is_file():
        return {}
    data = load_json(path)
    if not isinstance(data, dict):
        raise ValueError(f"{name} không đúng định dạng.")
    return data


def revision(proj: Path) -> str:
    """Editing a local component must invalidate a previous review even with identical scene IDs."""
    root = proj.parent.parent
    folder = root / "studio/src/videos" / proj.name
    digest = hashlib.sha256()
    local = sorted(f for f in folder.rglob("*") if f.suffix in {".ts", ".tsx", ".js", ".jsx", ".css", ".json"})
    for path in [proj / "script.json", proj / "storyboard.json", root / "config.json", *local]:
        if path.is_file():
            digest.update(str(path.relative_to(root)).encode())
            digest.update(hashlib.sha256(path.read_bytes()).digest())
    state = read(proj, "workspace.json")
    if state.get("style") or state.get("picks"):
        digest.update(script.revision([state.get("style", ""), state.get("picks", {})]).encode())
    return digest.hexdigest()


def draft_revision(proj, rev):
    """Preview alone can replace render props. Only a matching Prepare run establishes a draft."""
    timings = read(proj, "timings.json")
    if timings.get("revision") != rev:
        return None
    props = read(proj, "render-props.json")
    if not props or timings.get("propsHash") != script.revision(props):
        return None
    return script.revision([rev, timings["propsHash"]])


def task(title, note, done=True, **extra):
    return {"title": title, "note": note, "state": "done" if done else "pending", **extra}


def seconds(n):
    return f"{n:g}".replace(".", ",") + " giây"


def script_issue(s, finding, level):
    issue = dict(finding, level=level)
    if finding["rule"] != "roles":
        return issue
    # Point to the first difference in a fixed sequence. Variable groups have no fixed line number.
    fw = framework(s["kind"], s["form"], s["framework"])
    roles = fw["roles"].split()
    beats = [(i, b) for i, b in enumerate(s["beats"], 1) if b["role"] != BRIDGE]
    for expected, (i, beat) in zip(roles, beats):
        if expected not in ROLE_TITLES:
            break
        if expected != beat["role"]:
            title = ROLE_TITLES[expected]
            actual = ROLE_TITLES.get(beat["role"], beat["role"])
            message = f'Khung “{fw["title"]}” gợi ý đặt phần “{title}” ở câu {i}. Bản này dùng “{actual}”'
            later = next(((j, b) for j, b in beats if j > i and b["role"] == expected), None)
            if later:
                message += f' và đưa “{title}” vào câu {later[0]}'
                issue["relatedBeat"] = later[1]["id"]
            return dict(issue, beat=beat["id"], message=message + ".")
    issue["message"] = re.sub(r"\b[a-z]+\b", lambda m: ROLE_TITLES.get(m[0], m[0]), finding["message"])
    return issue


def show(proj):
    rev = revision(proj)
    sb = read(proj, "storyboard.json")
    scenes = sb.get("scenes") or []
    data = read(proj, "workflow.json")
    stages = [{"title": t, "summary": hint, "status": "", "tasks": [], "issues": [], "completed": False}
              for t, hint in zip(TITLES, HINTS)]
    direction, writing, media, edit, review, export = stages
    s = read(proj, "script.json")
    legacy = not s and not (proj / "script.json").exists() and any((proj / "audio").glob("*.wav"))
    approved = script.is_approved(s) or legacy
    status = s.get("status", "brief")
    current = 1 if status in ("brief", "directions") else 2
    directions = [d for d in s.get("directions") or [] if isinstance(d, dict) and d.get("hook")]
    chosen = next((d for d in directions if d.get("id") == s.get("chosen")), None)
    beats = [b for b in s.get("beats") or [] if isinstance(b, dict) and b.get("id") and b.get("text")]
    if legacy:
        for st in (direction, writing):
            st.update(status="Dự án cũ", summary="Dự án đã có giọng đọc từ trước quy trình duyệt.")
    else:
        direction["completed"] = current > 1
        writing["completed"] = approved
        direction["status"] = ("Đã chọn" if chosen else "Đã xác định") if current > 1 else (
            "Chờ bạn chọn" if status == "directions" else "Cần thông tin")
        if chosen:
            direction["summary"] = chosen["hook"]
        elif directions:
            direction["summary"] = f"{len(directions)} hướng để bạn lựa chọn."
        direction["tasks"] = [task(d["hook"], d.get("why") or d.get("premise"), d == chosen) for d in directions]
        if s:
            check = script.check(s, **script.load_context(proj))
            active = stages[current - 1]
            active["issues"] = [script_issue(s, f, level) for level in ("errors", "warnings") for f in check[level]]
            if current == 2:
                writing["status"] = ("Đã duyệt" if approved else "Cần duyệt lại" if status == "approved" else
                                     "Cần sửa" if check["errors"] else "Chờ bạn duyệt" if status == "review" else "Đang viết")
            if beats:
                estimate = check["estimate"]["total"]
                target = (s.get("brief") or {}).get("targetSeconds")
                summary = f"{len(beats)} câu · {seconds(estimate)}"
                if isinstance(target, (int, float)):
                    summary += " / mục tiêu " + seconds(target)
                checked = (s.get("review") or {}).get("hash") == check["hash"]
                writing.update(summary=summary, tasks=[
                    task("Mở đầu", (chosen or {}).get("why") or beats[0]["text"], beat=beats[0]["id"]),
                    task("Mạch hình", s.get("throughline") or "Chưa xác định", bool(s.get("throughline"))),
                    task("Rà soát kịch bản", f"{len(check['errors'])} lỗi · {len(check['warnings'])} cảnh báo",
                         checked and not check["errors"])])
    if approved:
        current = 4 if scenes else 3
        draft = draft_revision(proj, rev)
        prepared = draft is not None
        voice = sb.get("voice") or read(proj.parent.parent, "config.json").get("defaults", {}).get("voice")
        if voice:
            media["summary"] = f"Giọng: {voice} · {(sb.get('music') or {}).get('file') or 'Không nhạc'}"
        media["tasks"] = [task("Chọn giọng", voice or "Theo cấu hình", bool(voice)),
                          task("Chuẩn bị lời đọc", "Đã tạo thời lượng" if prepared else "Chờ tạo hoặc cập nhật giọng", prepared)]
        media["status"] = "Đã chuẩn bị" if prepared else "Chuẩn bị"
        edit["status"] = "Đã dựng" if prepared else "Đang dựng" if scenes else ""
        media["completed"] = edit["completed"] = prepared
        if scenes:
            edit["summary"] = f"{len(scenes)} cảnh" + (f" / {len(beats)} câu" if beats else "")
            edit["tasks"] = [task(f"Cảnh {i}", sc.get("caption") or sc.get("say") or sc["id"], scene=sc["id"])
                             for i, sc in enumerate(scenes, 1)]
        audit = read(proj, "audit.json")
        if prepared and audit.get("revision") == draft and scenes:
            current = 5
            errors = audit.get("errors", [])
            warnings = audit.get("warnings", [])
            review["status"] = "Cần sửa" if errors else "Chờ bạn xem"
            review["completed"] = not errors
            review["summary"] = f"{len(errors)} lỗi · {len(warnings)} cảnh báo"
            for level, items in (("errors", errors), ("warnings", warnings)):
                for f in items:
                    review["issues"].append({"level": level, "scene": f.get("scene"),
                                             "message": f.get("detail") or f.get("text") or f.get("rule")})
            review["tasks"] = [task("Kiểm tra tự động", review["summary"], not errors)]
            review["tasks"] += [task("Đã miễn " + f["rule"], f.get("reason"), scene=f.get("scene"))
                                for f in audit.get("waived", [])]
        elif audit:
            edit["status"] = "Cần kiểm tra lại"
        versions = [v for v, stamp in data.get("exports", {}).items()
                    if prepared and stamp == draft and (proj / f"{v}.mp4").is_file()]
        if versions and not (current == 5 and audit.get("errors")):
            current = 6
            review["status"] = "Đã kiểm tra" if review["tasks"] else "Chưa có báo cáo"
            latest = max(versions, key=lambda v: int(v[6:]))
            meta = read(proj, "project.json")
            export.update(completed=True, status="Đã duyệt" if meta.get("approved") == latest else "Đã xuất", summary=latest + ".mp4",
                          tasks=[task("Bản render", latest + ".mp4")])
    for row in data.get("tasks", []):
        k = row["stage"]
        if k >= 3 and (not approved or row["script"] != script.content_hash(s)):
            continue
        if k == 2 and row["state"] == "done" and row["script"] != script.content_hash(s):
            continue
        if row["state"] == "done" and k >= 4 and row["revision"] != rev:
            continue
        stage = stages[k - 1]
        stage["tasks"].append(row)
        if row["state"] in ("doing", "blocked") and (k == current or (approved and k >= 3)):
            if k <= 2 and status in ("directions", "review", "approved"):
                continue
            current = k
            stage.update(status="Đang thực hiện" if row["state"] == "doing" else "Cần xử lý",
                         summary=f"{row['by'].capitalize()} · {row['title']}")
    reason = script.workspace_gate(proj, s) if approved else None
    if reason:
        current = 3
        media.update(status="Chờ bạn quyết định", summary=reason, completed=False)
        for stage in (edit, review, export):
            stage.update(completed=False, status="Đang chờ")
    elif not approved and scenes:
        for stage in (media, edit, review, export):
            stage.update(completed=False, status="Cần duyệt lại kịch bản")
    return {"current": current, "stages": stages, "revision": rev, "canProduce": approved and not reason}

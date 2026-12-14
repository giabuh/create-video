"""Script contract (projects/<slug>/script.json): check rules, length estimate, approval hash, state changes, TTS gate.

Pure functions, except load_context() and gate() which read files. Messages are Vietnamese (shown in the app).
"""
import hashlib
import json
import re
from datetime import datetime
from pathlib import Path
from typing import Callable

from .align import tokens
from .audit_rules import fact_findings
from .config import load_json
from .facts import confirmed_lines
from .playbooks import closing_role, framework, playbook, required_roles, roles_match
from .sources import SourceError, load_index, source_text
from .sourcing import findings as sourcing_findings, research_text

STATUSES = ("brief", "directions", "writing", "review", "approved")
BRIEF_TEXT = ("audience", "need", "promise", "action", "format")
HASHED = ("kind", "form", "brief", "framework", "throughline", "beats")  # what an approval covers
RATE = 3.6  # caption tokens per second, measured 2026-12-11 over 154 voiced scenes (voice phuong)
LENGTH_TOLERANCE = 0.15
SENTENCE_MAX = 14
IDEA_TYPES_FILE = Path("studio/src/scenes/idea-types.json")
_SENTENCE = re.compile(r"(?<=[.!?…])\s+")


def idea_types(root: Path | None = None) -> list[dict]:
    """The idea types a beat can carry ({id, title, hint}), from studio/src/scenes/idea-types.json; [] when unreadable."""
    base = Path(root) if root else Path(__file__).resolve().parents[2]
    try:
        data = json.loads((base / IDEA_TYPES_FILE).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []
    return [t for t in data if isinstance(t, dict) and isinstance(t.get("id"), str)] if isinstance(data, list) else []


class ScriptError(Exception):
    """A state change that is not allowed; the message is shown to the user."""


def _digest(value) -> str:
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")).hexdigest()


def content_hash(s: dict) -> str:
    """Hash of the approved content: changes when the brief, framework, throughline or any beat changes."""
    return _digest({k: s.get(k) for k in HASHED})


def revision(s: dict) -> str:
    """Hash of the whole file: the app sends it back so a button never acts on a version the owner did not see."""
    return _digest(s)


def _record(s: dict, key: str) -> dict:
    """The review / approval record, or {} when a hand edit left something else there."""
    return s[key] if isinstance(s.get(key), dict) else {}


def is_approved(s: dict) -> bool:
    return s.get("status") == "approved" and _record(s, "approved").get("hash") == content_hash(s)


def estimate(s: dict, pause: float) -> dict:
    """Estimated seconds per beat and in total: tokens / RATE plus the pause after each beat."""
    beats = {b["id"]: round(len(tokens(b["text"] if isinstance(b.get("text"), str) else "")) / RATE + pause, 1)
             for b in s.get("beats") or [] if isinstance(b, dict) and isinstance(b.get("id"), str)}
    return {"beats": beats, "total": round(sum(beats.values()), 1)}


def _f(rule: str, message: str, beat: str | None = None) -> dict:
    return {"rule": rule, "beat": beat, "message": message}


def _brief(s: dict) -> dict:
    return s["brief"] if isinstance(s.get("brief"), dict) else {}


def _target(s: dict) -> float | None:
    t = _brief(s).get("targetSeconds")
    return t if isinstance(t, (int, float)) and not isinstance(t, bool) and t > 0 else None


def check(s: dict, confirmed: list[str], research: str, pause: float = 0.3, *, index: dict | None = None,
          text_of: Callable[[str], str | None] | None = None) -> dict:
    """Errors block submit and approval; warnings are shown and the owner decides.

    `index` and `text_of` come from the source store (load_context); None means the store was not read, and every
    claim's quote then counts as unchecked."""
    errors: list[dict] = []
    warnings: list[dict] = []
    est = estimate(s, pause) if isinstance(s.get("beats"), list) else {"beats": {}, "total": 0.0}

    def result() -> dict:
        return {"errors": errors, "warnings": warnings, "estimate": est, "hash": content_hash(s), "approved": is_approved(s)}

    status = s.get("status")
    if s.get("version") != 1 or status not in STATUSES:
        errors.append(_f("schema", 'script.json cần "version": 1 và "status" là một trong: ' + ", ".join(STATUSES) + "."))
        return result()
    if status == "brief":
        return result()
    pb = playbook(s.get("kind"), s.get("form"))
    if not pb:
        errors.append(_f("schema", f"Loại hoặc dạng video không hợp lệ: kind={s.get('kind')!r}, form={s.get('form')!r}."))
        return result()
    _check_brief(s, pb, errors, warnings)
    if status == "directions":
        _check_directions(s, pb, errors)
    else:
        _check_beats(s, pb, confirmed, research, est, errors, warnings)
        e, w = sourcing_findings(s, index, text_of or (lambda _id: None))
        errors += e
        warnings += w
    if status == "review" and _record(s, "review").get("hash") != content_hash(s):
        # edited after submit (or "review" written by hand): the owner must not approve what no reviewer saw
        errors.append(_f("review_stale", "Kịch bản đã thay đổi sau khi nộp: cần quay lại viết (revise), chấm lại rồi nộp lại."))
    return result()


def _check_brief(s: dict, pb: dict, errors: list, warnings: list) -> None:
    brief = _brief(s)
    for k in BRIEF_TEXT:
        if not isinstance(brief.get(k), str) or not brief[k].strip():
            errors.append(_f("brief", f'Brief thiếu mục "{k}".'))
    if not isinstance(brief.get("proof"), list):
        errors.append(_f("brief", 'Brief thiếu mục "proof" (danh sách, có thể rỗng).'))
    t = _target(s)
    if t is None:
        errors.append(_f("brief", 'Brief thiếu "targetSeconds" (số giây mục tiêu).'))
    else:
        lo, hi = pb["seconds"]
        if not lo <= t <= hi:
            warnings.append(_f("length_range", f"Độ dài mục tiêu {t:g} giây nằm ngoài khoảng thường dùng {lo}-{hi} giây của loại này."))


def _check_directions(s: dict, pb: dict, errors: list) -> None:
    ds = s.get("directions") if isinstance(s.get("directions"), list) else []
    ok = [d for d in ds if isinstance(d, dict)
          and all(isinstance(d.get(k), str) and d[k].strip() for k in ("id", "framework", "hook", "premise"))]
    if len(ok) != len(ds):
        errors.append(_f("directions", "Mỗi hướng cần đủ id, framework, hook, premise."))
    if len({d["id"] for d in ok}) != len(ok):
        errors.append(_f("directions", "Mã hướng (id) bị trùng."))
    for d in ok:
        if not framework(s.get("kind"), s.get("form"), d["framework"]):
            errors.append(_f("directions", f'Hướng {d["id"]}: khung "{d["framework"]}" không thuộc loại video này.'))
    if len({d["framework"] for d in ok}) < 2:
        errors.append(_f("directions", "Cần ít nhất 2 hướng dùng 2 khung khác nhau."))


def _check_beats(s: dict, pb: dict, confirmed: list[str], research: str, est: dict, errors: list, warnings: list) -> None:
    fw = framework(s.get("kind"), s.get("form"), s.get("framework"))
    if not fw:
        errors.append(_f("schema", f'Khung "{s.get("framework")}" không thuộc loại video này.'))
    ds = s.get("directions") if isinstance(s.get("directions"), list) else []
    if ds and s.get("chosen") not in {d.get("id") for d in ds if isinstance(d, dict)}:
        errors.append(_f("schema", "Chưa chọn hướng (chosen) trong các hướng đã đề xuất."))
    beats = s.get("beats")
    if not isinstance(beats, list) or not beats:
        errors.append(_f("beats", "Kịch bản chưa có câu nào."))
        return
    bad = [i + 1 for i, b in enumerate(beats)
           if not isinstance(b, dict) or not all(isinstance(b.get(k), str) and b[k].strip() for k in ("id", "role", "text"))]
    if bad:
        errors.append(_f("beats", f"Câu thứ {', '.join(map(str, bad))} thiếu id, role hoặc text."))
        return
    ids = [b["id"] for b in beats]
    roles = [b["role"] for b in beats]
    if len(set(ids)) != len(ids):
        errors.append(_f("beats", "Mã câu (id) bị trùng."))
    if roles[0] != "hook":
        errors.append(_f("hook", 'Câu đầu tiên phải là câu mở đầu (role "hook").', ids[0]))
    spec = fw["roles"] if fw else None
    if spec:
        closing = closing_role(spec)
        if roles[-1] not in (closing, "cta"):
            errors.append(_f("closing", f'Câu cuối phải có role "{closing}" hoặc "cta" (đang là "{roles[-1]}").', ids[-1]))
        if not roles_match(spec, roles):
            missing = list(dict.fromkeys(r for r in required_roles(spec) if r not in roles))
            detail = f" Thiếu: {', '.join(missing)}." if missing else ""
            warnings.append(_f("roles", f'Kịch bản chưa theo đúng khung "{fw["title"]}" ({spec}).{detail}'))
        n = len(tokens(beats[0]["text"]))
        if n > pb["hookWords"]:
            warnings.append(_f("hook_long", f"Câu mở đầu dài {n} từ (nên tối đa {pb['hookWords']}).", ids[0]))
    # Ads and course introductions state the centre's own facts: phone, price, date, percentage and URL must be
    # confirmed in facts.md (the audit's rule). Knowledge videos cite claims (sourcing) or research.md, and a missing
    # source is a warning. Claim text never counts as a confirmed fact: it comes from outside material.
    research = "\n".join(x for x in (research, research_text(s)) if x)
    knowledge = s.get("kind") == "knowledge"
    # same split as the audit: research and claims may state a percentage or date, never a phone, price or URL
    sourced = research.splitlines() if knowledge else []
    idea_ids = [t["id"] for t in idea_types()]
    if not idea_ids:
        warnings.append(_f("idea_types_missing", "Không đọc được danh sách kiểu ý nên chưa kiểm tra được kiểu ý của từng câu."))
    for b in beats:
        idea = b.get("idea")
        if idea_ids and idea not in (None, "") and idea not in idea_ids:
            errors.append(_f("bad_idea", f'Kiểu ý "{idea}" của câu này không có trong danh sách ({", ".join(idea_ids)}).', b["id"]))
        elif idea_ids and idea in (None, ""):
            warnings.append(_f("missing_idea", "Câu này chưa có kiểu ý (idea); cần đặt trước khi duyệt để chọn mẫu cảnh.", b["id"]))
        texts = [(b["text"], b["id"], 0.0)]
        if isinstance(b.get("onScreen"), str):
            texts.append((b["onScreen"], b["id"], 0.0))
        for f in fact_findings(texts, confirmed, research, sourced):
            if f["rule"] == "unconfirmed_fact" and not knowledge:
                errors.append(_f("unconfirmed_fact", f'"{f["text"]}" chưa có trong facts.md đã xác nhận.', b["id"]))
            else:
                warnings.append(_f("unsourced_number", f'Số liệu "{f["text"]}" chưa có nguồn trong facts.md, nhận định có nguồn hoặc research.md.', b["id"]))
        sentences = [x for x in _SENTENCE.split(b["text"].strip()) if x]
        if len(sentences) > 2:
            warnings.append(_f("beat_long", "Câu này chứa hơn 2 câu nói; nên tách thành 2 cảnh.", b["id"]))
        long = [x for x in sentences if len(tokens(x)) > SENTENCE_MAX]
        if long:
            warnings.append(_f("sentence_long", f'Có câu dài hơn {SENTENCE_MAX} từ: "{long[0][:60]}".', b["id"]))
    if not (isinstance(s.get("throughline"), str) and s["throughline"].strip()):
        warnings.append(_f("throughline", "Chưa có mạch hình xuyên suốt (throughline)."))
    t = _target(s)
    if t is not None and abs(est["total"] - t) / t > LENGTH_TOLERANCE:
        warnings.append(_f("length", f"Ước lượng {est['total']:g} giây, lệch hơn 15% so với mục tiêu {t:g} giây."))


def _need(s: dict, *statuses: str) -> None:
    if s.get("status") not in statuses:
        raise ScriptError(f'Trạng thái hiện tại là "{s.get("status")}", cần: {" hoặc ".join(statuses)}.')


def _no_errors(result: dict, action: str) -> None:
    if result["errors"]:
        raise ScriptError(f"Kịch bản còn lỗi, chưa {action} được: " + "; ".join(e["message"] for e in result["errors"]))


def choose(s: dict, direction_id: str) -> dict:
    """The owner's pick: one of the proposed directions."""
    _need(s, "directions")
    d = next((d for d in s.get("directions") or [] if isinstance(d, dict) and d.get("id") == direction_id), None)
    if not d:
        raise ScriptError(f'Không có hướng "{direction_id}".')
    s.update(chosen=direction_id, framework=d.get("framework"), status="writing")
    return s


def reviewed(s: dict, by: str, fixed: int) -> dict:
    """Records that the current content went through the script reviewer (after its findings were applied)."""
    _need(s, "writing")
    s["review"] = {"by": by, "fixed": fixed, "hash": content_hash(s)}
    return s


def submit(s: dict, result: dict) -> dict:
    """The agent hands the script to the owner. `result` is check(s, ...) for the current content."""
    _need(s, "writing")
    _no_errors(result, "nộp")
    if _record(s, "review").get("hash") != content_hash(s):
        raise ScriptError("Chưa ghi nhận chấm kịch bản cho nội dung hiện tại: cho reviewer chấm, sửa theo góp ý, rồi chạy `reviewed`.")
    s["status"] = "review"
    return s


def approve(s: dict, result: dict, by: str, now: datetime | None = None) -> dict:
    """The owner's approval. `result` is check(s, ...) for the current content."""
    _need(s, "review")
    _no_errors(result, "duyệt")
    s["status"] = "approved"
    s["approved"] = {"at": (now or datetime.now().astimezone()).isoformat(timespec="seconds"), "by": by, "hash": content_hash(s)}
    return s


def revise(s: dict) -> dict:
    """Back to writing: owner feedback, or a rewrite after the build."""
    _need(s, "review", "approved")
    s["status"] = "writing"
    s.pop("approved", None)
    return s


def load_context(proj: Path) -> dict:
    """Confirmed brand facts, research text, the configured pause and the source store for projects/<slug>
    (repo root = two levels up). An unreadable source index gives index None, so claims show as unchecked."""
    proj = Path(proj)
    root = proj.parent.parent
    cfg = load_json(root / "config.json")
    sb_path = proj / "storyboard.json"
    sb = load_json(sb_path) if sb_path.is_file() else {}
    facts = root / "brands" / (sb.get("brand") or cfg["defaults"]["brand"]) / "facts.md"
    research = proj / "research.md"
    try:
        index = load_index(root)
    except SourceError:
        index = None

    def text_of(source_id: str) -> str | None:
        try:
            return source_text(root, source_id)
        except (SourceError, OSError, UnicodeDecodeError):
            return None

    return {
        "confirmed": confirmed_lines(facts.read_text(encoding="utf-8")) if facts.is_file() else [],
        "research": research.read_text(encoding="utf-8") if research.is_file() else "",
        "pause": float((cfg.get("tts") or {}).get("pauseAfter", 0.3)),
        "index": index,
        "text_of": text_of,
    }


def gate(proj: Path, *, log_only: bool = False) -> str | None:
    """Why this project may not synthesize voice yet, or None when it may."""
    proj = Path(proj)
    path = proj / "script.json"
    if not path.is_file():
        if any((proj / "audio").glob("*.wav")):
            return None if log_only else workspace_gate(proj, {})  # voiced before the script gate existed
        return "Chưa có kịch bản: project này chưa có script.json. Viết kịch bản và chờ duyệt trước khi tạo giọng."
    try:
        s = load_json(path)
    except (ValueError, OSError) as e:
        return f"script.json không đọc được: {e}"
    if not isinstance(s, dict):
        return "script.json không đúng định dạng."
    if is_approved(s):
        return None if log_only else workspace_gate(proj, s)
    if s.get("status") == "approved":
        return "Kịch bản đã thay đổi sau khi duyệt: cần duyệt lại trước khi tạo giọng."
    return f'Kịch bản chưa được duyệt (trạng thái: {s.get("status")}). Duyệt ở màn Kịch bản trong app, hoặc nói "duyệt" trong chat.'

def workspace_gate(proj: Path, script: dict) -> str | None:
    """Creator decisions block production and export, never lightweight previews."""
    workspace = proj / "workspace.json"
    if not workspace.is_file():
        return None
    try:
        state = load_json(workspace)
    except (ValueError, OSError) as e:
        return f"workspace.json không đọc được: {e}"
    if not isinstance(state, dict):
        return "workspace.json không đúng định dạng."
    if state.get("paused"):
        return "Bạn đã tạm dừng. Tiếp tục ở bước Hình ảnh & giọng."
    if state.get("decisions"):
        return "Cần trả lời các câu hỏi trong mục Chờ bạn quyết định."
    if script and state.get("reviewFrames") and state.get("framesApproved") != content_hash(script):
        return "Cần duyệt khung hình mẫu ở bước Hình ảnh & giọng trước khi dựng."
    return None

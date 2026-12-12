"""Per-type script playbooks: default length, hook limit and frameworks.

A framework's `roles` is a pattern over beat roles: `a b` in order, `a?` optional, `a+` one or more,
`a{2,5}` repeated, `(a b){3,5}` a repeated group. Prose guidance: docs/style/playbooks/*.md
(tools/tests/test_playbooks.py keeps the ids in sync).
"""
import re

FREE = "free"      # valid for every kind and form: dictated scripts and videos no framework fits
BRIDGE = "bridge"  # an extra linking beat, allowed anywhere


def _fw(title: str, roles: str) -> dict:
    return {"title": title, "roles": roles}


PLAYBOOKS = {
    ("ad", "short"): {"seconds": (25, 45), "hookWords": 8, "frameworks": {
        "pain-solution": _fw("Nỗi đau → giải pháp", "hook pain reason solution proof offer? cta"),
        "announce": _fw("Tin khai giảng", "hook who what offer? cta"),
        "proof-first": _fw("Bằng chứng trước", "hook proof how who cta"),
        "myth-truth": _fw("Hiểu lầm → sự thật", "hook myth truth help cta"),
    }},
    ("intro", "long"): {"seconds": (90, 180), "hookWords": 14, "frameworks": {
        "curriculum-walk": _fw("Đi qua lộ trình", "hook who module+ method outcome info? cta"),
        "class-day": _fw("Một buổi học", "hook arrive learn+ practice outcome info? cta"),
        "faq": _fw("Hỏi đáp", "hook question{4,5} info? cta"),
    }},
    ("intro", "short"): {"seconds": (30, 60), "hookWords": 8, "frameworks": {
        "one-module": _fw("Một phần của khóa", "hook module outcome cta"),
        "who-for": _fw("Khóa này dành cho ai", "hook who fit cta"),
        "one-question": _fw("Một câu hỏi đáp", "hook question answer cta"),
    }},
    ("knowledge", "short"): {"seconds": (45, 90), "hookWords": 8, "frameworks": {
        "quick-tip": _fw("Một mẹo nhanh", "hook situation tip how result cta?"),
        "tips-list": _fw("N mẹo", "hook tip{2,5} recap cta?"),
        "lesson-learned": _fw("Kinh nghiệm thật", "hook story mistake lesson cta?"),
        "viewpoint": _fw("Góc nhìn", "hook claim reason example recap cta?"),
        "steps": _fw("Các bước làm", "hook step{2,5} recap cta?"),
        "mistakes": _fw("N lỗi thường gặp", "hook mistake{2,4} recap cta?"),
        "myth-truth": _fw("Hiểu lầm → sự thật", "hook myth truth recap cta?"),
        "concept-example": _fw("Một khái niệm qua một ví dụ", "hook concept example recap cta?"),
    }},
    ("knowledge", "long"): {"seconds": (180, 480), "hookWords": 14, "frameworks": {
        "step-by-step": _fw("Hướng dẫn từng bước", "hook goal step{3,} recap cta?"),
        "chapters": _fw("Giải thích theo chương", "hook context (idea example takeaway){3,5} recap cta?"),
        "case-study": _fw("Một tình huống thật", "hook context problem approach lesson recap cta?"),
    }},
}

ROLE_TITLES = {
    "hook": "Mở đầu", "pain": "Nỗi đau", "reason": "Lý do", "solution": "Giải pháp", "proof": "Bằng chứng",
    "offer": "Ưu đãi", "cta": "Kêu gọi", "who": "Dành cho ai", "what": "Học gì", "how": "Cách làm",
    "myth": "Hiểu lầm", "truth": "Sự thật", "help": "Lớp giúp gì", "module": "Phần học", "method": "Cách học",
    "outcome": "Kết quả sau khóa", "info": "Thông tin lớp", "arrive": "Đến lớp", "learn": "Học", "practice": "Thực hành",
    "question": "Hỏi đáp", "answer": "Trả lời", "fit": "Phù hợp", "situation": "Tình huống", "tip": "Mẹo",
    "result": "Kết quả", "recap": "Tóm tắt", "story": "Câu chuyện", "mistake": "Lỗi", "lesson": "Bài học",
    "claim": "Nhận định", "example": "Ví dụ", "step": "Bước", "concept": "Khái niệm", "goal": "Mục tiêu",
    "context": "Bối cảnh", "idea": "Ý chính", "takeaway": "Câu chốt", "problem": "Vấn đề", "approach": "Cách xử lý",
    BRIDGE: "Câu nối",
}

_WORD = re.compile(r"[a-z][a-z-]*")


def playbook(kind, form) -> dict | None:
    return PLAYBOOKS.get((kind, form))


def framework(kind, form, fid) -> dict | None:
    """The framework entry, a roles-free entry for `free`, or None when it does not belong to this kind and form."""
    pb = playbook(kind, form)
    if not pb:
        return None
    if fid == FREE:
        return {"title": "Tự do", "roles": None}
    return pb["frameworks"].get(fid)


def roles_match(roles: str, beat_roles: list[str]) -> bool:
    """True when the beats' roles (bridges ignored) follow the framework pattern."""
    pattern = _WORD.sub(lambda m: f"(?:{m[0]},)", roles).replace(" ", "")
    return re.fullmatch(pattern, "".join(f"{r}," for r in beat_roles if r != BRIDGE)) is not None


def required_roles(roles: str) -> list[str]:
    return [name for name, opt in re.findall(r"([a-z][a-z-]*)(\??)", roles) if not opt]


def closing_role(roles: str) -> str:
    return required_roles(roles)[-1]

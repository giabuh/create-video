import re

from reel.playbooks import BRIDGE, FREE, PLAYBOOKS, ROLE_TITLES, closing_role, framework, required_roles, roles_match


def roles_of(kind, form, fid):
    return PLAYBOOKS[(kind, form)]["frameworks"][fid]["roles"]


def test_every_kind_and_form_has_frameworks_with_titled_roles():
    assert set(PLAYBOOKS) == {("ad", "short"), ("intro", "long"), ("intro", "short"), ("knowledge", "short"), ("knowledge", "long")}
    for pb in PLAYBOOKS.values():
        lo, hi = pb["seconds"]
        assert 0 < lo < hi and pb["hookWords"] in (8, 14) and pb["frameworks"]
        for fw in pb["frameworks"].values():
            assert fw["title"]
            assert all(role in ROLE_TITLES for role in re.findall(r"[a-z][a-z-]*", fw["roles"]))
            assert required_roles(fw["roles"])[0] == "hook"


def test_roles_match_order_optional_and_bridge():
    spec = roles_of("ad", "short", "pain-solution")
    assert roles_match(spec, "hook pain reason solution proof offer cta".split())
    assert roles_match(spec, "hook pain reason solution proof cta".split())  # offer is optional
    assert roles_match(spec, ["hook", "pain", BRIDGE, "reason", "solution", "proof", "cta"])  # bridges are ignored
    assert not roles_match(spec, "hook reason pain solution proof cta".split())  # out of order
    assert not roles_match(spec, "hook pain reason solution cta".split())  # proof missing


def test_roles_match_repeats_and_groups():
    faq = roles_of("intro", "long", "faq")
    assert roles_match(faq, ["hook"] + ["question"] * 4 + ["cta"])
    assert not roles_match(faq, ["hook"] + ["question"] * 3 + ["cta"])
    chapters = roles_of("knowledge", "long", "chapters")
    assert roles_match(chapters, ["hook", "context"] + ["idea", "example", "takeaway"] * 3 + ["recap"])
    assert not roles_match(chapters, ["hook", "context"] + ["idea", "example", "takeaway"] * 2 + ["recap"])
    assert roles_match(roles_of("knowledge", "long", "step-by-step"), ["hook", "goal"] + ["step"] * 6 + ["recap", "cta"])


def test_closing_role_and_framework_lookup():
    assert closing_role(roles_of("ad", "short", "pain-solution")) == "cta"
    assert closing_role(roles_of("knowledge", "short", "quick-tip")) == "result"
    assert closing_role(roles_of("knowledge", "short", "lesson-learned")) == "lesson"
    assert framework("ad", "short", "announce")["title"] == "Tin khai giảng"
    assert framework("ad", "short", FREE) == {"title": "Tự do", "roles": None}
    assert framework("ad", "short", "faq") is None
    assert framework("ad", "long", "announce") is None

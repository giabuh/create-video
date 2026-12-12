from pathlib import Path

from reel.playbooks import PLAYBOOKS

DOCS = Path(__file__).resolve().parents[2] / "docs" / "style" / "playbooks"


def test_every_framework_is_described_with_the_same_role_pattern():
    for (kind, _form), pb in PLAYBOOKS.items():
        text = (DOCS / f"{kind}.md").read_text(encoding="utf-8")
        for fid, fw in pb["frameworks"].items():
            assert f"| `{fid}` | {fw['title']} | `{fw['roles']}` |" in text, f"{kind}.md: row for {fid} is missing or differs from playbooks.py"

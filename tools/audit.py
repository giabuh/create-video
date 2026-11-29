#!/usr/bin/env python3
"""Measure rendered layout and verify facts, credits and footage text for a video project.

Usage: python3 tools/audit.py projects/<slug> [--step N] [--no-render]
Exit codes: 0 = no errors, 1 = errors found, 2 = precondition / runner error.
"""
import argparse
import os
import subprocess
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from reel.audit_rules import (  # noqa: E402
    ALL_RULES,
    VISIBLE_OPACITY,
    apply_waivers,
    fact_findings,
    layout_findings,
    media_findings,
    scene_at,
)
from reel.config import ROOT as DEFAULT_ROOT, load_json, write_json  # noqa: E402
from reel.facts import confirmed_lines  # noqa: E402
from reel.media_refs import media_uses  # noqa: E402


def _precondition(msg: str) -> int:
    print(msg, file=sys.stderr)
    return 2


def _print_group(title: str, rows: list[dict], *, show_reason: bool = False) -> None:
    if not rows:
        return
    print(f"\n{title} ({len(rows)}):")
    for r in rows:
        sc = r.get("scene") or "-"
        t = f"{r.get('time', 0.0):.2f}s"
        rule = r.get("rule", "")
        text = r.get("text", "")
        extra = f" — lý do: {r['reason']}" if show_reason and r.get("reason") else ""
        detail = f" ({r['detail']})" if not show_reason and r.get("detail") else ""
        print(f"  {sc:20s} {t:>6s}  {rule:24s} {text}{extra}{detail}")


def _write_credits(proj: Path, uses: list[dict], media_index: dict) -> None:
    lines: list[str] = []
    seen: set[str] = set()
    for u in uses:
        src = u["src"]
        if src in seen:
            continue
        seen.add(src)
        ent = media_index.get(src) or {}
        source_url = ent.get("source_url")
        if not source_url:
            continue
        author = ent.get("author", "")
        lic = ent.get("license", "")
        lic_url = ent.get("license_url")
        lic_part = f"{lic} ({lic_url})" if lic_url else lic
        lines.append(f"- {src}: {author}, {lic_part}. {source_url}")
    if lines:
        (proj / "CREDITS.md").write_text("# Nguồn ảnh / Credits\n\n" + "\n".join(lines) + "\n", encoding="utf-8")


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(description="Audit a video project against layout, fact, and media rules.")
    ap.add_argument("project", help="Project directory (e.g. projects/<slug>)")
    ap.add_argument("--step", type=int, default=6, help="Frame sampling step (default 6)")
    ap.add_argument("--no-render", action="store_true", help="Reuse existing audit-measure.json without rendering")
    args = ap.parse_args(argv)

    t0 = time.monotonic()
    root = Path(os.environ["REEL_ROOT"]).resolve() if os.environ.get("REEL_ROOT") else DEFAULT_ROOT
    proj = (Path(args.project) if Path(args.project).is_absolute() else Path.cwd() / args.project).resolve()

    props_path = proj / "render-props.json"
    if not props_path.is_file():
        return _precondition(f"render-props.json missing in {proj}: run tools/prepare.py again")
    try:
        props = load_json(props_path)
    except (OSError, ValueError) as e:
        return _precondition(f"cannot read render-props.json ({e}): run tools/prepare.py again")
    if "safe" not in props or not isinstance(props.get("safe"), dict):
        return _precondition("render-props.json has no \"safe\": run tools/prepare.py again")

    sb_path = proj / "storyboard.json"
    if not sb_path.is_file():
        return _precondition(f"storyboard.json missing in {proj}")
    try:
        storyboard = load_json(sb_path)
    except (OSError, ValueError) as e:
        return _precondition(f"cannot read storyboard.json: {e}")

    allow = list(((storyboard.get("audit") or {}).get("allow")) or [])
    for entry in allow:
        rule = entry.get("rule") if isinstance(entry, dict) else None
        if rule not in ALL_RULES:
            return _precondition(f"unknown waiver rule {rule!r}; valid: {', '.join(sorted(ALL_RULES))}")

    measure_path = proj / "audit-measure.json"
    if not args.no_render:
        runner = DEFAULT_ROOT / "app" / "server" / "audit-run.ts"
        proc = subprocess.run(
            ["node", str(runner), str(proj), "--step", str(args.step)],
            cwd=str(DEFAULT_ROOT),
            capture_output=True,
            text=True,
        )
        if proc.returncode != 0:
            err = (proc.stderr or proc.stdout or f"exit {proc.returncode}").strip().splitlines()
            return _precondition(err[-1] if err else "audit runner failed")

    if not measure_path.is_file():
        return _precondition(f"audit-measure.json missing in {proj}: run without --no-render")
    try:
        measure = load_json(measure_path)
    except (OSError, ValueError) as e:
        return _precondition(f"cannot read audit-measure.json: {e}")

    cfg_path = root / "config.json"
    default_brand = "demo"
    if cfg_path.is_file():
        try:
            default_brand = (load_json(cfg_path).get("defaults") or {}).get("brand", "demo")
        except (OSError, ValueError):
            pass
    brand = storyboard.get("brand") or default_brand
    facts_path = root / "brands" / brand / "facts.md"
    confirmed = confirmed_lines(facts_path.read_text(encoding="utf-8")) if facts_path.is_file() else []

    research_path = proj / "research.md"
    research = research_path.read_text(encoding="utf-8") if research_path.is_file() else ""

    idx_path = root / "library" / "media-index.json"
    media_index = load_json(idx_path) if idx_path.is_file() else {}

    fps = float(measure.get("fps") or props.get("fps") or 30)
    texts: list[tuple[str, str | None, float]] = []
    for fr in measure.get("frames") or []:
        t = int(fr["frame"]) / fps
        sc = scene_at(props, t)
        for b in fr.get("blocks") or []:
            if float(b.get("opacity", 1.0)) >= VISIBLE_OPACITY and b.get("role") != "credit" and b.get("text"):
                texts.append((b["text"], sc, t))
    starts = {sc["id"]: float(sc["start"]) for sc in (props.get("scenes") or []) if "id" in sc and "start" in sc}
    for sc in storyboard.get("scenes") or []:
        cap = (sc.get("caption") or "").strip()
        if cap:
            sid = sc.get("id")
            texts.append((cap, sid, starts.get(sid, 0.0)))

    uses = media_uses(storyboard)
    l_findings, decorative = layout_findings(measure, props["safe"], props)
    f_findings = fact_findings(texts, confirmed, research)
    m_findings = media_findings(uses, media_index, measure, confirmed)

    kept, waived = apply_waivers(l_findings + f_findings + m_findings, allow)
    errors = [f for f in kept if f["level"] == "error"]
    warnings = [f for f in kept if f["level"] == "warning"]
    elapsed = round(time.monotonic() - t0, 2)

    report = {
        "errors": errors,
        "warnings": warnings,
        "waived": waived,
        "decorative": decorative,
        "samples": len(measure.get("frames") or []),
        "seconds": elapsed,
    }
    write_json(proj / "audit.json", report)
    _write_credits(proj, uses, media_index)

    _print_group("Lỗi", errors)
    _print_group("Cảnh báo", warnings)
    _print_group("Đã miễn", waived, show_reason=True)
    if decorative:
        print(f"\nChữ trang trí ({len(decorative)}):")
        for d in decorative:
            sc = d.get("scene") or "-"
            print(f"  {sc:20s} {d.get('time', 0.0):>5.2f}s  decorative               {d.get('text', '')}")

    print(f"\naudit: {len(errors)} lỗi, {len(warnings)} cảnh báo, {len(waived)} miễn")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

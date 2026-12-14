#!/usr/bin/env python3
"""Measure rendered layout and verify facts, credits and footage text for a video project.

Usage: python3 tools/audit.py projects/<slug> [--step N] [--no-render | --review]
Exit codes: 0 = no errors, 1 = errors found, 2 = precondition / runner error.
"""
import argparse
import os
import subprocess
import sys
import time
from tempfile import TemporaryDirectory
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from reel.audit_rules import (  # noqa: E402
    ALL_RULES,
    VISIBLE_OPACITY,
    apply_waivers,
    fact_findings,
    layout_findings,
    media_findings,
    quotation_findings,
    scene_at,
)
from reel.config import ROOT as DEFAULT_ROOT, load_json, write_json  # noqa: E402
from reel.facts import confirmed_lines  # noqa: E402
from reel.workflow import draft_revision, revision  # noqa: E402
from reel.review import publish, review_plan  # noqa: E402
from reel.media_refs import media_uses  # noqa: E402
from reel.sourcing import research_text  # noqa: E402


def _precondition(msg: str) -> int:
    print(msg, file=sys.stderr)
    return 2


def _print_group(title: str, rows: list[dict], *, show_reason: bool = False, brief: bool = False) -> None:
    if not rows:
        return
    print(f"\n{title} ({len(rows)}):")
    # Collapse repeated layout findings per scene, retaining all evidence in audit.json.
    groups = {}
    for i, row in enumerate(rows):
        key = (row.get("scene"), row["rule"]) if brief and row["rule"] in {
            "outside_safe", "text_small", "text_load", "line_unread", "text_overflow", "off_canvas", "overlap"
        } else i
        groups.setdefault(key, []).append(row)
    for group in groups.values():
        r = group[0]
        sc = r.get("scene") or "-"
        t = f"{r.get('time', 0.0):.2f}s"
        rule = r.get("rule", "")
        text = r.get("text", "")
        extra = f" — lý do: {r['reason']}" if show_reason and r.get("reason") else ""
        detail = f" ({r['detail']})" if not show_reason and r.get("detail") else ""
        suffix = f" (×{len(group)}, chi tiết trong audit.json)" if len(group) > 1 else ""
        print(f"  {sc:20s} {t:>6s}  {rule:24s} {text}{extra}{detail}{suffix}")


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
    mode = ap.add_mutually_exclusive_group()
    mode.add_argument("--review", action="store_true", help="Collect review sheets in the same render pass")
    mode.add_argument("--no-render", action="store_true", help="Reuse existing audit-measure.json without rendering")
    args = ap.parse_args(argv)

    if args.step < 1:
        ap.error("--step must be positive")
    if args.review:
        try:
            import PIL  # noqa: F401
        except ImportError:
            return _precondition("Review sheets require Pillow. Run uv run --with pillow python tools/audit.py <project> --review")
        proj = Path(args.project).resolve()
        if not proj.is_dir():
            return _precondition(f"Project directory missing: {proj}")
        preview = proj / "preview"
        if preview.is_symlink():
            return _precondition("Review requires a local preview directory")
        preview.mkdir(exist_ok=True)
        with TemporaryDirectory(prefix=".review-", dir=preview) as work:
            return _audit(args, Path(work))
    return _audit(args, None)


def _audit(args, work: Path | None) -> int:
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

    rev = draft_revision(proj, revision(proj)) if not args.no_render else None
    measure_path = proj / "audit-measure.json"
    if not args.no_render:
        runner = DEFAULT_ROOT / "app" / "server" / "audit-run.ts"
        cmd = ["node", str(runner), str(proj), "--step", str(args.step)]
        if work:
            plan = review_plan(props, args.step)
            if not plan:
                return _precondition("No scenes to inspect")
            write_json(work / "picks.json", sorted({f for sc in plan for f in sc["picks"]}))
            cmd += ["--review-dir", str(work)]
        proc = subprocess.run(
            cmd,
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
    script_path = proj / "script.json"
    try:
        script = load_json(script_path) if script_path.is_file() else {}
    except (OSError, ValueError):
        script = {}  # a broken script.json is the script gate's finding, not the audit's
    claims_text = research_text(script) if isinstance(script, dict) else ""
    research = "\n".join(x for x in (research, claims_text) if x)
    # a knowledge video may state a percentage or date its claims cite; ads and intros keep them strict
    sourced = claims_text.splitlines() if isinstance(script, dict) and script.get("kind") == "knowledge" else []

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
    f_findings = fact_findings(texts, confirmed, research, sourced)
    m_findings = media_findings(uses, media_index, measure, confirmed)
    q_findings = quotation_findings(uses, media_index, script if script_path.is_file() else None)

    kept, waived = apply_waivers(l_findings + f_findings + m_findings + q_findings, allow)
    errors = [f for f in kept if f["level"] == "error"]
    warnings = [f for f in kept if f["level"] == "warning"]
    elapsed = round(time.monotonic() - t0, 2)

    report = {
        "revision": rev,
        "errors": errors,
        "warnings": warnings,
        "waived": waived,
        "decorative": decorative,
        "samples": len(measure.get("frames") or []),
        "seconds": elapsed,
    }
    write_json(proj / "audit.json", report)
    _write_credits(proj, uses, media_index)

    _print_group("Lỗi", errors, brief=bool(work))
    _print_group("Cảnh báo", warnings, brief=bool(work))
    _print_group("Đã miễn", waived, show_reason=True)
    if work:
        print(publish(proj, work, plan, measure, not errors))
    if decorative and not work:
        print(f"\nChữ trang trí ({len(decorative)}):")
        for d in decorative:
            sc = d.get("scene") or "-"
            print(f"  {sc:20s} {d.get('time', 0.0):>5.2f}s  decorative               {d.get('text', '')}")

    print(f"\naudit: {len(errors)} lỗi, {len(warnings)} cảnh báo, {len(waived)} miễn")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

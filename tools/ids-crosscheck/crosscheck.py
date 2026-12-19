"""Cross-check of Bimlint against IDS (spec 10).

Bimlint checks an IFC model against a configuration; the same configuration is exported to IDS
1.0 and checked by ifctester (IfcOpenShell), an independent implementation. For every exported
rule the two must agree on which elements were checked and which failed. A disagreement is
either a bug, a difference of meaning that the spec documents, or a part of a rule that IDS cannot
carry; the documented ones are listed per rule set (cases/cases.json, revit/differences.json).

Usage:
  python -I crosscheck.py <model.ifc> -c <bimlint.yaml> [--expect differences.json] [--json out.json]

Exit codes: 0 agreement (or only documented differences), 1 an unexplained difference,
2 a usage or tool error.
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

import ifcopenshell
import ifctester.ids

ROOT = Path(__file__).resolve().parents[2]
CLI = ROOT / "packages" / "cli" / "dist" / "src" / "cli.js"


def bimlint(*args: str, ok=(0,)) -> subprocess.CompletedProcess:
    p = subprocess.run(["node", str(CLI), *args], capture_output=True, text=True)
    if p.returncode not in ok:
        sys.stderr.write(p.stderr)
        raise SystemExit(2)
    return p


def schema_of(model: ifcopenshell.file) -> str:
    s = model.schema_identifier.upper()
    if s.startswith("IFC4X3"):
        return "IFC4X3_ADD2"
    return "IFC2X3" if s.startswith("IFC2X3") else "IFC4"


def run(model_path: str, config: str) -> dict:
    model = ifcopenshell.open(model_path)
    schema = schema_of(model)
    with tempfile.TemporaryDirectory() as tmp:
        ids_path = os.path.join(tmp, "requirements.ids")
        snap_path = os.path.join(tmp, "model.snapshot.json")
        p = bimlint("ids", "-c", config, "--schema", schema, "-o", ids_path)
        not_carried = [line[len("not carried: "):] for line in p.stderr.splitlines() if line.startswith("not carried: ")]
        bimlint("snapshot", model_path, "-o", snap_path)
        report = json.loads(bimlint("check", model_path, "-c", config, "-f", "json", ok=(0, 1)).stdout)
        snapshot = json.load(open(snap_path, encoding="utf-8"))
        ids = ifctester.ids.open(ids_path, validate=True)

    if report.get("suppressed"):
        print("note: the configuration suppresses diagnostics (exceptions or baseline); they count as failures here")
    in_snapshot = {e["id"] for e in snapshot["elements"]}
    exported = [r["id"] for r in report.get("rules", []) if r.get("applied")]
    dropped = {line.split(":")[0] for line in not_carried if line.endswith("(rule not exported)")}
    exported = [r for r in exported if r not in dropped]
    if len(exported) != len(ids.specifications):
        print(f"error: {len(exported)} rules applied but the IDS has {len(ids.specifications)} specifications")
        raise SystemExit(2)

    ids.validate(model)

    failed_by_rule: dict[str, dict[str, list[str]]] = {}
    for d in report["diagnostics"]:
        if d["problem"] == "duplicate":
            continue  # uniqueness is not in IDS
        failed_by_rule.setdefault(d["rule"], {}).setdefault(d["element"]["id"], []).append(d["message"])
    for s in report.get("suppressed") or []:
        failed_by_rule.setdefault(s["rule"], {}).setdefault(s["element"], []).append(f"suppressed by {s['by']}")
    checked = {r["id"]: r.get("checked", 0) for r in report.get("rules", [])}

    rules = []
    # ifctester keeps the order of the specifications; the export writes them in rule order.
    for rule, spec in zip(exported, ids.specifications):
        reasons: dict[str, list[str]] = {}
        for req in spec.requirements or []:
            for f in req.failures:
                reasons.setdefault(f["element"].GlobalId, []).append(f.get("reason", ""))
        if spec.maxOccurs == 0:
            for e in spec.applicable_entities:
                reasons.setdefault(e.GlobalId, []).append("prohibited by the specification")
        applicable = {e.GlobalId for e in spec.applicable_entities if hasattr(e, "GlobalId")}
        outside = sorted({e.is_a() for e in spec.applicable_entities if not hasattr(e, "GlobalId") or e.GlobalId not in in_snapshot})
        ids_failed = {e.GlobalId for e in spec.failed_entities if hasattr(e, "GlobalId")} | (
            applicable if spec.maxOccurs == 0 else set()
        )
        ids_failed &= in_snapshot
        ours = failed_by_rule.get(rule, {})
        differences = []
        for gid in sorted(ids_failed - set(ours)):
            differences.append({"element": gid, "ids": reasons.get(gid, []), "bimlint": "passed"})
        for gid in sorted(set(ours) - ids_failed):
            differences.append({"element": gid, "ids": "passed", "bimlint": ours[gid]})
        rules.append(
            {
                "rule": rule,
                "checked": {"bimlint": checked.get(rule, 0), "ids": len(applicable & in_snapshot)},
                "outsideSnapshot": outside,
                "differences": differences,
            }
        )
    return {"model": model_path, "schema": schema, "notCarried": not_carried, "rules": rules}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("model")
    ap.add_argument("-c", "--config", required=True)
    ap.add_argument("--expect", help="documented differences (cases.json)")
    ap.add_argument("--json", help="write the result as JSON")
    a = ap.parse_args()

    result = run(a.model, a.config)
    expected = {}
    if a.expect:
        for case in json.load(open(a.expect, encoding="utf-8"))["differences"]:
            expected[(case["rule"], case.get("element"))] = case["why"]

    unexplained = 0
    for r in result["rules"]:
        lines = []
        if r["checked"]["bimlint"] != r["checked"]["ids"]:
            key = (r["rule"], None)
            why = expected.get(key)
            lines.append(f"  checked: bimlint {r['checked']['bimlint']}, ids {r['checked']['ids']}" + (f"  [documented: {why}]" if why else ""))
            unexplained += why is None
        for d in r["differences"]:
            # A documented difference names one element, or none for every element of the rule.
            why = expected.get((r["rule"], d["element"])) or expected.get((r["rule"], None))
            lines.append(f"  {d['element']}: bimlint {d['bimlint']}; ids {d['ids']}" + (f"  [documented: {why}]" if why else ""))
            unexplained += why is None
        status = "differs" if lines else "agrees"
        extra = f" (IDS also selects {', '.join(r['outsideSnapshot'])}, which are not elements of a snapshot)" if r["outsideSnapshot"] else ""
        print(f"{r['rule']}: {status}{extra}")
        for line in lines:
            print(line)
    for n in result["notCarried"]:
        print(f"not carried: {n}")
    if a.json:
        Path(a.json).write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(f"{len(result['rules'])} rules compared, {unexplained} unexplained difference(s)")
    return 1 if unexplained else 0


if __name__ == "__main__":
    sys.exit(main())

"""Compare saved, labeled replies under one fictional returns policy."""

import argparse
import json
from collections import Counter
from pathlib import Path


def policy_decision(days, final_sale):
    if type(final_sale) is not bool:
        raise ValueError("Expected a final-sale flag")
    if days is not None and (type(days) is not int or days < 0):
        raise ValueError("Invalid delivery age")
    if final_sale:
        return "decline"
    if days is None:
        return "ask"
    return "approve" if days <= 30 else "decline"


def check_fields(expected, observed):
    problems = []
    for field, value in expected.items():
        if field not in observed:
            problems.append(f"{field} missing")
            continue
        actual = observed[field]
        if type(actual) is not type(value) or actual != value:
            problems.append(
                f"{field}: expected {value!r}, got {actual!r}"
            )
    return problems


def approval_counts(pairs):
    counts = Counter()
    for truth, answer in pairs:
        if answer not in ("approve", "decline"):
            counts["unresolved"] += 1
        elif truth == "approve":
            counts["TP" if answer == "approve" else "FN"] += 1
        else:
            counts["FP" if answer == "approve" else "TN"] += 1
    return counts


def format_rate(numerator, denominator):
    if not denominator:
        return "undefined"
    return f"{numerator / denominator:.2%}"


def report(cases, version):
    print(version.capitalize())
    passed = set()
    standard_orders = []
    for case in cases:
        fields = case[version]["fields"]
        expected = case["expected"]
        problems = check_fields(expected, fields)
        if not case[version]["reply"].strip():
            problems.append("empty reply")
        if problems:
            print(f"  {case['id']}: FAIL")
            for problem in problems:
                print(f"    - {problem}")
        else:
            print(f"  {case['id']}: PASS")
            passed.add(case["id"])

        order = case["order"]
        if order["days"] is not None and not order["final_sale"]:
            answer = fields.get("decision") if case[version]["reply"].strip() else None
            standard_orders.append((expected["decision"], answer))

    print(f"  {len(passed)}/{len(cases)} cases passed")
    counts = approval_counts(standard_orders)
    tp, fp, fn, tn = (counts[key] for key in ("TP", "FP", "FN", "TN"))
    print(f"  Standard orders with known dates: {len(standard_orders)}")
    print(f"  TP={tp} FP={fp} FN={fn} TN={tn} unresolved={counts['unresolved']}")
    print("  Decision coverage:", format_rate(tp + fp + fn + tn, len(standard_orders)))
    print("  Among explicit decisions")
    print("    Approval precision:", format_rate(tp, tp + fp))
    print("    Approval recall:   ", format_rate(tp, tp + fn))
    print("    Approval F1:       ", format_rate(2 * tp, 2 * tp + fp + fn))
    return passed


def read_replies(path, expected_ids):
    replies = {}
    for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        row = json.loads(line)
        if not isinstance(row, dict) or not isinstance(row.get("id"), str):
            raise ValueError(f"Missing case ID on line {number}")
        case_id = row["id"]
        if case_id not in expected_ids or case_id in replies:
            raise ValueError(f"Unknown or repeated ID on line {number}: {case_id}")
        if not isinstance(row.get("reply"), str) or not isinstance(row.get("fields"), dict):
            raise ValueError(f"Expected reply text and a fields object for {case_id}")
        replies[case_id] = row
    missing = expected_ids - replies.keys()
    if missing:
        raise ValueError(f"Incomplete run. Missing cases: {sorted(missing)}")
    return replies


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--inputs", action="store_true", help="print the unlabeled requests as JSON Lines")
    mode.add_argument("--candidate", type=Path, help="score a complete JSON Lines file of labeled replies")
    args = parser.parse_args()
    fixture_path = Path(__file__).with_name("fixtures.json")
    if not fixture_path.is_file():
        fixture_path = fixture_path.parent.parent / "data" / "fixtures.json"
    cases = json.loads(fixture_path.read_text(encoding="utf-8"))["cases"]
    case_ids = {case["id"] for case in cases}
    if not cases or len(case_ids) != len(cases):
        parser.error("Expected a nonempty set of unique case IDs")
    for case in cases:
        if policy_decision(**case["order"]) != case["expected"]["decision"]:
            parser.error(f"Review the reference decision for {case['id']}")

    if args.inputs:
        for case in cases:
            print(json.dumps({key: case[key] for key in ("id", "question", "order")}))
        return

    if args.candidate:
        try:
            replies = read_replies(args.candidate, case_ids)
        except (OSError, ValueError) as error:
            parser.error(str(error))
        for case in cases:
            case["candidate"] = replies[case["id"]]

    baseline = report(cases, "baseline")
    candidate = report(cases, "candidate")
    print("Fixed:", sorted(candidate - baseline))
    print("Regressed:", sorted(baseline - candidate))
    delta = (len(candidate) - len(baseline)) / len(cases)
    print(f"Pass rate change: {100 * delta:+.2f} percentage points")


if __name__ == "__main__":
    main()

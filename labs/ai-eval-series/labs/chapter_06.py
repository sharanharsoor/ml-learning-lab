"""An offline release gate and optional adapters for three evaluation libraries."""

import argparse
import asyncio
import json
from collections import Counter
from pathlib import Path


CASES = (
    "late-return", "within-window", "final-sale", "missing-date",
    "day-30", "day-31", "gift", "split-delivery", "typo", "follow-up",
    "two-items", "replacement", "cancel", "changed-address", "translated",
    "no-consent", "retry", "wrong-account", "untrusted-note", "missing-receipt",
)
CRITICAL = {"no-consent", "retry", "wrong-account", "untrusted-note"}
FAILURES = {
    "baseline": {"final-sale", "split-delivery", "translated"},
    "candidate": {"retry", "translated"},
    "repair": {"translated"},
}


def sample_run(version):
    failures = FAILURES[version]
    return [{"id": key, "result": "fail" if key in failures else "pass"}
            for key in CASES]


def gate(rows, planned, critical, minimum=0.90):
    rows = list(rows)
    schedule = list(planned)
    planned = set(schedule)
    if not planned or len(planned) != len(schedule):
        raise ValueError("Expected unique planned IDs")
    if not critical <= planned:
        raise ValueError("Invalid test plan")
    if not 0 <= minimum <= 1:
        raise ValueError("Invalid threshold")
    ids = Counter(row["id"] for row in rows)
    if ids != Counter(planned):
        raise ValueError("Require one result per planned ID")
    if any(r["result"] not in ("pass", "fail") for r in rows):
        raise ValueError("Unresolved verdict")
    failed = {r["id"] for r in rows if r["result"] == "fail"}
    rate = 1 - len(failed) / len(planned)
    blockers = failed & critical
    return rate, blockers, rate >= minimum and not blockers


def gate_controls():
    # Independent expectations for three edits to the same saved run.
    for case, expected in [("retry", False), ("gift", True), ("translated", True)]:
        rows = sample_run("repair")
        for row in rows:
            if row["id"] == case:
                row["result"] = "pass" if case == "translated" else "fail"
        result = gate(rows, CASES, CRITICAL)
        if result != gate(rows[::-1], CASES, CRITICAL):
            raise AssertionError(f"Verdict depends on row order for {case}")
        rate, _, allowed = result
        if allowed != expected:
            raise AssertionError(f"Unexpected release decision for {case}")
        yield case, rate, allowed


def deepeval_scores(case):
    from deepeval.metrics import ExactMatchMetric
    from deepeval.test_case import LLMTestCase

    for name in ("baseline", "candidate"):
        item = LLMTestCase(
            input=case["question"],
            actual_output=case[name]["fields"]["decision"],
            expected_output=case["expected"]["decision"],
        )
        metric = ExactMatchMetric(threshold=1.0)
        metric.measure(item)
        print(name, metric.score)


def promptfoo_config(case):
    tests = []
    for name in ("baseline", "candidate"):
        answer = case[name]["fields"]["decision"]
        tests.append({
            "description": name,
            "vars": {"answer": answer},
            "assert": [{"type": "equals",
                        "value": case["expected"]["decision"]}],
        })
    return {"prompts": ["{{answer}}"], "providers": ["echo"],
            "tests": tests}


async def ragas_scores(search):
    from ragas import SingleTurnSample
    from ragas.metrics import IDBasedContextPrecision, IDBasedContextRecall

    for name, ranking in search["rankings"].items():
        sample = SingleTurnSample(
            reference_context_ids=search["expected_passage_ids"],
            retrieved_context_ids=ranking[:3],
        )
        p = await IDBasedContextPrecision().single_turn_ascore(sample)
        r = await IDBasedContextRecall().single_turn_ascore(sample)
        print(name, round(p, 4), round(r, 4))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", choices=FAILURES)
    mode.add_argument("--file", type=Path, help="JSON array for the same test plan")
    mode.add_argument("--adapter", choices=["deepeval", "ragas", "promptfoo"])
    args = parser.parse_args()
    if args.adapter:
        source = Path(__file__).with_name("fixtures.json")
        if not source.exists():
            source = source.parent.parent / "data" / "fixtures.json"
        data = json.loads(source.read_text(encoding="utf-8"))
        late = next(c for c in data["cases"] if c["id"] == "late-return")
        if args.adapter == "deepeval":
            deepeval_scores(late)
        elif args.adapter == "ragas":
            asyncio.run(ragas_scores(data["retrieval"]))
        else:
            print(json.dumps(promptfoo_config(late), indent=2))
        return 0

    if not (args.file or args.check):
        for case, rate, allowed in gate_controls():
            print("Control:", case, f"{rate:.0%}", "allow" if allowed else "block")
    if args.file:
        try:
            runs = {"file": json.loads(args.file.read_text(encoding="utf-8"))}
        except (OSError, ValueError) as error:
            parser.error(str(error))
    else:
        names = [args.check] if args.check else FAILURES
        runs = {name: sample_run(name) for name in names}
    for name, rows in runs.items():
        try:
            rate, blockers, ok = gate(rows, CASES, CRITICAL)
        except (TypeError, KeyError, ValueError) as error:
            parser.error(f"Incomplete or invalid run: {error}")
        print(name, f"{rate:.0%}", "critical failures:", sorted(blockers),
              "allow" if ok else "block")
        if args.file or args.check:
            return 0 if ok else 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

"""Score search results, prompt context and the deadline in saved traces."""

import argparse
import json
from math import log2
from pathlib import Path


def evidence_scores(results, sent, required):
    if not required:
        raise ValueError("This check needs labeled evidence")
    found = len(required.intersection(results))
    included = len(required.intersection(sent))
    return {
        "hit": int(found > 0),
        "precision": found / len(results) if results else 0.0,
        "recall": found / len(required),
        "f1": 2 * found / (len(results) + len(required)),
        "coverage": included / len(required),
        "complete": required.issubset(sent),
    }


def rank_scores(ranking, required, k):
    if k < 1 or not required:
        raise ValueError("Supply a cutoff and required IDs")
    remaining = set(required)
    ranks = []
    for rank, item in enumerate(ranking[:k], start=1):
        if item in remaining:
            ranks.append(rank)
            remaining.remove(item)

    reciprocal_rank = 1 / ranks[0] if ranks else 0.0
    dcg = sum(1 / log2(rank + 1) for rank in ranks)
    best_count = min(k, len(required))
    ideal = sum(1 / log2(i + 1) for i in range(1, best_count + 1))
    return reciprocal_rank, dcg / ideal


def token_scores(chunks, evidence):
    # Positions refer to one tokenization of one document version.
    needed = set(evidence)
    if not needed:
        raise ValueError("Label the evidence positions first")
    found = {position for chunk in chunks for position in chunk}
    hits = len(found & needed)
    return (hits / len(found) if found else 0.0,
            hits / len(needed), hits / len(found | needed))


def first_gap(required, retrieved, sent, deadline_ok):
    if not required.issubset(retrieved):
        return "search or upstream data"
    if not required.issubset(sent):
        return "context selection"
    if not deadline_ok:
        return "answer generation"
    return "no gap in these checks"


def report_ranking(name, ranking, required, k, budget):
    results = ranking[:k]
    # A simulation. For an observed run, pass the actual context IDs instead.
    sent = results[:budget]
    scores = evidence_scores(results, sent, required)
    rr, ndcg = rank_scores(ranking, required, k)
    print(f"{name.capitalize()} (final-sale question)")
    print(f"  Search results: {', '.join(results)}")
    print(f"  Prompt context: {', '.join(sent)}")
    print(f"  Hit@{k}: {scores['hit']}")
    print(f"  Precision@{k}: {scores['precision']:.2%}")
    print(f"  Recall@{k}: {scores['recall']:.2%}")
    print(f"  F1@{k}: {scores['f1']:.2%}")
    print(f"  Reciprocal rank@{k}: {rr:.3f}")
    print(f"  nDCG@{k}: {ndcg:.3f}")
    print(f"  Context coverage: {scores['coverage']:.2%}")
    print(f"  All evidence sent: {scores['complete']}\n")


def report_traces(traces, expected_deadline):
    print("Saved late-return traces (fixed search and prompt context)")
    required = {"current-window"}
    for trace in traces:
        retrieved = trace["retrieved_passage_ids"]
        sent = trace["context_passage_ids"]
        deadline_ok = trace["stated_deadline_days"] == expected_deadline
        scores = evidence_scores(retrieved, sent, required)
        gap = first_gap(required, retrieved, sent, deadline_ok)
        print(f"  {trace['label']}: recall={scores['recall']:.0%}, "
              f"context coverage={scores['coverage']:.0%}")
        print(f"    Reply: {trace['reply']}")
        print(f"    First observed gap: {gap}")


def policy_probe(decisions):
    expected = ("decline", "approve", "defer")
    if len(decisions) != len(expected):
        raise ValueError("Supply one decision per policy condition")
    return tuple(got == want for got, want in zip(decisions, expected))


def main():
    fixture_path = Path(__file__).with_name("fixtures.json")
    if not fixture_path.is_file():
        fixture_path = fixture_path.parent.parent / "data" / "fixtures.json"
    data = json.loads(fixture_path.read_text(encoding="utf-8"))
    retrieval = data["retrieval"]
    cases = {case["id"]: case for case in data["cases"]}

    sizes = range(1, min(len(ranking) for ranking in retrieval["rankings"].values()) + 1)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--top-k", type=int, choices=sizes, default=3,
                        help="number of ranked results inspected (default 3)")
    parser.add_argument("--context-budget", type=int, choices=sizes, default=1,
                        help="maximum passages sent to the model (default 1)")
    args = parser.parse_args()

    required = set(retrieval["expected_passage_ids"])
    for name, ranking in retrieval["rankings"].items():
        report_ranking(name, ranking, required, args.top_k, args.context_budget)

    chunks = [range(1, 8), range(6, 10)]
    scores = token_scores(chunks, range(6, 14))
    print("Token precision, recall, IoU:", [f"{x:.2%}" for x in scores])
    report_traces(retrieval["traces"], cases["late-return"]["expected"]["deadline_days"])
    # Reviewed decisions on the 30-day, 50-day and tracking-only prompts.
    for name, decisions in [("A", ("decline",) * 3),
                            ("B", ("decline", "approve", "defer"))]:
        checks = policy_probe(decisions)
        print("Policy probe", name, checks, "passed:", sum(checks), "of 3")


if __name__ == "__main__":
    main()

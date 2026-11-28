"""Prepare matched bagging and random forest examples from the Unit 8 folds."""

import argparse
import json
from math import fsum
from pathlib import Path
from random import Random

from prepare_unit_8 import DATA, best_for_feature, divide, leaf, metrics, split_details, summarize


DEPTH = 3
SIZES = (1, 5, 25)
THRESHOLD = 0.50
BOOTSTRAP_SEED = 21
FEATURE_SEED = 91
REPLAY_DRAWS = 12
CLICKABLE_TREES = 5


def grow(rows, depth, features, feature_rng=None, node_id="root"):
    n = len(rows)
    spam = sum(row["y"] for row in rows)
    node = {
        "id": node_id,
        **summarize(n, spam),
        "score": spam / n,
        "prediction": int(2 * spam >= n),
        "eligibleFeatures": [],
    }
    if depth == 0:
        return {**node, "stopReason": "depth"}
    if spam in (0, n):
        return {**node, "stopReason": "pure"}

    eligible = features if feature_rng is None else [feature_rng.choice(features)]
    node["eligibleFeatures"] = eligible

    best = None
    for feature in eligible:
        candidate = best_for_feature(rows, spam, feature)
        if candidate is not None and (best is None or candidate.improves(best)):
            best = candidate
    if best is None or best.numerator * n >= spam * (n - spam) * best.denominator:
        return {**node, "stopReason": "no-gain"}

    left, right = divide(rows, best.feature, best.threshold)
    split = split_details(best, n, spam)
    return {
        **node,
        **{key: split[key] for key in ("feature", "threshold", "weightedImpurity", "gain")},
        "left": grow(left, depth - 1, features, feature_rng, node_id + "L"),
        "right": grow(right, depth - 1, features, feature_rng, node_id + "R"),
    }


def describe_sample(bootstrap, training):
    observed_ids = {row["id"] for row in bootstrap}
    omitted = [row["id"] for row in training if row["id"] not in observed_ids]
    replay = [row["id"] for row in bootstrap[:REPLAY_DRAWS]]
    return {
        "draws": replay,
        "drawCount": len(bootstrap),
        "uniqueCount": len(observed_ids),
        "oobCount": len(omitted),
        "oobExamples": omitted[:4],
    }


def fit_models(training, features):
    sampling_rng = Random(BOOTSTRAP_SEED)
    bags, forests, samples = [], [], []
    for index in range(SIZES[-1]):
        bootstrap = [sampling_rng.choice(training) for _ in training]
        bags.append(grow(bootstrap, DEPTH, features))
        forests.append(grow(bootstrap, DEPTH, features, Random(FEATURE_SEED + index)))
        if index < CLICKABLE_TREES:
            samples.append(describe_sample(bootstrap, training))
    return {"bagging": bags, "forest": forests}, samples


def score_rows(trees, rows):
    return {row["id"]: [leaf(tree, row)["score"] for tree in trees] for row in rows}


def mean(scores):
    return fsum(scores) / len(scores)


def predict_mean(scores):
    return int(mean(scores) >= THRESHOLD)


def predict_vote(scores):
    return int(2 * sum(score >= THRESHOLD for score in scores) > len(scores))


def evaluate(rows, probabilities, size):
    return metrics(rows, lambda row: predict_mean(probabilities[row["id"]][:size]))


def worked_examples(rows, validation_probabilities, known_ids):
    def voting_difference(row):
        for mode, scores in validation_probabilities.items():
            first_five = scores[row["id"]][:CLICKABLE_TREES]
            if predict_mean(first_five) != predict_vote(first_five):
                return {"id": row["id"], "mode": mode, "count": CLICKABLE_TREES}
        return None

    by_id = {row["id"]: row for row in rows}
    preferred = [by_id[row_id] for row_id in known_ids]
    voting_case = next(
        comparison for row in [*preferred, *rows]
        if (comparison := voting_difference(row)) is not None
    )
    examples = list(dict.fromkeys([*known_ids, voting_case["id"]]))
    return examples, voting_case


def prepare(unit_8):
    rows = unit_8["rows"]
    features = [feature["key"] for feature in unit_8["features"]]
    single_tree = unit_8["trees"][str(DEPTH)]["root"]
    models, samples = fit_models(rows["train"], features)
    validation_probabilities = {
        mode: score_rows(trees, rows["validation"]) for mode, trees in models.items()
    }
    validation = {
        mode: {str(size): evaluate(rows["validation"], scores, size) for size in SIZES}
        for mode, scores in validation_probabilities.items()
    }
    validation["single"] = metrics(rows["validation"], lambda row: leaf(single_tree, row)["prediction"])
    selected_size = max(SIZES, key=lambda size: validation["forest"][str(size)]["accuracy"])

    held_out = {
        mode: evaluate(rows["test"], score_rows(trees[:selected_size], rows["test"]), selected_size)
        for mode, trees in models.items()
    }
    held_out["single"] = metrics(rows["test"], lambda row: leaf(single_tree, row)["prediction"])
    examples, voting_case = worked_examples(rows["validation"], validation_probabilities, unit_8["examples"])
    example_rows = {row["id"]: row for row in rows["validation"] if row["id"] in examples}

    return {
        "source_sha256": unit_8["source_sha256"],
        "depth": DEPTH,
        "sizes": SIZES,
        "threshold": THRESHOLD,
        "features": unit_8["features"],
        "samplingSeed": BOOTSTRAP_SEED,
        "featureSeed": FEATURE_SEED,
        "sample": samples[0],
        "samples": samples,
        "examples": examples,
        "votingCase": voting_case,
        "models": {mode: trees[:CLICKABLE_TREES] for mode, trees in models.items()},
        "probabilities": {
            mode: {row_id: scores[row_id] for row_id in examples}
            for mode, scores in validation_probabilities.items()
        },
        "leafCounts": {
            mode: {
                row_id: [[node["spam"], node["n"]] for node in (leaf(tree, example_rows[row_id]) for tree in trees)]
                for row_id in examples
            }
            for mode, trees in models.items()
        },
        "validation": validation,
        "selectedSize": selected_size,
        "test": held_out,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--unit8", type=Path, default=DATA / "unit-8.json", help="Reference Unit 8 fixture")
    parser.add_argument("--output", type=Path, default=DATA / "unit-9.json")
    args = parser.parse_args()
    fixture = prepare(json.loads(args.unit8.read_text(encoding="utf-8")))
    args.output.write_text(json.dumps(fixture, separators=(",", ":")) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()

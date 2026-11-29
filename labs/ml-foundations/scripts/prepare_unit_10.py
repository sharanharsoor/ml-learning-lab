"""Fit shallow logistic gradient boosting on the original Spambase folds."""

import argparse
import json
from math import exp, fsum, log, log1p
from pathlib import Path

from prepare_unit_6 import sigmoid
from prepare_unit_8 import DATA, leaf, metrics


LEARNING_RATES = (0.05, 0.15, 0.5)
DEFAULT_RATE = 0.5
CHECKPOINTS = (1, 3, 5, 10, 20, 40, 80)
TRAINING_EXAMPLES = ("E1151", "E2917")
TIE_TOLERANCE = 1e-12


def mean_log_loss(rows, scores):
    return fsum(
        max(score, 0) - row["y"] * score + log1p(exp(-abs(score)))
        for row, score in zip(rows, scores)
    ) / len(rows)


def ordered_features(rows, features):
    result = {}
    for feature in features:
        order = sorted(range(len(rows)), key=lambda i: rows[i][feature])
        values = [rows[i][feature] for i in order]
        cuts = [
            (position, (low + high) / 2)
            for position, (low, high) in enumerate(zip(values, values[1:]), 1)
            if low < high
        ]
        result[feature] = (order, cuts)
    return result


def best_cut(order, cuts, residuals, feature, total_sse):
    prefix = [0.0]
    prefix_square = [0.0]
    for index in order:
        residual = residuals[index]
        prefix.append(prefix[-1] + residual)
        prefix_square.append(prefix_square[-1] + residual ** 2)

    n = len(order)
    total_sum = prefix[-1]
    total_square = prefix_square[-1]
    best = None
    for left_n, threshold in cuts:
        left_sum = prefix[left_n]
        right_sum = total_sum - left_sum
        # The children share the same sum of raw squares as the parent.
        child_sse = total_square - left_sum ** 2 / left_n - right_sum ** 2 / (n - left_n)
        if best is None or child_sse < best["childSse"] - TIE_TOLERANCE:
            best = {
                "feature": feature,
                "threshold": threshold,
                "leftN": left_n,
                "rightN": n - left_n,
                "childSse": child_sse,
                "gain": total_sse - child_sse,
            }
    return best


def node_stats(rows, residuals, probabilities, indices, node_id):
    n = len(indices)
    spam = sum(rows[i]["y"] for i in indices)
    residual_sum = fsum(residuals[i] for i in indices)
    residual_mean = residual_sum / n
    curvature = fsum(probabilities[i] * (1 - probabilities[i]) for i in indices)
    return {
        "id": node_id,
        "n": n,
        "spam": spam,
        "legitimate": n - spam,
        "residualSum": residual_sum,
        "curvature": curvature,
        "sse": fsum((residuals[i] - residual_mean) ** 2 for i in indices),
    }


def fit_stump(rows, ordered, residuals, probabilities):
    root = node_stats(rows, residuals, probabilities, range(len(rows)), "root")
    candidates = [
        cut for feature, (order, cuts) in ordered.items()
        if (cut := best_cut(order, cuts, residuals, feature, root["sse"])) is not None
    ]
    best = candidates[0]
    for candidate in candidates[1:]:
        if candidate["childSse"] < best["childSse"] - TIE_TOLERANCE:
            best = candidate
    feature, threshold = best["feature"], best["threshold"]
    order = ordered[feature][0]
    left_n = best["leftN"]
    children = {}
    for branch, indices, node_id in (
        ("left", order[:left_n], "rootL"), ("right", order[left_n:], "rootR")
    ):
        stats = node_stats(rows, residuals, probabilities, indices, node_id)
        if stats["curvature"] <= 0:
            raise ValueError(f"Nonpositive leaf curvature for {feature} at {threshold}")
        closest = sorted(indices, key=lambda i: abs(rows[i][feature] - threshold))[:3]
        children[branch] = {
            **stats,
            "correction": stats["residualSum"] / stats["curvature"],
            "sampleIds": [rows[i]["id"] for i in closest],
        }

    child_sse = children["left"]["sse"] + children["right"]["sse"]
    return {
        **root,
        "feature": feature,
        "threshold": threshold,
        "childSse": child_sse,
        "weightedChildMse": child_sse / len(rows),
        "gain": root["sse"] - child_sse,
        "candidates": candidates,
        **children,
    }


def traces(rows, example_indices, scores, tree, rate):
    result = {}
    for index in example_indices:
        row = rows[index]
        branch = leaf(tree, row)
        before = scores[index]
        step = rate * branch["correction"]
        result[row["id"]] = {
            "beforeScore": before,
            "beforeProbability": sigmoid(before),
            "leafId": branch["id"],
            "correction": branch["correction"],
            "step": step,
            "afterScore": before + step,
            "afterProbability": sigmoid(before + step),
        }
    return result


def advance(rows, scores, tree, rate):
    return [score + rate * leaf(tree, row)["correction"] for row, score in zip(rows, scores)]


def fit_run(rows, features, initial_score, rate, example_ids, threshold):
    train, validation, test = rows["train"], rows["validation"], rows["test"]
    training_scores = [initial_score] * len(train)
    validation_scores = [initial_score] * len(validation)
    training_indices = [i for i, row in enumerate(train) if row["id"] in TRAINING_EXAMPLES]
    example_indices = [i for i, row in enumerate(validation) if row["id"] in example_ids]
    ordered = ordered_features(train, features)
    rounds = []
    for number in range(1, max(CHECKPOINTS) + 1):
        probabilities = [sigmoid(score) for score in training_scores]
        residuals = [row["y"] - p for row, p in zip(train, probabilities)]
        tree = fit_stump(train, ordered, residuals, probabilities)
        examples = traces(validation, example_indices, validation_scores, tree, rate)
        training_examples = {
            train[i]["id"]: {
                "beforeScore": training_scores[i],
                "beforeProbability": probabilities[i],
                "residual": residuals[i],
                "leafId": leaf(tree, train[i])["id"],
            }
            for i in training_indices
        }
        training_scores = advance(train, training_scores, tree, rate)
        validation_scores = advance(validation, validation_scores, tree, rate)
        rounds.append({
            "round": number,
            "tree": tree,
            "trainingLoss": mean_log_loss(train, training_scores),
            "validationLoss": mean_log_loss(validation, validation_scores),
            "examples": examples,
            "trainingExamples": training_examples,
        })

    selected = min(CHECKPOINTS, key=lambda n: (rounds[n - 1]["validationLoss"], n))
    test_scores = [initial_score] * len(test)
    for round_data in rounds[:selected]:
        test_scores = advance(test, test_scores, round_data["tree"], rate)
    predictions = {row["id"]: int(sigmoid(score) >= threshold) for row, score in zip(test, test_scores)}
    return {
        "rounds": rounds,
        "selectedRound": selected,
        "test": {
            **metrics(test, lambda row: predictions[row["id"]]),
            "logLoss": mean_log_loss(test, test_scores),
        },
    }


def prepare(unit_8, unit_9):
    if unit_8["source_sha256"] != unit_9["source_sha256"]:
        raise ValueError("The Unit 8 and Unit 9 source data do not match")
    rows = unit_8["rows"]
    features = [feature["key"] for feature in unit_8["features"]]
    spam = sum(row["y"] for row in rows["train"])
    n = len(rows["train"])
    initial_score = log(spam / (n - spam))
    threshold = unit_9["threshold"]
    example_ids = list(dict.fromkeys([unit_9["votingCase"]["id"], *unit_9["examples"]]))
    return {
        "source_sha256": unit_8["source_sha256"],
        "features": features,
        "depth": 1,
        "threshold": threshold,
        "baseline": {"spam": spam, "n": n, "probability": spam / n, "score": initial_score},
        "baselineLoss": {
            label: mean_log_loss(rows[fold], [initial_score] * len(rows[fold]))
            for fold, label in (("train", "training"), ("validation", "validation"))
        },
        "exampleIds": example_ids,
        "trainingExampleIds": TRAINING_EXAMPLES,
        "learningRates": LEARNING_RATES,
        "defaultRate": DEFAULT_RATE,
        "checkpoints": CHECKPOINTS,
        "runs": {
            str(rate): fit_run(rows, features, initial_score, rate, example_ids, threshold)
            for rate in LEARNING_RATES
        },
        "comparison": {"size": unit_9["selectedSize"], **unit_9["test"]},
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--unit8", type=Path, default=DATA / "unit-8.json", help="Reference Unit 8 fixture")
    parser.add_argument("--unit9", type=Path, default=DATA / "unit-9.json", help="Reference Unit 9 fixture")
    parser.add_argument("--output", type=Path, default=DATA / "unit-10.json")
    args = parser.parse_args()
    fixture = prepare(
        json.loads(args.unit8.read_text(encoding="utf-8")),
        json.loads(args.unit9.read_text(encoding="utf-8")),
    )
    args.output.write_text(json.dumps(fixture, separators=(",", ":"), allow_nan=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()

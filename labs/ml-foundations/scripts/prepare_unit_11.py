"""Fit XGBoost 3.0.5 on the same Spambase folds as the Unit 10 booster."""

import argparse
import json
from pathlib import Path

import numpy as np
import xgboost as xgb

from prepare_unit_8 import DATA, metrics
from prepare_unit_10 import mean_log_loss


EXPECTED_XGBOOST = "3.0.5"
PRESETS = {
    "no-penalty": ("No penalty", 0, 0),
    "leaf-shrinkage": ("Leaf shrinkage", 200, 0),
    "split-penalty": ("Leaf shrinkage and split penalty", 200, 40),
}


def fold_matrix(rows, features):
    values = np.array([[row[feature] for feature in features] for row in rows], dtype=np.float32)
    labels = np.array([row["y"] for row in rows], dtype=np.int32)
    return values, labels, xgb.DMatrix(values, label=labels, feature_names=features, nthread=1)


def describe_node(native, values, labels, columns, rate, leaf_ids, id_="root"):
    node = {
        "id": id_,
        "n": len(labels),
        "spam": int(labels.sum()),
        "legitimate": len(labels) - int(labels.sum()),
        "cover": native["cover"],
    }
    if "leaf" in native:
        leaf_ids[native["nodeid"]] = node
        node.update(step=native["leaf"], correction=native["leaf"] / rate)
        return node

    feature = native["split"]
    threshold = float(np.float32(native["split_condition"]))
    yes = values[:, columns[feature]] < np.float32(threshold)
    children = {child["nodeid"]: child for child in native["children"]}
    node.update(
        feature=feature,
        threshold=threshold,
        operator="<",
        gain=native["gain"],
        left=describe_node(children[native["yes"]], values[yes], labels[yes], columns, rate, leaf_ids, id_ + "L"),
        right=describe_node(children[native["no"]], values[~yes], labels[~yes], columns, rate, leaf_ids, id_ + "R"),
    )
    return node


def validate_path(node, row, columns):
    while "feature" in node:
        yes = row[columns[node["feature"]]] < np.float32(node["threshold"])
        node = node["left"] if yes else node["right"]
    return node["id"]


def stored_test(rows, matrix, booster, selected, threshold):
    probabilities = booster.predict(matrix, iteration_range=(0, selected))
    margins = booster.predict(matrix, output_margin=True, iteration_range=(0, selected))
    predictions = {row["id"]: int(p >= threshold) for row, p in zip(rows, probabilities)}
    return {
        **metrics(rows, lambda row: predictions[row["id"]]),
        "logLoss": mean_log_loss(rows, margins),
    }


def fit_preset(rows, features, unit10, label, l2, gamma):
    train, validation, test = [fold_matrix(rows[name], features) for name in ("train", "validation", "test")]
    train_values, train_labels, train_matrix = train
    validation_matrix = validation[2]
    example_ids = set(unit10["exampleIds"])
    example_indices = [i for i, row in enumerate(rows["validation"]) if row["id"] in example_ids]
    example_values = validation[0][example_indices]
    example_matrix = validation_matrix.slice(example_indices)
    columns = {feature: i for i, feature in enumerate(features)}
    baseline = unit10["baseline"]
    rate = unit10["defaultRate"]
    history = {}
    booster = xgb.train(
        {
            "objective": "binary:logistic",
            "base_score": baseline["probability"],
            "booster": "gbtree",
            "eta": rate,
            "max_depth": unit10["depth"],
            "min_child_weight": 0,
            "reg_lambda": l2,
            "reg_alpha": 0,
            "gamma": gamma,
            "subsample": 1,
            "colsample_bytree": 1,
            "tree_method": "exact",
            "device": "cpu",
            "nthread": 1,
            "seed": 0,
            "eval_metric": "logloss",
        },
        train_matrix,
        num_boost_round=max(unit10["checkpoints"]),
        evals=[(train_matrix, "training"), (validation_matrix, "validation")],
        evals_result=history,
        verbose_eval=False,
    )
    # pred_leaf and output_margin use XGBoost's own prediction path.
    assignments = booster.predict(example_matrix, pred_leaf=True).astype(int)
    before = [baseline["score"]] * len(example_indices)
    before_probability = [baseline["probability"]] * len(example_indices)
    rounds = []
    for index, native in enumerate(booster.get_dump(dump_format="json", with_stats=True)):
        number = index + 1
        native_leaves = {}
        tree = describe_node(json.loads(native), train_values, train_labels, columns, rate, native_leaves)
        after = booster.predict(example_matrix, output_margin=True, iteration_range=(0, number))
        after_probability = booster.predict(example_matrix, iteration_range=(0, number))
        examples = {}
        for i, source_index in enumerate(example_indices):
            leaf = native_leaves[assignments[i, index]]
            if leaf["id"] != validate_path(tree, example_values[i], columns):
                raise ValueError(f"Saved split disagrees with XGBoost at round {number}")
            if abs(float(before[i]) + leaf["step"] - float(after[i])) > 3e-6:
                raise ValueError(f"Saved leaf value disagrees with XGBoost at round {number}")
            examples[rows["validation"][source_index]["id"]] = {
                "beforeScore": float(before[i]),
                "beforeProbability": float(before_probability[i]),
                "leafId": leaf["id"],
                "step": leaf["step"],
                "afterScore": float(after[i]),
                "afterProbability": float(after_probability[i]),
            }
        rounds.append({
            "round": number,
            "tree": tree,
            "trainingLoss": history["training"]["logloss"][index],
            "validationLoss": history["validation"]["logloss"][index],
            "examples": examples,
        })
        before, before_probability = after, after_probability

    selected_round = min(unit10["checkpoints"], key=lambda n: (rounds[n - 1]["validationLoss"], n))
    return {
        "label": label,
        "lambda": l2,
        "gamma": gamma,
        "rounds": rounds,
        "selectedRound": selected_round,
        "test": stored_test(rows["test"], test[2], booster, selected_round, unit10["threshold"]),
    }


def worked_split(train, baseline, candidates):
    probability = baseline["probability"]

    def sums(rows):
        count = len(rows)
        spam = sum(row["y"] for row in rows)
        return {
            "n": count,
            "spam": spam,
            "G": count * probability - spam,
            "H": count * probability * (1 - probability),
        }

    worked = []
    for candidate in candidates:
        feature, threshold = candidate["feature"], candidate["threshold"]
        left = [row for row in train if row[feature] <= threshold]
        right = [row for row in train if row[feature] > threshold]
        worked.append({
            "feature": feature,
            "threshold": threshold,
            "sseGain": candidate["gain"],
            "left": sums(left),
            "right": sums(right),
        })
    return {"parent": sums(train), "candidates": worked}


def prepare(unit8, unit10):
    if xgb.__version__ != EXPECTED_XGBOOST:
        raise ValueError(f"Install xgboost=={EXPECTED_XGBOOST} to regenerate the teaching fixture")
    if unit8["source_sha256"] != unit10["source_sha256"]:
        raise ValueError("The Unit 8 and Unit 10 source data do not match")
    if [feature["key"] for feature in unit8["features"]] != unit10["features"]:
        raise ValueError("The Unit 8 and Unit 10 features do not match")
    rows = unit8["rows"]
    reference = unit10["runs"][str(unit10["defaultRate"])]
    presets = {
        id_: fit_preset(rows, unit10["features"], unit10, *settings)
        for id_, settings in PRESETS.items()
    }

    def validation_rank(id_):
        preset = presets[id_]
        selected = preset["selectedRound"]
        return preset["rounds"][selected - 1]["validationLoss"], selected

    winner = min(PRESETS, key=validation_rank)
    return {
        "source_sha256": unit8["source_sha256"],
        "xgboostVersion": xgb.__version__,
        "features": unit10["features"],
        "depth": unit10["depth"],
        "rate": unit10["defaultRate"],
        "treeMethod": "exact",
        "threshold": unit10["threshold"],
        "baseline": unit10["baseline"],
        "baselineLoss": unit10["baselineLoss"],
        "exampleIds": unit10["exampleIds"],
        "checkpoints": unit10["checkpoints"],
        "workedSplit": worked_split(rows["train"], unit10["baseline"], reference["rounds"][0]["tree"]["candidates"]),
        "defaultPreset": "leaf-shrinkage",
        "presetOrder": list(PRESETS),
        "presets": presets,
        "winner": {"preset": winner, "round": presets[winner]["selectedRound"]},
        "comparison": {"selectedRound": reference["selectedRound"], "test": reference["test"]},
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--unit8", type=Path, default=DATA / "unit-8.json", help="Spambase fold fixture")
    parser.add_argument("--unit10", type=Path, default=DATA / "unit-10.json", help="Reference booster fixture")
    parser.add_argument("--output", type=Path, default=DATA / "unit-11.json")
    args = parser.parse_args()
    fixture = prepare(
        json.loads(args.unit8.read_text(encoding="utf-8")),
        json.loads(args.unit10.read_text(encoding="utf-8")),
    )
    args.output.write_text(json.dumps(fixture, separators=(",", ":"), allow_nan=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()

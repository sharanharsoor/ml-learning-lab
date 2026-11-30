"""Build the shared-fold Spambase model comparison with scikit-learn and XGBoost."""

import argparse
import json
from pathlib import Path

import numpy as np
import sklearn
import xgboost as xgb
from sklearn.ensemble import BaggingClassifier, GradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import confusion_matrix, log_loss
from sklearn.model_selection import StratifiedKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.tree import DecisionTreeClassifier

from prepare_unit_8 import DATA


SKLEARN_VERSION = "1.6.1"
XGBOOST_VERSION = "3.0.5"
SEED = 42
N_SPLITS = 5
THRESHOLD = 0.5
FOCAL_ID = "E196"
FAMILIES = (
    ("logistic", "Logistic regression", "C", "C", "c", (0.1, 1, 10)),
    ("tree", "Decision tree", "max_depth", "Depth", "depth", (1, 3, 6)),
    ("bagging", "Bagging", "max_samples", "Row fraction", "sample", (0.5, 0.75, 1.0)),
    ("forest", "Random forest", "max_depth", "Depth", "depth", (2, 4, 6)),
    ("boosting", "Gradient boosting", "n_estimators", "Rounds", "rounds", (10, 20, 40)),
    ("xgboost", "XGBoost", "reg_lambda", "Lambda", "lambda", (0, 50, 200)),
)


def estimator(family, params, training_labels):
    if family == "logistic":
        return make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000, random_state=SEED, **params))
    if family == "tree":
        return DecisionTreeClassifier(random_state=SEED, **params)
    if family == "bagging":
        base = DecisionTreeClassifier(max_depth=3, random_state=SEED)
        return BaggingClassifier(estimator=base, n_estimators=25, bootstrap=True, random_state=SEED, n_jobs=1, **params)
    if family == "forest":
        return RandomForestClassifier(n_estimators=25, max_features="sqrt", random_state=SEED, n_jobs=1, **params)
    if family == "boosting":
        return GradientBoostingClassifier(max_depth=1, learning_rate=0.5, random_state=SEED, **params)
    if family == "xgboost":
        return xgb.XGBClassifier(
            objective="binary:logistic", n_estimators=80, max_depth=1, learning_rate=0.5,
            base_score=float(training_labels.mean()), min_child_weight=0, gamma=0, reg_alpha=0,
            subsample=1, colsample_bytree=1, tree_method="exact", device="cpu", random_state=SEED, n_jobs=1,
            **params,
        )
    raise ValueError(f"Unknown family {family}")


def arrays(rows, features):
    values = np.asarray([[row[feature] for feature in features] for row in rows], dtype=np.float64)
    labels = np.asarray([row["y"] for row in rows], dtype=np.int64)
    return values, labels


def describe_scores(labels, probabilities):
    predicted = probabilities >= THRESHOLD
    tn, fp, fn, tp = (int(value) for value in confusion_matrix(labels, predicted, labels=[0, 1]).ravel())
    return {
        "logLoss": float(log_loss(labels, probabilities, labels=[0, 1])),
        "tp": tp,
        "fp": fp,
        "fn": fn,
        "tn": tn,
        "accuracy": (tp + tn) / len(labels),
    }


def spam_probabilities(model, values):
    # A single float64 representation gives every model the same log-loss clipping rule.
    return np.asarray(model.predict_proba(values)[:, 1], dtype=np.float64)


def scaler_summary(scaler):
    return {"mean": scaler.mean_.tolist(), "scale": scaler.scale_.tolist()}


def fold_summary(split, indices, rows, labels):
    train, validation = indices
    validation_ids = [rows[index]["id"] for index in validation]
    examples = [FOCAL_ID] if FOCAL_ID in validation_ids else []
    for label in (1, 0):
        example = next(rows[index]["id"] for index in validation if labels[index] == label and rows[index]["id"] not in examples)
        examples.append(example)
    for id_ in validation_ids:
        if len(examples) == 3:
            break
        if id_ not in examples:
            examples.append(id_)
    return {
        "id": split,
        "trainCount": len(train),
        "validationCount": len(validation),
        "trainSpam": int(labels[train].sum()),
        "validationSpam": int(labels[validation].sum()),
        "validationIds": validation_ids,
        "exampleIds": examples,
    }


def evaluate_candidate(family, candidate, values, labels, splits, folds, scalers):
    scores = []
    for index, ((train, validation), fold) in enumerate(zip(splits, folds)):
        training_labels = labels[train]
        model = estimator(family, candidate["params"], training_labels).fit(values[train], training_labels)
        probabilities = spam_probabilities(model, values[validation])
        row_probabilities = dict(zip(fold["validationIds"], probabilities))
        summary = describe_scores(labels[validation], probabilities)
        summary["examples"] = {id_: float(row_probabilities[id_]) for id_ in fold["exampleIds"]}
        scores.append(summary)
        if family == "logistic" and candidate["params"]["C"] == 1:
            scalers[index] = scaler_summary(model.named_steps["standardscaler"])

    losses = [score["logLoss"] for score in scores]
    return {**candidate, "folds": scores, "meanLogLoss": float(np.mean(losses)), "stdLogLoss": float(np.std(losses))}


def prepare(unit8, unit11):
    if sklearn.__version__ != SKLEARN_VERSION or xgb.__version__ != XGBOOST_VERSION:
        raise ValueError(f"Install scikit-learn=={SKLEARN_VERSION} and xgboost=={XGBOOST_VERSION} to regenerate the fixture")
    features = [feature["key"] for feature in unit8["features"]]
    if unit8["source_sha256"] != unit11["source_sha256"] or features != unit11["features"]:
        raise ValueError("The Unit 8 and Unit 11 Spambase data do not match")

    rows = unit8["rows"]
    development = [*rows["train"], *rows["validation"]]
    benchmark = rows["test"]
    values, labels = arrays(development, features)
    splitter = StratifiedKFold(n_splits=N_SPLITS, shuffle=True, random_state=SEED)
    splits = list(splitter.split(values, labels))
    folds = [fold_summary(i, split, development, labels) for i, split in enumerate(splits, 1)]
    focal_fold = next(fold["id"] for fold in folds if FOCAL_ID in fold["validationIds"])
    scalers = [None] * len(folds)

    families = []
    selected = []
    for family, family_label, parameter, label, slug, settings in FAMILIES:
        candidates = []
        for setting in settings:
            candidate = {"id": f"{family}-{slug}-{setting:g}", "label": f"{label} {setting:g}", "params": {parameter: setting}}
            candidates.append(evaluate_candidate(family, candidate, values, labels, splits, folds, scalers))
        best = min(candidates, key=lambda candidate: candidate["meanLogLoss"])
        families.append({"id": family, "label": family_label, "candidates": candidates, "bestId": best["id"]})
        selected.append(best)

    winner_index = min(range(len(selected)), key=lambda index: selected[index]["meanLogLoss"])
    benchmark_values, benchmark_labels = arrays(benchmark, features)
    for family, best in zip(families, selected):
        model = estimator(family["id"], best["params"], labels).fit(values, labels)
        family["benchmark"] = describe_scores(benchmark_labels, spam_probabilities(model, benchmark_values))

    return {
        "source_sha256": unit8["source_sha256"],
        "sklearnVersion": sklearn.__version__,
        "xgboostVersion": xgb.__version__,
        "seed": SEED,
        "features": features,
        "threshold": THRESHOLD,
        "focalId": FOCAL_ID,
        "focalFold": focal_fold,
        "developmentCount": len(development),
        "benchmarkCount": len(benchmark),
        "folds": folds,
        "scalers": scalers,
        "developmentScaler": scaler_summary(StandardScaler().fit(values)),
        "families": families,
        "winner": {"familyId": families[winner_index]["id"], "candidateId": selected[winner_index]["id"]},
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--unit8", type=Path, default=DATA / "unit-8.json", help="Spambase fold fixture")
    parser.add_argument("--unit11", type=Path, default=DATA / "unit-11.json", help="Reference source and features")
    parser.add_argument("--output", type=Path, default=DATA / "unit-12.json")
    args = parser.parse_args()
    fixture = prepare(
        json.loads(args.unit8.read_text(encoding="utf-8")),
        json.loads(args.unit11.read_text(encoding="utf-8")),
    )
    args.output.write_text(json.dumps(fixture, separators=(",", ":"), allow_nan=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()

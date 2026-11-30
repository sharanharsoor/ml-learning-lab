"""Fit PCA on the same unlabeled Spambase coordinates as Unit 13."""

import argparse
import json
from math import atan2, degrees
from pathlib import Path

import numpy as np
import sklearn
from sklearn.decomposition import PCA
from threadpoolctl import threadpool_limits

from prepare_unit_8 import DATA
from prepare_unit_13 import DEMO_ROW_IDS, FEATURES, FOCAL_ID, MODES, OUTLIER_ID, SKLEARN_VERSION, coordinates


EXAMPLE_IDS = (FOCAL_ID, "E2008", OUTLIER_ID, *(id_ for id_ in DEMO_ROW_IDS if id_ != FOCAL_ID))


def fit_mode(values, mode, example_indices):
    transform = mode["transform"]
    unscaled = np.log1p(values) if transform["log1p"] else values
    samples = (unscaled - transform["mean"]) / transform["scale"]
    model = PCA(n_components=2, svd_solver="full").fit(samples)
    centered = samples - model.mean_
    covariance = centered.T @ centered / (len(samples) - 1)

    components = model.components_.copy()
    first, second = components
    if first[0] < 0 or (first[0] == 0 and first[1] < 0):
        first *= -1
    if second @ [first[1], -first[0]] < 0:
        second *= -1

    scores = centered @ components.T
    projected = model.mean_ + np.outer(scores[:, 0], first)
    error_squared = ((samples - projected) ** 2).sum(axis=1)
    np.testing.assert_allclose(components @ components.T, np.eye(2), atol=1e-12)
    np.testing.assert_allclose(covariance @ components.T, components.T * model.explained_variance_, atol=1e-10)
    np.testing.assert_allclose(scores.var(axis=0, ddof=1), model.explained_variance_, atol=1e-12)
    np.testing.assert_allclose(error_squared, scores[:, 1] ** 2, atol=1e-12)

    return {
        "id": mode["id"],
        "label": mode["label"],
        "transform": transform,
        "bounds": mode["bounds"],
        "mean": model.mean_.tolist(),
        "covariance": covariance.tolist(),
        "components": components.tolist(),
        "variances": model.explained_variance_.tolist(),
        "ratios": model.explained_variance_ratio_.tolist(),
        "angles": [degrees(atan2(y, x)) for x, y in components],
        "examples": {
            id_: {
                "coordinates": samples[index].tolist(),
                "centered": centered[index].tolist(),
                "scores": scores[index].tolist(),
                "projection": projected[index].tolist(),
                "reconstructionErrorSquared": float(error_squared[index]),
            }
            for id_, index in example_indices.items()
        },
    }


def prepare(unit8, unit13):
    if sklearn.__version__ != SKLEARN_VERSION:
        raise ValueError(f"Install scikit-learn=={SKLEARN_VERSION} to regenerate the fixture")
    if tuple(feature["key"] for feature in unit8["features"]) != FEATURES or tuple(unit13["features"]) != FEATURES:
        raise ValueError("The source and Unit 13 must share the PCA feature order")

    folds = unit8["rows"]
    rows = [*folds["train"], *folds["validation"]]
    row_ids = [row["id"] for row in rows]
    if unit8["source_sha256"] != unit13["source_sha256"] or row_ids != unit13["fitRowIds"]:
        raise ValueError("The source and Unit 13 must share the same development rows")
    if tuple(mode["id"] for mode in unit13["modes"]) != tuple(id_ for id_, _, _ in MODES):
        raise ValueError("Unit 13 must contain the three established feature representations")

    row_indices = {id_: index for index, id_ in enumerate(row_ids)}
    example_indices = {id_: row_indices[id_] for id_ in EXAMPLE_IDS}
    values = coordinates(rows)
    with threadpool_limits(limits=1):
        modes = [fit_mode(values, mode, example_indices) for mode in unit13["modes"]]
    return {
        "source_sha256": unit8["source_sha256"],
        "sklearnVersion": sklearn.__version__,
        "features": FEATURES,
        "fitRowIds": row_ids,
        "focalId": FOCAL_ID,
        "outlierId": OUTLIER_ID,
        "exampleIds": EXAMPLE_IDS,
        "modes": modes,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--unit8", type=Path, default=DATA / "unit-8.json", help="Spambase fold fixture")
    parser.add_argument("--unit13", type=Path, default=DATA / "unit-13.json", help="Spambase scaling fixture")
    parser.add_argument("--output", type=Path, default=DATA / "unit-14.json")
    args = parser.parse_args()
    fixture = prepare(json.loads(args.unit8.read_text(encoding="utf-8")), json.loads(args.unit13.read_text(encoding="utf-8")))
    args.output.write_text(json.dumps(fixture, separators=(",", ":"), allow_nan=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()

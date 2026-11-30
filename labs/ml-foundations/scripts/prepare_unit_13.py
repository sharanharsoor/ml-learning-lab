"""Build the label-free Spambase clustering examples for Unit 13."""

import argparse
import json
from pathlib import Path

import numpy as np
import sklearn
from sklearn.cluster import KMeans
from sklearn.metrics import pairwise_distances, silhouette_samples
from sklearn.preprocessing import StandardScaler
from threadpoolctl import threadpool_limits

from prepare_unit_8 import DATA


SKLEARN_VERSION = "1.6.1"
SEED = 42
N_INIT = 10
FEATURES = ("x", "uppercase")
FOCAL_ID = "E196"
OUTLIER_ID = "E1754"
CLUSTER_COUNTS = (2, 3, 4, 5)
MODES = (
    ("raw", "Raw values", False),
    ("standardized", "Standardized", False),
    ("log-standardized", "Log transform and standardize", True),
)
DEMO_ROW_IDS = ("E3323", "E428", "E11", "E752", "E196", "E452", "E458", "E15")
DEMO_SEED_IDS = ("E3323", "E452")


def coordinates(rows):
    return np.asarray([[row[feature] for feature in FEATURES] for row in rows], dtype=np.float64)


def demo_trace(row_by_id):
    values = coordinates([row_by_id[id_] for id_ in DEMO_ROW_IDS])
    initial_centers = coordinates([row_by_id[id_] for id_ in DEMO_SEED_IDS])
    centers = initial_centers
    previous = None
    frames = []
    for iteration in range(1, 21):
        distances = ((values[:, None] - centers) ** 2).sum(axis=2)
        assignments = distances.argmin(axis=1)
        updated_centers = np.array([values[assignments == group].mean(axis=0) for group in range(len(centers))])
        converged = np.array_equal(centers, updated_centers)
        frames.append({
            "iteration": iteration,
            "centers": centers.tolist(),
            "assignments": assignments.tolist(),
            "updatedCenters": updated_centers.tolist(),
            "inertia": float(distances.min(axis=1).sum()),
            "updatedInertia": float(((values - updated_centers[assignments]) ** 2).sum(axis=1).sum()),
            "changed": len(values) if previous is None else int(np.count_nonzero(assignments != previous)),
            "converged": converged,
        })
        if converged:
            return {
                "rowIds": DEMO_ROW_IDS,
                "seedIds": DEMO_SEED_IDS,
                "mode": "raw",
                "initialCenters": initial_centers.tolist(),
                "frames": frames,
            }
        centers = updated_centers
        previous = assignments
    raise RuntimeError("The teaching example did not converge")


def bounds(values, raw):
    lower = values.min(axis=0)
    upper = values.max(axis=0)
    zoom_upper = np.quantile(values, 0.97, axis=0)

    def viewport(top):
        margin = (top - lower) * 0.05
        minimum = np.maximum(lower - margin, 0) if raw else lower - margin
        return dict(zip(FEATURES, np.column_stack((minimum, top + margin)).tolist()))

    return {"overview": viewport(upper), "zoom": viewport(zoom_upper)}


def focal_silhouette(distances, assignments, focal_index, k):
    own_group = assignments[focal_index]
    peers = assignments == own_group
    peers[focal_index] = False
    focal_distances = distances[focal_index]
    a = float(focal_distances[peers].mean()) if np.any(peers) else 0.0
    b, neighbor_id = min(
        (float(focal_distances[assignments == group].mean()), group)
        for group in range(k) if group != own_group
    )
    score = (b - a) / max(a, b) if np.any(peers) and max(a, b) else 0.0
    return {"a": a, "b": b, "neighborId": neighbor_id, "score": score}


def fit_clusters(values, distances, k, focal_index):
    model = KMeans(n_clusters=k, n_init=N_INIT, random_state=SEED, algorithm="lloyd").fit(values)
    assignments = model.labels_
    return {
        "k": k,
        "centers": model.cluster_centers_.tolist(),
        "assignments": assignments.tolist(),
        "inertia": float(model.inertia_),
        "silhouette": float(silhouette_samples(distances, assignments, metric="precomputed").mean()),
        "iterations": int(model.n_iter_),
        "focalSilhouette": focal_silhouette(distances, assignments, focal_index, k),
    }


def post_fit_groups(fit, labels):
    groups = []
    assignments = np.asarray(fit["assignments"])
    for group in range(fit["k"]):
        observed = labels[assignments == group]
        spam = int(observed.sum())
        groups.append({"id": group, "size": len(observed), "spam": spam, "legitimate": len(observed) - spam})
    return groups


def experiment(values, focal_index, mode, label, log_transform):
    transformed = np.log1p(values) if log_transform else values
    if mode == "raw":
        mean = [0.0, 0.0]
        scale = [1.0, 1.0]
    else:
        scaler = StandardScaler().fit(transformed)
        transformed = scaler.transform(transformed)
        mean = scaler.mean_.tolist()
        scale = scaler.scale_.tolist()
    distances = pairwise_distances(transformed, metric="euclidean", n_jobs=1)
    return {
        "id": mode,
        "label": label,
        "transform": {"log1p": log_transform, "mean": mean, "scale": scale},
        "bounds": bounds(transformed, raw=mode == "raw"),
        "fits": [fit_clusters(transformed, distances, k, focal_index) for k in CLUSTER_COUNTS],
    }


def prepare(unit8):
    if sklearn.__version__ != SKLEARN_VERSION:
        raise ValueError(f"Install scikit-learn=={SKLEARN_VERSION} to regenerate the fixture")
    if tuple(feature["key"] for feature in unit8["features"]) != FEATURES:
        raise ValueError("Unit 8 feature order differs from the plotting coordinates")

    folds = unit8["rows"]
    rows = [*folds["train"], *folds["validation"]]
    row_ids = [row["id"] for row in rows]
    values = coordinates(rows)
    focal_index = row_ids.index(FOCAL_ID)
    with threadpool_limits(limits=1):
        modes = [experiment(values, focal_index, *mode) for mode in MODES]

    # Ground truth enters only after all feature transformations, fits, and metrics.
    labels = np.asarray([row["y"] for row in rows], dtype=np.int64)
    for mode in modes:
        for fit in mode["fits"]:
            fit["groups"] = post_fit_groups(fit, labels)

    return {
        "source_sha256": unit8["source_sha256"],
        "sklearnVersion": sklearn.__version__,
        "seed": SEED,
        "nInit": N_INIT,
        "features": FEATURES,
        "fitRowIds": row_ids,
        "focalId": FOCAL_ID,
        "outlierId": OUTLIER_ID,
        "ks": CLUSTER_COUNTS,
        "demo": demo_trace(dict(zip(row_ids, rows))),
        "modes": modes,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--unit8", type=Path, default=DATA / "unit-8.json", help="Spambase fold fixture")
    parser.add_argument("--output", type=Path, default=DATA / "unit-13.json")
    args = parser.parse_args()
    fixture = prepare(json.loads(args.unit8.read_text(encoding="utf-8")))
    args.output.write_text(json.dumps(fixture, separators=(",", ":"), allow_nan=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()

"""Generate the public teaching fixture from the labeled Ames competition CSV."""

import argparse
import csv
import hashlib
import json
import random
from collections import Counter
from pathlib import Path

import numpy as np
from sklearn.linear_model import LinearRegression

OUTPUT = Path(__file__).resolve().parents[1] / "data" / "housing-data.json"
DATA_URL = "https://www.kaggle.com/competitions/house-prices-advanced-regression-techniques/data"
OPENML_URL = "https://www.openml.org/d/42165"
ARTICLE_URL = "https://jse.amstat.org/v19n3/decock.pdf"
PUBLIC_AMES_URL = "https://www.openintro.org/data/index.php?data=ames"
SEED = 42
COLUMNS = {
    "Id": "id",
    "GrLivArea": "area",
    "OverallQual": "quality",
    "YearBuilt": "year",
    "SalePrice": "price",
}
FEATURES = {
    "baseline": (),
    "size": ("area",),
    "areaYear": ("area", "year"),
    "expanded": ("area", "quality", "year"),
}


def load_rows(path):
    with path.open(encoding="utf-8-sig", newline="") as file:
        reader = csv.DictReader(file)
        missing = set(COLUMNS) - set(reader.fieldnames or ())
        if missing:
            raise ValueError(f"Expected the labeled Kaggle train.csv. Missing {sorted(missing)}.")
        rows = [
            {key: int(row[column]) for column, key in COLUMNS.items()}
            for row in reader
        ]
    rows.sort(key=lambda row: row["id"])
    if [row["id"] for row in rows] != list(range(1, 1461)):
        raise ValueError("Expected exactly the 1,460 labeled sale IDs from Kaggle train.csv.")
    if any(row["area"] <= 0 or row["price"] <= 0 or not 1 <= row["quality"] <= 10 for row in rows):
        raise ValueError("Expected positive area and price and a quality rating from 1 to 10.")
    return rows


def verify_public_sales(path, rows):
    """Match every modeled sale independently against the public Ames data."""
    with path.open(encoding="utf-8-sig", newline="") as file:
        public_sales = Counter(
            tuple(int(row[key]) for key in ("area", "price", "Overall.Qual", "Year.Built"))
            for row in csv.DictReader(file)
        )
    modeled_sales = Counter(
        tuple(row[key] for key in ("area", "price", "quality", "year"))
        for row in rows
    )
    unmatched = sum((modeled_sales - public_sales).values())
    if unmatched:
        raise ValueError(f"{unmatched} modeled sales have no matching public Ames record.")


def partition(rows):
    shuffled = rows.copy()
    random.Random(SEED).shuffle(shuffled)
    count = len(shuffled) // 5
    return {
        "train": shuffled[2 * count:],
        "validation": shuffled[count:2 * count],
        "test": shuffled[:count],
    }


def feature_array(rows, features):
    return np.array([[row[key] for key in features] for row in rows], dtype=float)


def score(actual, predicted):
    residual = actual - predicted
    mse = float(np.mean(residual ** 2))
    return {
        "mae": float(np.mean(np.abs(residual))),
        "mse": mse,
        "rmse": mse ** 0.5,
        "r2": 1 - mse / float(np.var(actual)),
    }


def fit_models(splits, prices):
    models = {}
    for name, features in FEATURES.items():
        if features:
            training = feature_array(splits["train"], features)
            fitted = LinearRegression().fit(training, prices["train"])
            intercept = float(fitted.intercept_)
            coefficients = dict(zip(features, fitted.coef_.tolist()))
            predictions = {
                split: fitted.predict(feature_array(rows, features))
                for split, rows in splits.items()
            }
        else:
            intercept = float(prices["train"].mean())
            coefficients = {}
            predictions = {
                split: np.full(len(rows), intercept) for split, rows in splits.items()
            }
        models[name] = {
            "intercept": intercept,
            "coefficients": coefficients,
            "metrics": {
                split: score(prices[split], values) for split, values in predictions.items()
            },
        }
    return models


def lesson_fixture(rows):
    splits = partition(rows)
    prices = {
        split: np.array([row["price"] for row in records], dtype=float)
        for split, records in splits.items()
    }
    train = splits["train"]
    validation = splits["validation"]
    anchor = validation[0]
    area = feature_array(train, ("area",)).ravel()
    price = prices["train"]
    models = fit_models(splits, prices)
    data_signature = "".join(
        ",".join(str(row[key]) for key in COLUMNS.values()) + "\n" for row in rows
    )

    return {
        "source": {
            "title": "Kaggle House Prices and the Ames Housing dataset",
            "url": ARTICLE_URL,
            "dataUrl": DATA_URL,
            "mirrorUrl": OPENML_URL,
            "publicRecordsUrl": PUBLIC_AMES_URL,
            "licenseNote": "Teaching examples and derived statistics only. Obtain the competition CSVs from Kaggle.",
            "rows": len(rows),
            "recordsSha256": hashlib.sha256(data_signature.encode("utf-8")).hexdigest(),
        },
        "split": {"seed": SEED, **{name: len(records) for name, records in splits.items()}},
        "anchor": anchor,
        "points": [
            {**row, "split": name}
            for name, sample in (("train", train[:36]), ("validation", validation[:9]))
            for row in sample
        ],
        "models": models,
        "selectedModel": min(models, key=lambda model: models[model]["metrics"]["validation"]["rmse"]),
        "targetReference": {
            split: {
                "mean": float(actual.mean()),
                "sst": float(np.sum((actual - actual.mean()) ** 2)),
            }
            for split, actual in prices.items()
        },
        "fitMoments": {
            "n": len(train),
            "meanArea": float(area.mean()),
            "meanPrice": float(price.mean()),
            "meanAreaSquared": float(np.mean(area ** 2)),
            "meanAreaTimesPrice": float(np.mean(area * price)),
            "meanPriceSquared": float(np.mean(price ** 2)),
        },
        "domains": {
            key: [min(row[key] for row in train), max(row[key] for row in train)]
            for key in ("area", "price", "quality", "year")
        },
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", type=Path, help="Path to the labeled Kaggle train.csv or an equivalent CSV")
    parser.add_argument("--public-ames", type=Path, required=True, help="Path to OpenIntro's public Ames ames.csv")
    args = parser.parse_args()
    rows = load_rows(args.csv)
    verify_public_sales(args.public_ames, rows)
    fixture = lesson_fixture(rows)
    OUTPUT.write_text(json.dumps(fixture, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()

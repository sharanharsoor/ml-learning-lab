# Ames housing teaching fixture

`housing-data.json` contains model parameters, metrics, training summaries, and a small sample for the interactive lesson. The plotted values and calculations come from actual historical sales in Ames, Iowa, from 2006 to 2010. Source competition files are available from [Kaggle House Prices](https://www.kaggle.com/competitions/house-prices-advanced-regression-techniques/data).

The fixture was generated with the labeled set mirrored by [OpenML house_prices 42165](https://www.openml.org/search?id=42165&type=data). The downloaded ARFF matched OpenML's published MD5 `d5ca59f8d02b1b1c127034392c0f995f`. All 1,460 modeled sales were matched independently against [OpenIntro's public Ames records](https://www.openintro.org/data/index.php?data=ames), including duplicate tuples where applicable. The match uses above-grade living area, overall quality, year built, and sale price. The competition's `Id` is a row identifier. The underlying dataset was assembled by [Dean De Cock](https://jse.amstat.org/v19n3/decock.pdf) using Ames City Assessor records.

The classroom notebook fetches the labeled sales automatically from OpenML, then checks the five lesson columns against the source fingerprint in `housing-data.json`. A local labeled Kaggle CSV or competition ZIP also works.

## Reproduce the fixture

Download the labeled `train.csv` from Kaggle and [`ames.csv` from OpenIntro](https://www.openintro.org/data/csv/ames.csv). Use a Python environment with NumPy and scikit-learn, and run from the repository root.

```sh
python labs/industry-sessions/scripts/generate_housing_data.py /path/to/train.csv \
  --public-ames /path/to/ames.csv
```

The generator sorts by numeric `Id`, shuffles with Python's `random.Random(42)`, and takes 292 rows for final test, 292 for validation, and 876 for training. Each model fits the same training rows. The models progress from the mean sale price to living area, then add year built and finally overall quality. The validation comparison ranks models by dollar RMSE. The final test metrics use held-out labeled rows from `train.csv`. Kaggle's separate `test.csv` is used for submission.

The `targetReference` entries contain each split's actual-price mean and sum of squared deviations from that mean, or SST. For a model evaluated on that split, `mse × row count` gives SSE and `1 − SSE / SST` gives R². The mean-price model always predicts the training mean. A validation or test mean is used to score R² after the actual prices are known.

The `fitMoments` entries summarize all 876 training rows for the cost and gradient calculations. They store mean living area, mean sale price, their mean product, and each variable's mean square. This lets the lesson score any trial area-only line without publishing the full dataset.

The source fingerprint covers the five relevant columns in this order, with no header and one newline after each comma-separated row: `Id`, `GrLivArea`, `OverallQual`, `YearBuilt`, `SalePrice`. The fixture used NumPy 2.5.5 and scikit-learn 1.6.1. Floating-point results may differ slightly with library and platform versions.

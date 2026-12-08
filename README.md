# ML Learning Lab

Interactive lessons with worked calculations, annotated examples, quizzes, and runnable Python.

[Open the learning labs](https://sharanharsoor.github.io/ml-learning-lab/)

## Available lessons

- **ML Foundations.** Start with a real bike-share forecast, fit a regression line, then build and evaluate a spam classifier. [Start the course](https://sharanharsoor.github.io/ml-learning-lab/ml-foundations/#unit-1)
- **Classification Metrics.** Score real Spambase emails, trace the four confusion-matrix outcomes, change the cutoff, and work out precision, recall, F1, accuracy, and ROC-AUC. [Open the lesson](https://sharanharsoor.github.io/ml-learning-lab/classification-regression-metrics/#classification)
- **Regression Metrics.** Forecast hourly Capital Bikeshare rentals using historical calendar groups. Compare the real counts with forecasts, then work through residuals, MAE, MSE, RMSE, and R². [Open the lesson](https://sharanharsoor.github.io/ml-learning-lab/classification-regression-metrics/#regression)
- **Decision Trees.** Draw decisions on real email measurements, compare impurity criteria, trace deeper trees, and use squared error for rental-count predictions. [Open the lesson](https://sharanharsoor.github.io/ml-learning-lab/decision-trees/)
- **Bagging and Random Forests.** Follow a held-out Spambase email through several trees, bootstrap new training samples, explore feature subsampling and variance, then tune and evaluate a forest. [Open the lesson](https://sharanharsoor.github.io/ml-learning-lab/bagging/)
- **Industry Sessions.** Use past sales to estimate a home’s price, fit a regression line in Python, and follow the model into a production workflow. [Open the session](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#linear-regression)
- **Designing Eval Pipelines for AI Apps and Observability.** Score a store’s returns assistant, measure retrieval precision and recall, and follow two traces for the same wrong answer. [Open the session](https://sharanharsoor.github.io/ml-learning-lab/ai-eval-observability/#sampling) · [Presenter notes](labs/ai-eval-observability/PRESENTER_NOTES.md)

Lesson quizzes reveal the question, choices, correct answer, and explanation in stages.

## Run the website locally

The repository includes the built website in `docs/`. If GitHub Pages is unavailable, you can teach from your local checkout with Python 3 and a browser. The slides, interactive charts, and quizzes use files in the checkout.

1. In Terminal, go to the repository folder that contains this README and `docs/`.
2. Start the server and leave that terminal open.

   ```bash
   python3 -m http.server 8000 --bind 127.0.0.1 --directory docs
   ```

3. Open the lesson in your browser and select **Teaching view**. [Open the local Ames lesson](http://127.0.0.1:8000/industry-sessions/#intro) · [Open all local labs](http://127.0.0.1:8000/)

The evals lesson runs from the built site, including its worked cases and trace replay. Its code stops point to sections of the supplied course notebook in Colab. [Open the local evals lesson](http://127.0.0.1:8000/ai-eval-observability/#sampling) · [Course notebook](https://colab.research.google.com/drive/1_vde-rT5CU1Yty6henpJX0m-d37daKv3?usp=sharing)

Press `Ctrl+C` in Terminal to stop the server. If port 8000 is already in use, try 8001 in both the command and the browser address.

For the Ames lesson on macOS, you can also open the local HTML file directly from the repository folder.

```bash
open docs/industry-sessions/index.html
```

## Run the notebooks

Use the **Colab** link in each lesson or open the notebook from an installed Jupyter environment. The metrics lab's **Reference & downloads** view provides an offline HTML copy, a ZIP, selected data as CSV, and a combined Python script.

For offline Ames notebook execution, open the local notebook in Jupyter with its Python dependencies installed and place the labeled Kaggle `train.csv` in the notebook's working directory. The notebook normally fetches the sales from OpenML when no local data file is available. [Ames notebook](labs/industry-sessions/notebooks/01-house-price-linear-regression.ipynb)

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r labs/classification-regression-metrics/requirements.txt
python -m jupyterlab
```

On Windows, activate with `.venv\Scripts\activate`. The guided notebooks use the same rows as the lessons. The metrics lab also has a reproducible exercise that refits models from the original public datasets.

## Build and verify

```bash
python3 scripts/build_site.py
node labs/classification-regression-metrics/tests/check_metrics.mjs
node labs/decision-trees/tests/check_tree.mjs
node labs/ml-foundations/tests/check_foundations.mjs
python3 scripts/build_site.py --check
```

GitHub Pages publishes the generated `docs/` directory from `main`. Follow the teaching and verification conventions when adding a chapter. [Contributing](CONTRIBUTING.md)

## Data and attribution

The source code and original lesson materials are MIT licensed. Spambase and Bike Sharing observations are CC BY 4.0. Lessons distinguish selected teaching rows, hypothetical changes, and complete held-out evaluations. [Repository license](LICENSE) · [Dataset notices](labs/classification-regression-metrics/THIRD_PARTY_NOTICES.md) · [Ames housing source and fixture](labs/industry-sessions/data/README.md)

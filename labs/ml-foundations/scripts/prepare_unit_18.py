"""Build the Logistic Regression teaching trace and paired SpamAssassin test results."""

import argparse
import json
from pathlib import Path

import numpy as np
import sklearn
from sklearn.linear_model import LogisticRegression
from sklearn.naive_bayes import MultinomialNB

from prepare_unit_16 import CLASS_ORDER, LAB, SKLEARN_VERSION, THRESHOLD, load_corpus, split_corpus, split_signature, test_scores
from prepare_unit_17 import training_matrices


LOGISTIC = {"C": 1, "penalty": "l2", "solver": "lbfgs", "maxIter": 1000, "tol": 1e-8}


def fit_logistic(rows, labels):
    return LogisticRegression(
        C=LOGISTIC["C"], penalty=LOGISTIC["penalty"], solver=LOGISTIC["solver"],
        max_iter=LOGISTIC["maxIter"], tol=LOGISTIC["tol"],
    ).fit(rows, labels)


def probe_result(model, row, vocabulary, previous):
    terms = []
    for feature in previous["terms"]:
        term = feature["term"]
        column = vocabulary.get(term)
        if (column is not None) != feature["inVocabulary"]:
            raise ValueError(f"Unit 17 vocabulary membership differs for {term!r}")
        coefficient = None if column is None else float(model.coef_[0, column])
        observed = 0 if column is None else float(row[0, column])
        np.testing.assert_allclose(observed, feature["feature"])
        terms.append({
            "term": term,
            "coefficient": coefficient,
            "logOdds": 0 if coefficient is None else observed * coefficient,
        })
    log_odds = float(model.decision_function(row)[0])
    spam_score = float(model.predict_proba(row)[0, 1])
    np.testing.assert_allclose(log_odds, model.intercept_[0] + sum(term["logOdds"] for term in terms), atol=1e-12)
    return {
        "logOdds": log_odds,
        "spamScore": spam_score,
        "prediction": CLASS_ORDER[int(spam_score >= THRESHOLD)],
        "terms": terms,
    }


def paired_spam(actual, logistic, bayes):
    lr, nb = logistic[actual == 1], bayes[actual == 1]
    return {
        "both": int(np.sum(lr & nb)),
        "logisticOnly": int(np.sum(lr & ~nb)),
        "naiveBayesOnly": int(np.sum(~lr & nb)),
        "neither": int(np.sum(~lr & ~nb)),
    }


def setting(previous, probes, teaching_texts, teaching_labels, historical_texts, historical_labels, alpha):
    ngram_range = tuple(previous["ngramRange"])
    vectorizer, _, teaching_matrices = training_matrices(
        teaching_texts, [probe["text"] for probe in probes], ngram_range,
    )
    historical_vectorizer, _, historical_matrices = training_matrices(*historical_texts, ngram_range)
    train_labels, test_labels = historical_labels
    modes = {}
    for mode, (teach_train, teach_probes) in teaching_matrices.items():
        prior_mode = previous["modes"][mode]
        if (len(vectorizer.vocabulary_) != prior_mode["vocabularySize"]
                or len(historical_vectorizer.vocabulary_) != prior_mode["benchmarkVocabularySize"]):
            raise ValueError("Unit 17 training vocabulary sizes differ")
        teacher = fit_logistic(teach_train, teaching_labels)
        benchmark_train, benchmark_test = historical_matrices[mode]
        logistic = fit_logistic(benchmark_train, train_labels)
        bayes = MultinomialNB(alpha=alpha).fit(benchmark_train, train_labels)
        predicted_logistic = logistic.predict_proba(benchmark_test)[:, 1] >= THRESHOLD
        predicted_bayes = bayes.predict_proba(benchmark_test)[:, 1] >= THRESHOLD
        if test_scores(test_labels, predicted_bayes) != prior_mode["metrics"]:
            raise ValueError("Naive Bayes test results differ from the Unit 17 fixture")
        modes[mode] = {
            "logistic": {
                "intercept": float(teacher.intercept_[0]),
                "probes": {
                    probe["id"]: probe_result(teacher, teach_probes[i], vectorizer.vocabulary_,
                                              prior_mode["probes"][probe["id"]])
                    for i, probe in enumerate(probes)
                },
            },
            "benchmark": {
                "logistic": test_scores(test_labels, predicted_logistic),
                "pairedSpam": paired_spam(test_labels, predicted_logistic, predicted_bayes),
            },
        }
    return {"id": previous["id"], "modes": modes}


def fixture(unit15, unit17, archives):
    documents = {document["id"]: document for document in unit15["documents"] if document["role"] == "train"}
    excerpts = [documents[id_] for id_ in unit17["trainIds"]]
    teaching_texts = [excerpt["text"] for excerpt in excerpts]
    teaching_labels = [CLASS_ORDER.index(excerpt["label"]) for excerpt in excerpts]
    texts, labels, cleaning = load_corpus(unit15, archives)
    train, test = split_corpus(texts, labels)
    digest = split_signature(texts, labels, train, test)
    if digest != unit17["benchmark"]["splitSha256"] or cleaning != unit17["benchmark"]["cleaning"]:
        raise ValueError("Unit 17 used a different corpus or split")
    return {
        "sklearnVersion": SKLEARN_VERSION,
        "threshold": THRESHOLD,
        "classOrder": CLASS_ORDER,
        "logistic": LOGISTIC,
        "benchmark": {"splitSha256": digest},
        "settings": [
            setting(previous, unit17["probes"], teaching_texts, teaching_labels,
                    (texts[train], texts[test]), (labels[train], labels[test]), unit17["alpha"])
            for previous in unit17["settings"]
        ],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--spam-archive", type=Path, required=True)
    parser.add_argument("--ham-archive", type=Path, required=True)
    parser.add_argument("--unit15", type=Path, default=LAB / "data" / "unit-15.json")
    parser.add_argument("--unit17", type=Path, default=LAB / "data" / "unit-17.json")
    parser.add_argument("--output", type=Path, default=LAB / "data" / "unit-18.json")
    args = parser.parse_args()
    if sklearn.__version__ != SKLEARN_VERSION:
        raise RuntimeError(f"Use scikit-learn {SKLEARN_VERSION} to regenerate this fixture")
    unit15 = json.loads(args.unit15.read_text(encoding="utf-8"))
    unit17 = json.loads(args.unit17.read_text(encoding="utf-8"))
    archives = {"spam": args.spam_archive, "easy-ham": args.ham_archive}
    args.output.write_text(json.dumps(fixture(unit15, unit17, archives), indent=2, allow_nan=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()

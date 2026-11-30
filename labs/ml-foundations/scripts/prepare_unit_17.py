"""Build Unit 17 word-order traces and held-out SpamAssassin scores."""

import argparse
import json
from pathlib import Path

import numpy as np
import sklearn
from sklearn.feature_extraction.text import CountVectorizer, TfidfTransformer
from sklearn.naive_bayes import MultinomialNB

from prepare_unit_15 import tokens
from prepare_unit_16 import (
    ALPHA, CLASS_ORDER, LAB, SKLEARN_VERSION, SPLIT_SEED, TEST_FRACTION, THRESHOLD,
    load_corpus, split_corpus, split_signature, test_scores,
)


SETTINGS = (
    ("unigrams", "Unigrams", (1, 1)),
    ("mixed", "Unigrams + bigrams", (1, 2)),
    ("bigrams", "Bigrams only", (2, 2)),
)


def probe(id_, text, kind, actual=None):
    words = tokens(text)
    return {
        "id": id_,
        "text": text,
        "kind": kind,
        "actual": actual,
        "tokens": words,
        "adjacentPairs": [
            {"term": f"{left['value']} {right['value']}", "tokenIndices": [i, i + 1]}
            for i, (left, right) in enumerate(zip(words, words[1:]))
        ],
    }


def term_occurrences(words, ngram_range):
    occurrences = {}
    for size in range(ngram_range[0], ngram_range[1] + 1):
        for start in range(len(words) - size + 1):
            indices = list(range(start, start + size))
            term = " ".join(words[i]["value"] for i in indices)
            occurrences.setdefault(term, []).append(indices)
    return occurrences


def training_matrices(train_texts, other_texts, ngram_range):
    vectorizer = CountVectorizer(ngram_range=ngram_range)
    train_counts = vectorizer.fit_transform(train_texts)
    other_counts = vectorizer.transform(other_texts)
    tfidf = TfidfTransformer()
    train_tfidf = tfidf.fit_transform(train_counts)
    return vectorizer, tfidf, {
        "counts": (train_counts, other_counts),
        "tfidf": (train_tfidf, tfidf.transform(other_counts)),
    }


def explain_probe(row, terms, vectorizer, tfidf, train_counts, train_features, model):
    class_log_scores = model.class_log_prior_ + np.asarray(row @ model.feature_log_prob_.T)[0]
    spam_score = float(model.predict_proba(row)[0, 1])
    features = []
    for term, indices in terms.items():
        column = vectorizer.vocabulary_.get(term)
        if column is None:
            feature = {
                "inVocabulary": False,
                "feature": 0,
                "trainingCounts": [0] * train_counts.shape[0],
                "trainingFeatures": [0] * train_counts.shape[0],
                "documentFrequency": None,
                "idf": None,
                "featureMass": None,
                "likelihoods": None,
                "classLogTerms": [0, 0],
                "logOdds": 0,
            }
        else:
            value = float(row[0, column])
            training_counts = train_counts[:, column].toarray().ravel()
            log_likelihoods = model.feature_log_prob_[:, column]
            log_terms = value * log_likelihoods
            feature = {
                "inVocabulary": True,
                "feature": value,
                "trainingCounts": training_counts.tolist(),
                "trainingFeatures": train_features[:, column].toarray().ravel().tolist(),
                "documentFrequency": int(np.count_nonzero(training_counts)),
                "idf": float(tfidf.idf_[column]),
                "featureMass": model.feature_count_[:, column].tolist(),
                "likelihoods": np.exp(log_likelihoods).tolist(),
                "classLogTerms": log_terms.tolist(),
                "logOdds": float(log_terms[1] - log_terms[0]),
            }
        features.append({"term": term, "tokenIndices": indices, "count": len(indices), **feature})

    return {
        "classLogScores": class_log_scores.tolist(),
        "logOdds": float(class_log_scores[1] - class_log_scores[0]),
        "spamScore": spam_score,
        "prediction": CLASS_ORDER[int(spam_score >= THRESHOLD)],
        "terms": features,
    }


def setting(id_, label, ngram_range, excerpts, probes, texts, labels, train, test):
    teaching_labels = [CLASS_ORDER.index(excerpt["label"]) for excerpt in excerpts]
    vectorizer, tfidf, teaching_matrices = training_matrices(
        [excerpt["text"] for excerpt in excerpts], [probe["text"] for probe in probes], ngram_range,
    )
    benchmark_vectorizer, _, benchmark_matrices = training_matrices(texts[train], texts[test], ngram_range)
    terms = [term_occurrences(probe["tokens"], ngram_range) for probe in probes]
    modes = {}
    for mode, (train_features, probe_features) in teaching_matrices.items():
        model = MultinomialNB(alpha=ALPHA).fit(train_features, teaching_labels)
        train_matrix, test_matrix = benchmark_matrices[mode]
        benchmark_model = MultinomialNB(alpha=ALPHA).fit(train_matrix, labels[train])
        predicted = benchmark_model.predict_proba(test_matrix)[:, 1] >= THRESHOLD

        modes[mode] = {
            "vocabularySize": len(vectorizer.vocabulary_),
            "classDocumentCounts": model.class_count_.astype(int).tolist(),
            "classMass": model.feature_count_.sum(axis=1).tolist(),
            "priors": np.exp(model.class_log_prior_).tolist(),
            "benchmarkVocabularySize": len(benchmark_vectorizer.vocabulary_),
            "metrics": test_scores(labels[test], predicted),
            "probes": {
                probe["id"]: explain_probe(
                    probe_features[i], terms[i], vectorizer, tfidf, teaching_matrices["counts"][0],
                    train_features, model,
                )
                for i, probe in enumerate(probes)
            },
        }
    return {"id": id_, "label": label, "ngramRange": ngram_range, "modes": modes}


def fixture(lesson, archives):
    texts, labels, cleaning = load_corpus(lesson, archives)
    train, test = split_corpus(texts, labels)
    excerpts = [document for document in lesson["documents"] if document["role"] == "train"]
    heldout = next(document for document in lesson["documents"] if document["id"] == lesson["focus"]["heldoutId"])
    probes = [
        probe("original", "This is important.", "constructed"),
        probe("reordered", "Is this important?", "constructed"),
        probe(heldout["id"], heldout["text"], "real-excerpt", heldout["label"]),
    ]
    return {
        "sklearnVersion": SKLEARN_VERSION,
        "alpha": ALPHA,
        "threshold": THRESHOLD,
        "classOrder": CLASS_ORDER,
        "trainIds": [excerpt["id"] for excerpt in excerpts],
        "probes": probes,
        "benchmark": {
            "sources": lesson["sources"],
            "splitSeed": SPLIT_SEED,
            "testFraction": TEST_FRACTION,
            "cleaning": cleaning,
            "split": {"train": np.bincount(labels[train], minlength=2).tolist(),
                      "test": np.bincount(labels[test], minlength=2).tolist()},
            "splitSha256": split_signature(texts, labels, train, test),
        },
        "settings": [
            setting(id_, label, ngram_range, excerpts, probes, texts, labels, train, test)
            for id_, label, ngram_range in SETTINGS
        ],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--spam-archive", type=Path, required=True)
    parser.add_argument("--ham-archive", type=Path, required=True)
    parser.add_argument("--unit15", type=Path, default=LAB / "data" / "unit-15.json")
    parser.add_argument("--output", type=Path, default=LAB / "data" / "unit-17.json")
    args = parser.parse_args()
    if sklearn.__version__ != SKLEARN_VERSION:
        raise RuntimeError(f"Use scikit-learn {SKLEARN_VERSION} to regenerate this fixture")
    lesson = json.loads(args.unit15.read_text(encoding="utf-8"))
    archives = {"spam": args.spam_archive, "easy-ham": args.ham_archive}
    args.output.write_text(json.dumps(fixture(lesson, archives), indent=2, allow_nan=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()

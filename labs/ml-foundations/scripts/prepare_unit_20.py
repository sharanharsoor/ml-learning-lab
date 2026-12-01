"""Compare pooled embeddings and TF-IDF on the same SpamAssassin split."""

import argparse
import json
from pathlib import Path

import numpy as np
import sklearn

from prepare_unit_16 import CLASS_ORDER, LAB, SKLEARN_VERSION, THRESHOLD, load_corpus, split_corpus, split_signature, test_scores
from prepare_unit_17 import term_occurrences, training_matrices
from prepare_unit_18 import LOGISTIC, fit_logistic
from prepare_unit_19 import CONFIG, build_embeddings


NGRAM_RANGE = (1, 2)


def pooled_rows(rows, vocabulary, vectors):
    averages = np.zeros((len(rows), vectors.shape[1]))
    all_oov = known_tokens = total_tokens = 0
    for i, words in enumerate(rows):
        ids = [vocabulary[word] for word in words if word in vocabulary]
        known_tokens += len(ids)
        total_tokens += len(words)
        if ids:
            averages[i] = np.mean(vectors[ids], axis=0)
        else:
            all_oov += 1
    return averages, {"allOov": all_oov, "knownTokens": known_tokens, "totalTokens": total_tokens}


def prediction(model, row):
    score = float(model.predict_proba(row)[0, 1])
    return {
        "logOdds": float(model.decision_function(row)[0]),
        "spamScore": score,
        "prediction": CLASS_ORDER[int(score >= THRESHOLD)],
    }


def embedding_trace(model, probe, row, vocabulary, vectors):
    words = [token["value"] for token in probe["tokens"]]
    known_count = sum(word in vocabulary for word in words)
    coefficients = model.coef_[0]
    tokens = []
    for i, word in enumerate(words):
        column = vocabulary.get(word)
        dot = None if column is None else float(vectors[column] @ coefficients)
        tokens.append({"word": word, "tokenIndex": i, "hasVector": column is not None,
                       "dot": dot, "logOdds": 0 if dot is None else dot / known_count})
    result = prediction(model, row.reshape(1, -1))
    np.testing.assert_allclose(result["logOdds"], model.intercept_[0] + sum(term["logOdds"] for term in tokens))
    return {**result, "vector": row.tolist(), "knownCount": known_count, "tokens": tokens}


def tfidf_trace(model, probe, row, vocabulary, idf, document_frequency):
    terms = []
    raw_weights = []
    for term, indices in term_occurrences(probe["tokens"], NGRAM_RANGE).items():
        column = vocabulary.get(term)
        count = len(indices)
        if column is None:
            terms.append({"term": term, "tokenIndices": indices, "count": count, "documentFrequency": None,
                          "idf": None, "feature": 0, "coefficient": None, "logOdds": 0})
            continue
        feature = float(row[0, column])
        weight = float(model.coef_[0, column])
        raw_weights.append(count * idf[column])
        terms.append({"term": term, "tokenIndices": indices, "count": count,
                      "documentFrequency": int(document_frequency[column]), "idf": float(idf[column]),
                      "feature": feature, "coefficient": weight, "logOdds": feature * weight})
    result = prediction(model, row)
    np.testing.assert_allclose(result["logOdds"], model.intercept_[0] + sum(term["logOdds"] for term in terms))
    return {**result, "l2Norm": float(np.linalg.norm(raw_weights)), "terms": terms}


def benchmark_scores(labels, embedding_prediction, tfidf_prediction):
    is_spam = labels == 1
    embedded, sparse = embedding_prediction[is_spam], tfidf_prediction[is_spam]
    paired = {
        "both": int(np.sum(embedded & sparse)),
        "embeddingOnly": int(np.sum(embedded & ~sparse)),
        "tfidfOnly": int(np.sum(~embedded & sparse)),
        "neither": int(np.sum(~embedded & ~sparse)),
    }
    scores = {
        "embedding": test_scores(labels, embedding_prediction),
        "tfidf": test_scores(labels, tfidf_prediction),
        "baseline": test_scores(labels, np.zeros(len(labels), dtype=int)),
    }
    return paired, scores


def fixture(unit15, unit17, unit18, unit19, archives):
    texts, labels, cleaning = load_corpus(unit15, archives)
    train, test = split_corpus(texts, labels)
    digest = split_signature(texts, labels, train, test)
    benchmarks = [unit["benchmark"]["splitSha256"] for unit in (unit17, unit18, unit19)]
    if any(digest != previous for previous in benchmarks) or cleaning != unit17["benchmark"]["cleaning"]:
        raise ValueError("Earlier units used a different SpamAssassin corpus or split")
    if unit19["config"] != CONFIG or unit18["logistic"] != LOGISTIC:
        raise ValueError("Earlier units used different model settings")

    train_rows = [text.split() for text in texts[train]]
    test_rows = [text.split() for text in texts[test]]
    probes = unit17["probes"]
    probe_rows = [[token["value"] for token in probe["tokens"]] for probe in probes]
    token_counts, vocabulary, _, _, _, vectors, totals = build_embeddings(train_rows)
    if totals != unit19["totals"]:
        raise ValueError("The training context counts differ from Unit 19")
    for term in unit19["terms"]:
        np.testing.assert_allclose(vectors[vocabulary[term["word"]]], term["vector"], atol=1e-8)
    mean_train, train_coverage = pooled_rows(train_rows, vocabulary, vectors)
    mean_test, test_coverage = pooled_rows(test_rows, vocabulary, vectors)
    mean_probes, _ = pooled_rows(probe_rows, vocabulary, vectors)
    embedding = fit_logistic(mean_train, labels[train])

    vectorizer, tfidf, sparse_matrices = training_matrices(
        texts[train], [*texts[test], *(probe["text"] for probe in probes)], NGRAM_RANGE,
    )
    sparse_train, sparse_eval = sparse_matrices["tfidf"]
    sparse = fit_logistic(sparse_train, labels[train])
    document_frequency = sparse_matrices["counts"][0].getnnz(axis=0)
    predicted_embeddings = embedding.predict_proba(mean_test)[:, 1] >= THRESHOLD
    predicted_tfidf = sparse.predict_proba(sparse_eval[:len(test)])[:, 1] >= THRESHOLD
    paired, scores = benchmark_scores(labels[test], predicted_embeddings, predicted_tfidf)
    unit18_mixed = next(setting for setting in unit18["settings"] if setting["id"] == "mixed")
    unit17_mixed = next(setting for setting in unit17["settings"] if setting["id"] == "mixed")
    if (scores["tfidf"] != unit18_mixed["modes"]["tfidf"]["benchmark"]["logistic"]
            or len(vectorizer.vocabulary_) != unit17_mixed["modes"]["tfidf"]["benchmarkVocabularySize"]):
        raise ValueError("TF-IDF test results differ from Unit 18")

    return {
        "sklearnVersion": SKLEARN_VERSION,
        "threshold": THRESHOLD,
        "classOrder": CLASS_ORDER,
        "logistic": LOGISTIC,
        "benchmark": {
            "splitSha256": digest,
            "train": np.bincount(labels[train], minlength=2).tolist(),
            "test": np.bincount(labels[test], minlength=2).tolist(),
            "sources": unit17["benchmark"]["sources"],
            "coverage": {"train": train_coverage, "test": test_coverage},
            "pairedSpam": paired,
        },
        "models": {
            "embedding": {"intercept": float(embedding.intercept_[0]), "coefficients": embedding.coef_[0].tolist(),
                          "metrics": scores["embedding"]},
            "tfidf": {"intercept": float(sparse.intercept_[0]), "vocabularySize": len(vectorizer.vocabulary_),
                      "metrics": scores["tfidf"]},
            "baseline": {"metrics": scores["baseline"]},
        },
        "embeddingTerms": [
            {"word": word, "tokenCount": token_counts[word],
             "vector": vectors[vocabulary[word]].tolist() if word in vocabulary else None}
            for word in dict.fromkeys(word for row in probe_rows for word in row)
        ],
        "probes": {
            probe["id"]: {
                "embedding": embedding_trace(embedding, probe, mean, vocabulary, vectors),
                "tfidf": tfidf_trace(sparse, probe, sparse_eval[len(test) + i], vectorizer.vocabulary_,
                                     tfidf.idf_, document_frequency),
            }
            for i, (probe, mean) in enumerate(zip(probes, mean_probes))
        },
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--spam-archive", type=Path, required=True)
    parser.add_argument("--ham-archive", type=Path, required=True)
    parser.add_argument("--output", type=Path, default=LAB / "data" / "unit-20.json")
    args = parser.parse_args()
    if sklearn.__version__ != SKLEARN_VERSION:
        raise RuntimeError(f"Use scikit-learn {SKLEARN_VERSION} to regenerate this fixture")
    units = [json.loads((LAB / "data" / f"unit-{n}.json").read_text(encoding="utf-8")) for n in (15, 17, 18, 19)]
    archives = {"spam": args.spam_archive, "easy-ham": args.ham_archive}
    data = fixture(*units, archives)
    args.output.write_text(json.dumps(data, indent=2, allow_nan=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()

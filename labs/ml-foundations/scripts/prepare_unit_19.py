"""Build word embeddings from training email and export a limited teaching vocabulary."""

import argparse
from collections import Counter
from itertools import combinations
import json
from pathlib import Path

import numpy as np
from scipy.sparse import coo_matrix
import sklearn
from sklearn.decomposition import PCA, TruncatedSVD
from sklearn.preprocessing import normalize

from prepare_unit_16 import LAB, SKLEARN_VERSION, load_corpus, split_corpus, split_signature


CONFIG = {"minCount": 20, "window": 4, "components": 50, "nIter": 10, "randomState": 19}
DISPLAY_WORDS = (
    "software", "network", "computer", "system", "internet", "file", "files", "email", "mail",
    "message", "money", "cash", "credit", "bank", "payment", "business",
)
CONTEXT_WORDS = (
    "user", "use", "free", "new", "information", "web", "service", "support", "site", "data",
    "version", "program", "server", "access", "the", "are", "for", "and", "from", "with", "is",
    "you", "your", "or", "can", "online", "account", "cards", "they", "work", "need", "check",
    "get", "price", "total", "offers", "what", "deal", "all", "this",
)


def count_neighbors(rows, vocabulary):
    hits = Counter()
    for row in rows:
        # Keep positions for every token, even a word excluded from the embedding vocabulary.
        columns = [vocabulary.get(word, -1) for word in row]
        for i, left in enumerate(columns):
            if left < 0:
                continue
            for right in columns[i + 1:i + CONFIG["window"] + 1]:
                if right >= 0:
                    hits[left, right] += 1
                    hits[right, left] += 1
    first, second = np.array(list(hits)).T
    counts = np.array(list(hits.values()))
    return first, second, counts


def build_embeddings(rows):
    token_counts = Counter(word for row in rows for word in row)
    alphabetic = {word: count for word, count in token_counts.items() if word.isalpha()}
    vocabulary = {
        word: index
        for index, word in enumerate(sorted(word for word, count in alphabetic.items() if count >= CONFIG["minCount"]))
    }
    first, second, counts = count_neighbors(rows, vocabulary)
    mass = int(counts.sum())
    marginals = np.bincount(first, weights=counts, minlength=len(vocabulary))
    shape = (len(vocabulary), len(vocabulary))
    cooccurrences = coo_matrix((counts, (first, second)), shape=shape).tocsr()
    values = np.maximum(np.log(counts * mass / (marginals[first] * marginals[second])), 0)
    ppmi = coo_matrix((values, (first, second)), shape=shape).tocsr()
    ppmi.eliminate_zeros()
    reduced = TruncatedSVD(
        n_components=CONFIG["components"], n_iter=CONFIG["nIter"], random_state=CONFIG["randomState"],
    ).fit_transform(ppmi)
    totals = {
        "tokenCount": sum(token_counts.values()),
        "alphabeticTokenCount": sum(alphabetic.values()),
        "vocabularyTokenCount": sum(token_counts[word] for word in vocabulary),
        "vocabularySize": len(vocabulary),
        "cooccurrenceMass": mass,
        "nonzeroCooccurrences": cooccurrences.nnz,
        "nonzeroPpmi": ppmi.nnz,
    }
    return token_counts, vocabulary, cooccurrences, ppmi, marginals, normalize(reduced), totals


def pair_record(left, right, vocabulary, cooccurrences, ppmi, marginals, vectors):
    a, b = vocabulary[left], vocabulary[right]
    shared = []
    for word in (*DISPLAY_WORDS, *CONTEXT_WORDS):
        c = vocabulary.get(word)
        if c is None:
            continue
        left_ppmi, right_ppmi = float(ppmi[a, c]), float(ppmi[b, c])
        if left_ppmi > 0 and right_ppmi > 0:
            shared.append({
                "word": word,
                "contextTotal": int(marginals[c]),
                "leftCount": int(cooccurrences[a, c]),
                "rightCount": int(cooccurrences[b, c]),
                "leftPpmi": left_ppmi,
                "rightPpmi": right_ppmi,
            })
    # A high minimum favors contexts that are informative for both words.
    shared.sort(key=lambda row: (-min(row["leftPpmi"], row["rightPpmi"]), row["word"]))
    return {
        "left": left,
        "right": right,
        "directCount": int(cooccurrences[a, b]),
        "cosine": float(vectors[a] @ vectors[b]),
        "sharedContexts": shared[:3],
    }


def fixture(unit15, unit17, archives):
    texts, labels, cleaning = load_corpus(unit15, archives)
    train, test = split_corpus(texts, labels)
    digest = split_signature(texts, labels, train, test)
    benchmark = unit17["benchmark"]
    if digest != benchmark["splitSha256"] or cleaning != benchmark["cleaning"]:
        raise ValueError("Unit 17 used a different corpus or train/test split")
    tokens, vocab, counts, ppmi, marginals, vectors, totals = build_embeddings([text.split() for text in texts[train]])

    display_vectors = vectors[[vocab[word] for word in DISPLAY_WORDS]]
    pca = PCA(n_components=2, svd_solver="full").fit(display_vectors)
    positions = dict(zip(DISPLAY_WORDS, pca.transform(display_vectors).tolist()))
    focus = next(document for document in unit15["documents"] if document["id"] == unit15["focus"]["heldoutId"])
    known = [token["value"] for token in focus["tokens"] if token["value"] in vocab]
    pooled = np.mean(vectors[[vocab[word] for word in known]], axis=0)

    display_and_focus = dict.fromkeys((*DISPLAY_WORDS, *known))
    return {
        "sklearnVersion": SKLEARN_VERSION,
        "benchmark": {"splitSha256": digest, "train": benchmark["split"]["train"], "sources": benchmark["sources"]},
        "config": CONFIG,
        "totals": totals,
        "pca": {
            "scope": "display-vocabulary",
            "words": DISPLAY_WORDS,
            "explainedVarianceRatio": pca.explained_variance_ratio_.tolist(),
            "mean": pca.mean_.tolist(),
            "components": pca.components_.tolist(),
        },
        "terms": [
            {"word": word, "tokenCount": tokens[word], "contextTotal": int(marginals[vocab[word]]),
             "vector": vectors[vocab[word]].tolist(), "map": positions.get(word)}
            for word in display_and_focus
        ],
        "pairs": [
            pair_record(left, right, vocab, counts, ppmi, marginals, vectors)
            for left, right in combinations(DISPLAY_WORDS, 2)
        ],
        "m05": {
            "id": focus["id"],
            "tokens": [
                {**token, "tokenCount": tokens[token["value"]], "hasVector": token["value"] in vocab}
                for token in focus["tokens"]
            ],
            "knownWords": known,
            "vector": pooled.tolist(),
            "map": pca.transform(pooled.reshape(1, -1))[0].tolist(),
        },
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--spam-archive", type=Path, required=True)
    parser.add_argument("--ham-archive", type=Path, required=True)
    parser.add_argument("--unit15", type=Path, default=LAB / "data" / "unit-15.json")
    parser.add_argument("--unit17", type=Path, default=LAB / "data" / "unit-17.json")
    parser.add_argument("--output", type=Path, default=LAB / "data" / "unit-19.json")
    args = parser.parse_args()
    if sklearn.__version__ != SKLEARN_VERSION:
        raise RuntimeError(f"Use scikit-learn {SKLEARN_VERSION} to regenerate this fixture")
    unit15 = json.loads(args.unit15.read_text(encoding="utf-8"))
    unit17 = json.loads(args.unit17.read_text(encoding="utf-8"))
    archives = {"spam": args.spam_archive, "easy-ham": args.ham_archive}
    args.output.write_text(json.dumps(fixture(unit15, unit17, archives), indent=2, allow_nan=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()

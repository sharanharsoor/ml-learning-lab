"""Build the teaching trace and the separate SpamAssassin benchmark for Unit 16."""

import argparse
from email import message_from_bytes, policy
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import re
import tarfile

import numpy as np
import sklearn
from sklearn.feature_extraction.text import CountVectorizer, TfidfTransformer
from sklearn.model_selection import train_test_split
from sklearn.naive_bayes import MultinomialNB


LAB = Path(__file__).resolve().parents[1]
SKLEARN_VERSION = "1.6.1"
CLASS_ORDER = ("Legitimate", "Spam")
ALPHA = 1
THRESHOLD = 0.5
SPLIT_SEED = 16
TEST_FRACTION = 0.25
SOURCE_PREFIXES = {"spam": "spam", "easy-ham": "easy_ham"}


def fit_vectorizers(train, test):
    vectorizer = CountVectorizer()
    train_counts = vectorizer.fit_transform(train)
    test_counts = vectorizer.transform(test)
    tfidf = TfidfTransformer()
    return vectorizer, {
        "counts": (train_counts, test_counts),
        "tfidf": (tfidf.fit_transform(train_counts), tfidf.transform(test_counts)),
    }


def teaching_trace(lesson):
    train = [document for document in lesson["documents"] if document["role"] == "train"]
    focus = next(document for document in lesson["documents"] if document["id"] == lesson["focus"]["heldoutId"])
    labels = np.array([CLASS_ORDER.index(document["label"]) for document in train])
    vectorizer, vectors = fit_vectorizers([document["text"] for document in train], [focus["text"]])
    vocabulary = vectorizer.get_feature_names_out().tolist()
    if vocabulary != lesson["vocabulary"]:
        raise ValueError("Unit 16 teaching vocabulary differs from Unit 15")

    modes = {}
    for mode, (train_vector, focus_vector) in vectors.items():
        model = MultinomialNB(alpha=ALPHA).fit(train_vector, labels)
        features = focus_vector.toarray()[0]
        original = "counts" if mode == "counts" else "normalized"
        np.testing.assert_allclose(train_vector.toarray(), [document[original] for document in train])
        np.testing.assert_allclose(features, focus[original])
        likelihoods = np.exp(model.feature_log_prob_)
        class_log_scores = model.class_log_prior_ + features @ model.feature_log_prob_.T
        spam_score = float(model.predict_proba(focus_vector)[0, 1])
        contributions = []
        for column, term in enumerate(vocabulary):
            if not features[column]:
                continue
            log_terms = features[column] * model.feature_log_prob_[:, column]
            contributions.append({
                "term": term,
                "feature": float(features[column]),
                "likelihoods": likelihoods[:, column].tolist(),
                "classLogTerms": log_terms.tolist(),
                "logOdds": float(log_terms[1] - log_terms[0]),
            })
        modes[mode] = {
            "features": features.tolist(),
            "priors": np.exp(model.class_log_prior_).tolist(),
            "classMass": model.feature_count_.sum(axis=1).tolist(),
            "featureMass": model.feature_count_.tolist(),
            "likelihoods": likelihoods.tolist(),
            "classLogScores": class_log_scores.tolist(),
            "logOdds": float(class_log_scores[1] - class_log_scores[0]),
            "spamScore": spam_score,
            "prediction": CLASS_ORDER[int(spam_score >= THRESHOLD)],
            "contributions": contributions,
        }
    return {
        "trainIds": [document["id"] for document in train],
        "focusId": focus["id"],
        "actual": focus["label"],
        "vocabulary": vocabulary,
        "classDocumentCounts": np.bincount(labels, minlength=2).tolist(),
        "modes": modes,
    }


def plain_tokens(mail, analyze):
    body = message_from_bytes(mail, policy=policy.default).get_body(preferencelist=("plain",))
    if body is None or body.get_content_type() != "text/plain":
        return ""
    try:
        return " ".join(analyze(body.get_content()))
    except (LookupError, ValueError):
        return ""


def load_corpus(lesson, archives):
    analyze = CountVectorizer().build_analyzer()
    teaching_members = {document["member"] for document in lesson["documents"]}
    found_teaching = set()
    teaching_streams = set()
    candidates = []
    cleaning = dict.fromkeys(("archiveMessages", "unusableBodies", "teachingMessages", "teachingCopies",
                              "duplicates", "conflictingLabels", "eligibleMessages"), 0)
    for source in lesson["sources"]:
        source_id = source["id"]
        archive_bytes = archives[source_id].read_bytes()
        if sha256(archive_bytes).hexdigest() != source["sha256"]:
            raise ValueError(f"Archive checksum mismatch for {source_id}")
        expected_name = re.compile(re.escape(SOURCE_PREFIXES[source_id]) + r"/\d+\.[a-f0-9]{32}")
        with tarfile.open(fileobj=BytesIO(archive_bytes), mode="r:bz2") as archive:
            for member in sorted(archive.getmembers(), key=lambda entry: entry.name):
                if not member.isfile() or not expected_name.fullmatch(member.name):
                    continue
                cleaning["archiveMessages"] += 1
                with archive.extractfile(member) as message:
                    text = plain_tokens(message.read(), analyze)
                if member.name in teaching_members:
                    if not text:
                        raise ValueError(f"Teaching member {member.name} must contain plain-text tokens")
                    found_teaching.add(member.name)
                    teaching_streams.add(text)
                    cleaning["teachingMessages"] += 1
                elif text:
                    candidates.append((text, int(source_id == "spam")))
                else:
                    cleaning["unusableBodies"] += 1
    if found_teaching != teaching_members:
        raise ValueError("Some teaching members are missing from the pinned archives")

    groups = {}
    for text, label in candidates:
        if text in teaching_streams:
            cleaning["teachingCopies"] += 1
        else:
            groups.setdefault(text, []).append(label)

    texts, labels = [], []
    for text, matches in groups.items():
        if min(matches) != max(matches):
            cleaning["conflictingLabels"] += len(matches)
            continue
        cleaning["duplicates"] += len(matches) - 1
        texts.append(text)
        labels.append(matches[0])
    cleaning["eligibleMessages"] = len(texts)
    return np.array(texts, dtype=object), np.array(labels), cleaning


def split_corpus(texts, labels):
    return train_test_split(np.arange(len(texts)), stratify=labels, test_size=TEST_FRACTION,
                            random_state=SPLIT_SEED)


def test_scores(actual, predicted):
    tp = int(np.sum((actual == 1) & (predicted == 1)))
    fp = int(np.sum((actual == 0) & (predicted == 1)))
    fn = int(np.sum((actual == 1) & (predicted == 0)))
    tn = int(np.sum((actual == 0) & (predicted == 0)))
    return {
        "tp": tp, "fp": fp, "fn": fn, "tn": tn,
        "precision": tp / (tp + fp) if tp + fp else 0,
        "recall": tp / (tp + fn) if tp + fn else 0,
        "accuracy": (tp + tn) / len(actual),
        "f1": 2 * tp / (2 * tp + fp + fn) if 2 * tp + fp + fn else 0,
    }


def split_signature(texts, labels, train, test):
    signature = sha256()
    for name, indices in (("train", train), ("test", test)):
        signature.update(f"{name}\n".encode())
        for i in indices:
            signature.update(f"{labels[i]}:{sha256(texts[i].encode()).hexdigest()}\n".encode())
    return signature.hexdigest()


def benchmark(lesson, archives):
    texts, labels, cleaning = load_corpus(lesson, archives)
    train, test = split_corpus(texts, labels)
    vectorizer, vectors = fit_vectorizers(texts[train], texts[test])
    modes = {}
    for mode, (train_vector, test_vector) in vectors.items():
        model = MultinomialNB(alpha=ALPHA).fit(train_vector, labels[train])
        predicted = model.predict_proba(test_vector)[:, 1] >= THRESHOLD
        modes[mode] = test_scores(labels[test], predicted)
    modes["baseline"] = test_scores(labels[test], np.zeros(len(test), dtype=int))

    return {
        "sources": lesson["sources"],
        "splitSeed": SPLIT_SEED,
        "testFraction": TEST_FRACTION,
        "cleaning": cleaning,
        "split": {"train": np.bincount(labels[train], minlength=2).tolist(),
                  "test": np.bincount(labels[test], minlength=2).tolist()},
        "vocabularySize": len(vectorizer.vocabulary_),
        "splitSha256": split_signature(texts, labels, train, test),
        "modes": modes,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--spam-archive", type=Path, required=True)
    parser.add_argument("--ham-archive", type=Path, required=True)
    parser.add_argument("--unit15", type=Path, default=LAB / "data" / "unit-15.json")
    parser.add_argument("--output", type=Path, default=LAB / "data" / "unit-16.json")
    args = parser.parse_args()
    if sklearn.__version__ != SKLEARN_VERSION:
        raise RuntimeError(f"Use scikit-learn {SKLEARN_VERSION} to regenerate this fixture")
    lesson = json.loads(args.unit15.read_text(encoding="utf-8"))
    archives = {"spam": args.spam_archive, "easy-ham": args.ham_archive}
    fixture = {
        "sklearnVersion": SKLEARN_VERSION,
        "alpha": ALPHA,
        "threshold": THRESHOLD,
        "classOrder": CLASS_ORDER,
        "teaching": teaching_trace(lesson),
        "benchmark": benchmark(lesson, archives),
    }
    args.output.write_text(json.dumps(fixture, indent=2, allow_nan=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()

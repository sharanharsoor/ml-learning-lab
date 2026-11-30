"""Verify the short Apache SpamAssassin excerpts and build the Unit 15 fixture."""

import argparse
from collections import Counter
from email import message_from_bytes, policy
from hashlib import sha256
from io import BytesIO
import json
from math import log, sqrt
from pathlib import Path
import re
import tarfile


LAB = Path(__file__).resolve().parents[1]
CORPUS = "https://spamassassin.apache.org/old/publiccorpus/"
SOURCES = {
    "spam": {
        "url": CORPUS + "20030228_spam.tar.bz2",
        "sha256": "c08debc32413804949a866be45ef78195cec2cbafd1da744ed76cdb860589743",
    },
    "easy-ham": {
        "url": CORPUS + "20030228_easy_ham.tar.bz2",
        "sha256": "2b7b65904bcfcc31d2b5f51946f2d261370b257402cbbd62930b46ab83367438",
    },
}

# Each entry is only a brief, non-identifying span of one plain-text body.
# The rest of the message, including its headers and contact details, stays in the source archive.
EXCERPTS = (
    ("M01", "spam", "train", "spam/00009.027bf6e0b0c4ab34db3ce0ea4bf2edab",
     "This WILL be the Most IMPORTANT Call you make this Year!"),
    ("M02", "easy-ham", "train", "easy_ham/00001.7c53336b37003a9286aba55d2945844c",
     "This is the debug log of the pick happening .."),
    ("M03", "spam", "train", "spam/00031.a78bb452b3a7376202b5e62a81530449",
     "Please find below the pricing and specification of the laptops"),
    ("M04", "easy-ham", "train", "easy_ham/00035.9069e05ad40dd0f98cdae72072ee7186",
     "Thank you for the useful replies,"),
    ("M05", "easy-ham", "heldout", "easy_ham/00039.be5e34dcebd922928045634015e3ed78",
     "what's the deal with all this latency"),
)
WORD_PATTERN = re.compile(r"(?u)\b\w\w+\b")


def verify_excerpts(archives):
    for source_id, source in SOURCES.items():
        archive_bytes = archives[source_id].read_bytes()
        if sha256(archive_bytes).hexdigest() != source["sha256"]:
            raise ValueError(f"Archive checksum mismatch for {source_id}")
        with tarfile.open(fileobj=BytesIO(archive_bytes), mode="r:bz2") as archive:
            for document_id, origin, _, member, excerpt in EXCERPTS:
                if origin != source_id:
                    continue
                if not archive.getmember(member).isfile():
                    raise ValueError(f"Expected a regular archive member for {document_id}")
                with archive.extractfile(member) as message:
                    body = message_from_bytes(message.read(), policy=policy.default).get_body(preferencelist=("plain",))
                if body is None or body.get_content_type() != "text/plain":
                    raise ValueError(f"Expected a plain-text body for {document_id}")
                plain = " ".join(body.get_content().split())
                if excerpt not in plain:
                    raise ValueError(f"Excerpt missing from the source body for {document_id}")


def tokens(text):
    # The reviewed excerpts are ASCII, so these offsets also index the original display text.
    return [
        {"value": match.group(), "start": match.start(), "end": match.end()}
        for match in WORD_PATTERN.finditer(text.lower())
    ]


def fixture():
    documents = [
        {"id": document_id, "label": "Spam" if source_id == "spam" else "Legitimate", "role": role,
         "text": text, "sourceId": source_id, "member": member, "tokens": tokens(text)}
        for document_id, source_id, role, member, text in EXCERPTS
    ]
    histograms = [Counter(token["value"] for token in document["tokens"]) for document in documents]
    training = [histogram for document, histogram in zip(documents, histograms) if document["role"] == "train"]
    vocabulary = sorted(set().union(*training))
    known_terms = set(vocabulary)
    document_frequency = [sum(term in histogram for histogram in training) for term in vocabulary]
    idf = [log((1 + len(training)) / (1 + frequency)) + 1 for frequency in document_frequency]

    for document, histogram in zip(documents, histograms):
        counts = [histogram[term] for term in vocabulary]
        weights = [count * weight for count, weight in zip(counts, idf)]
        norm = sqrt(sum(weight ** 2 for weight in weights))
        document.update(
            counts=counts,
            weights=weights,
            normalized=[weight / norm for weight in weights] if norm else weights,
            l2Norm=norm,
            unknown=[term for term in histogram if term not in known_terms],
        )

    return {
        "sources": [{"id": source_id, **metadata} for source_id, metadata in SOURCES.items()],
        "sourceNotesUrl": CORPUS + "readme.html",
        "documents": documents,
        "trainingCount": len(training),
        "vocabulary": vocabulary,
        "df": document_frequency,
        "idf": idf,
        "focus": {"documentId": "M01", "term": "this", "comparisonTerm": "the", "heldoutId": "M05"},
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--spam-archive", type=Path, required=True)
    parser.add_argument("--ham-archive", type=Path, required=True)
    parser.add_argument("--output", type=Path, default=LAB / "data" / "unit-15.json")
    arguments = parser.parse_args()
    verify_excerpts({"spam": arguments.spam_archive, "easy-ham": arguments.ham_archive})
    arguments.output.write_text(json.dumps(fixture(), indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()

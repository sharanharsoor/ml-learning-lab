"""Generate three contextual embedding traces from the pinned Google BERT-Tiny checkpoint."""

import argparse
from hashlib import sha256
import json
from math import erf, sqrt
from pathlib import Path
import re
import struct

import numpy as np


LAB = Path(__file__).resolve().parents[1]
MODEL_ID = "google/bert_uncased_L-2_H-128_A-2"
REVISION = "30b0a37ccaaa32f332884b96992754e246e48c5f"
ASSETS = {
    "config.json": "508e1f01aae55d73355cbdd82609be2f43ba5a0d3428837adbe56cf8391f8b39",
    "vocab.txt": "07eced375cec144d27c900241f3e339478dec958f92fddbc551f295c992038a3",
    "model.safetensors": "7fb69ad9f6866d8983183c930e33828f326470bf6ad8bbb2ad4ed957a92e9414",
}
ASCII_TOKENS = re.compile(r"[a-z0-9]+|[^\sa-z0-9]")
ERF = np.vectorize(erf, otypes=[float])


def load_checkpoint(directory):
    files = {}
    for name, digest in ASSETS.items():
        data = (directory / name).read_bytes()
        if sha256(data).hexdigest() != digest:
            raise ValueError(f"Checkpoint digest mismatch for {name} at {REVISION}")
        files[name] = data
    config = json.loads(files["config.json"])
    vocabulary = {word: i for i, word in enumerate(files["vocab.txt"].decode("utf-8").splitlines())}
    tensors = files["model.safetensors"]
    header_bytes = struct.unpack_from("<Q", tensors)[0]
    data_start = 8 + header_bytes
    metadata = json.loads(tensors[8:data_start])
    weights = {}
    for name, specification in metadata.items():
        if not name.startswith(("bert.embeddings.", "bert.encoder.")):
            continue
        if specification["dtype"] != "F32":
            raise ValueError(f"Unexpected tensor type for {name}")
        start, end = specification["data_offsets"]
        field = memoryview(tensors)[data_start + start:data_start + end]
        values = np.frombuffer(field, dtype="<f4").reshape(specification["shape"])
        weights[name] = values.astype(np.float64)
    return config, vocabulary, weights


def wordpieces(word, vocabulary):
    pieces = []
    start = 0
    while start < len(word):
        for end in range(len(word), start, -1):
            token = ("##" if start else "") + word[start:end]
            if token in vocabulary:
                pieces.append((token, start, end))
                start = end
                break
        else:
            return [("[UNK]", 0, len(word))]
    return pieces


def tokenize(text, vocabulary):
    # These three reviewed inputs are ASCII. Lowercasing preserves their source offsets.
    if not text.isascii():
        raise ValueError("The teaching tokenizer expects the reviewed ASCII excerpts")
    pieces = [("[CLS]", None, None)]
    for match in ASCII_TOKENS.finditer(text.lower()):
        for token, start, end in wordpieces(match.group(), vocabulary):
            pieces.append((token, match.start() + start, match.start() + end))
    pieces.append(("[SEP]", None, None))
    return [
        {"token": token, "id": vocabulary[token], "start": start, "end": end,
         "special": start is None, "position": position}
        for position, (token, start, end) in enumerate(pieces)
    ]


def linear(rows, prefix, weights):
    projected = np.einsum("ij,kj->ik", rows, weights[prefix + ".weight"])
    return projected + weights[prefix + ".bias"]


def layer_norm(rows, prefix, weights, epsilon):
    centered = rows - rows.mean(axis=-1, keepdims=True)
    scale = np.sqrt(np.mean(centered ** 2, axis=-1, keepdims=True) + epsilon)
    return centered / scale * weights[prefix + ".weight"] + weights[prefix + ".bias"]


def array_data(values):
    return np.round(values, 12).tolist()


def encoder_block(hidden, prefix, weights, heads, epsilon):
    length, width = hidden.shape
    depth = width // heads
    attention_prefix = prefix + ".attention"
    query, key, value = [
        linear(hidden, attention_prefix + ".self." + name, weights).reshape(length, heads, depth).transpose(1, 0, 2)
        for name in ("query", "key", "value")
    ]
    dot = np.einsum("hqd,hkd->hqk", query, key)
    logits = dot / sqrt(depth)
    exp = np.exp(logits - logits.max(axis=-1, keepdims=True))
    probabilities = exp / exp.sum(axis=-1, keepdims=True)
    context = np.einsum("hqk,hkd->qhd", probabilities, value).reshape(length, width)
    attention = linear(context, attention_prefix + ".output.dense", weights)
    after_attention = layer_norm(hidden + attention, attention_prefix + ".output.LayerNorm", weights, epsilon)
    intermediate = linear(after_attention, prefix + ".intermediate.dense", weights)
    activated = intermediate * (0.5 * (1 + ERF(intermediate / sqrt(2))))
    output = linear(activated, prefix + ".output.dense", weights)
    hidden = layer_norm(after_attention + output, prefix + ".output.LayerNorm", weights, epsilon)
    trace = [
        {"dotProducts": array_data(dot[i]), "weights": array_data(probabilities[i]),
         "queryFirst": array_data(query[i, :, 0]), "keyFirst": array_data(key[i, :, 0]),
         "values": array_data(value[i])}
        for i in range(heads)
    ]
    return hidden, trace


def encode(id_, text, vocabulary, config, weights):
    tokens = tokenize(text, vocabulary)
    ids = [token["id"] for token in tokens]
    segment = weights["bert.embeddings.token_type_embeddings.weight"][0]
    positions = weights["bert.embeddings.position_embeddings.weight"][:len(tokens)]
    lexical = weights["bert.embeddings.word_embeddings.weight"][ids]
    epsilon = config["layer_norm_eps"]
    hidden = layer_norm(lexical + segment + positions, "bert.embeddings.LayerNorm", weights, epsilon)
    input_hidden = array_data(hidden)
    layers = []
    for layer in range(config["num_hidden_layers"]):
        hidden, heads = encoder_block(
            hidden, f"bert.encoder.layer.{layer}", weights, config["num_attention_heads"], epsilon,
        )
        layers.append({"hidden": array_data(hidden), "heads": heads})
    content = [not token["special"] for token in tokens]
    return {
        "id": id_, "text": text, "tokens": tokens, "inputHidden": input_hidden,
        "layers": layers, "pooled": array_data(hidden[content].mean(axis=0)),
    }


def compare(left, right):
    a, b = np.array(left), np.array(right)
    cosine = (a @ b) / (np.linalg.norm(a) * np.linalg.norm(b))
    return {"cosine": float(np.clip(cosine, -1, 1)), "l2": float(np.linalg.norm(a - b))}


def fixture(unit15, directory):
    config, vocabulary, weights = load_checkpoint(directory)
    hidden_size = config["hidden_size"]
    heads = config["num_attention_heads"]
    assert len(vocabulary) == config["vocab_size"]
    m05 = next(document for document in unit15["documents"] if document["id"] == unit15["focus"]["heldoutId"])
    probes = [
        encode(id_, text, vocabulary, config, weights)
        for id_, text in (
            ("original", "this is important"),
            ("reordered", "is this important"),
            (m05["id"], m05["text"]),
        )
    ]
    original, reordered = probes[:2]
    anchor = "important"
    first, second = [
        next(token["position"] for token in probe["tokens"] if token["token"] == anchor)
        for probe in (original, reordered)
    ]
    stages = [{"id": "input", **compare(original["inputHidden"][first], reordered["inputHidden"][second])}]
    for i, (a, b) in enumerate(zip(original["layers"], reordered["layers"]), start=1):
        stages.append({"id": f"layer{i}", **compare(a["hidden"][first], b["hidden"][second])})
    return {
        "checkpoint": {
            "id": MODEL_ID, "revision": REVISION, "assets": ASSETS, "hiddenSize": hidden_size,
            "headSize": hidden_size // heads, "heads": heads, "layers": config["num_hidden_layers"],
        },
        "probes": probes,
        "comparison": {
            "anchor": anchor, "tokenIndices": [first, second], "stages": stages,
            "pooled": compare(original["pooled"], reordered["pooled"]),
        },
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--checkpoint-dir", type=Path, required=True)
    parser.add_argument("--unit15", type=Path, default=LAB / "data" / "unit-15.json")
    parser.add_argument("--output", type=Path, default=LAB / "data" / "unit-21.json")
    args = parser.parse_args()
    lesson = json.loads(args.unit15.read_text(encoding="utf-8"))
    data = fixture(lesson, args.checkpoint_dir)
    args.output.write_text(json.dumps(data, indent=2, allow_nan=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()

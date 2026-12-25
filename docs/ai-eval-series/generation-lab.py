"""Compare wording, token alignment and the reliability of a binary judge."""

from collections import Counter
from math import exp, sqrt


def groups(words, n):
    if n < 1:
        raise ValueError("Group size must be positive")
    return Counter(tuple(words[i:i+n])
                   for i in range(len(words) - n + 1))


def overlap(reply, reference, n):
    given = groups(reply.lower().split(), n)
    key = groups(reference.lower().split(), n)
    hits = sum((given & key).values())
    return hits, sum(given.values()), sum(key.values())


def bleu2(reply, reference):
    c, r = len(reply.split()), len(reference.split())
    if r == 0:
        raise ValueError("Supply a reference")
    if c < 2:
        return None
    precisions = []
    for n in (1, 2):
        hits, total, _ = overlap(reply, reference, n)
        precisions.append(hits / total)
    penalty = min(1, exp(1 - r / c))
    return penalty * sqrt(precisions[0] * precisions[1])


def lcs_length(a, b):
    previous = [0] * (len(b) + 1)
    for token in a:
        row = [0]
        for j, other in enumerate(b, 1):
            if token == other:
                row.append(1 + previous[j - 1])
            else:
                row.append(max(row[-1], previous[j]))
        previous = row
    return previous[-1]


def alignment(matrix):
    if not matrix or not matrix[0]:
        raise ValueError("Need a nonempty matrix")
    if any(len(row) != len(matrix[0]) for row in matrix):
        raise ValueError("Rows must be the same width")
    p = sum(map(max, matrix)) / len(matrix)
    r = sum(map(max, zip(*matrix))) / len(matrix[0])
    f1 = 2 * p * r / (p + r) if p + r else 0
    return p, r, f1


def adjusted_pass_rate(observed, tpr, fpr):
    if not 0 <= fpr < tpr <= 1:
        raise ValueError("Judge needs positive separation")
    if not fpr <= observed <= tpr:
        raise ValueError("Check calibration and sample shifts")
    return (observed - fpr) / (tpr - fpr)


def judge_uncertainty(traffic, passes, failures):
    # Each pair gives judge approvals and total cases in that group.
    for yes, n in (traffic, passes, failures):
        if not 0 < yes < n:
            raise ValueError("Use an interval suited to boundary counts")
    q, t, f = (yes / n for yes, n in (traffic, passes, failures))
    p = adjusted_pass_rate(q, t, f)
    # Delta method for three independent binomial proportions.
    live = q * (1 - q) / traffic[1]
    audit = (p**2 * t * (1 - t) / passes[1]
             + (1 - p)**2 * f * (1 - f) / failures[1])
    se = sqrt(live + audit) / (t - f)
    return se, audit / (live + audit)


def main():
    reference = "30 days from delivery"
    for reply in ("60 days from delivery", "30 days", "within thirty days of arrival",
                  "30 days days from delivery", reference):
        print(reply)
        for n in (1, 2, 3):
            hits, total, needed = overlap(reply, reference, n)
            precision = f"{hits}/{total}" if total else "unavailable"
            print(f"  n={n}: precision {precision}, ROUGE recall {hits}/{needed}")
        common = lcs_length(reply.split(), reference.split())
        print(f"  ROUGE-L recall {common / len(reference.split()):.2%}")
        print(f"  BLEU-2 {bleu2(reply, reference):.2%}")
    matrix = [[0.80, 0.15], [0.10, 0.35], [0.20, 0.95]]
    print("Illustrative token P, R, F1:", [f"{x:.2%}" for x in alignment(matrix)])
    estimate = adjusted_pass_rate(760/1000, 90/100, 20/100)
    print(f"Estimated human pass rate under stable judge errors: {estimate:.2%}")
    challenger = adjusted_pass_rate(800/1000, 90/100, 50/100)
    print(f"Challenger adjusted with its own audit: {challenger:.2%}")
    se, share = judge_uncertainty((760, 1000), (90, 100), (20, 100))
    print(f"Approximate 95% interval: {estimate - 1.96*se:.2%} to "
          f"{estimate + 1.96*se:.2%}. Audit share of variance: {share:.2%}")


if __name__ == "__main__":
    main()

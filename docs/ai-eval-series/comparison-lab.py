"""Paired comparisons on fictional, adjudicated orders. No inference calls."""

from math import ceil, comb
from random import Random


# One adjudicated first answer per model on each identical order.
ORDERS = [
    ("late-return", 1, 1), ("within-window", 1, 1),
    ("final-sale", 0, 1), ("missing-date", 1, 1),
    ("day-30", 1, 0), ("day-31", 1, 1),
    ("split-delivery", 0, 1), ("replacement", 0, 0),
    ("gift", 1, 1), ("missing-receipt", 0, 0),
    ("typo", 1, 1), ("follow-up", 0, 1),
]


def pairs(rows):
    seen = set()
    deltas = []
    for key, a, b in rows:
        if key in seen or a not in (0, 1) or b not in (0, 1):
            raise ValueError("Check case IDs and verdicts")
        seen.add(key)
        deltas.append(b - a)
    if not deltas:
        raise ValueError("Empty run")
    return deltas


def paired_tail(wins, losses):
    n = wins + losses
    tail = sum(comb(n, j)
               for j in range(min(wins, losses) + 1))
    return min(1.0, 2 * tail / 2**n)


def bootstrap(deltas, draws=10000):
    rng = Random(7)
    n = len(deltas)
    estimates = []
    for _ in range(draws):
        sample = rng.choices(deltas, k=n)
        estimates.append(sum(sample) / n)
    estimates.sort()
    return (estimates[int(draws * 0.025)],
            estimates[int(draws * 0.975)])


def cost_per_pass(inputs, outputs, rates, passed):
    if not passed:
        return None
    amount = inputs * rates[0] + outputs * rates[1]
    return amount / 1_000_000 / passed


def nearest_rank(times, q):
    if not times or not 0 < q <= 1:
        raise ValueError("Supply times and a quantile")
    return sorted(times)[ceil(q * len(times)) - 1]


def brier(predictions, truths):
    if not truths or len(truths) != len(predictions):
        raise ValueError("Pair every forecast with a label")
    if any(not 0 <= p <= 1 for p in predictions):
        raise ValueError("Invalid probability")
    if any(y not in (0, 1) for y in truths):
        raise ValueError("Expected binary labels")
    errors = [(p-y)**2 for p, y in zip(predictions, truths)]
    return sum(errors) / len(errors)


def main():
    deltas = pairs(ORDERS)
    a = sum(row[1] for row in ORDERS)
    b = sum(row[2] for row in ORDERS)
    print(f"Passed: A={a}/{len(ORDERS)}, B={b}/{len(ORDERS)}")
    print("Difference in points:", round(100 * sum(deltas) / len(deltas), 2))
    print("Lost:", [name for name, x, y in ORDERS if x > y])
    print("Won:", [name for name, x, y in ORDERS if x < y])
    print("Paired exact p:", paired_tail(deltas.count(1), deltas.count(-1)))
    print("Bootstrap endpoints in points:", [round(100*x, 2) for x in bootstrap(deltas)])
    print("Cost per pass A:", cost_per_pass(12000, 1200, (0.5, 2), a))
    print("Cost per pass B:", cost_per_pass(12000, 900, (1, 4), b))
    times_a = [420, 440, 455, 460, 480, 500, 520, 550, 555, 580, 605, 820]
    times_b = [310, 340, 360, 390, 404, 410, 419, 431, 460, 470, 500, 1700]
    for name, times in (("A", times_a), ("B", times_b)):
        print(name, "p50 and p95 in ms:", [nearest_rank(times, q) for q in (0.5, 0.95)])
    print("Brier:", brier([0.9, 0.7, 0.2, 0.6], [1, 0, 0, 1]))


if __name__ == "__main__":
    main()

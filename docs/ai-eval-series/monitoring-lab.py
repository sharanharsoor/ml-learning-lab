"""Reconstruct a fictional incident, standardize traffic and compare outcomes."""

from math import sqrt


BEFORE = {"ordinary": (10, 900), "holiday": (10, 100)}
AFTER = {"ordinary": (10, 980), "holiday": (4, 20)}


def weighted_rate(counts, mix):
    if set(counts) != set(mix):
        raise ValueError("Groups must match")
    mass = sum(mix.values())
    if mass <= 0 or min(mix.values()) < 0:
        raise ValueError("Invalid group weights")
    rate = 0
    for group, (errors, total) in counts.items():
        if not 0 <= errors <= total or not total:
            raise ValueError("Need a measured group rate")
        rate += (mix[group] / mass) * (errors / total)
    return rate


def review_estimate(samples, traffic):
    if set(samples) != set(traffic) or not samples:
        raise ValueError("Review every traffic group")
    if any(n > traffic[group] for group, (_, n) in samples.items()):
        raise ValueError("Sample exceeds the group size")
    reviewed_mix = {group: n for group, (_, n) in samples.items()}
    return weighted_rate(samples, reviewed_mix), weighted_rate(samples, traffic)


def check_window(days, holiday, final_sale):
    if type(holiday) is not bool or type(final_sale) is not bool:
        raise ValueError("Need verified policy flags")
    if days is not None and (type(days) is not int or days < 0):
        raise ValueError("Invalid delivery age")
    if final_sale:
        return "decline"
    if days is None:
        return "ask"
    deadline = 60 if holiday else 30
    return "approve" if days <= deadline else "decline"


def replay_cache(flags, use_scope):
    cache = {}
    replies = []
    for holiday in flags:
        key = ("same question", "policy-v3")
        if use_scope:
            key += (holiday,)
        if key not in cache:
            cache[key] = 60 if holiday else 30
        replies.append(cache[key])
    return replies


def monitor(verified_denials, duplicate_refunds, reviewed):
    counts = (verified_denials, duplicate_refunds, reviewed)
    if any(type(n) is not int or n < 0 for n in counts):
        raise ValueError("Invalid incident counts")
    if verified_denials > reviewed:
        raise ValueError("More denials than reviews")
    if duplicate_refunds or verified_denials >= 2:
        return "pause and route to manual review"
    if reviewed < 20:
        return "keep collecting evidence"
    return "review before expanding"


def difference(control, treatment):
    for wins, n in (control, treatment):
        if not n or not 0 < wins < n:
            raise ValueError("Use a method suited to sparse counts")
    a, n = control
    b, m = treatment
    p, q = a / n, b / m
    se = sqrt(p * (1-p) / n + q * (1-q) / m)
    delta = q - p
    return delta, delta - 1.96 * se, delta + 1.96 * se


def main():
    for flags in ([False, True], [True, False]):
        print("Holiday flags:", flags, "shared:", replay_cache(flags, False),
              "scoped:", replay_cache(flags, True))
    old_mix = {g: n for g, (_, n) in BEFORE.items()}
    new_mix = {g: n for g, (_, n) in AFTER.items()}
    print("Before:", format(weighted_rate(BEFORE, old_mix), ".2%"))
    print("After:", format(weighted_rate(AFTER, new_mix), ".2%"))
    print("After at the old mix:", format(weighted_rate(AFTER, old_mix), ".2%"))
    samples = {"flagged": (20, 100), "quiet": (1, 100)}
    traffic = {"flagged": 2000, "quiet": 8000}
    raw, adjusted = review_estimate(samples, traffic)
    print(f"Separate audit: review queue {raw:.2%}, traffic estimate {adjusted:.2%}")
    print("Action:", monitor(verified_denials=4, duplicate_refunds=0, reviewed=20))
    for args in [(45, False, False), (45, True, False), (60, True, False),
                 (61, True, False), (10, True, True)]:
        print("Days, holiday, final sale:", args, check_window(*args))
    effect, low, high = difference((840, 1000), (880, 1000))
    print("Resolution lift and approximate 95% interval in points:",
          [round(100*x, 2) for x in (effect, low, high)])


if __name__ == "__main__":
    main()

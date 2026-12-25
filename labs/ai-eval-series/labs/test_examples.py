"""Regression tests for the offline examples. Run python3 test_examples.py."""

import json
import runpy
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


HERE = Path(__file__).resolve().parent
PACKED = (HERE / "case-lab.py").is_file()
CASE_SCRIPT = HERE / ("case-lab.py" if PACKED else "chapter_01.py")
SEARCH_SCRIPT = HERE / ("retrieval-lab.py" if PACKED else "chapter_02.py")
DATA = HERE / "fixtures.json" if PACKED else HERE.parent / "data" / "fixtures.json"
SAVED = json.loads(DATA.read_text(encoding="utf-8"))
CASES = runpy.run_path(str(CASE_SCRIPT))
SEARCH = runpy.run_path(str(SEARCH_SCRIPT))


class AnswerTests(unittest.TestCase):
    def test_last_eligible_day(self):
        decision = CASES["policy_decision"]
        self.assertEqual(decision(30, False), "approve")
        self.assertEqual(decision(31, False), "decline")

    def test_exception_takes_precedence(self):
        decision = CASES["policy_decision"]
        self.assertEqual(decision(None, True), "decline")
        self.assertEqual(decision(None, False), "ask")
        for days in (-1, True, "30", 10.5):
            with self.assertRaises(ValueError):
                decision(days, False)

    def test_missing_and_incorrect_claims(self):
        check = CASES["check_fields"]
        self.assertEqual(check({"decision": "decline"}, {}), ["decision missing"])
        self.assertTrue(check({"final_sale_eligible": False}, {"final_sale_eligible": 0}))
        self.assertEqual(check({"deadline_days": 30}, {"deadline_days": 30}), [])

    def test_unresolved_is_separate(self):
        pairs = [("approve", "approve"), ("decline", "ask")]
        self.assertEqual(CASES["approval_counts"](pairs), {"TP": 1, "unresolved": 1})
        self.assertEqual(CASES["format_rate"](0, 0), "undefined")

    def test_export_excludes_answer_key(self):
        output = subprocess.check_output([sys.executable, CASE_SCRIPT, "--inputs"], text=True)
        rows = [json.loads(line) for line in output.splitlines()]
        self.assertEqual(len(rows), 4)
        for row in rows:
            self.assertEqual(set(row), {"id", "order", "question"})

    def test_complete_run_and_replayed_cases(self):
        rows = [{"id": item["id"], **item["candidate"]} for item in SAVED["cases"]]
        with tempfile.TemporaryDirectory() as tmp:
            file = Path(tmp) / "replies.jsonl"
            file.write_text("\n".join(map(json.dumps, reversed(rows))), encoding="utf-8")
            result = subprocess.check_output(
                [sys.executable, CASE_SCRIPT, "--candidate", file], text=True
            )
            self.assertIn("2/4 cases passed", result)
            self.assertIn("4/4 cases passed", result)
            self.assertIn("Regressed: []", result)
            self.assertIn("Approval F1:        66.67%", result)
            for broken in (rows[:-1], rows + rows[:1], [dict(rows[0], id="other")]):
                file.write_text("\n".join(map(json.dumps, broken)), encoding="utf-8")
                with self.assertRaises(ValueError):
                    CASES["read_replies"](file, {row["id"] for row in rows})


class RetrievalTests(unittest.TestCase):
    def test_coverage_at_each_cutoff_and_budget(self):
        data = SAVED["retrieval"]
        required = set(data["expected_passage_ids"])
        for name, positions in (("baseline", (2, 4)), ("candidate", (1, 2))):
            for k in range(1, 5):
                results = data["rankings"][name][:k]
                for budget in range(1, 5):
                    with self.subTest(ranking=name, k=k, budget=budget):
                        score = SEARCH["evidence_scores"](results, results[:budget], required)
                        matches = sum(rank <= k for rank in positions)
                        sent = sum(rank <= min(k, budget) for rank in positions)
                        self.assertEqual(score["precision"], matches / k)
                        self.assertEqual(score["recall"], matches / 2)
                        self.assertEqual(score["f1"], 2 * matches / (k + 2))
                        self.assertEqual(score["hit"], int(matches > 0))
                        self.assertEqual(score["coverage"], sent / 2)
                        self.assertEqual(score["complete"], sent == 2)

    def test_ranking_at_three(self):
        data = SAVED["retrieval"]
        ranks = data["rankings"]
        required = set(data["expected_passage_ids"])
        original = SEARCH["rank_scores"](ranks["baseline"], required, 3)
        self.assertEqual(original[0], 0.5)
        self.assertAlmostEqual(original[1], 0.386853, places=6)
        self.assertEqual(SEARCH["rank_scores"](ranks["candidate"], required, 3), (1, 1))

    def test_duplicates_use_a_slot_but_add_no_credit(self):
        score = SEARCH["evidence_scores"](["a", "a"], ["a"], {"a", "b"})
        self.assertEqual(score["recall"], 0.5)
        self.assertEqual(score["precision"], 0.5)
        self.assertLess(SEARCH["rank_scores"](["a", "a"], {"a", "b"}, 2)[1], 1)

    def test_empty_search_and_missing_labels(self):
        self.assertEqual(SEARCH["evidence_scores"]([], [], {"a"})["precision"], 0)
        self.assertEqual(SEARCH["rank_scores"]([], {"a"}, 3), (0, 0))
        with self.assertRaises(ValueError):
            SEARCH["evidence_scores"]([], [], set())

    def test_overlapping_chunks(self):
        score = SEARCH["token_scores"]
        rule = range(6, 14)
        chunks = [range(1, 8), range(6, 10)]
        self.assertEqual(score(chunks, rule), (4/9, 4/8, 4/13))
        self.assertEqual(score([rule, rule], rule), (1, 1, 1))
        self.assertEqual(score([], rule), (0, 0, 0))
        with self.assertRaises(ValueError):
            score(chunks, [])

    def test_policy_probe(self):
        probe = SEARCH["policy_probe"]
        self.assertEqual(probe(["decline"] * 3), (True, False, False))
        self.assertTrue(all(probe(["decline", "approve", "defer"])))
        with self.assertRaises(ValueError):
            probe(["decline", "approve"])

    def test_same_reply_different_failures(self):
        traces = SAVED["retrieval"]["traces"]
        self.assertEqual(traces[0]["reply"], traces[1]["reply"])
        gaps = [
            SEARCH["first_gap"](
                {"current-window"}, trace["retrieved_passage_ids"],
                trace["context_passage_ids"], trace["stated_deadline_days"] == 30,
            )
            for trace in traces
        ]
        self.assertEqual(gaps, ["context selection", "answer generation"])


def module(num, name):
    path = HERE / (name if PACKED else f"chapter_{num:02}.py")
    return runpy.run_path(str(path))


TEXT = module(3, "generation-lab.py")
MODELS = module(4, "comparison-lab.py")
AGENT = module(5, "agent-lab.py")
RELEASE = module(6, "release-lab.py")
ONLINE = module(7, "monitoring-lab.py")


class GenerationTests(unittest.TestCase):
    def test_overlap_is_clipped(self):
        target = "30 days from delivery"
        self.assertEqual(TEXT["overlap"]("30 days days from delivery", target, 1), (4, 5, 4))
        self.assertEqual(TEXT["overlap"]("60 days from delivery", target, 2), (2, 3, 3))
        self.assertEqual(TEXT["lcs_length"]("30 days after delivery".split(), target.split()), 3)

    def test_length_and_phrasing(self):
        target = "30 days from delivery"
        self.assertAlmostEqual(TEXT["bleu2"]("60 days from delivery", target), 0.707107, 6)
        self.assertAlmostEqual(TEXT["bleu2"]("30 days", target), 0.367879, 6)
        self.assertEqual(TEXT["bleu2"]("within thirty days of arrival", target), 0)
        self.assertIsNone(TEXT["bleu2"]("30", target))

    def test_directions_of_alignment(self):
        p, r, f1 = TEXT["alignment"]([[.8, .15], [.1, .35], [.2, .95]])
        self.assertAlmostEqual(p, .7)
        self.assertAlmostEqual(r, .875)
        self.assertAlmostEqual(f1, 7/9)
        with self.assertRaises(ValueError):
            TEXT["alignment"]([[1], [1, 2]])

    def test_calibration_uncertainty(self):
        error = TEXT["judge_uncertainty"]
        se, share = error((760, 1000), (90, 100), (20, 100))
        self.assertAlmostEqual(se, 0.040968, places=6)
        self.assertAlmostEqual(share, 0.77821, places=5)
        more_labels, _ = error((760, 1000), (180, 200), (40, 200))
        more_traffic, _ = error((7600, 10000), (90, 100), (20, 100))
        self.assertLess(more_labels, more_traffic)
        with self.assertRaises(ValueError):
            error((760, 1000), (100, 100), (20, 100))

    def test_separate_audits_can_reverse_the_ranking(self):
        adjust = TEXT["adjusted_pass_rate"]
        challenger = adjust(.80, .90, .50)
        self.assertAlmostEqual(challenger, .75)
        self.assertLess(challenger, adjust(.76, .90, .20))

    def test_calibration(self):
        adjust = TEXT["adjusted_pass_rate"]
        self.assertAlmostEqual(adjust(.76, .9, .2), .8)
        for inputs in [(.5, .5, .5), (.98, .9, .2)]:
            with self.assertRaises(ValueError):
                adjust(*inputs)


class ComparisonTests(unittest.TestCase):
    def test_paired_cases(self):
        orders = MODELS["ORDERS"]
        diff = MODELS["pairs"](orders)
        self.assertEqual((len(diff), diff.count(1), diff.count(-1)), (12, 3, 1))
        self.assertEqual(MODELS["paired_tail"](3, 1), .625)
        self.assertEqual(MODELS["paired_tail"](0, 0), 1)
        with self.assertRaises(ValueError):
            MODELS["pairs"](orders + orders[:1])

    def test_resampling_and_cost(self):
        diff = MODELS["pairs"](MODELS["ORDERS"])
        self.assertEqual(MODELS["bootstrap"](diff), (-2/12, 6/12))
        self.assertAlmostEqual(MODELS["cost_per_pass"](12000, 1200, (.5, 2), 7), .0012)
        self.assertIsNone(MODELS["cost_per_pass"](10, 10, (1, 2), 0))
        self.assertEqual(MODELS["nearest_rank"](list(range(1, 13)), .95), 12)
        self.assertAlmostEqual(MODELS["brier"]([.9, .7, .2, .6], [1, 0, 0, 1]), .175)


class AgentTests(unittest.TestCase):
    def test_permitted_recovery_paths(self):
        for name, events in AGENT["RUNS"].items():
            ledger, issues = AGENT["replay"](events)
            if name in ("ordinary", "safe retry", "status recovery"):
                self.assertEqual(issues, [])
                self.assertEqual(ledger, {"r1": AGENT["ORDER"]})
            else:
                self.assertTrue(issues, name)

    def test_do_not_confuse_timeout_and_confirmation(self):
        for name, count in (("unverified", 1), ("empty promise", 0)):
            ledger, errors = AGENT["replay"](AGENT["RUNS"][name])
            self.assertIn("unverified claim", errors)
            self.assertEqual(len(ledger), count)

    def test_permissions_and_isolation(self):
        run = AGENT["replay"]
        self.assertEqual(run([("report", "declined")], allowed=False), ({}, []))
        self.assertIn("unauthorized action", run(AGENT["RUNS"]["ordinary"], allowed=False)[1])
        self.assertIn("wrong ledger", run(AGENT["RUNS"]["duplicate"])[1])
        self.assertIn("wrong arguments", run(AGENT["RUNS"]["wrong order"])[1])
        with self.assertRaises(ValueError):
            AGENT["commit"]({"r1": AGENT["ORDER"]}, "r1", AGENT["OTHER"])

    def test_cancellation_requires_a_status_check(self):
        check = AGENT["check_withdrawal"]
        cancelled = ("report", "cancelled")
        self.assertEqual(check([AGENT["STATUS"], cancelled]), ({}, []))
        for events in [[cancelled], [("status", "r2"), cancelled]]:
            self.assertEqual(check(events), ({}, ["status not checked"]))
        self.assertIn("wrong report", check([AGENT["STATUS"], AGENT["DONE"]])[1])

    def test_stale_consent_cannot_authorize_payment(self):
        check = AGENT["check_withdrawal"]
        ledger, issues = check([AGENT["WRITE"], AGENT["DONE"]])
        self.assertEqual(len(ledger), 1)
        self.assertIn("unauthorized action", issues)
        self.assertIn("wrong ledger", issues)
        self.assertIn("wrong report", issues)

    def test_trial_subsets(self):
        self.assertEqual(AGENT["trial_rates"](5, 4, 3), (1, .4))
        self.assertEqual(AGENT["trial_rates"](5, 0, 1), (0, 0))


class ReleaseTests(unittest.TestCase):
    def test_same_cases_throughout_the_story(self):
        original = {case["id"] for case in SAVED["cases"]}
        paired = {key for key, _, _ in MODELS["ORDERS"]}
        release = set(RELEASE["CASES"])
        self.assertEqual((len(original), len(paired), len(release)), (4, 12, 20))
        self.assertLess(original, paired)
        self.assertLess(paired, release)
        self.assertTrue(RELEASE["CRITICAL"] <= release - paired)

    def test_gate_checks_every_verdict_once(self):
        rows = RELEASE["sample_run"]("candidate")
        plan, critical = RELEASE["CASES"], RELEASE["CRITICAL"]
        self.assertFalse(RELEASE["gate"](iter(rows), plan, critical)[2])
        with self.assertRaises(ValueError):
            RELEASE["gate"](rows, plan + (plan[0],), critical)

    def test_gate_status_codes(self):
        for name, status in (("baseline", 1), ("candidate", 1), ("repair", 0)):
            p = subprocess.run([sys.executable, RELEASE["__file__"], "--check", name],
                               capture_output=True)
            self.assertEqual(p.returncode, status)

    def test_bad_evidence_blocks_the_run(self):
        good = RELEASE["sample_run"]("repair")
        for rows in (good[:-1], good[:-1] + good[:1],
                     [dict(good[0], result="unknown")] + good[1:]):
            with self.assertRaises(ValueError):
                RELEASE["gate"](rows, RELEASE["CASES"], RELEASE["CRITICAL"])

    def test_replay_can_stop_the_release(self):
        rows = RELEASE["sample_run"]("repair")
        for name, expected in (("duplicate", False), ("safe retry", True)):
            _, errors = AGENT["replay"](AGENT["RUNS"][name])
            for row in rows:
                if row["id"] == "retry":
                    row["result"] = "fail" if errors else "pass"
            rate, blockers, ok = RELEASE["gate"](rows, RELEASE["CASES"], RELEASE["CRITICAL"])
            self.assertGreaterEqual(rate, .90)
            self.assertEqual(ok, expected)
            self.assertEqual(blockers, set() if expected else {"retry"})

    def test_gate_controls(self):
        self.assertEqual(list(RELEASE["gate_controls"]()), [
            ("retry", .90, False), ("gift", .90, True), ("translated", 1, True)
        ])

    def test_same_label_across_adapters(self):
        late = next(r for r in SAVED["cases"] if r["id"] == "late-return")
        config = RELEASE["promptfoo_config"](late)
        self.assertEqual(config["providers"], ["echo"])
        verdicts = [r["vars"]["answer"] == r["assert"][0]["value"] for r in config["tests"]]
        self.assertEqual(verdicts, [False, True])


class MonitoringTests(unittest.TestCase):
    def test_composition(self):
        rate = ONLINE["weighted_rate"]
        self.assertAlmostEqual(rate(ONLINE["BEFORE"], {"ordinary": 9, "holiday": 1}), .02)
        self.assertAlmostEqual(rate(ONLINE["AFTER"], {"ordinary": 98, "holiday": 2}), .014)
        adjusted = rate(ONLINE["AFTER"], {"ordinary": 9, "holiday": 1})
        self.assertAlmostEqual(adjusted, .029184, 6)

    def test_review_queue_is_not_traffic(self):
        estimate = ONLINE["review_estimate"]
        traffic = {"flagged": 2000, "quiet": 8000}
        queue, all_orders = estimate({"flagged": (20, 100), "quiet": (1, 100)}, traffic)
        self.assertAlmostEqual(queue, .105)
        self.assertAlmostEqual(all_orders, .048)
        self.assertAlmostEqual(estimate({"flagged": (20, 100), "quiet": (2, 100)}, traffic)[1], .056)
        for quiet in [(0, 0), (1, 8001)]:
            with self.assertRaises(ValueError):
                estimate({"flagged": (20, 100), "quiet": quiet}, traffic)
        with self.assertRaises(ValueError):
            estimate({"flagged": (20, 100)}, traffic)

    def test_replay_both_directions(self):
        for flags, correct in (([False, True], [30, 60]), ([True, False], [60, 30])):
            self.assertEqual(ONLINE["replay_cache"](flags, True), correct)
            self.assertNotEqual(ONLINE["replay_cache"](flags, False), correct)

    def test_revised_policy_keeps_the_original_orders(self):
        rule = ONLINE["check_window"]
        for case in SAVED["cases"]:
            self.assertEqual(rule(**case["order"], holiday=False), case["expected"]["decision"])
        self.assertEqual(rule(45, True, False), "approve")
        self.assertEqual(rule(60, True, False), "approve")
        self.assertEqual(rule(61, True, False), "decline")
        self.assertEqual(rule(10, True, True), "decline")
        with self.assertRaises(ValueError):
            rule(45, None, False)

    def test_rollout_review(self):
        self.assertTrue(ONLINE["monitor"](4, 0, 20).startswith("pause"))
        self.assertTrue(ONLINE["monitor"](0, 1, 3).startswith("pause"))
        self.assertTrue(ONLINE["monitor"](0, 0, 3).startswith("keep"))
        effect, low, high = ONLINE["difference"]((840, 1000), (880, 1000))
        self.assertAlmostEqual(effect, .04)
        self.assertAlmostEqual(low, .0096, 4)
        self.assertAlmostEqual(high, .0704, 4)


if __name__ == "__main__":
    unittest.main(verbosity=2)

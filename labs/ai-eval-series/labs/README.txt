The chatbot said yes. The store said no.
Python examples for all seven chapters

Extract the archive and open a terminal in the folder that contains
fixtures.json. All seven main examples use Python 3.9 or later and the
standard library. They score fictional data offline. No model keys,
live traffic, customer records or payment services are involved.

Chapter 1. Check the answer

    python3 case-lab.py

Two of the four baseline replies pass. All four revised replies pass.
The general pass rate and the two-order approval measures use different
groups. The grader checks the labels supplied with each nonempty reply.
It cannot extract facts from prose or detect mislabeled claims.

To compare your own saved run, export the questions and order facts.

    python3 case-lab.py --inputs > requests.jsonl

Keep the ID for joining records. Give only the question and the order
facts to the assistant. Record one JSON object per line in replies.jsonl
for each of the four IDs, using the reply text and reviewed fields.
One example row follows.

{"id":"late-return","reply":"No. The 30 days from delivery have passed.","fields":{"decision":"decline","deadline_days":30,"clock_start":"delivery"}}

    python3 case-lab.py --candidate replies.jsonl

Chapter 2. Find the missing evidence

    python3 retrieval-lab.py --top-k 3 --context-budget 1
    python3 retrieval-lab.py --top-k 3 --context-budget 2

Both options take whole numbers from 1 to 4. The revised search finds
both required passages at rank 3 or earlier. Giving the prompt a second
slot raises evidence coverage from 50% to 100%. The two recorded traces
at the end of the report stay fixed. The overlapping chunks use word
positions within one policy and give token IoU of 4/13. The separate
day-45 probe scores three saved decisions against a 30-day window,
a fictional 50-day window and a tracking FAQ with no return policy.

Chapter 3. Compare answers and audit a judge

    python3 generation-lab.py

The wrong deadline gets 70.71% BLEU-2 and the short answer gets 36.79%.
The BERTScore-style alignment uses an illustrative matrix. The judge
audit uses hypothetical counts. The corrected estimate is 80%, with
an approximate 95% interval of 72% to 88% under the chapter's stated
assumptions. In a second audit, the challenger gets 80% raw and 75%
adjusted. Neither example requires loading a model.

Chapter 4. Compare models on matched orders

    python3 comparison-lab.py

The paired example gives 7/12 versus 9/12 with one regression. The
bootstrap seed is fixed. Prices, order outcomes and delays are fictional.

Chapter 5. Check the actual outcome of an agent run

    python3 agent-lab.py

The sandbox replays eight constructed traces in memory. Three should
pass all checks. The remaining five illustrate different failures.
A separate set of three follow-ups tests a withdrawal before payment.
Only the verified cancellation passes.

Chapter 6. Check a release

    python3 release-lab.py

The default command tests the gate with three controlled edits in
both row orders, displays all three illustrative reports and exits
normally. Run these separately for exit codes suitable for automation.

    python3 release-lab.py --check candidate
    python3 release-lab.py --check repair
    python3 release-lab.py --file results.json

Status 0 allows a release, 1 blocks it and 2 signals bad input. The first
command intentionally blocks. The second passes. The last needs your own
JSON array with one object per ID in CASES, such as the following row.

    {"id": "retry", "result": "pass"}

Optional framework replays

The next examples require separate dependencies from public registries.
Use separate Python 3.12 virtual environments for DeepEval and Ragas.
Run the commands from the folder containing fixtures.json.

    python -m pip install deepeval==4.3.7
    python release-lab.py --adapter deepeval

    python -m pip install ragas==0.4.4
    python release-lab.py --adapter ragas

The pinned Ragas version warns about deprecated ID-based imports.
Expected precision and recall are (0.3333, 0.5) and (0.6667, 1.0).

With Node 26 and npm, write the generated configuration to a new file
and run the echo comparison. The baseline assertion intentionally fails.

    python3 release-lab.py --adapter promptfoo > replay.json
    npx --yes promptfoo@0.128.0 eval -c replay.json --no-write --no-cache

Chapter 7. Investigate the rollout

    python3 monitoring-lab.py

The two cache orderings expose a missing eligibility flag. The adjusted
error rate is 2.92%. A separate audit finds 10.5% errors in the review
queue and estimates 4.8% in traffic. The customer comparison uses different
data and a separate outcome, with a four-point improvement in resolution.

A first week with your own assistant

Day 1. Read a mix of real, redacted failures and successes. Record what
the customer needed, what happened and the first check that failed.
Day 2. Group those notes. For a common error, write one case where the
action is allowed and another where it must stop. Reserve fresh cases.
Day 3. Replay one change on the same inputs. Check the grader with a
known bad reply. Review the cases the new version made worse.
Day 4. Compare any model judge with independent human labels. Choose
release blockers before looking at the final comparison.
Day 5. Replay the held-out cases. If the change earns a limited rollout,
name the person who can pause it, the condition for pausing and the
customer outcome to verify. Turn the next incident into a test.

Check the graders

    python3 test_examples.py

These tests exercise the deadline, missing data, case IDs, ranking,
prompt capacity, text scores, uncertainty, agent state, release conditions
and monitoring. The optional framework packages are not required.

# Designing Eval Pipelines for AI Apps and Observability

Industry Sessions · Presenter guide · 150 minutes, including a 10-minute break and time for questions

[Start the lesson](https://sharanharsoor.github.io/ml-learning-lab/ai-eval-observability/#intro) · [Open Colab at Setup](https://colab.research.google.com/github/sharanharsoor/ml-learning-lab/blob/main/labs/ai-eval-observability/notebooks/evaluating-a-rag-app.ipynb#scrollTo=setup) · [Download the notebook](notebooks/evaluating-a-rag-app.ipynb)

## Before class

1. Open the lesson on the opening question and select **Teaching view**. Keep these notes, the class chat, and one Colab tab within reach. The links below point into the same notebook. If a link opens another tab, return to your original runtime and use the heading in the **Table of contents**.
2. Rehearse the notebook from top to bottom. Check for four cases, a baseline with **2 of 4** answer passes, **1 of 2** expected passages found in the clearance example at a cutoff of three, and a revised run with **4 of 4** answer passes. Start the live notebook at **Setup**. Run **Load the example data** before sharing and keep its tab open. If the runtime resets, rerun **Setup** and jump straight to the section you’re teaching.
3. Keep the policy reveal and quiz options collapsed before class. For each poll, show the question first, then open **Show options** and let learners vote. Reveal **What is the right answer?** and **Show explanation** after the vote. If the vote is split, ask for one reason from each side before the reveal.
4. Use the core notebook with the saved teaching cases and outputs. It computes the scores in Python and needs no API key or hosted tracing project. If Colab is unavailable, use the browser calculations and traces, or open the downloaded notebook in a local Jupyter environment. If the published lesson is unavailable, serve the built `docs/` directory from the repository root with `python3 -m http.server 8000 --bind 127.0.0.1 --directory docs`. [Open the local lesson](http://127.0.0.1:8000/ai-eval-observability/#intro)
5. To use a local copy in Colab, download the `.ipynb` from the lesson or use the copy in your checkout. In Colab, choose **File → Upload notebook**, select the file, and use the **Table of contents** for the three stops. The GitHub section links open the version published from `main`.

## Three Colab stops

- **Run the first eval**, after scoring answers by hand. Run **Check one answer**, then **Score all four cases**. Read the baseline results and return to the lesson. [Open in Colab](https://colab.research.google.com/github/sharanharsoor/ml-learning-lab/blob/main/labs/ai-eval-observability/notebooks/evaluating-a-rag-app.ipynb#scrollTo=run-first-eval) · [Return to the lesson](https://sharanharsoor.github.io/ml-learning-lab/ai-eval-observability/#run-eval)
- **Score the retriever**, after labeling the clearance passages and calculating precision and recall together. Run **Inspect the top three passages**, then **Calculate precision and recall**. Find the clearance row before returning to the lesson. [Open in Colab](https://colab.research.google.com/github/sharanharsoor/ml-learning-lab/blob/main/labs/ai-eval-observability/notebooks/evaluating-a-rag-app.ipynb#scrollTo=score-retriever) · [Return to the lesson](https://sharanharsoor.github.io/ml-learning-lab/ai-eval-observability/#retrieval)
- **Verify the fix**, after learners have proposed changes from the traces. Run **Compare baseline and revised answers** and identify the changed rows. Return to the lesson for the production example. [Open in Colab](https://colab.research.google.com/github/sharanharsoor/ml-learning-lab/blob/main/labs/ai-eval-observability/notebooks/evaluating-a-rag-app.ipynb#scrollTo=verify-fix) · [Return to the lesson](https://sharanharsoor.github.io/ml-learning-lab/ai-eval-observability/#verify-fix)

## 0:00–0:12 · Open with a return decision

[Open the opening question](https://sharanharsoor.github.io/ml-learning-lab/ai-eval-observability/#intro)

**Ask in chat.** “Your headphones arrived 45 days ago. The store’s chatbot says you can still return them. Before you rely on that answer, what would you check? Put one thing in the chat.”

**Pause for 30 seconds.** Look for the store policy, the delivery date, or whether the item is eligible. If chat is quiet, ask “Would you check the return policy or would you go ahead and ship the headphones?” Read two answers and give learners time to see why the question matters to the customer.

**Reveal the policy.** Open **Reveal current policy**. The fictional store uses a 30-day window from delivery for eligible returns. Assume the headphones in the 45-day and 10-day cases meet the other return conditions. Point to **45 days since delivery** and **30 days allowed**. The answer saying 60 days gives the wrong advice on day 45. Ask where the chatbot might have read the 60-day number. Save the trace for later.

**Bring back the recap.** “We already know how a model writes an answer. Today we’re checking that the answer does the right thing.” Read two phrasings of the standard deadline, such as “You have 30 days from delivery to start a return” and “Start your return within 30 days after your order arrives.” Ask whether both preserve the business rule. Temperature shapes next-token probabilities. Top-k keeps a fixed number of the most likely tokens. Top-p keeps the fewest most likely tokens whose combined probability reaches a threshold. Bring the focus back to the answer. The language can vary while the deadline and its starting point must stay correct.

**Hand off.** “You just checked one response by hand. What would we write down if we wanted the same check to run on a hundred responses?”

## 0:12–0:35 · Score the answer and run the first eval

[Score one answer](https://sharanharsoor.github.io/ml-learning-lab/ai-eval-observability/#score-answer) · [Run the first eval on the lesson page](https://sharanharsoor.github.io/ml-learning-lab/ai-eval-observability/#run-eval)

**Ask before teaching.** “What would both correct versions of the answer have to say?” Invite learners to name **30 days** and **from delivery**. For the 45-day customer, the answer must also say that the standard window has closed. Write the criteria beside the example. Start with the requirements learners can point to in the policy.

**Show the checks.** Under **Read the evaluator’s checks**, start on **Baseline**. The 60-day reply has the correct starting event but fails the deadline and the customer decision. Select **Revised** to show all three required facts matching. Return to **Baseline** and ask learners what would happen if their test only checked the starting event.

**Separate the checks.** Correctness asks whether the facts and outcome agree with the current policy. Groundedness asks whether the response is supported by the evidence the model actually received. Relevance asks whether the answer addresses the customer’s question. Return to the difference between correctness and groundedness when you open the traces. [Worked RAG evaluation tutorial](https://docs.langchain.com/langsmith/evaluate-rag-tutorial)

**After teaching.** Use **Quiz 1** on which phrasings pass, then select **Turn this into a repeatable test**.

**Build the dataset.** Ask what else they would test before showing the additional rows. Start with the 45-day return. Add a 10-day return, a question about the deadline and a clearance item marked final sale, and a return question with the delivery date missing. Have learners say what a good answer would do on each row. A question about a missing date should ask when the order arrived before deciding eligibility. An answer about the deadline and clearance has to address both parts.

**Show the rule and the rubric.** The deadline is a factual check. Clarity is easier to grade with a small rubric. Under **Use a check that fits the question**, open **Grade one reply for next-step clarity**. Ask whether the reply requests the exact information it needs to continue. A model can act as a grader using that criterion. For a real deployment, check its judgments against a set of answers reviewed by people. [Types of graders and calibration](https://www.anthropic.com/research/demystifying-evals-for-ai-agents)

**Use Colab stop 1.** Open **Run the first eval**. Show the four inputs and their expected outcomes, then run the answer-scoring cells. Point to the two failed rows. For the 45-day customer, the saved answer recommends the wrong decision. For clearance, it gives the right deadline and omits the other part. Calculate `2 passing cases ÷ 4 cases = 50%` aloud. Explain that the demo compares curated facts for the saved answers with expected facts. The Python grader can be rerun on the same input. A production pipeline would need a reliable way to extract or judge those facts.

**After teaching.** Run **Quiz 2** on how to compare versions, then return to the two failed rows. [Return to the browser after Colab](https://sharanharsoor.github.io/ml-learning-lab/ai-eval-observability/#run-eval)

**Hand off.** “The score tells us which answers failed. What evidence should the app have looked up to answer the clearance question?”

## 0:35–1:05 · Score the retriever

[Open the retrieval visual](https://sharanharsoor.github.io/ml-learning-lab/ai-eval-observability/#retrieval)

**Ask in chat.** “A customer asks for the return deadline and whether they can return a clearance item marked final sale. Which two pieces of policy would you want the chatbot to read?” Take guesses before revealing the labeled evidence. For this question, the expected passages are the **current 30-day policy** and the **final-sale clearance rule**.

**Name the workflow.** Retrieval-augmented generation, or **RAG**, looks up supporting text and supplies it to the model when it writes an answer. A test case can carry an expected customer answer and a separate list of expected source passages. For retrieval, use the passages a policy owner would approve for that question, including the applicable version.

**Read the ranked results.** Select **Baseline** and **Top 3**. The top three contain the expired 60-day policy, the current 30-day policy, and a shipping passage. Ask learners to mark which of those results counts. The current policy counts. The expired policy discusses the same topic, but the label here calls for the current policy. The clearance rule is missing.

- **Hit@3.** Did we find at least one expected passage? Yes.
- **Precision@3.** How many of the three results count? `1 ÷ 3 ≈ 33.33%`.
- **Recall@3.** How many of the two expected passages did we find? `1 ÷ 2 = 50%`.

Point to the two different denominators. In this example retrieval found part of the evidence and the answer inherited that gap. Set **Top 2**, then go back to **Top 3**. The third search result adds a shipping passage. Recall stays at 50% while precision drops from 50% to about 33.33%. Keep **Baseline** and **Top 3** for the Colab run. [Ranked retrieval evaluation](https://nlp.stanford.edu/IR-book/html/htmledition/evaluation-of-ranked-retrieval-results-1.html)

**Use Colab stop 2.** Run **Score the retriever**. Find the clearance row and compare the expected passage IDs to the ranked IDs. Point to the precision and recall you just worked out. Scan the other rows to show that each question has its own expected evidence. Return to the visual for **Quiz 3** on retrieval. [Return to the browser after Colab](https://sharanharsoor.github.io/ml-learning-lab/ai-eval-observability/#retrieval)

**Hand off.** “We can measure what the search returned. After the break, we’ll see what actually went into the model on the answer that said 60 days.”

## 1:05–1:15 · Break

Leave the lesson tab ready at the trace section and keep Colab open. If the runtime disconnects, rerun **Setup** and resume at the next Colab stop.

## 1:15–1:40 · Follow the failed request

[Open the trace comparison](https://sharanharsoor.github.io/ml-learning-lab/ai-eval-observability/#traces)

**Ask before opening the trace.** “Two customers each got the same wrong 60-day answer. Does that mean both failures need the same fix?” Take a guess. Open the retrieval and generation steps in sequence to show why the answer alone leaves the cause open.

**Name the parts as you click.** A **trace** shows the journey of one request. A **span** records one operation inside it, such as searching the policy index or generating text. Open **Search results**, **Context sent to the model**, and **Model answer** in order. Read the IDs and snippets at each relevant step. Which documents the search found and which reached the model are two separate questions. [OpenTelemetry traces](https://opentelemetry.io/docs/concepts/signals/traces/) · [Opik tracing concepts](https://www.comet.com/docs/opik/tracing/concepts)

1. **Expired policy in the model input.** Read the 60-day version in the context. The answer faithfully reflects that text while giving the customer the wrong deadline. The search found the current version at rank two, but only the expired version reached the model. Investigate how the app selects what goes into the prompt. A fix could use the policy version or effective date at selection time.
2. **Current policy in the model input.** Read the 30-day clause in the context. The same 60-day answer now contradicts the evidence the model received. Start with the generation step and inspect the prompt, how the context is formatted, and how the answer is checked. The trace narrows the investigation to the request path we can see.

**After teaching.** Use **Quiz 4** on traces. After the vote, ask a learner who chose the right step to name what they saw in the trace that led them there. Review the other trace again if the room confuses groundedness with business correctness.

**Hand off.** “We have an idea of where the failure surfaced. How do we check that a revision helps this customer and preserves answers that were already right?”

## 1:40–2:05 · Verify the fix and watch production

[Open the before-and-after comparison](https://sharanharsoor.github.io/ml-learning-lab/ai-eval-observability/#verify-fix) · [Open the production example](https://sharanharsoor.github.io/ml-learning-lab/ai-eval-observability/#monitor)

**Ask before running.** “We fixed the 45-day answer. What else would you want to see pass before deciding to release?” Take examples such as a customer within the window or one whose order date is missing.

**Use Colab stop 3.** Run **Verify the fix**. Compare the same four cases in the same order. Point to the late return and clearance rows going from fail to pass. Read the 10-day and missing-date rows to confirm they still pass. Compute `4 ÷ 4 = 100%` on this four-case teaching set and compare it with the earlier `2 ÷ 4 = 50%`. Back in the browser, select **Reveal before and after**. Save the original failing input and its correct expected outcome as a **regression test**. For a production release, repeat the comparison on a larger, representative suite, including any critical cases your release criteria require. [Return to the lesson after Colab](https://sharanharsoor.github.io/ml-learning-lab/ai-eval-observability/#verify-fix)

**Read the production example.** The request took **320 ms**, returned **HTTP 200**, and gave the wrong deadline. The response time and status describe how the service handled the request. The quality check tells us how it answered. Open **What would a team monitor over time?** to show where error rate and cost fit, then read **Turn an incident into an eval**. Capture the question, check the authoritative evidence with a human reviewer, and record what the app should have said. [Continuous evaluation for Q&A over documents](https://developers.openai.com/api/docs/guides/evaluation-best-practices#example-qa-over-docs)

**After teaching.** Use **Quiz 5** on a production request that completed with the wrong answer.

**Hand off.** “Before a release, we check known cases. After launch, monitoring helps us find new cases to bring back into the suite.”

## 2:05–2:30 · Transfer question and Q&A

**Try one case as a class.** Use **Try a new case** in the production section. A customer asks about a final-sale item, and the model receives only the standard deadline. Ask what evidence the test should require and what step to inspect first. Give learners a minute to write a short reason before you open **Check your reasoning**. The test should expect the final-sale rule as evidence and the correct eligibility decision. Inspect both the search results and the selected context to see where the passage dropped out.

**Close in three sentences.** “The eval tells us what failed the check. The trace shows what happened during that request. The regression test helps us catch the same failure in a later version.”

Use the remaining time for questions. To revisit a result, open the matching lesson section before reaching for Colab. Leave learners with the teaching page and notebook links.

## Quiz copy for the live polls

### Quiz 1 · Score one answer

The policy gives customers 30 days from delivery. Answer A says “within 30 days of delivery.” Answer B says “up to 30 days after it arrives.” Which answers pass the deadline check?

- A. Only Answer A
- B. Only Answer B
- C. Both answers
- D. Neither answer

**Answer.** C. Both answers

**Explanation.** Both preserve the same deadline and starting point. A deadline check should accept the two phrasings because they communicate the same policy.

### Quiz 2 · Compare the two runs

We compare the pass rates of two versions of the return chatbot. Which setup makes the comparison fair?

- A. Run the same cases with the same scoring rules on both versions
- B. Give the revised version simpler questions and keep the rules
- C. Use the same cases but let each version choose its own scoring rules
- D. Compare the baseline pass rate with the revised version’s response time

**Answer.** A. Run the same cases with the same scoring rules on both versions

**Explanation.** Run both versions on the same cases and score them the same way. Differences then reflect the behavior of the versions on those cases, with the rest of the test setup held fixed.

### Quiz 3 · Score the retriever

A question needs two current policy passages. The first three search results include one of them. What is Recall@3?

- A. 1 ÷ 3, about 33%
- B. 1 ÷ 2, or 50%
- C. 2 ÷ 3, about 67%
- D. 3 ÷ 3, or 100%

**Answer.** B. 1 ÷ 2, or 50%

**Explanation.** Recall asks how many of the needed passages we found. We found one of the two. Dividing one by three gives Precision@3, the share of returned results that met the evidence requirement.

### Quiz 4 · Follow the failed request

The trace shows the model received the current 30-day policy. It still told the customer they had 60 days. Which step would you investigate first?

- A. The search that found the current policy
- B. The timing measurement for the request
- C. The scorer that flagged the wrong answer
- D. The prompt and generation step

**Answer.** D. The prompt and generation step

**Explanation.** The correct evidence reached the model. Start by checking the prompt and how the model used that evidence. The trace narrows the investigation to a step.

### Quiz 5 · Watch production

A live request completes quickly and shows no service error, but the answer gives the wrong return deadline. What should the team do with this case?

- A. Mark the answer correct because the request completed
- B. Measure only the time it took to search for the policy
- C. Review the trace and add the verified case to the eval set
- D. Change the expected deadline to match the chatbot’s answer

**Answer.** C. Review the trace and add the verified case to the eval set

**Explanation.** Service health and answer quality measure different things. Verify the policy, inspect what happened in this request, and add a case with the correct expected behavior so future versions can be checked.

## If learners ask

- **Can we grade a free-text answer with `'30' in answer`?** Try “You have 60 days, though other items have 30.” A substring match can pass the wrong policy claim. For hard business facts, check a clearly defined field or use an extraction step you have tested. For clarity and relevance, use a rubric and compare a sample of automated grades with human judgments.
- **Can we evaluate retrieval without labeled passages?** A person or a judge can review how useful the passages are. To report recall against a ground truth, first define what relevant evidence ought to be found and build a set of questions whose expected passages you can label. [Retrieval and document retrieval evaluators](https://learn.microsoft.com/en-us/azure/foundry/concepts/evaluation-evaluators/rag-evaluators)
- **Where do BLEU, ROUGE, and BERTScore fit?** They compare a generated answer with reference text. BLEU and ROUGE use forms of text overlap. BERTScore compares tokens using contextual representations. If a return answer says the wrong deadline, inspect that specific fact and the policy evidence alongside any similarity score.
- **How would the exercise fit a real tracing tool?** Show the same request, retrieval span, generation span, and feedback in the tool. Keep the policy text, score, and trace IDs available in your test environment. The class browser trace demonstrates these ideas with saved teaching data.

The opening chat prompt is based on the practice of eliciting prior knowledge. The post-teaching votes adapt short concept questions and learner explanations to the chat format. [Carnegie Mellon on prior knowledge](https://www.cmu.edu/teaching/designteach/teach/priorknowledge.html) · [Harvard Peer Instruction](https://mazur.harvard.edu/publications/peer-instruction-ten-years-experience-and-results)

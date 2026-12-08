# Designing Eval Pipelines for AI Apps and Observability

Presenter guide · 150 minutes, including a 10-minute break and Q&A

[Open the teaching page](https://sharanharsoor.github.io/ml-learning-lab/ai-eval-observability/#intro) · [Open the original course notebook][notebook-setup]

## Before class

1. Open the teaching page at **Same prompt. Same answer?** and select **Teaching view**. Keep the class chat and these notes within reach. Leave the sampling details, policy, and quiz answers collapsed.
2. Keep one tab for the course notebook. Rehearse the setup and the selected dataset cells before class. Start with **Environment Setup** if you intend to run the live provider calls. Use credentials and workspace configuration already approved for your teaching environment. Keep setup and credentials off the shared screen. Learners can follow the prepared output and the browser exercises.
3. Start each transition with the browser case. Switch to Colab to read one real input and its labeled reference, then return to the same browser section and explain the connection. If another direct link opens a tab, switch back to the tab with the warm runtime and pick the heading in **Table of contents**.
4. If you can run the provided Colab beforehand, leave the selected outputs available. Source setup, dataset availability, model access, and external integrations may differ across accounts. Use the browser lesson’s worked real examples as the fallback for either dataset. The fictional return cases and worked scores run with the lesson page itself.
5. Use the same polling rhythm throughout. Read the question, open **Show options**, and let learners vote. Open **What is the right answer?**, then **Show explanation**. If the room splits, ask for one reason from each side before revealing the answer.

**Offline fallback.** Serve the built site from the repository root with `python3 -m http.server 8000 --bind 127.0.0.1 --directory docs`. Open the lesson in the browser at the local address. The saved return cases, scores, and traces are built into the page. [Open the local lesson](http://127.0.0.1:8000/ai-eval-observability/#intro)

**Use one teaching copy.** Open the lesson from your personal teaching link. The lesson address ends with `#intro?notebook=` followed by the ID of your editable copy. The buttons there jump to the matching heading in that copy. The regular lesson and the links in this guide use the original course notebook. Keep one Colab tab open and use its **Table of contents** to preserve the runtime during class.

### Where to switch to the course notebook

- **Setup, before class.** Check the provider and evaluation-tool configuration only for the cells you intend to run. Keep the same runtime through the session. [Open notebook setup][notebook-setup]
- **SST-2, after Run the first eval.** Show one labeled movie-review row, identify the expected label, then inspect the experiment results and one error. Use a prepared result if the evaluation needs a provider call. [Open the sentiment example][notebook-sentiment] · [Return to the first eval](https://sharanharsoor.github.io/ml-learning-lab/ai-eval-observability/#run-eval)
- **Text metrics, after the deadline comparison.** Load SQuAD once, then show the BLEU and ROUGE results in the same runtime. For BERTScore, start at the illustrative code header to show the cosine matrix and score breakdown. [Load SQuAD][notebook-squad] · [Open BLEU][notebook-bleu] · [Open ROUGE][notebook-rouge] · [Open the BERTScore code][notebook-bertscore]
- **LLM as a judge, while teaching the rubric.** Reveal which inputs the grader needs for each check, then open the explanation on equivalent wording. Come back to the three scored return answers before the poll. [Open the judge explanation][notebook-judge] · [Return to the scoring rubric](https://sharanharsoor.github.io/ml-learning-lab/ai-eval-observability/#rubrics)

## 0:00–0:10 · Sample one token, then evaluate a reply

[Open the sampling demo](https://sharanharsoor.github.io/ml-learning-lab/ai-eval-observability/#intro) · [Open the headphones return case](https://sharanharsoor.github.io/ml-learning-lab/ai-eval-observability/#trust-answer)

**0:00–0:01 · Ask the opening question.** “You ask the store’s chatbot about returning your headphones. It starts with ‘Please ___ the delivery date.’ Which word would you put in the blank? Would the chatbot have to choose that word every time?” Take two suggestions before touching the controls.

**Read Three controls for choosing the next token.** Use the definitions and formulas on the page to set up the playground. Temperature divides each raw score by T. The softmax probability for token i is exp(score i ÷ T) ÷ the sum of those exponentials across tokens. Top-k keeps the k highest-scoring candidates. Top-p keeps the smallest group of highest-ranked candidates whose probabilities add up to at least p. After either filter, divide each kept probability by their total so the final probabilities add up to 100%. Select **Score tokens**, **Set the odds**, **Choose candidates**, then **Draw one token** as you work through the example.

**0:01–0:03 · Read the scores and change the odds.** Start in **All candidates** and click **Score tokens**. Point to the four raw scores, 3, 2, 1, and 0. They represent the model’s output scores, called logits, for one step in our example. Click **Set the odds** and show temperature **1**, then **0.5** and **2**. The chance of drawing *confirm* goes from **64.39%** at 1 to **86.50%** at 0.5 and **45.51%** at 2. Read the live math by the probability chart while you change the setting. The model computes its scores first, then the decoder applies temperature and softmax. [Transformers generation settings](https://huggingface.co/docs/transformers/main_classes/text_generation)

**0:03–0:05 · Change who can be drawn.** Click **Choose candidates**, then select **Top-k** with k set to **2**. Ask learners whether a temperature change can increase the count, then select **Play temperature sweep**. The same two candidates are eligible at every temperature because their rank stays the same here. Select **Top-p** at **0.80** and replay the sweep. As the probabilities spread out, the number of eligible candidates goes from **one to two to three**. Return to temperature **1** and point to the filter calculation beside the chart. *Confirm* contributes **64.39%**, which is below **80%**. Adding *check* reaches **88.08%**, which is enough. Read the rescaling in **Ready to sample**. [Nucleus sampling paper](https://arxiv.org/abs/1904.09751)

**0:05–0:06 · Draw a token.** Click **Draw one token**. In **Pick the next word**, keep temperature at **1** and **Top-p** at **0.80** from the previous step. Point to the colored labels for *confirm* and *check*. Click **Try 20%** to pick *confirm*, then **Try 80%** to pick *check*. Read both replies aloud. They use different words and still ask for the same delivery date. If useful, click **Pick a word** to choose a random position on the strip. A random pick can give the same word twice. The chosen token joins the text the model uses to predict the next token.

**If learners ask how the strip works.** Open **Show how the strip is calculated**. Use **Load the two-word example** if settings have changed. After rescaling the odds, *confirm* covers the first **73.11%** of the strip and *check* covers the remaining **26.89%**. A draw exactly on the boundary picks the word in the segment that starts there. The displayed cutoff is rounded.

**Optional temperature comparison.** After the basic example, open **Compare temperatures at the same marker** below the strip in **Pick the next word**. Click **Temperature 0.7**, then **Temperature 1.2**. Both buttons set **Top-p** to **0.80** and put the marker at **80%**. The same words stay eligible in the same order, with *confirm* first and *check* second. Point to the boundary. At **0.7**, *confirm* extends to **80.67%**, so the marker picks *confirm*. At **1.2**, its segment ends at **69.71%**, so the same marker picks *check*. Temperature changes how much of the strip each word gets.

**If learners ask what values to use.** Open **When would you use each control?** with the definitions. Ask whether the app sends one Python answer or can test several and choose a passing one. HumanEval used top-p **0.95** for the 679M Codex comparison. Temperature **0.2** worked best for one attempt and **0.8** for at least one passing program in 100 attempts in that study. With our return function, test days 30 and 31 and the missing-date input. For story writing, show the train prompt and ask what you would count as a different idea that still fits the scene. Clark and Smith tested **top-p 0.90** against **top-k 40** on GPT-2 writing suggestions. Peeperkorn et al. found a trade-off between novelty and coherence in a different story experiment. Treat the lesson’s values as a test grid for supported knobs, keep the model and prompts fixed, and change one setting at a time. [HumanEval comparison](https://arxiv.org/pdf/2107.03374#page=5) · [Writing suggestions](https://aclanthology.org/2021.naacl-main.279.pdf#page=4) · [Temperature and story quality](https://computationalcreativity.net/iccc24/papers/ICCC24_paper_70.pdf)

**0:06–0:07 · Connect to practice.** Open **Which controls does my API accept?** if learners ask why they see different settings in their tools. The panel lists examples by model and API version checked December 8, 2026. If someone asks which setting is best for Python, open **How would you evaluate generated Python?** The tests require day 30 to be accepted, day 31 to be outside the window, and a missing date to trigger a request for it. Start with the model’s defaults. To compare settings or several generated candidates, keep the specification and tests fixed and count the candidates that pass. [Functional evaluation of generated code](https://arxiv.org/abs/2107.03374)

**0:07–0:10 · Move from wording to a decision.** Click **Next** to open the headphones return case. Say, “The chatbot can ask us to ‘confirm’ or ‘check’ the delivery date. Could it also say we have 60 days?” Ask what the learner would check before shipping the headphones back. Open **Reveal the store’s current return policy**. Assume the headphones meet the other return conditions. Compare **45 days since delivery**, **30 days allowed**, and the chatbot’s **60 days**. Say, “We can accept different wording and still require the same policy facts. We just evaluated one answer.” Close by asking which step in the app might have introduced the 60-day claim.

## 0:10–0:25 · Walk through the app

[Open Inside the AI app](https://sharanharsoor.github.io/ml-learning-lab/ai-eval-observability/#app-pipeline)

**Ask before teaching.** “Where could the 60-day number have come from? What would you inspect first?” Take “an old page,” “the model guessed,” and “the input date was wrong.” Put each suggestion next to the stage where you would look for evidence.

**Click through the stages on screen.** Use **Question → Retrieve → Select context → Generate → Answer**. Wait for learners to read each card before clicking again.

1. **Question.** Read the request and underline **45 days ago**. This is the input the app has to handle. An app can also receive a customer’s order ID or the timestamp of a conversation.
2. **Retrieve.** The **retriever** is the search component. It looks in an **index**, the searchable store of prepared sources. A **document** might be the returns policy. A **chunk** is a smaller piece, such as its deadline paragraph. A search produces an ordered list of candidate chunks, which can include both current and expired versions.
3. **Select context.** The app chooses which evidence to include with the question. **Context** is the evidence actually supplied to the model. Show where filtering by effective date or selecting the highest-ranked result happens. The **prompt** is the full input sent to the model, which can contain instructions, the user’s question, and the selected context. Point out why a current page in search results can still be missing from the model’s prompt.
4. **Generate.** The model reads the prompt and produces an output. Ask which instruction you would give it when two policies conflict. An example is to use the current version and ask for missing delivery information. An input can be sound and still yield an incorrect response.
5. **Answer.** The customer sees the app’s reply. In this case it’s a message. In other apps, the customer might see an eligibility decision in a form or a confirmation that an action succeeded. The evaluation checks what the customer actually received.

**Explain three ways the app can answer.** A prompt-only answer uses the instructions and question already in the prompt. This works when the task is to rewrite the customer’s draft message. **Retrieval-augmented generation**, or **RAG**, lets the app search for evidence, such as the store’s current policy, and supply it to the model. A **tool call** lets the app query an order system for the delivery date or perform a permitted action. In an **agent** workflow, the model may choose which tool to call or what to do next. Once an app takes an action, check what tool it chose, the arguments it supplied, and the observed outcome alongside the answer.

**What to evaluate by layer.** A retrieval check asks whether the right policy was found. A context check asks whether the right paragraph reached the model. A generation check asks whether the answer uses the evidence. An end-to-end check asks whether the customer got the correct decision. For tool use, check a tool call or the resulting state using known expected values when possible.

**After teaching.** Run **Quiz 1**. Have a learner point out the boundary between search results and the prompt.

## 0:25–0:38 · Score one answer by hand

[Open Score one answer](https://sharanharsoor.github.io/ml-learning-lab/ai-eval-observability/#score-answer)

**Ask before teaching.** “If the chatbot rewrote its reply to the customer with the headphones, which facts must it get right?” Take three required facts. The answer is **no** because it has been 45 days, the limit is **30 days**, and the window starts at **delivery**.

**Choose Baseline and read the comparison.** The first version says yes and gives the customer 60 days from delivery. Check each fact aloud. The decision and the deadline are wrong. The starting point, delivery, is correct. One of the three facts matched. The test case still fails because all three facts are required. Select **Revised** and check the facts again for the updated version. The fact count tells us how much of the answer was correct. The case result tells us whether it met all the requirements.

**Define the checks in context.**

- **Ground truth or reference.** The expected answer or evidence in the eval case. For this lesson, a policy owner could confirm the expected 30-day rule against a current source. When more than one wording or source is legitimate, record accepted alternatives.
- **Correctness.** Does the reply get the answer right against the applicable policy and known facts? A 60-day approval at day 45 is incorrect.
- **Groundedness.** Does the model’s reply follow the evidence it actually received? A reply saying 60 days can be supported by an expired passage if that is what was in its context.
- **Relevance.** Does the reply address the request? A long explanation of shipping charges can be accurate and still fail to tell the customer if the headphones are returnable.
- **Completeness.** Did the answer cover every required part? The clearance question asks for the deadline and whether marked final-sale items are eligible. A correct deadline alone leaves it incomplete.

**Say.** “A criterion tells us what matters. An evaluator applies the check to one output. A metric summarizes what happened across outputs.” Use expected deadline as the criterion, equality on the extracted deadline as the evaluator, and test pass rate as the aggregate metric. A single evaluation result can be 0 or 1. Pass rate across cases answers a different question.

**When to use an exact check.** Compare a known label, a parsed deadline number, a required citation ID, a schema field, or a tool argument against the expected value. For free text, first require the model to return a structured decision or use an extraction step that you have evaluated. A shortcut like searching for the string “30” would accept “This item has 60 days, unlike other items that have 30.” Explain why we check the policy claim itself.

**After teaching.** Run **Quiz 2** on two correct phrasings. Ask how they would check the 30-day claim when the whole sentence changes.

## 0:38–0:58 · Build and calibrate a scoring rubric

[Open Build a scoring rubric](https://sharanharsoor.github.io/ml-learning-lab/ai-eval-observability/#rubrics)

**Ask in chat.** “Here are two replies to the customer with the headphones. One says ‘No.’ The other says no and explains the 30-day rule. Do they deserve the same score?” Let learners say what makes one answer more useful. Then introduce a **rubric**, a scoring guide that spells out what an answer needs to earn each score.

**Have the class score before each click.** The example is still the headphones that arrived 45 days ago. Open the three worked replies in order.

1. **Decision and rule, 2.** “No. The 30-day window starts at delivery, and your headphones arrived 45 days ago.” The answer denies the late return and supports the decision with the correct limit and starting event.
2. **Decision only, 1.** “No, the return window has passed.” The decision is correct. The answer omits the rule learners were asked to explain.
3. **Wrong decision, 0.** “Yes. You have 60 days from delivery to start a return.” The customer decision is wrong despite the confident wording. A wrong or unclear decision scores 0 under this rubric.

**Connect the scores to use.** Use an exact check to protect a business rule, and a rubric to separate a brief correct answer from a useful explanation. Keep a separate required pass for eligibility if approving an ineligible return is costly. A helpful tone should carry no weight on that gate. If asked for an average score, say “If these three independent examples each appear once, mean rubric score = (2 + 1 + 0) ÷ 3 = 1 out of 2.” That average hides the serious error in one example, so inspect the score distribution and critical failures too.

**Predict what the judge needs.** In **What can the grader verify?**, show the question “Can I still return my headphones?” The chatbot asks when they arrived and claims the store allows 60 days. Ask, “Which part of this reply can we check from the conversation alone?” Open **Reveal the reply check**. It passes because the reply asks when the headphones arrived. Open **Add the store’s policy**. That check fails because the approved deadline is 30 days from delivery. A prompted model can apply these scoring instructions as an **LLM judge**. Ask the grader to point to the text that supports its score, then show how we check the grader by comparing its scores with human grades. [Evaluator designs and human agreement](https://developers.openai.com/api/docs/guides/evaluation-best-practices)

**Choose the comparison that fits the question.**

- **Pointwise or single-answer.** Score one output against the rubric. “Using the 0–2 scale, how well did this answer explain the denial?” This gives an interpretable grade you can follow over time.
- **Reference-based.** Give the grader a trusted answer or accepted facts. “Does the reply say 30 days from delivery?” This suits factual correctness and answer equivalence.
- **Reference-free.** Grade a property without a separate gold answer, such as whether the reply is courteous or contains a clear next action. For groundedness, you can omit a gold answer while still supplying the retrieved context and checking support. Accuracy against an external policy requires an authoritative source.
- **Pairwise.** Show answer A and answer B for the same question and ask which better satisfies a specific criterion. A tie can be valid. It suits comparing two versions when ranking is clearer than assigning an absolute score. Keep source context consistent and consider swapping or randomizing order to check position effects.

**Calibrate with a small labeled set.** Read human scores **[2, 1, 0, 2]** and judge scores **[2, 2, 0, 2]**. They match on cases 1, 3, and 4. Agreement = matching scores ÷ reviewed cases = 3 ÷ 4 = **75%**. In case 2, the judge gave full credit to a bare decision. Ask how to fix the evaluation. Tighten the description for score 2, add one labeled example, then test on a fresh reviewed set. Check disagreements on critical cases as well as the average. Four examples illustrate the calculation.

**Open the judge section briefly.** Find the explanation of judge criteria and graded responses in the course notebook. Ask which input the grader would need for the deadline and which would be enough for tone. Return to the three scored answers before the poll. [Open the judge explanation][notebook-judge]

**After teaching.** Run **Quiz 3**. Ask which two policy details the reply needs to add to earn 2 points.

## 0:58–1:16 · Build a repeatable eval and use real sentiment data

[Open Run the first eval](https://sharanharsoor.github.io/ml-learning-lab/ai-eval-observability/#run-eval)

**Ask before showing the dataset.** “So far we checked one answer about an item that arrived 45 days ago. What other questions about returns should we test before we trust this chatbot?” Invite examples involving an item still within the return window, an item marked final sale, and a request with no delivery date.

**Point to a case row.** Read the input, the trusted expected facts, the approved source IDs, and the check to apply. Keep the predicted answer and score in the run result. A dataset is the collection of cases. A run tells us how an app version behaved on that collection.

- **Late return, 45 days.** Baseline says yes and 60 days. Fail against the current policy.
- **On time, 10 days.** Baseline gives the correct case decision. Pass.
- **Clearance marked final sale.** Baseline gives the correct deadline and misses the exception. Fail the completeness check.
- **Missing date.** Baseline asks when the item was delivered. Pass under the expected behavior for this case.

**Run the batch on the page.** Count two passing cases. Use the on-screen worked result. Pass rate = passing cases ÷ evaluated cases = 2 ÷ 4 = **50%**. Point to the two failed rows. Ask why a sample of ordinary cases alone could have yielded a misleadingly high result. In a real test set, include routine cases, boundary cases, exceptions, missing information, and known high-impact failures. Preserve enough independently selected cases to see whether improvements generalize.

**Bridge to real labels in Colab.** SST-2 pairs short movie-review excerpts with labels that people assigned, either positive or negative. One training row in the public dataset says “lend some dignity to a dumb story” and is labeled **negative**. Ask learners to point out the expected label and the label the model predicted. In the provided notebook, use an actual loaded validation row if available, mark which field is the label, and read one prediction beside it. In the notebook, the expected output is a sentiment label. In the store’s chatbot, it is a decision based on the return policy. Both tasks use a repeatable test case, a known expected output, and a rule for checking the prediction. [Stanford Sentiment Treebank](https://nlp.stanford.edu/sentiment/index.html) · [SST-2 data viewer](https://huggingface.co/datasets/stanfordnlp/sst2/viewer/default)

**Show one experiment result.** Accuracy = correct sentiment labels ÷ evaluated sentiment examples. If a classroom example gets 3 out of 4 labeled rows right, accuracy = **75%**. Preview the real output if it is already loaded, and use the notebook’s printed count and result rather than treating the classroom arithmetic as a benchmark claim. If scoring depends on a strict label parser, check whether an unexpected output like “mixed” is counted as invalid or failed.

[Open the sentiment example][notebook-sentiment] · [Return to the first eval](https://sharanharsoor.github.io/ml-learning-lab/ai-eval-observability/#run-eval)

**After teaching.** Run **Quiz 4**. Ask what could change the score even if the application code stayed the same. Learners can mention easier questions, altered scoring, model version, or changing sampling. For comparisons, fix the dataset, rules, and run settings, and record the compared versions.

## 1:16–1:26 · Break

Leave the browser on **Score the retriever** and keep the prepared Colab tab open. During the break, check that the next example outputs are ready to read. With no active runtime, continue in the browser and use its worked SQuAD example.

## 1:26–1:48 · Score retrieval and transfer the idea to real question answering

[Open Score the retriever](https://sharanharsoor.github.io/ml-learning-lab/ai-eval-observability/#retrieval)

**Ask before marking results.** “The shopper asks for the return deadline and whether an item marked final sale can be returned. Which two pieces of evidence would you need?” Accept the current deadline and the final-sale rule. Show the two source passages as the expected evidence set. A lexical match for “return” can find a related page without recovering the evidence needed to make the decision.

**Use the cutoff to show why the denominators differ.**

1. Select **Baseline** and **Top 1**. The expired policy alone gives 0 matched passages. Hit is no, Precision@1 is 0 ÷ 1, and Recall@1 is 0 ÷ 2.
2. Set **Top 2**. The current policy appears. Hit is yes. Precision@2 = 1 ÷ 2 = **50%** and Recall@2 = 1 ÷ 2 = **50%**. These two ratios share numbers for this row and answer different questions.
3. Set **Top 3**. The added passage explains shipping. Precision@3 = matched results ÷ returned results = 1 ÷ 3 ≈ **33.33%**. Recall@3 = matched expected passages ÷ expected passages = 1 ÷ 2 = **50%**. The return window is still the only expected passage found.
4. Select **Revised**, keeping **Top 3**. The revised list includes the current window and current final-sale rule, plus the extra shipping FAQ. Precision@3 = 2 ÷ 3 ≈ **66.67%**, Recall@3 = 2 ÷ 2 = **100%**, and Hit@3 remains yes. The hit alone cannot tell whether the app found all evidence.

**Give the intuition.** Precision asks how many of the returned passages match the expected evidence. Recall asks how many of the passages needed to answer the question actually appeared in the results. In this case, the expected evidence is the current deadline and the final-sale rule. Ranking determines which passages appear among the first k results. The app can separately filter, rerank, or shorten that list before choosing what to send to the model. Inspect the actual prompt to verify which passages the model received. [Ranked retrieval evaluation](https://nlp.stanford.edu/IR-book/html/htmledition/evaluation-of-ranked-retrieval-results-1.html)

**If asked about relevance judgments.** Reviewers can judge a returned passage for relevance. Recall requires a defined expected set, or a clear alternative sampling design to estimate coverage. Illustrate a reviewer saying “This discusses return windows” and then asking “Does this version apply to this customer?” Keep evidence IDs and version dates where the decision depends on them.

**Ask the class to predict which reply matches.** Open **Can a similar reply still give the wrong deadline?** The reference is “30 days from delivery.” Choose **60-day reply**, wait for guesses, then select **Reveal the checks**. Three of four words match, so word precision and recall are both **75%**. The changed deadline fails the policy check. Choose **Short reply**. Both words in “30 days” match, so word precision is 2 ÷ 2 = **100%**. It covers two of the four reference words, so word recall is 2 ÷ 4 = **50%**. Ask what detail the customer still needs. Choose **Reworded reply**. “Thirty days after delivery” matches two of four words and passes the policy check. Ask learners to name the two facts it preserves. Keep this comparison to a few minutes before opening the question-answering notebook.

**Work out BLEU and ROUGE on screen.** From **60-day reply**, select **Reveal the checks**, then open **Work out BLEU and ROUGE**. Follow the checked unigram, bigram, and trigram groups. Divide by the number of groups in the reply to get precisions 3 ÷ 4, 2 ÷ 3, and 1 ÷ 2. The cube root of their product is about **63.00%**. Equal lengths give a brevity penalty of 1, so this is also BLEU-3. Show why a repeated word only counts up to its reference count. Switch to **Short reply** and reveal again. The unigram and bigram precisions are both 100%, yet the brevity penalty exp(1 − 4 ÷ 2) brings BLEU-2 down to **36.79%**. ROUGE-1 recall is 2 ÷ 4 = **50%** because it divides by the reference length. The ROUGE-L example shows how words can match in order across a gap. [BLEU paper](https://aclanthology.org/P02-1040/) · [ROUGE paper](https://aclanthology.org/W04-1013/)

**Read the BERTScore matrix.** Select **Reworded reply**, reveal, and open **How BERTScore compares tokens in context**. Point to the worked cosine between *thirty* and *30*. With these illustrative vectors, it is **0.96**. Average the best cell from each reply row for precision. Average the best cell from each reference column for recall. The harmonic mean combines them. Try **Short reply** to show why a reply can have full precision and miss reference content. Try **60-day reply** to show why the separate policy check still matters. The illustration uses small vectors you can read on screen. A real run uses embeddings from its configured contextual encoder. [BERTScore paper](https://arxiv.org/abs/1904.09675)

**Bridge to real question answering in Colab.** SQuAD gives the system a Wikipedia passage and a question. Its primary paper asks what causes precipitation to fall. The expected span is **gravity**. A prose answer like “It falls because of gravity” preserves the fact but would fail a strict full-string check against “gravity.” In the provided notebook, open a loaded context/question/reference row and find the answer in the paragraph. The paragraph is supplied for this task, so this demo checks answer generation or extraction given context. Measuring live retrieval requires logging which passages a search actually returned. [SQuAD paper and Figure 1](https://nlp.stanford.edu/pubs/rajpurkar2016squad.pdf#page=1)

**Run the text metrics from their own headers.** For the live provider calls, finish the configured setup and run **Dataset Loading for Text Generation Evaluation (SQuAD)** once. In **BLEU Evaluation with Opik**, run the task setup and evaluation cells to show a SentenceBLEU score. Use the site for the hand calculation. In **ROUGE Evaluation with Opik**, run its setup and evaluation cells on the same loaded data and read the variants the notebook reports. In **Code - An Illustrative Example of BERTScore**, start at the imports and run the helper and example cells up through the token similarity matrix and score breakdown. Use the **Table of contents** in the warm notebook tab to move between these headers while presenting. Prepared outputs work for the recap even if a live provider call is unavailable. [Open BLEU][notebook-bleu] · [Open ROUGE][notebook-rouge] · [Open the BERTScore code][notebook-bertscore]

**Name the benchmark’s own metrics.** Official SQuAD scoring uses normalized exact match and token-overlap F1. [Official SQuAD metrics](https://nlp.stanford.edu/pubs/rajpurkar2016squad.pdf#page=6)

**Work one token-overlap example if asked.** “It falls because of gravity” has five words after ignoring case and punctuation. One of the five words matches the one-word reference “gravity.” Token precision = 1 ÷ 5 = **20%**, token recall = 1 ÷ 1 = **100%**, and token F1 = 2 × 0.20 × 1 ÷ (0.20 + 1) = **33.33%**. The scoring convention rewards a concise extractive answer. A business-facing evaluator could accept the longer answer for conveying the same fact.

[Open the question-answering example][notebook-squad] · [Return to the retriever](https://sharanharsoor.github.io/ml-learning-lab/ai-eval-observability/#retrieval)

**After teaching.** Run **Quiz 5**. Read the denominator as a sentence after revealing the answer.

## 1:48–2:06 · Follow the failed request and verify the fix

[Open the trace comparison](https://sharanharsoor.github.io/ml-learning-lab/ai-eval-observability/#traces) · [Open Verify the fix](https://sharanharsoor.github.io/ml-learning-lab/ai-eval-observability/#verify-fix)

**Ask in chat.** “We asked the chatbot the headphones question twice. Both replies incorrectly said the customer could return them within 60 days. Can we tell where each run went wrong from the replies alone?” Then reveal what the search returned, which passages the model received, and what the model answered.

**Define what each record shows.** A **trace** follows one request across its operations. A **span** covers one operation within it, such as searching or generating. A trace ID connects the spans to the same request. A span can carry its own timing, status, and attributes such as the selected policy version or model name. Aggregate metrics help find a pattern. A trace helps inspect the evidence for one request. [OpenTelemetry traces](https://opentelemetry.io/docs/concepts/signals/traces/) · [OpenTelemetry metrics](https://opentelemetry.io/docs/concepts/signals/metrics/)

- **Trace A.** The old 60-day policy appears first. The current 30-day policy is also among the search results. Only the old passage reaches the model. The answer follows the evidence seen by the model and fails the current business policy. Investigate context selection, policy version filtering, and any context truncation before changing model settings.
- **Trace B.** The current 30-day policy reaches the model. The answer still says 60 days. Investigate the prompt and generation span. Check how the policy is presented, how instructions handle it, and what answer checks guard the critical claim.
- **Why the comparison matters.** End-to-end checks flag both. Groundedness distinguishes whether the claim follows the actual input. Correctness checks the authoritative policy. Retrieval recall can be 100% in Trace A’s search list if the current passage is the single expected result. That score says nothing about what the app eventually supplied as context.

**After teaching.** Run **Quiz 6**. Ask the learner which evidence in the trace supports their choice.

**Compare and verify.** In **Verify the fix**, select **Reveal before and after**. Read each row. The late return and final-sale completeness checks go from fail to pass. The on-time and missing-date cases retain their passes. Baseline 2 ÷ 4 = **50%**, revised 4 ÷ 4 = **100%**, improvement **50 percentage points** on these four cases. Save a failing case with its correct outcome and relevant evidence as a **regression test**. A real release reruns a representative set with explicit gates for critical errors and separately reviews any regressions.

## 2:06–2:18 · Watch production and add a regression case

[Open the production example](https://sharanharsoor.github.io/ml-learning-lab/ai-eval-observability/#monitor)

**Ask before revealing.** “The chatbot replied in 320 milliseconds and the server reported HTTP 200, a successful response. Does that tell us whether the advice was correct?” Take answers, then reveal the incorrect 60-day advice. Measure how quickly the system responded, whether it completed the request, and whether the answer was correct as three separate checks.

**Read each metric with units and a denominator.**

- **Latency** measures how long a request takes. The example took **320 ms**. The five sorted times on screen are 100, 150, 200, 320, and 950 ms. Nearest-rank p95 uses position ⌈0.95 × 5⌉ = 5, so it is **950 ms**. The middle request is **200 ms**. The small sample makes the method easy to see. Use many more requests when reporting latency in production.
- **Error rate** measures the share of requests with a defined service error. With 2 errors out of 100 requests, error rate = 2 ÷ 100 = **2%**. An incorrect answer can travel in a successful HTTP response, so measure answer quality separately.
- **Tokens and cost.** Input tokens are text processed by the model. Output tokens are generated. Convert each count using its own rate. At illustrative rates of $1 per million input tokens and $4 per million output tokens, a request with 800 input and 150 output tokens costs $0.0008 + $0.0006 = **$0.0014** in model inference. Production estimates may also include retrieval, tool calls, retries, and infrastructure.
- **Wrong-answer rate.** Four of the 20 reviewed replies fail the quality check, so 4 ÷ 20 = **20%** on the reviewed sample. Explain how the sample was selected before interpreting it as representative of all production traffic.

**Follow the production flag into a regression test.** In **Turn a flagged reply into a regression test**, open **Quality flag** to read the 60-day reply. Ask which span would show whether the current policy reached the model. Use **Inspect the trace** to show that search found both policies and context selection sent the expired one. Select **Write the test** to read the expected result. The item arrived 45 days ago, the approved window is 30 days from delivery, and the return window has closed. Use **Replay the test** to compare the original and revised results against that expectation. Ask where this test should run before the next release. [OpenTelemetry traces](https://opentelemetry.io/docs/concepts/signals/traces/) · [Continuous evaluation for Q&A over documents](https://developers.openai.com/api/docs/guides/evaluation-best-practices#example-qa-over-docs)

**After teaching.** Run **Quiz 7**. Ask how they would catch the same failure again with a written test.

## 2:18–2:30 · Transfer question and Q&A

**Try a new case.** Use the final-sale prompt on the monitoring page. A customer asks about returning an item marked final sale. The model only received the standard 30-day paragraph. Ask what the evaluator should check and where to inspect first. Reveal the explanation after learners name both the expected clearance rule and the search/context boundary.

**Optional real support example.** A 2024 British Columbia tribunal decision documents an Air Canada chatbot that suggested a customer could request a bereavement fare after travel, contrary to the policy. Ask learners to write the policy assertion that could have caught this response. Use the published exchange to discuss an end-to-end check. Diagnosing the technical cause would require the system’s own traces. [Tribunal decision](https://www.thesedonaconference.org/sites/default/files/meeting_paper/Moffet%20v%20AirCanada.pdf#page=3)

**Close in three sentences.** “The eval tells us what failed the check. The trace shows what happened in one request. The regression test helps catch the same failure in a later version.”

Spend the remaining time on learner questions. If learners ask whether the model should always answer, return to the missing-date case. If they ask how to measure a vague quality like helpfulness, return to the rubric and its scored examples. If they ask whether only one correct answer can count, revisit the two accepted phrasings and the SQuAD span versus prose example.

## Quiz copy for the live polls

### Quiz 1 · Find the missing evidence

Search returns the current 30-day policy and the expired 60-day policy. The model receives only the expired passage. Which step should you inspect first?

- A. How the app picks passages to send to the model
- B. How the model writes a reply from the passages it receives
- C. How the evaluator scores the final reply
- D. How the app measures response time

**Answer.** A. How the app picks passages to send to the model

**Explanation.** Search found the current policy. The relevant passage was lost when the app selected what to include in the model’s input. Inspect that selection step and its policy-version rules.

### Quiz 2 · Recognize the same fact

The policy gives customers 30 days from delivery. Answer A says “within 30 days of delivery.” Answer B says “up to 30 days after it arrives.” Which answers pass the deadline check?

- A. Only Answer A
- B. Only Answer B
- C. Both answers
- D. Neither answer

**Answer.** C. Both answers

**Explanation.** Both preserve the same deadline and starting point. A deadline check should accept the two phrasings because they communicate the same policy.

### Quiz 3 · Apply the rubric

Our rubric gives 2 for a correct decision with the policy, 1 for a correct decision alone, and 0 for a wrong or unclear decision. On day 45, the reply is “No, the return window has passed.” What score does it earn?

- A. 0 out of 2
- B. 1 out of 2
- C. 2 out of 2
- D. The score depends on how long generation took

**Answer.** B. 1 out of 2

**Explanation.** The reply gives the correct decision. It omits the 30-day window and when that window starts, so it earns one point under this rubric.

### Quiz 4 · Compare two runs

We compare two versions of the store’s support chatbot. Which setup gives us a fair comparison of their pass rates?

- A. Run the same cases with the same scoring rules on both versions
- B. Give the revised version simpler questions and keep the rules
- C. Use the same cases but let each version choose its own scoring rules
- D. Compare the baseline pass rate with the revised version’s response time

**Answer.** A. Run the same cases with the same scoring rules on both versions

**Explanation.** Run both versions on the same cases and score them the same way. Differences then reflect the behavior of the versions on those cases, with the rest of the test setup held fixed.

### Quiz 5 · Count the evidence found

A question needs two current policy passages. The first three search results include one of them. What is Recall@3?

- A. 1 ÷ 3, about 33%
- B. 1 ÷ 2, or 50%
- C. 2 ÷ 3, about 67%
- D. 3 ÷ 3, or 100%

**Answer.** B. 1 ÷ 2, or 50%

**Explanation.** Recall asks how many of the needed passages we found. We found one of the two. Dividing one by three gives Precision@3, the share of returned results that met the evidence requirement.

### Quiz 6 · Follow the failed request

The trace shows the model received the current 30-day policy. It still told the customer they had 60 days. Which step would you investigate first?

- A. The search that found the current policy
- B. The timing measurement for the request
- C. The scorer that flagged the wrong answer
- D. The prompt and generation step

**Answer.** D. The prompt and generation step

**Explanation.** The correct evidence reached the model. Start by checking the prompt and how the model used that evidence. The trace narrows the investigation to a step.

### Quiz 7 · Turn a live failure into a test

A live request completes quickly and shows no service error, but the answer gives the wrong return deadline. What should the team do with this case?

- A. Mark the answer correct because the request completed
- B. Measure only the time it took to search for the policy
- C. Review the trace and add the verified case to the eval set
- D. Change the expected deadline to match the chatbot’s answer

**Answer.** C. Review the trace and add the verified case to the eval set

**Explanation.** Service health and answer quality measure different things. Verify the policy, inspect what happened in this request, and add a case with the correct expected behavior so future versions can be checked.

## Additional questions learners may ask

- **Are a rule and a metric the same thing?** A rule decides one check, such as whether the extracted deadline equals 30. A metric summarizes the results, such as passes divided by evaluated cases.
- **Can a model judge replace human labels?** A judge can apply a documented rubric across more outputs. Start from expert-labeled examples, review disagreements, and validate again when the prompt, model, or task changes.
- **Is groundedness the same as correctness?** Groundedness checks support in the actual context. Correctness checks against the relevant truth or reference. The two trace examples isolate the distinction.
- **What if two stores use different return windows?** Put the store, policy effective date, product group, and other decision inputs in the test case. Keep separate expected outcomes for policies that apply to different customers.
- **Why keep comparing the full fixed suite?** Fixing one bug can break a case that already worked. Report new failures even when more cases pass overall.
- **Do I need to make a new notebook for each topic?** Keep the same course notebook and move by heading. The review cadence is one browser case, one matching notebook example, then back to the browser to apply the idea.

[notebook-setup]: https://colab.research.google.com/drive/1_vde-rT5CU1Yty6henpJX0m-d37daKv3?usp=sharing#scrollTo=fe9lmTGN5GJL
[notebook-sentiment]: https://colab.research.google.com/drive/1_vde-rT5CU1Yty6henpJX0m-d37daKv3?usp=sharing#scrollTo=OTsQH6yZ6NZo
[notebook-squad]: https://colab.research.google.com/drive/1_vde-rT5CU1Yty6henpJX0m-d37daKv3?usp=sharing#scrollTo=EERvv48H5vF5
[notebook-bleu]: https://colab.research.google.com/drive/1_vde-rT5CU1Yty6henpJX0m-d37daKv3?usp=sharing#scrollTo=zx7MmpHN6QqF
[notebook-rouge]: https://colab.research.google.com/drive/1_vde-rT5CU1Yty6henpJX0m-d37daKv3?usp=sharing#scrollTo=fBQVZn3KKGKN
[notebook-bertscore]: https://colab.research.google.com/drive/1_vde-rT5CU1Yty6henpJX0m-d37daKv3?usp=sharing#scrollTo=USQmQigCwLSZ
[notebook-judge]: https://colab.research.google.com/drive/1_vde-rT5CU1Yty6henpJX0m-d37daKv3?usp=sharing#scrollTo=PFaYSiagJaIL

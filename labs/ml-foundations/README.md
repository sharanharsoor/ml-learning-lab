# ML Foundations

The ML Foundations course opens with one held-out hour from the Capital Bikeshare records. The class forecasts 470 rentals for 08:00 on November 1, 2012, then compares it with the recorded count of 680. The course continues with a spam filter trained on measured features from real emails.

1. **Make a first prediction.** Read a row, identify the inputs and target, and calculate the miss on one hour.
2. **Python and Colab.** Follow the three cells, filter historical rows, and reproduce the forecast.
3. **Understand the data.** Inspect real records, investigate data quality, and work through distributions and summary calculations.
4. **Test on unseen data.** Compare two rules on validation and test periods, explain split choices, and trace leakage.
5. **Linear regression.** Drag a line through real pairs of hourly counts, work through squared errors, and compare the fitted rule with the calendar baseline.
6. **Logistic regression.** Follow a real email from measurement to probability, calculate log loss, and lock a spam threshold before opening the test fold.
7. **Classification metrics.** Place emails in a confusion matrix, choose a cutoff under a validation constraint, and trace ROC and AUC with the same model and scores from Unit 6.
8. **Decision trees.** Trace a spam prediction, calculate Gini for competing splits, and compare the fitted tree with logistic regression on the same inputs and test fold.
9. **Bagging and random forests.** Draw bootstrap samples of those emails, compare tree predictions on the same case, and add feature sampling at each split.
10. **Gradient boosting.** Fit successive correction trees to the same spam training rows, follow each log-odds update, and lock a round count before comparing with Unit 9 on the held-out fold.
11. **XGBoost.** Change the regularization of a leaf and a split, inspect two fitted sequences, and compare the locked boosters on the same held-out fold.
12. **Cross-validation and model tuning.** Rotate five stratified folds, tune settings for six classifiers using mean log loss, and refit the selected models before opening the reused course benchmark.
13. **K-means clustering.** Find groups in the same development emails with the labels hidden, then reveal the labels to interpret the groups found by distance.
14. **PCA and dimensionality reduction.** Rotate a line through the email measurements, project two features to one score, and reconstruct each point with one or two components.
15. **From email text to model features.** Tokenize short SpamAssassin email excerpts, count the words, calculate a TF-IDF cell, and transform the held-out excerpt with the training vocabulary.
16. **Naive Bayes for spam detection.** Combine a class prior and word likelihoods, then compare the count and TF-IDF classifiers on the same held-out messages.
17. **How word order changes a spam prediction.** Swap words, highlight adjacent pairs, trace their contributions to Naive Bayes, and compare three vocabularies on the reused SpamAssassin test split.
18. **Same email, different evidence.** Compare two models on the same word counts or TF-IDF inputs, trace how each feature moves the score, and check the disagreements on the reused test split.
19. **How words become neighbors.** Slide a context window across an email, compare fitted word vectors with cosine similarity, explore their 2D projection, and pool the known words in M05.
20. **Same classifier, different text features.** Trace logistic regression on pooled embeddings and on mixed TF-IDF, swap words, and compare paired errors on the reused SpamAssassin split.
21. **Same words, different context.** Swap two words around a fixed token, trace an attention head, and follow M05 through WordPiece and the BERT-Tiny encoder.

Each unit has a Colab notebook and a downloadable copy on the course page. The starter CSV contains a few observed past rows and one held-out row for practice. The fitted group uses the full training period.

The course outline groups the units into bike-share forecasting, supervised spam classification, structure in numerical data, and text features. Follow the links inside each lesson to its prerequisite and next unit. Each notebook ends with the same course links. References sit beside the worked examples they inform.

Before class, use the [teaching preparation guide](TEACHING_PREP.md) to rehearse a worked example, choose where to pause for a prediction, and plan the handoff to the next unit.

The fixtures preserve source row IDs and derivation details. Bike counts come from Fanaee-T (2013). Spambase measurements and labels come from Hopkins, Reeber, Forman, and Suermondt (1999). [UCI Bike Sharing](https://doi.org/10.24432/C5W894) · [UCI Spambase](https://doi.org/10.24432/C53G6X) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

The preparation scripts derive the bike fixtures from `hour.csv` inside the source archive and the logistic regression fixture from `spambase.data`. The browser build also embeds the existing Regression Metrics fixture so the established calendar and baseline results stay aligned.

Units 8 to 11 reuse the same Spambase rows, features, and folds. Regenerate the gradient boosting fixture from the saved Unit 8 and Unit 9 fixtures with `python3 labs/ml-foundations/scripts/prepare_unit_10.py`. The Unit 11 fixture uses the same rows and actual XGBoost fits. Its notebook and preparation script identify the XGBoost version used to generate it.

Unit 12 joins the original training and validation folds into a development pool for cross-validation. It keeps the original test rows as the reused course benchmark. The Unit 12 preparation script and notebook specify the scikit-learn and XGBoost versions used for the fresh fits.

Unit 13 clusters the same development emails with three feature representations. The preparation script and notebook specify the scikit-learn version and initialization used for the fitted cluster comparisons.

Unit 14 reuses Unit 13’s feature transformations and fits PCA on the same development emails. The projection angle and reconstruction use those fitted feature coordinates.

Unit 15 uses a small set of plain-text excerpts from a separate email corpus. The preparation script and notebook record the source archives, archive member IDs, and extraction used for the lesson. [SpamAssassin Public Corpus notes](https://spamassassin.apache.org/old/publiccorpus/readme.html)

Unit 16 reuses those excerpts for the walkthrough and reports test metrics from a separate split of the verified SpamAssassin archives. The preparation script and notebook specify the filtering, duplicate removal, split, and training settings.

Unit 17 keeps the same SpamAssassin teaching excerpts and test split. Two labeled-as-constructed phrases isolate word order in the walkthrough. The benchmark compares unigram, combined, and bigram-only vocabularies with counts and TF-IDF.

Unit 19 fits word vectors from the existing SpamAssassin training split. It uses positive pointwise mutual information (PPMI) and truncated SVD. The prepared fixture contains a small display vocabulary and derived statistics for the word map and M05 exercise.

Unit 20 averages those 50-coordinate vectors per email and compares logistic regression on the averages with Unit 18’s mixed TF-IDF fit. Both train on the same 2,047 emails and use the same 683-email course benchmark.

Unit 21 runs the practice word swap and M05’s existing redacted excerpt through a frozen Google BERT-Tiny checkpoint. The web build embeds numerical outputs for these examples. The Colab notebook fetches the pinned checkpoint to reproduce them. [Google BERT-Tiny model card](https://huggingface.co/google/bert_uncased_L-2_H-128_A-2)

Build and check from the repository root.

```sh
python3 scripts/build_site.py
node labs/ml-foundations/tests/check_foundations.mjs
python3 scripts/build_site.py --check
```

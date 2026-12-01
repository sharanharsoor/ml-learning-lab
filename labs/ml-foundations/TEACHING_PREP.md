# ML Foundations teaching prep

Use this guide to rehearse one worked example, one quiz, and the handoff for each unit. The course page contains the data, formulas, calculations, and extended explanations to use during class. [Open ML Foundations](https://sharanharsoor.github.io/ml-learning-lab/ml-foundations/#unit-1)

## Before class

- Open the unit you’ll teach. Turn on **Teaching view** for larger text and use **Jump within unit** to find a demo or quiz. The unit selector and **Previous** and **Next unit** move between lessons.
- Rehearse the first demo from its starting state. Ask learners to predict one outcome before you run the interaction. Keep the worked calculation on screen when you reveal the result.
- Open the unit’s **Open in Colab** link and run the cells you plan to show. Ask what one input or line of code does, run it, and connect the output to the same browser example. **Download notebook** gives you the notebook file.
- From **Course outline**, go to **Class preparation and notebooks**, select **Save offline HTML**, and open the saved file locally. Check the controls you’ll use. The saved page contains the lesson and its notebook downloads. Keep a connection available for Colab or cells that fetch external data. [Class preparation and offline downloads](https://sharanharsoor.github.io/ml-learning-lab/ml-foundations/#course-notebooks-title)
- Read the quiz question aloud. Open **Show options**, pause for responses, then open **What is the right answer?** and **Show explanation** in order. Rehearse closing the disclosures so the next group starts with the question visible.

## Bike-share forecasting

Units 1–5 use hourly Capital Bikeshare records. Keep the forecasting deadline visible before asking learners to name inputs. [UCI Bike Sharing dataset](https://doi.org/10.24432/C5W894)

### 1. Make a first prediction

- **First demo.** Open **First forecast**. At 7:59 a.m., ask which facts are available for the upcoming hour. Reveal the forecast, then the actual count. [Unit 1](https://sharanharsoor.github.io/ml-learning-lab/ml-foundations/#unit-1)
- **Say.** “The 456 matching workday hours averaged about 470 rentals. We observed 680, so actual minus forecast is +210.”
- **Handoff.** “Let’s give Python the same rules for selecting rows, averaging counts, and calculating the miss.”

### 2. Python and Colab

- **First demo.** Open **Run the three cells** and press **Run next cell** through the inputs, forecast, and error. Then trace a true and a false row in the CSV filter. [Unit 2](https://sharanharsoor.github.io/ml-learning-lab/ml-foundations/#unit-2)
- **Say.** “Every row gets its own yes-or-no decision. Keep the earlier 08:00 workday rows, then average their rental counts.”
- **Handoff.** “We know which rows the code selected. Let’s look at their values and see what patterns we’re averaging.”

### 3. Understand the data

- **First demo.** Open **Read a data row** and identify the measured count and the categorical weather code. In **Histograms and scatterplots**, compare the lowest bin across workdays and non-workdays. [Unit 3](https://sharanharsoor.github.io/ml-learning-lab/ml-foundations/#unit-3)
- **Say.** “That bin has 8 of 456 workday rows and 111 of 210 non-workday rows. Compare the shares because the groups have different sizes.”
- **Handoff.** “A calendar rule looks promising on these rows. Let’s see how it forecasts later hours.”

### 4. Test on unseen data

- **First demo.** Use **Train, validate, refit, test**. Score in October, choose and refit the calendar model, then reveal the November and December results. [Unit 4](https://sharanharsoor.github.io/ml-learning-lab/ml-foundations/#unit-4)
- **Say.** “October helps choose a rule. Later hours evaluate the locked choice. We report the same error metric on the same dates for both models.”
- **Handoff.** “Keep the time-ordered evaluation and try a line that also uses yesterday’s count.”

### 5. Linear regression

- **First demo.** Return to the November 1 forecast, then open **Move the line and read a residual**. Change the slope and check the fitted line’s prediction against the recorded count. [Unit 5](https://sharanharsoor.github.io/ml-learning-lab/ml-foundations/#unit-5)
- **Say.** “The slope tells us how the forecast changes for one extra rental yesterday. The residual is today’s actual count minus the line’s forecast.”
- **Handoff.** “We can reuse an intercept and slope for email classification. We’ll turn that linear score into a number between zero and one.”

## Supervised spam classification

Units 6–12 use Spambase’s recorded labels and measurements. Follow E17 from score to confusion matrix and use E196 across the tree ensembles. [UCI Spambase dataset](https://doi.org/10.24432/C53G6X)

### 6. Logistic regression

- **First demo.** Start with E17. Show the fitted score and sigmoid, apply the 50% cutoff, then reveal the label. [Unit 6](https://sharanharsoor.github.io/ml-learning-lab/ml-foundations/#unit-6)
- **Say.** “The score gives about 48.66% Spam. At a 50% cutoff it goes to the inbox. The recorded Spam label makes this a false negative.”
- **Handoff.** “Keep those scores fixed. Let’s change the cutoff and count which errors move.”

### 7. Classification metrics

- **First demo.** Open **Place emails in the matrix**. Place E17 at 50%, then at 35%. Have learners say the recorded row and predicted column before clicking. [Unit 7](https://sharanharsoor.github.io/ml-learning-lab/ml-foundations/#unit-7)
- **Say.** “At 35%, E17 moves from false negative to true positive. Its score stays 48.66%. The cutoff changed the decision.”
- **Handoff.** “Now let a tree use an extra measurement to generate scores. We can evaluate those scores with the same matrix.”

### 8. Decision trees

- **First demo.** Compare E8 and E3383. Both have 0% exclamation marks. Ask how their longest uppercase runs, 11 and 47, could support a split. Trace one email and open its leaf. [Unit 8](https://sharanharsoor.github.io/ml-learning-lab/ml-foundations/#unit-8)
- **Say.** “For each candidate split we weight both child impurities by the share of rows from the current parent. A leaf’s Spam score comes from its training counts.”
- **Handoff.** “Let the next tree learn from a different training sample and see whether it asks the same questions.”

### 9. Bagging and random forests

- **First demo.** Keep Tree 1 selected and press **Draw next email** three times. Watch E2917 appear twice, then trace E196 through several fitted trees. [Unit 9](https://sharanharsoor.github.io/ml-learning-lab/ml-foundations/#unit-9)
- **Say.** “A draw adds one copy and leaves the original row available. Bagging fits each tree on its own bootstrap sample and averages their leaf scores. A random forest also draws candidate features for each split.”
- **Handoff.** “What if a new tree learned from the errors of the trees we already have?” [Breiman and Cutler’s random forest notes](https://www.stat.berkeley.edu/~breiman/RandomForests/cc_home.htm)

### 10. Gradient boosting

- **First demo.** Open **Compare bagging and boosting** with E196. Click a bagged tree and then advance the boosting trace to round 1. [Unit 10](https://sharanharsoor.github.io/ml-learning-lab/ml-foundations/#unit-10)
- **Say.** “Bagging averages scores from independently fitted trees. Boosting uses the current predictions to make fresh correction targets. The new tree adds a scaled correction to the log-odds.”
- **Handoff.** “Keep this first leaf and see how a penalty changes its correction.”

### 11. XGBoost

- **First demo.** In **Shrink E196’s leaf correction**, move λ from 0 to 200 with the leaf fixed. Work through the gradient and curvature sums in the expander. [Unit 11](https://sharanharsoor.github.io/ml-learning-lab/ml-foundations/#unit-11)
- **Say.** “The same leaf moves from about +1.291 to +0.750 log-odds before the learning-rate multiplier. The separate γ slider charges for creating an extra leaf.”
- **Handoff.** “We chose those settings on one validation group. Let’s see how the comparison changes as we rotate which emails supply the score.” [XGBoost paper](https://arxiv.org/abs/1603.02754)

### 12. Cross-validation and model tuning

- **First demo.** Open **Rotate the validation fold** and move from fold 1 to fold 2. Follow E196’s role and inspect the fold-specific scaler. [Unit 12](https://sharanharsoor.github.io/ml-learning-lab/ml-foundations/#unit-12)
- **Say.** “E196 belongs to fold 2, so this round can score it out of fold. The other four folds supply the training data and scaler. Choose settings using the mean validation loss.”
- **Handoff.** “Hide the labels on the same development rows and see what structure the two measurements reveal.” [Scikit-learn’s nested cross-validation example](https://scikit-learn.org/stable/auto_examples/model_selection/plot_nested_cross_validation_iris.html)

## Structure without labels

### 13. K-means clustering

- **First demo.** Press **Assign emails** and then **Move centers** on the eight-point example. Read the status line with the before-and-after squared distances. [Unit 13](https://sharanharsoor.github.io/ml-learning-lab/ml-foundations/#unit-13)
- **Say.** “Assignment uses the nearest center. Movement uses the average of the points in each group. For these fixed assignments, moving the centers lowers inertia from about 287.91 to 154.03.”
- **Handoff.** “Keep the same points and scale. Can one coordinate keep much of the spread we see in two dimensions?”

### 14. PCA and dimensionality reduction

- **First demo.** In **Rotate the projection line**, use the log-transformed and standardized view. Rotate the line and press **Use PC1**. Follow E196 from the plane to the signed score strip. [Unit 14](https://sharanharsoor.github.io/ml-learning-lab/ml-foundations/#unit-14)
- **Say.** “PC1 keeps the most variance along one axis. If we keep just PC1, the PC2 score gives the missing displacement. Square it to get the squared reconstruction error.”
- **Handoff.** “We started with two measured columns. How do we make numeric columns when our input is the message text?” [Stanford CS229’s PCA notes](https://cs229.stanford.edu/notes2022fall/pca-annotated.pdf#page=14)

## Learning from email text

Units 15–21 use SpamAssassin for the text lessons. M05 is the recurring held-out teaching excerpt. Units 15–18 use four short training excerpts for the step-by-step examples. Units 16–20 share a larger train/test split. Unit 19 fits its word vectors on the training side of that split. [SpamAssassin Public Corpus notes](https://spamassassin.apache.org/old/publiccorpus/readme.html)

### 15. From email text to model features

- **First demo.** Select M01. Click both occurrences of `this`, then inspect the term’s count and TF-IDF working. Transform M05 with the fitted vocabulary. [Unit 15](https://sharanharsoor.github.io/ml-learning-lab/ml-foundations/#unit-15)
- **Say.** “Term frequency counts occurrences within one email. Document frequency counts how many training emails contain the term.”
- **Handoff.** “M05 has a row with the same fitted columns. Let’s use labels to learn how those columns move a Spam score.”

### 16. Naive Bayes for spam detection

- **First demo.** Read the 50% training prior, then trace M05 in **Bag-of-words counts**. Pause after `the` at 46.67% and ask what must happen for the next step to cross 50%. [Unit 16](https://sharanharsoor.github.io/ml-learning-lab/ml-foundations/#unit-16)
- **Say.** “The prior gives the starting odds. Each known word adds evidence from its smoothed Spam and Legitimate likelihoods.”
- **Handoff.** “Keep the scoring rule and give it an ordered pair of words as one feature.”

### 17. How word order changes a spam prediction

- **First demo.** Open the original practice phrase, slide the word-pair window, then press **Swap the first two words**. Compare unigrams alone with mixed counts. [Unit 17](https://sharanharsoor.github.io/ml-learning-lab/ml-foundations/#unit-17)
- **Say.** “Both orders give the same unigram counts. Swapping the words changes adjacent pairs, and a pair can affect the score when it has a fitted column.”
- **Handoff.** “Keep that feature row fixed and compare the weights two classifiers learn for it.”

### 18. Same email, different evidence

- **First demo.** Trace M05 with mixed counts in both waterfalls. Click `the` to compare its signed contributions. [Unit 18](https://sharanharsoor.github.io/ml-learning-lab/ml-foundations/#unit-18)
- **Say.** “Both models read the same feature values. Naive Bayes weights a feature with a log likelihood ratio. Logistic regression fits the coefficient together with the intercept.”
- **Handoff.** “So far a word or pair has been a feature column for an email. Next, each word gets its own vector learned from its neighbors.”

### 19. How words become neighbors

- **First demo.** Compare `software` and `network`. Move the M02 context window, then compare the word map with the full-vector cosine ranking. [Unit 19](https://sharanharsoor.github.io/ml-learning-lab/ml-foundations/#unit-19)
- **Say.** “These words have zero direct window count and a cosine near 0.725. They can learn similar vectors because they occur near some of the same other words.”
- **Handoff.** “Average the six known token vectors in M05. We’ll use those 50 coordinates as inputs to logistic regression.”

### 20. Same classifier, different text features

- **First demo.** Trace M05 in both models with **Next step**. Inspect `latency` in TF-IDF and a known word in the embedding trace. Show the final scores and then open the paired test results. [Unit 20](https://sharanharsoor.github.io/ml-learning-lab/ml-foundations/#unit-20)
- **Say.** “In the pooled fit, each known word’s dot product is divided by six. Both models predict Legitimate for M05. On the shared benchmark, TF-IDF catches 30 Spam emails while the embedding fit catches one different Spam email.”
- **Handoff.** “The word swap kept the static average fixed. Let’s track one token in a model that can read its surroundings.”

### 21. Same words, different context

- **First demo.** Swap `this` and `is` while keeping `important` in the third word position. Slide from input through both encoder layers. [Unit 21](https://sharanharsoor.github.io/ml-learning-lab/ml-foundations/#unit-21)
- **Say.** “The input vector for `important` matches in both phrases. Its final encoder vectors have a cosine of about 0.970. Inspect one attention row, then show that M05’s `latency` becomes `late` and `##ncy`.”
- **Handoff.** “Review the sequence from word counts to vectors that depend on a token’s surroundings.” [Return to the course outline](https://sharanharsoor.github.io/ml-learning-lab/ml-foundations/#course)

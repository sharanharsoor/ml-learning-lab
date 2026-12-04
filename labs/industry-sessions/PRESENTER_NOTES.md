# Predicting Numbers with Linear Regression in Real Business Problems

Industry Sessions · Presenter notes · Two-hour core with an optional third hour

[Open the teaching page](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#intro) · [Open the instructor notebook in Colab](https://colab.research.google.com/github/sharanharsoor/ml-learning-lab/blob/main/labs/industry-sessions/notebooks/01-house-price-linear-regression.ipynb) · [Browse the Kaggle data description](https://www.kaggle.com/competitions/house-prices-advanced-regression-techniques/data?select=train.csv)

## Before learners arrive

- Open the teaching page at **From past sales to a price estimate**. Rehearse the three-stage opening, then step through the opening house, fitted line, and price reveal. Return to the introduction and leave the actual price hidden for class.
- Open the Colab notebook and run the data-loading and split cells. Keep the official labeled `train.csv` downloaded from Kaggle on the teaching laptop so you can upload it if needed. Use `test.csv` only for the optional submission exercise. Kaggle may ask you to sign in and accept the competition’s rules before you download the files. [Kaggle data and download](https://www.kaggle.com/competitions/house-prices-advanced-regression-techniques/data)
- Verify that the notebook shows 876 training rows, 292 validation rows, and 292 local test rows, and that the opening house matches the UI. Pre-run a second copy of the notebook as a backup. Keep the live copy at **Train the first model**.
- Prepare the ten classroom polls from these notes or use the quizzes on the teaching page. Show the question, open **Show options**, and give learners 30 seconds to answer. Open **What is the right answer?**, then **Show explanation**, and allow about a minute to discuss. The timings below include these pauses.
- Keep the lab or Colab as the shared window and these notes on the second screen. If Colab cannot connect, teach the fitting and held-out prediction from the browser, then share the notebook link for learners to run later.

## Numbers to keep beside the demo

- **Opening house.** Kaggle row 1319 is a validation house with 1,787 square feet above ground, quality 8, and year built 2001. Reveal its actual sale price of $275,000 after predicting.
- **Size-only line.** The intercept is about $10,729.08 and the slope is about $112.98 per square foot. Using the full-precision coefficients gives $212,615.89 for this house. The residual is $275,000 − $212,615.89 ≈ +$62,384.11, so the estimate is low. Squaring the unrounded residual gives about 3,891,777,312.89 dollars squared.
- **Validation RMSE.** The training-mean baseline gets $70,968.27, the size-only model gets $49,111.76, and the three-feature model gets $32,944.09 on the same 292 houses. The three-feature model estimates the opening house at $261,755.14.
- **Final local test.** The three-feature model was selected on validation. On the 292 test houses it gives RMSE of $46,673.49 and MAE of $28,959.99. The test split contains different houses, so its error can differ from validation.

## Two-hour core

### 0:00–0:07 · From past sales to a price estimate

[From past sales to a price estimate](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#intro)

**Say.** “A pricing analyst wants a starting estimate before a house sells. They have a record of past sales, with a price for each one. How can they use that history to make an estimate for the next listing?”

Point through the three stages before showing an individual house.

1. **Past sales.** Each example pairs details of a house, such as its living area, with the price it actually sold for.
2. **Fit a model.** The chart previews a line already fitted to past sales. Training uses the known prices to learn a formula that turns house details into estimated dollars. We’ll see how it finds that line in **Move the line**.
3. **Predict a price.** Give the fitted model the details of a house and it applies the formula to make an estimate. The home’s final sale price may only become known later.

**Put names to the stages.** Machine learning uses examples to learn a pattern for making predictions. When the examples include known answers, we call it supervised learning. A task where the outcome we want to predict is a number, such as a sale price, is regression. Ask which stage uses known sale prices and where the new listing enters the flow.

**Bridge to ML engineering.** It is the work of turning the model into a repeatable prediction workflow that someone can use and maintain. Follow the workflow from collecting examples through testing the model, delivering estimates, and checking them when actual prices arrive.

**Quiz 1.** Have learners identify the step where an already fitted model gives a price estimate.

**Hand off.** “Let’s put one house through that workflow. Before we build a model, what do we know about this house and what are we trying to find out?”

### 0:07–0:15 · Meet the house and read a past sale

[Opening house and past sales](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#story)

**Start with the evidence.** Read the displayed past sales as examples with known outcomes. House 56 had 1,425 ft² and sold for $180,500. House 47 had 2,149 ft² and sold for $239,686. Point to the size and sale price in each row. `GrLivArea` is above-ground living area in square feet. `SalePrice` is the actual sale price in US dollars, the target. The competition comes from historical 2006–2010 sales, so use the predictions to understand the workflow in that market and period. [Ames data paper](https://jse.amstat.org/v19n3/decock.pdf) · [Kaggle data dictionary](https://www.kaggle.com/competitions/house-prices-advanced-regression-techniques/data?select=train.csv)

**Say.** “House 1319 has 1,787 ft², between these two examples. What price would you expect from the past sales on screen?” Take two estimates and ask what evidence each learner used. If the room needs a starting point, the two sale prices average $210,093, so about $210,000 is a simple size-based guess. Enter one informal guess under **Your price estimate** to carry it to the line chart. Keep the actual price hidden until the model makes its prediction in Colab.

Ask what the analyst knows at prediction time. Accept features such as living area and year built. The eventual sale price becomes available after closing and supplies the target for past supervised examples. Exclude identifier `Id` from model inputs. Use it to locate the same house throughout the class.

**Quiz 2.** Ask learners to pair an input available before the sale with the right target.

**Hand off.** “We used two sale prices to make a rough guess. Can we write one rule that uses the full set of training sales and gives us a price for any living area?”

### 0:15–0:40 · Let learners fit a line

[Move the line](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#line-workbench) · [Read the line equation](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#line-equation) · [Read the errors](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#line-errors) · [Compare fitted lines](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#line-fit)

**0:15–0:23 · Read the equation**

- **Build `y = mx + b`.** Each training dot pairs a living area horizontally with a recorded sale price vertically. In the line equation, `x` is area and `y` is the estimated price. Write the estimate as `ŷ` once both observed and estimated prices appear. The intercept `b` is the line’s height at zero area. The slope `m` is its change in price per extra square foot. The chart shows selected training sales, while fitting and training MSE use all 876.
- **Read rise over run.** On the starter line, `b = $30,000` and `m = $75 per ft²`. The line runs from $30,000 at 0 ft² to $105,000 at 1,000 ft². Point to the $75,000 rise over the 1,000 ft² run and divide to get $75 per ft². Zero area is a reference for reading where the line crosses the vertical axis.
- **Move one term at a time.** Raise the intercept by $10,000 while keeping the slope fixed. Both estimates rise by $10,000. Reset, then raise the slope by $10 per ft² while keeping the intercept fixed. The height at zero stays at $30,000 and the estimate at 1,000 ft² rises by $10,000. Point to the height at zero to show how the motions differ.
- **Give the flat line a job.** Select **Use average price**. Its slope is zero and every house receives the mean of the training prices. Under squared error, that mean is the best constant prediction.
- **Return to House 1319.** Select **Reset trial line** and follow the vertical guide at 1,787 ft² to where it meets the line. The starter line estimates `$30,000 + $75 × 1,787 = $164,025`. If you entered a guess, compare its marker with the estimate. Move the line so learners see its estimate change while the house’s area and their guess stay fixed.
- **Quiz 3.** Ask for the change in predicted price under an $80-per-square-foot slope. A change in a model estimate by itself says nothing about the effect of adding a room to a real house.

**0:23–0:32 · Read the errors**

- **Trace one training dot.** At one house’s area on the horizontal axis, compare the observed price with the height of the line. The residual `y − ŷ` is that signed vertical price gap. A dot above the line gives a positive residual, so the model predicted too little. A dot below it gives a negative residual. The gap between House 1319’s guess and the line compares two estimates. Its residual comes after the actual price reveal.
- **Work the arithmetic.** Reset the trial line and select House 723. At 864 ft², it gets a $94,800 estimate. Its $124,500 sale gives a residual of +$29,700. Squaring gives 882,090,000 dollars squared. After fitting, return to this house to show a $108,339.72 prediction and a +$16,160.28 residual.
- **Aggregate every row.** Square the residual for each house in the group, then add the squares to get SSE. Divide by the group’s row count to get MSE. Show the three-row calculation, then point to the separate training MSE over all 876 sales. Across the same rows, dividing by that fixed count leaves the minimizing line unchanged.
- **Quiz 4.** Ask what doubling the size of one miss does to its squared error.

**Common follow-up.** “Why square errors?” Signed misses can cancel when a model underestimates one house and overestimates another. Squaring makes each contribution nonnegative and gives large misses extra weight. SSE and MSE are in dollars squared. RMSE takes the square root of MSE to return to dollars. MAE first takes each residual’s absolute value, then averages those dollar misses.

**0:32–0:40 · Compare fitted lines**

- **Compare the overall error.** Move the line and observe how MSE across all 876 training houses changes. Select **Fit least-squares line**, revisit the House 1319 guide, and read the new $212,615.89 estimate.
- **For a math follow-up.** Open **Work through the fitted coefficients** to show the training means, two contributions from House 723, and the sums across all 876 sales. The notebook has a worked cell that reproduces the same slope, intercept, and training MSE.
- **Quiz 5.** Ask which quantity ordinary least squares minimizes across the same training homes.

**Hand off.** “The fitted line estimates $212,615.89 for House 1319. Let’s fit the model in Python, check that it gives the same estimate, and then reveal what the house actually sold for.”

### 0:40–1:05 · Train the first model in Colab

[Trace the training and prediction steps](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#train) · [Open the notebook](https://colab.research.google.com/github/sharanharsoor/ml-learning-lab/blob/main/labs/industry-sessions/notebooks/01-house-price-linear-regression.ipynb)

Give the split a job before showing code. **Training** supplies the examples that fit coefficients. **Validation** compares candidate models. **Local test** estimates performance after the choice is locked. The ordered row IDs are shuffled once with seed 42 for this demonstration. Keep the same split for every model.

Show these operations in order. Keep the notebook’s data-loading cell pre-run.

1. Compute the training mean of `SalePrice` with `train["SalePrice"].mean()`. Ask where its line will sit.
2. Run `LinearRegression().fit(train[["GrLivArea"]], train["SalePrice"])`. Read `coef_` and `intercept_` aloud. Point out the area column as the feature matrix and the past prices as the target. Ordinary least squares chooses the weights that minimize the sum of squared training errors. Dividing the sum by a fixed row count gives the same minimizer. [scikit-learn LinearRegression reference](https://scikit-learn.org/stable/modules/generated/sklearn.linear_model.LinearRegression.html)
3. Give `.predict()` House 1319’s one-row feature table. Match Python’s $212,615.89 result to the fitted line from the browser.
4. Return to the browser and reveal the $275,000 sale price. Read the class’s earlier guess, if entered, beside the fitted estimate and actual price. Compute the residual as `actual − predicted`. The positive $62,384.11 tells us the size-only estimate was low.

Stop the notebook at the one-house prediction for now. Compare models and report their validation scores in the next chapter.

**Quiz 6.** Ask what data should be used to evaluate a model after choosing it on validation.

**Hand off.** “House 1319 gives us one miss. Could another feature help across many houses? Let’s compare the models on the same validation sales.”

### 1:05–1:30 · Improve the model and check the result

[Compare the fitted models](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#compare) · [Diagnose fit](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#diagnostic)

**1:05–1:17 · Compare candidates and test the choice**

- **Show why another feature might help.** Houses 538 and 278 have the same 864 ft² area, so the size-only line estimates $108,339.72 for both. The recorded prices were $111,250 and $141,000. Ask what other known details might help explain price differences.
- **Open From one feature to three.** Start with `ŷ = b + m × area`. Give the model area, the recorded quality rating, and year built. Each gets its own coefficient, so the equation becomes `ŷ = intercept + area weight × area + quality weight × quality + year weight × year built`. Fit all four coefficients together on the same training houses. The area weight can change when the other inputs are added. In the expanded model its interpretation holds those inputs fixed.
- **Bring back House 1319.** Substitute 1,787 ft², quality 8, and year built 2001 into the expanded equation. Read the same $275,000 sale price against both estimates. Size only gives $212,615.89 with residual +$62,384.11. Area, quality, and year built give $261,755.14 with residual +$13,244.86. One house shows how extra inputs can change a prediction. Use the full validation group to check whether this helps more generally.
- **Compare the same 292 validation houses.** Open **Reveal validation comparison**. Read RMSE in dollars for the average-price baseline, size-only line, and three-feature model. Choose the three-feature model because it has the lowest validation RMSE, $32,944.09. Show MAE if learners want the average size of a miss in dollars. Keep the selection rule anchored to RMSE.
- **If asked about R².** Compare the model’s SSE with the sum of squared distances from the actual-price mean on those same validation houses, $172,790.85. For the size-only model, `R² = 1 − 704,293,648,927.53 ÷ 1,435,281,608,450.67 ≈ 0.5093`. Both sums are in dollars squared, so the ratio has no units. The model’s squared error is about 50.93% lower than using the validation mean as the scoring reference. R² can be negative when the model’s SSE is larger than that reference. The benchmark model still predicts the training mean, and model selection here still uses validation RMSE.
- **Quiz 7.** Ask how to compare the effect of adding features on the same validation houses.
- **Reveal the local test.** Open the results for the 292 different houses held aside for the final assessment. Report the chosen model’s test RMSE of $46,673.49, MAE of $28,959.99, and R² of 0.6549. Call the checked three-feature model **Ames v1** before moving to the pricing workflow.

**1:17–1:30 · Diagnose fit**

- **Explain underfitting.** A limited model can miss real structure. The baseline gives every house an identical prediction. If training and validation errors are both high, look for a missing relevant input such as quality or a pattern the model cannot represent. Checking plots and business knowledge helps diagnose the cause.
- **Explain overfitting.** A flexible model can adapt to peculiarities in the training sample. In the complexity demo, compare a straight or smooth fit with a highly flexible curve on the same example. Point out where training error decreases and validation error increases. Show why we might simplify that fit, collect better examples, or regularize in a follow-up lesson.
- **Explain bias and variance at a high level.** Think across repeated training samples. A model that repeatedly misses a real pattern shows bias from restrictive assumptions. Predictions that swing a lot when training examples change show high variance. The train/validation error pattern is a diagnostic clue, and the repeated-sample idea explains why the pattern can occur.
- **Quiz 8.** Ask what to investigate when training error falls and validation error rises.

**Hand off.** “We picked Ames v1 on validation and checked it on separate test sales. How does an estimate from that model get to the person who needs it?”

### 1:30–1:40 · Follow the model to a user

[From a listing to a price estimate](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#production)

Walk House 1319 through the on-screen flow using the same three-feature model we selected and tested.

1. Select **Use House 1319** to fill in living area 1,787 ft², quality 8, and year built 2001. Read the expected inputs and explain why an unusual or incomplete listing would go to an analyst for review.
2. Select **Check listing and score**. Read the $261,755.14 estimate and the model version **Ames v1**. The analyst can review the estimate alongside comparable sales.
3. Select **Load its recorded sale price**, then **Calculate and log this error**. Match the later $275,000 sale to the original estimate for House 1319 and read the residual of +$13,244.86. Use the property identifier and model version to explain how the team joins estimates with later sales.

**Quiz 9.** Ask how to measure the error once the actual sale price arrives.

### 1:40–1:45 · Monitor the model after launch

[ML lifecycle](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#lifecycle)

Trace the lifecycle aloud. Collect past examples, train and evaluate the model, put it to work, and monitor it as new listings and sales arrive. If the class tried another listing in the form, say that this slide resumes the historical House 1319 case in a fictional rollout. Ames v1’s original estimate was $261,755.14. The house sold for $275,000, giving an actual-minus-estimate residual of +$13,244.86.

- **Service health.** Are requests succeeding, and how long do they take? Track failed requests and response times.
- **Data drift.** Have the incoming listings changed? Compare current listing sizes with the sizes seen during training. The team can check inputs as soon as listings arrive.
- **Model performance.** Are completed sales coming in farther from their original estimates? After actual prices arrive, match them to the saved estimates and track a measure such as mean absolute error across recent sales. Use changes to guide investigation and evaluate any model update before replacing Ames v1.

**Ask.** “If every request succeeds, could the price estimates still get worse?” Yes. A service can respond successfully while the relationship between a home’s details and its eventual sale price changes. Outcome monitoring helps the team see that decline.

**If someone asks about tools.** Open the examples and point to the stage they support. The goal here is to know what teams check and why.

### 1:45–2:00 · Practice an interview answer and recap

[Interview questions and answers](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#interviews)

**Sales transfer.** “A retail planner uses prior weeks’ sales to estimate next week’s sales from a known promotion budget. An illustrative line of `$4,000 + 3 × budget` predicts $10,000 from a $2,000 budget.” Train on earlier weeks and evaluate on later weeks. Describe the slope as a predictive association.

Ask for a 30-second answer before opening each explanation.

- **What makes the model linear?** The prediction is an intercept plus a weighted sum of the input features. With one untransformed feature, the plot is a straight line. With several inputs, read each slope holding the other model inputs fixed.
- **What does fitting minimize?** Ordinary least squares minimizes the sum of squared residuals on training data. The least-squares solver finds the coefficients and intercept. A metric on validation tells us how the fitted model predicts elsewhere.
- **When might we report MAE instead of RMSE?** Both are in dollars. MAE weights a $20,000 miss twice as much as a $10,000 miss. In the squared error that RMSE is based on, that miss contributes four times as much to the average. Use the metric that reflects what costly errors mean for the decision.
- **How do you detect and respond to overfitting?** Compare training and validation errors on appropriate splits. A widening gap as flexibility increases is a sign to investigate. Try a simpler model or regularization and compare again on validation. Reserve test for the final choice.
- **What about a house far larger than anything in training?** Check the training area range. The line can extrapolate, but there is little evidence the relationship holds that far. Flag the estimate for closer review or gather comparable sales.
- **Does a positive area coefficient prove a renovation pays for itself?** The coefficient describes a fitted prediction for a change in an input. Larger houses can also differ in neighborhood, age, and condition. Estimating the effect of a renovation needs a suitable causal design.

**Quiz 10.** Ask how to handle an estimate for a house outside the training range.

**Close.** “We started with a price estimate, used past sales to fit it, checked the estimate against sales the model had never seen, and decided how someone could use and monitor it.”

## Quiz copy for classroom polls

### Quiz 1 · Training or prediction?

[Open Quiz 1](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#quiz-1)

**When to use it.** After the three stages of the opening workflow, before the first house.

**Question.** The analyst enters a new listing’s details into an already fitted model and gets an estimated price. Which step is this?

- A. Collecting labeled examples
- B. Training the model
- C. Making a prediction
- D. Measuring the prediction error

**Correct answer.** C

**Explain.** Training uses known sale prices to learn the formula. Prediction applies the fitted formula to a new listing’s details.

### Quiz 2 · Choose a feature and a target

[Open Quiz 2](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#quiz-2)

**When to use it.** After the opening data rows, before showing the line equation.

**Question.** We want to estimate a house’s sale price before the sale. Which pairing supplies an input we can use then and the outcome we want to predict?

- A. Feature is actual sale price. Target is living area.
- B. Feature is living area. Target is actual sale price.
- C. Feature is actual sale price. Target is year built.
- D. Feature is living area. Target is year built.

**Correct answer.** B

**Explain.** Living area can be measured before the sale. The recorded sale price is the target we learn from in past examples.

### Quiz 3 · Read the slope

[Open Quiz 3](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#quiz-3)

**When to use it.** After reading the intercept and slope with their units.

**Question.** A fitted line has a slope of $80 per square foot. How much does the predicted price change when living area increases by 100 square feet?

- A. It increases by $80.
- B. It increases by $800.
- C. It decreases by $8,000.
- D. It increases by $8,000.

**Correct answer.** D

**Explain.** The slope gives a change of $80 per square foot. Multiply 100 × $80 to get an increase of $8,000.

### Quiz 4 · Square the miss

[Open Quiz 4](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#quiz-4)

**When to use it.** After calculating one residual and its squared error.

**Question.** A house’s prediction miss grows in magnitude from $5,000 to $10,000. How does its squared error change?

- A. It becomes four times as large.
- B. It becomes twice as large.
- C. It stays the same.
- D. It becomes half as large.

**Correct answer.** A

**Explain.** Doubling a miss multiplies its square by 2 × 2, or four. Squared loss gives large misses extra weight.

### Quiz 5 · What counts as the best fit?

[Open Quiz 5](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#quiz-5)

**When to use it.** After comparing training loss across lines and revealing the least-squares fit.

**Question.** We compare several lines on the same training houses. What does ordinary least squares look for?

- A. The line with the greatest slope
- B. The line with the smallest sum of signed residuals
- C. The line with the smallest sum of squared residuals
- D. The line that exactly predicts the most sale prices

**Correct answer.** C

**Explain.** Ordinary least squares minimizes the sum of squared training residuals. Dividing that sum by the fixed number of training houses gives the same best-fitting line.

### Quiz 6 · Protect the final evaluation

[Open Quiz 6](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#quiz-6)

**When to use it.** After training and predicting for the validation house, before comparing candidates.

**Question.** You fit several models on training houses and chose one using validation error. Which rows should you use to report one final estimate of how it performs on new sales?

- A. The untouched local test houses
- B. The same training houses
- C. The same validation houses used to choose the model
- D. All houses combined, including the training houses

**Correct answer.** A

**Explain.** Training fits the models and validation helps select one. The untouched test rows provide an independent check once the choice is locked.

### Quiz 7 · Compare models fairly

[Open Quiz 7](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#quiz-7)

**When to use it.** After comparing the same metric for both models on the same validation houses.

**Question.** You have a size-only model and a model that also uses quality and year built. Which comparison helps you judge whether the extra features helped?

- A. Use the candidate with the largest coefficients.
- B. Compare training RMSE for one with validation RMSE for the other.
- C. Evaluate each model on different validation houses.
- D. Compare RMSE for both on the same validation houses.

**Correct answer.** D

**Explain.** Use the same houses and the same metric for both models. This keeps the scoring conditions fixed when you compare their predictions.

### Quiz 8 · Spot a warning sign

[Open Quiz 8](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#quiz-8)

**When to use it.** After showing the complexity demo, before the production flow.

**Question.** A more flexible model lowers training error but raises validation error on the same split. What should you investigate first?

- A. Whether the flexible model needs even more complexity
- B. Whether the flexible model is overfitting
- C. Whether the validation labels should be used for fitting
- D. Whether training error alone is enough to choose it

**Correct answer.** B

**Explain.** The model improved on examples it fitted and got worse on new examples. Compare simpler candidates on the same validation rows before choosing.

### Quiz 9 · Check a live prediction

[Open Quiz 9](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#quiz-9)

**When to use it.** After tracing a prediction from a listing to the actual sale price.

**Question.** A house sells two months after the team predicted its price. What should the team compare to measure the error for that prediction?

- A. The actual sale price and the original estimate for that house
- B. The actual sale price and the estimate for the next listing
- C. The original estimate and the model’s average training price
- D. The actual sale price and a fresh estimate from a newer model

**Correct answer.** A

**Explain.** Match the actual sale price to the estimate the team originally used for the same house. These matched pairs let the team track errors after launch.

### Quiz 10 · Read a prediction outside the training range

[Open Quiz 10](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#quiz-10)

**When to use it.** After the interview recap, before the closing summary.

**Question.** A new house is much larger than every house in training. How should the analyst handle the model’s price estimate?

- A. Use it with the same confidence as a typical training-range estimate.
- B. Treat it as a guaranteed minimum sale price.
- C. Trust it if the model had low overall training error.
- D. Flag it for review and look for comparable large houses.

**Correct answer.** D

**Explain.** The line can extend beyond the sizes it learned from. The estimate relies on that relationship continuing, so review it against relevant sales.

## Optional third hour

[Practice lab](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#extension)

- **2:00–2:15 · Diagnose errors.** In Colab, open the largest-miss tables for the size-only model on the same 292 labeled validation houses. Pick an overestimate and an underestimate. Read the predicted price, actual price, and residual for each, then use the quality column to ask what a one-feature model could miss.
- **2:15–2:35 · Compare another feature set.** Start with area and year built in the notebook. Ask learners to swap year built for quality and rerun the comparison on the same validation split. Treat this comparison as practice and keep the core lesson’s reported test result attached to the model evaluated there.
- **2:35–2:50 · Prepare a submission.** The classroom’s final test uses labeled rows held out from `train.csv`. For the competition exercise, upload the separate, unlabeled Kaggle `test.csv`. Predict its rows with the selected model and show the required `Id` and `SalePrice` columns. Kaggle evaluates RMSE between the logs of positive predictions and observed prices. Our classroom evaluation reports plain-dollar RMSE and MAE. [Kaggle metric and format](https://www.kaggle.com/competitions/house-prices-advanced-regression-techniques/overview/description)
- **2:50–3:00 · Reverse teach.** Ask one learner to explain how the house prediction was calculated and another to explain how they would check and deliver it. Open the interview answers after they respond.

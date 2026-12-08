# Predicting Numbers with Linear Regression in Real Business Problems

Industry Sessions · Presenter notes · Two-hour core with an optional third hour

[Open the teaching page](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#intro) · [Open the instructor notebook in Colab](https://colab.research.google.com/github/sharanharsoor/ml-learning-lab/blob/main/labs/industry-sessions/notebooks/01-house-price-linear-regression.ipynb) · [Browse the Kaggle data description](https://www.kaggle.com/competitions/house-prices-advanced-regression-techniques/data?select=train.csv)

[Prediction ranges](#can-we-predict-a-price-range) · [Optional R² visual](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/?include=evaluation#r-squared) · [Updating a saved model](#can-we-update-a-saved-model-with-new-sales) · [CPU, RAM, and GPU](#when-do-we-need-more-ram-or-a-gpu)

## Before learners arrive

- Open the teaching page at **From past sales to a price estimate**. Rehearse the three-stage opening, the slope and intercept example, the fixed-intercept cost curve, and one gradient update. Check the sale-price reveal in a Colab backup copy. Return to the web introduction and keep the reveal cell unrun in the live notebook.
- Both teaching routes go from **Train and predict** to **From one feature to three**. The default route continues to **Put a model to work**. The full route adds **Did the model improve?** and its two quizzes before production. [Open the lesson with evaluation](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/?include=evaluation#intro)
- In Colab, pre-run setup, **Load the labeled sales**, and **Give the sales three jobs**. The notebook downloads the labeled Ames sales from OpenML and checks them against the web lesson. Use `test.csv` only for the optional submission exercise. [Start at notebook setup](https://colab.research.google.com/github/sharanharsoor/ml-learning-lab/blob/main/labs/industry-sessions/notebooks/01-house-price-linear-regression.ipynb#scrollTo=house-setup) · [OpenML Ames data](https://www.openml.org/search?type=data&id=42165)
- Verify that the notebook shows 876 training rows, 292 validation rows, and 292 local test rows. Check that the first training table has living areas and sale prices and the opening house shows 1,787 ft². Keep the live copy near **Read past sales, then meet House 1319** and pre-run a second copy as a backup.
- Prepare the polls for your route. The default route has seven quizzes. The route with evaluation adds two quizzes after Quiz 5, so the production and interview quizzes appear as Quiz 8 and Quiz 9. Show the question, open **Show options**, and give learners 30 seconds to answer. Open **What is the right answer?**, then **Show explanation**, and allow about a minute to discuss. The timings below include these pauses.
- Keep the lab or Colab as the shared window and these notes on the second screen. If Colab cannot connect, use the backup outputs. You can also show the fitted coefficients in the browser and use **Area** in **From one feature to three** for the estimate. Read the known sale price and calculate the residual from the reference numbers below.

## Numbers to keep beside the demo

The visual slides display up to two decimal places. Predictions and metrics use the full-precision values.

- **Opening house.** Kaggle row 1319 is a validation house with 1,787 square feet above ground, quality 8, and year built 2001. Reveal its actual sale price of $275,000 after predicting.
- **Gradient descent.** In thousands of square feet and dollars, start at slope 75 and intercept 30. With learning rate 0.10, a joint update moves them to about 89.04 and 37.78. Training MSE falls from 5,092.27 to 3,428.66 in squared thousands of dollars.
- **Size-only line.** The slope is about $112.98 per square foot and the intercept is about $10,729.08. Using the full-precision coefficients gives $212,615.89 for this house. The residual is $275,000 − $212,615.89 ≈ +$62,384.11, so the estimate is low. Squaring the unrounded residual gives about 3,891,777,312.89 dollars squared.
- **Training R².** The training mean is $183,797.52. The size-only fit reduces squared error relative to that mean from about 5.90 trillion to 2.78 trillion dollars squared. R² is about 0.53 on those training houses. On validation the size-only model’s R² is about 0.51, relative to the validation houses’ own mean.
- **Validation RMSE.** The training-mean baseline gets $70,968.27, size only gets $49,111.76, size plus year gets $40,072.73, and size plus year and quality gets $32,944.09 on the same 292 houses. The sequence of estimates for House 1319 is $212,615.89, $239,833.16, and $261,755.14.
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

### 0:15–0:53 · From a trial line to a fitted line

[Read the line equation](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#line-equation) · [Move the line](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#line-workbench) · [Read the errors](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#line-errors) · [Cost curve](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#cost-curve) · [Gradient descent](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#gradient-descent) · [Least-squares fit](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#line-fit)

**0:15–0:23 · Read the equation and predict House 1319**

- **Read the slope and intercept.** Point to a green dot for an actual sale price `y` and the purple line for an estimate `ŷ`, read “y hat.” Use the estimates at 1,000 and 2,000 ft² to calculate the slope. `m = (ŷ₂ − ŷ₁) ÷ (x₂ − x₁) = ($180,000 − $105,000) ÷ (2,000 − 1,000) = $75 per ft²`. Use the first point to get `b = ŷ₁ − m × x₁ = $105,000 − $75 × 1,000 = $30,000`. The intercept is the height of the line at zero area.
- **Predict House 1319.** Read `ŷ = m × x + b` and replace `x` with the house’s living area, 1,787 ft². The trial line gives `$75 × 1,787 + $30,000 = $164,025`. Follow the vertical guide to the blue estimate on the line. If you entered a guess, compare its marker with the estimate.
- **If learners want to try the controls.** Use the intercept slider or handle to shift the line, or the slope slider or handle to tilt it. Watch House 1319’s estimate update at the same living area. Select **Reset trial line** to return to the example.
- **Quiz 3.** Ask for the change in predicted price under an $80-per-square-foot slope. A change in a model estimate by itself says nothing about the effect of adding a room to a real house.

**0:23–0:32 · Read the errors**

- **Trace one training dot.** Turn on **Show this residual on the plot** under **Trace a training house** to use House 723’s known sale price. At that house’s area, compare the observed price with the height of the line. The residual `y − ŷ` is that signed vertical price gap. A dot above the line gives a positive residual, so the model predicted too little. A dot below it gives a negative residual. The gap between House 1319’s guess and the line compares two estimates. Its residual comes after the actual price reveal.
- **Work the arithmetic.** Reset the trial line and select House 723. At 864 ft², it gets a $94,800 estimate. Its $124,500 sale gives a residual of +$29,700. Squaring gives 882,090,000 dollars squared. After fitting, return to this house to show a $108,339.72 prediction and a +$16,160.28 residual.
- **Aggregate every row.** Square each training residual and add the squares to get SSE. Divide by 876 to get the trial line’s training MSE, about 5,092,265,228.99 dollars². Take the square root to get its RMSE of about $71,360.11. RMSE has the same unit as the sale price. Show the three-row calculation below if learners want to see several squared residuals before adding them.

**Common follow-up.** “Why square errors?” Signed misses can cancel when a model underestimates one house and overestimates another. Squaring makes each contribution nonnegative and gives large misses extra weight. SSE and MSE are in dollars squared. RMSE takes the square root of MSE to return to dollars. MAE first takes each residual’s absolute value, then averages those dollar misses.

**0:32–0:39 · Give every trial line one cost**

- **Start with the math on a blank board.** Draw the upward-opening quadratic `C(t) = (t − 3)² + 4`. Its derivative `C′(t) = 2(t − 3)` is the slope of the tangent. To find the bottom, set `2(t − 3) = 0` and solve for `t = 3`. Now substitute 3 into the original curve to get `C(3) = 4`. Say “The **slope** at the bottom is zero. The **height** at the bottom is four.” A zero derivative locates a flat tangent. The upward-opening shape tells us it is the minimum.
- **Name the objective.** Use `J(m, b) = Σ(yᵢ − ŷᵢ)² ÷ 876`. Each house contributes a squared loss. The average across the training houses is the cost of the current line. In this demo we count area in thousands of square feet and price in thousands of dollars, so the starter line is `ŷ = 75 × x + 30`. Read the cost demo’s vertical axis in squared thousands of dollars. The worked residual above used dollars, so the same squared error looks one million times smaller in the scaled display.
- **Connect the board to the two Ames graphs.** On the house-price graph, moving across living area changes the estimate at a rate of `m` dollars per square foot. On the cost graph, moving across trial values of `m` changes the error. Each point scores a whole trial line. With the intercept fixed, each residual changes linearly with `m`. Squaring and adding gives a quadratic in `m` that opens upward because the coefficient on `m²` is positive.
- **Fix the intercept at $30,000.** In the optimization chapter, change the slope of the trial line and point to its matching dot on the cost graph. Use **Try m = 75**, the slider near 100, then **Try m = 125**. Their costs are about 5,092.27, 3,223.64, and 4,637.31. Ask why the cost rose again even though the slope kept increasing. The cost graph has the coefficient `m` on the horizontal axis and MSE on the vertical axis. **Show best slope** locates the bottom near `m = 101.73` for this fixed intercept.
- **Bridge to a rule for fitting.** “We can see a cheaper line nearby. How would the computer know which way to change the slope from wherever it starts?” Trace a tangent. Its slope is the local change in MSE as the coefficient changes. Keep this separate from the price change per square foot on the house graph.

**0:39–0:50 · Follow gradient descent**

- **Read both sides of the curve.** Left of the minimum, increasing `m` lowers the cost, so the derivative is negative. The rule `m next = m − learning rate × derivative` subtracts a negative number, so `m` increases. On the right, the derivative is positive, so the rule decreases `m`. Near the bottom, a small derivative gives a small update at the same learning rate.
- **Let the intercept move too.** Start the full training demo at `m = 75` and `b = 30`. The residuals give `∂J/∂m = 2 × mean(x × (ŷ − y)) ≈ −140.39` and `∂J/∂b = 2 × mean(ŷ − y) ≈ −77.81`. These derivatives use the same old line. With a learning rate of 0.10, select **Take one step** to get `m ≈ 89.04` and `b ≈ 37.78`. Show MSE falling from 5,092.27 to 3,428.66. Pause here before **Run 30 steps**.
- **Show what the learning rate changes.** It sets how far each update moves for the current gradient. A small step gives slower progress. An overly large step can jump past the bottom and increase MSE. Reset to a working rate before finishing. The parameter path and the changing line are two views of the same training run.
- **If asked about a factor of one-half.** Some lessons use half the MSE as the cost to simplify derivatives. The minimum is the same because every line’s cost was scaled by the same positive constant. Our worked updates use MSE itself.

**0:50–0:53 · Check the least-squares answer**

- **Let both coefficients find their best values.** The first Ames cost curve kept the intercept at $30,000. Now let the intercept adjust for each tilt, so the line passes through the point at the average area and average price. Point to the flat tangent at 2 on the resulting cost curve. Read down to get the house-price slope of $112.98 per ft². The height gives the minimum training error. The direct calculation solves for where the cost gradient is zero in both coefficient directions. Gradient descent uses those derivatives to take steps toward the same minimum.
- **If asked why any error remains.** Preview Houses 538 and 278. Both have 864 ft² of living area, so an area-only line gives them the same estimate. They sold for $111,250 and $141,000. Even the best shared estimate for just those two sales, $126,125, misses each by $14,875. When we fit all 876 sales, we minimize the total squared error across all of them.
- **Compare the two fits.** Select **Show least-squares fit** and point to the direct fit as the minimum for these 876 training sales. The other column shows the current gradient descent step. Select **Run to 1,000** with learning rate 0.10, then read the gap. Both MSEs round to 3,176.29 and differ by less than 0.01 in squared thousands of dollars. Use the direct fit equation for House 1319 in the next demo.
- **For a math follow-up.** Open **Work through the fitted coefficients**. Set the intercept gradient to zero, substitute b = ȳ − m × x̄ into SSE, and set the remaining slope derivative to zero. Work through the three sales first. Their totals give a slope of $89.26 per ft² and an intercept of $49,509.35. Repeating the calculation with all 876 training sales gives $112.98 per ft² and $10,729.08 for the lesson model.
- **Quiz 4.** Point to the flat tangent and ask how the direct calculation uses it to find the fitted slope and intercept.

**Hand off.** “We found a slope and an intercept that minimize training squared error. Let’s fit the same model in Python, use it to estimate House 1319’s price, and then find out what the house sold for.”

### 0:53–1:05 · Check the fit in Colab and predict one house

[Train and predict](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#train) · [Open Train and predict in Colab](https://colab.research.google.com/github/sharanharsoor/ml-learning-lab/blob/main/labs/industry-sessions/notebooks/01-house-price-linear-regression.ipynb#scrollTo=house-setup)

Give the split a job before showing code. **Training** supplies the examples that fit coefficients. **Validation** compares candidate models. **Local test** estimates performance after the choice is locked. The ordered row IDs are shuffled once with seed 42 for this demonstration. Keep the same split for every model.

If you entered a class guess on the opening page, read the reminder on the web slide before switching to Colab. In **Train and predict**, use **Explore the full Ames dataset** if learners want to see the other available features. Show the prepared split under **Give the sales three jobs**.

1. **Read past sales, then meet House 1319.** Show that each training row pairs living area with the actual sale price. House 1319’s input row shows the 1,787 ft² living area we’ll pass to the model.
2. **Solve the same objective directly.** Show `X = train[area_columns]` for the area column and `y = train[target]` for the known sale prices. Run `LinearRegression().fit(X, y)`. Read `coef_` and `intercept_` and match them to the browser’s fitted line. For these dense inputs, scikit-learn computes the ordinary least-squares fit with a direct solver. [Open the direct fit cell in Colab](https://colab.research.google.com/github/sharanharsoor/ml-learning-lab/blob/main/labs/industry-sessions/notebooks/01-house-price-linear-regression.ipynb#scrollTo=house-fit-code) · [scikit-learn LinearRegression reference](https://scikit-learn.org/stable/modules/generated/sklearn.linear_model.LinearRegression.html)
3. **Predict House 1319.** Run the prediction cells with the one-row feature table for 1,787 ft². Read the equation and `.predict()` output, $212,615.89. If the class entered a guess, read it aloud for comparison. [Open Predict House 1319 in Colab](https://colab.research.google.com/github/sharanharsoor/ml-learning-lab/blob/main/labs/industry-sessions/notebooks/01-house-price-linear-regression.ipynb#scrollTo=read-house-model-prediction)
4. **Reveal the actual sale price.** Run the reveal cell to show $275,000 alongside the estimate. Read the residual as `actual − predicted`. Its positive value of $62,384.11 means the area-only model estimated too low. [Open the sale-price reveal cell in Colab](https://colab.research.google.com/github/sharanharsoor/ml-learning-lab/blob/main/labs/industry-sessions/notebooks/01-house-price-linear-regression.ipynb#scrollTo=house-reveal-code)

Pause Colab after the reveal and keep the runtime open. Return to the browser for Quiz 5, then continue to **From one feature to three**. For questions about the fitting objective, use the earlier **Find the best line** visuals. [Revisit the cost curve](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#cost-curve)

**Quiz 5.** Ask what data should be used to evaluate a model after choosing it on validation.

**Hand off.** “House 1319 got one estimate from its living area. What would the line say about two homes of the same size? What else could the analyst measure before either one sells?”

#### Can we predict a price range?

**Say.** “The line gives us a starting estimate. A range tells us how much an individual sale might vary around it.” The area-only `.predict()` takes one living area and returns one estimated price. A pricing analyst can use that number as a starting point, and can use a **prediction interval** to communicate uncertainty about the final sale.

![Three panels show the middle 95% of the Student’s t curve, four price intervals for House 1319 around the same estimate, and 280 of 292 validation sales inside their own 95% intervals.](assets/ames-prediction-interval.png)

1. **Choose a coverage target.** Start with the bell-shaped Student’s t curve. To keep the middle 95%, leave 2.5% of the area in each tail. With 874 degrees of freedom, the cutoffs are about −1.96 and +1.96 in prediction standard-error units. A higher target moves both cutoffs farther from zero. [NIST on prediction intervals](https://www.itl.nist.gov/div898/handbook/pmd/section5/pmd512.htm)
2. **Convert the cutoffs to dollars.** The area-only line fitted on 876 sales gives **$212,615.89** for House 1319 at 1,787 ft². Multiply the 95% t cutoff by the prediction standard error of **$56,462.69**. Using full precision gives **$110,818.31** on either side of the estimate, or **$101,797.58 to $323,434.20**. Then reveal the $275,000 closing price. The range is wide because prices at the same size can vary substantially.
3. **Measure coverage on held-out sales.** Give each of the 292 validation houses its own prediction interval at its living area. Check whether its actual closing price fell inside its own bounds. At the 95% target, **280 landed inside and 12 outside**, giving `280 ÷ 292 ≈ 95.89%` observed coverage. This is the percentage measured on these validation sales.

**Compare the four settings.** Read down the bounds to see the trade-off. Wider intervals capture more sales and give the analyst less precise guidance about one house.

| Target coverage | Each tail | House 1319 price interval | Validation sales inside | Observed coverage |
| ---: | ---: | --- | ---: | ---: |
| 80% | 10% | $140,201.30 to $285,030.48 | 256 of 292 | 87.67% |
| 90% | 5% | $119,644.48 to $305,587.30 | 269 of 292 | 92.12% |
| 95% | 2.5% | $101,797.58 to $323,434.20 | 280 of 292 | 95.89% |
| 99% | 0.5% | $66,859.35 to $358,372.43 | 285 of 292 | 97.60% |

**If asked what 95% promises.** This method targets 95% coverage in repeated use under its assumptions of a linear mean and independent, normally distributed errors with constant variance. Observed coverage can differ on a particular group. A narrower **confidence interval for the mean** answers how precisely we estimated the average price at a given size. For production, check both coverage and width on recent held-out sales. [NIST on estimating the mean response](https://itl.nist.gov/div898/handbook/pmd/section5/pmd511.htm)

<details>
<summary>Work through the prediction standard error</summary>

Use the residual standard deviation `s = √(SSE ÷ (876 − 2)) ≈ $56,422.99`. The slope and intercept account for the subtraction of 2. Calculate the individual prediction standard error as `s × √(1 + h)`, where `h = 1/n + (area − mean area)² ÷ Σ(training area − mean area)²`. The 1 accounts for variation in a new sale and `h` accounts for uncertainty in the fitted mean at that area. For 1,787 ft², `h ≈ 0.14%`, giving the prediction standard error of $56,462.69. Multiply by the t cutoff and add and subtract that margin from the point estimate. [Prediction intervals in statsmodels](https://www.statsmodels.org/stable/generated/statsmodels.regression.linear_model.OLSResults.get_prediction.html)

</details>

### 1:05–1:15 · From one feature to three

[From one feature to three](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#more-features)

- **Show what area leaves out.** Two training houses have 864 ft² and quality 4. Ask what the area-only model must predict for each, then open **Compare their estimates and actual prices**. Houses 538 and 278 both get an estimate of $108,339.72. Their actual sale prices were $111,250 and $141,000, and they were built in 1972 and 1951. Year built is available at prediction time and gives us a candidate feature to try.
- **Select Area.** Trace the fitted line at House 1319’s 1,787 ft² and read its $212,615.89 estimate. Point to its one area term and the intercept.
- **Select Area + year.** Read `ŷ = b₁ × area + b₂ × year built + b₀`. The two inputs for House 1319 are 1,787 ft² and 2001. Point to the prediction terms and show the new estimate of $239,833.16.
- **Read the two-input plane.** It appears when you select **Area + year**. Point to the area and year axes and read the predicted price as height. Follow the blue line at year 2001 to the House 1319 marker. Clear **Show the two-input plane** to see that same year fixed in a flat chart. Area changes along the line.
- **Select Area + year + quality.** Point to the added quality term and substitute House 1319’s quality rating, 8. Read the third estimate, $261,755.14. Each model fits all its coefficients together on the same 876 training rows by minimizing the same squared-error cost.
- **Compare the estimates with the same sale price.** House 1319 sold for $275,000. Its residual moves from +$62,384.11 with area only to +$35,166.84 with area and year, then to +$13,244.86 with all three features. The group comparison evaluates the candidates across many houses.
- **If asked what changed.** Open **Break down the change from the previous model**. The first refit raises House 1319’s estimate by $27,217.27 and the second raises it by another $21,921.98. The table shows how the changes in the feature terms and the intercept add up to the difference. Use **+5 years** in the two-feature model to show what its year coefficient of $1,066.46 per year does with area held fixed. Use **+1 quality point** in the three-feature model to show the same idea for quality.
- **Resume the same Colab runtime after the visual.** Jump to **From one feature to three** with the area-only fit already run. Show `year_columns = area_columns + ["YearBuilt"]` and fit it. Then show `expanded_columns = year_columns + ["OverallQual"]` and fit again. The target `y` remains `SalePrice`. Run through the **House 1319 · same house, three models** table and match its estimates to the browser. [Open the feature exercise in Colab](https://colab.research.google.com/github/sharanharsoor/ml-learning-lab/blob/main/labs/industry-sessions/notebooks/01-house-price-linear-regression.ipynb#scrollTo=house-multiple)

The notebook ends with **Optional · Understand R²** for self-study. The training example uses the fitted area-only model. The validation example also uses the earlier validation scores. [Open the optional R² walkthrough in Colab](https://colab.research.google.com/github/sharanharsoor/ml-learning-lab/blob/main/labs/industry-sessions/notebooks/01-house-price-linear-regression.ipynb#scrollTo=house-fit-r2)

**Hand off on the default route.** “We’ve used area, year and quality to estimate the price of the same house. Next, let’s follow that saved model into the analyst’s workflow.”

**Hand off with evaluation included.** “We’ve compared three estimates for one house. Across many houses, how much does the size-only line improve on making the same prediction for everyone? Then we’ll compare the three models on the same validation sales.”

### 1:15–1:32 · Measure fit and check the result

Use this section on the full route after **From one feature to three**. On the default route, continue to **Follow the model to a user**. The later times follow the full route. On the default route, the time can go to learner practice with the feature controls or to production and interview discussion.

[Mean price, fitted line, and R²](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/?include=evaluation#r-squared) · [Compare the fitted models](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/?include=evaluation#compare) · [Diagnose fit](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/?include=evaluation#diagnostic)

**1:15–1:22 · Compare the same dots against two lines**

**Say.** “RMSE gives us an error scale in dollars. R² asks how much squared error the model removed compared with giving everyone the mean price.” The optional visual and the Colab appendix both use the area-only model to show that comparison.

- **Start with Mean price.** Ask what we would predict with zero input columns. The best constant under squared error is the mean of the 876 training prices, $183,797.52. Draw the vertical gaps from the displayed prices to that constant. House 723 sold for $124,500, giving a gap of about −$59,297.52. Under **Score all training houses**, the selected rule's SSE equals SST. We are comparing the mean with itself, so `R² = 1 − 1 = 0`.
- **Switch to Fitted line.** The chart, House 723 calculation, and all-house score update together. House 723's estimate becomes $108,339.72 and its gap becomes +$16,160.28. The area model can improve many gaps while making some larger. For the same 876 actual prices, `SST = Σ(yᵢ − ȳ)² ≈ 5,902,713,777,848.54 dollars²` stays fixed, and the fitted line gives `SSE = Σ(yᵢ − ŷᵢ)² ≈ 2,782,426,406,053.44 dollars²`. Read `SSE ÷ SST ≈ 47.14%` as the share of the mean rule’s squared error that remains.
- **Read the reduction.** `R² = (SST − SSE) ÷ SST = 1 − SSE ÷ SST ≈ 0.53`. The area-only line removes about 52.86% of the squared error of the mean-price rule on these training houses. Dividing both sums by 876 gives the same ratio of MSEs. Mean-rule MSE is the average squared spread of actual prices around their mean. With varying prices, R² is 1 for exact predictions, 0 when squared error matches the reference, and negative when squared error exceeds it. For change in estimated price per square foot, read the slope. For performance on unseen houses, use validation or test. [R² definition and interpretation](https://scikit-learn.org/stable/modules/generated/sklearn.metrics.r2_score.html)
- **Move the constant estimate.** Open **Why compare with the mean, and why does SST stay fixed?** Point along the purple horizontal line from left to right. Area changes and the estimate stays the same. Follow the orange vertical gap up or down at House 723’s area. Click **$10,000 lower** to shrink that one gap even as total squared error increases. Click **$10,000 higher** to see the same additional 87,600,000,000 dollars². The dashed training mean and the actual sale dots stay fixed. Return to **At the mean** to show the smallest total for one constant.

**1:22–1:28 · Compare candidates and test the choice**

- **Follow MSE into RMSE.** Under **From MSE to an error scale in dollars**, show how the square root of the area-only line’s training MSE, 3,176,285,851.66 dollars², gives $56,358.55 on those same 876 houses. The square root preserves the order of the scores. Then keep the fits fixed and apply that process to the 292 different houses in validation. This changes the rows and therefore the errors.
- **Compare the same 292 validation houses.** Open **Reveal validation comparison**. The training-mean baseline gives RMSE of $70,968.27, area only $49,111.76, area plus year $40,072.73, and area plus year and quality $32,944.09. Choose the three-feature model by the lowest validation RMSE. Show MAE if learners want the average size of a miss in dollars.
- **Trace the metric for another model.** Leave the validation group fixed. Use **Work out a model** to update the one-house example and the group calculation. The highlighted row continues to mark the RMSE winner.
- **Explain the validation R² reference if asked.** For the size-only model, `R² = 1 − 704,293,648,927.53 ÷ 1,435,281,608,450.67 ≈ 0.51`. The denominator uses departures from the validation group’s actual mean of $172,790.85. Computing the score uses known validation outcomes. Making baseline predictions uses the mean from training. Area plus year scores about 0.67 and area plus year and quality scores about 0.78 on validation.
- **Quiz 6 (evaluation route).** Ask how to compare the effect of adding features on the same validation houses.
- **Reveal the local test.** Open the results for the 292 different houses held aside for the final assessment. Report the chosen model’s test RMSE of $46,673.49, MAE of $28,959.99, and R² of about 0.65. Call the checked three-feature model **Ames v1** before moving to the pricing workflow.

**1:28–1:32 · Diagnose fit**

- **Explain underfitting.** A limited model can miss real structure. The baseline gives every house an identical prediction. If training and validation errors are both high, look for a missing relevant input such as quality or a pattern the model cannot represent. Checking plots and business knowledge helps diagnose the cause.
- **Explain overfitting.** A flexible model can adapt to peculiarities in the training sample. On the same training houses, adding an input to ordinary least squares can only leave training SSE unchanged or reduce it because the model can assign that input a coefficient of zero. In the complexity demo, point out where training error decreases and validation error increases. Show why we might simplify the fit, collect better examples, or regularize in a follow-up lesson.
- **Explain bias and variance at a high level.** Think across repeated training samples. A model that repeatedly misses a real pattern shows bias from restrictive assumptions. Predictions that swing a lot when training examples change show high variance. The train/validation error pattern is a diagnostic clue, and the repeated-sample idea explains why the pattern can occur.
- **Quiz 7 (evaluation route).** Ask what to investigate when training error falls and validation error rises.

**Hand off.** “We picked Ames v1 on validation and checked it on separate test sales. How does an estimate from that model get to the person who needs it?”

### 1:32–1:42 · Follow the model to a user

[From a listing to a price estimate](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#production)

Walk House 1319 through the on-screen flow using the three-feature model learners just traced. On the full route, remind them how we selected it on validation and checked it on separate test houses.

1. Select **Use House 1319** to fill in living area 1,787 ft², quality 8, and year built 2001. Read the expected inputs and explain why an unusual or incomplete listing would go to an analyst for review.
2. Select **Check listing and score**. Read the $261,755.14 estimate and the model version **Ames v1**. The analyst can review the estimate alongside comparable sales.
3. Select **Load its recorded sale price**, then **Calculate and log this error**. Match the later $275,000 sale to the original estimate for House 1319 and read the residual of +$13,244.86. Use the property identifier and model version to explain how the team joins estimates with later sales.

**Quiz 6 (Quiz 8 with evaluation).** Ask which two prices measure the error of the estimate the analyst originally received.

### 1:42–1:48 · Monitor the model after launch

[ML lifecycle](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#lifecycle)

Trace the lifecycle aloud. Collect past examples, train and evaluate the model, put it to work, and monitor it as new listings and sales arrive. If the class tried another listing in the form, say that this slide resumes the historical House 1319 case in a fictional rollout. Ames v1’s original estimate was $261,755.14. The house sold for $275,000, giving an actual-minus-estimate residual of +$13,244.86.

- **Service health.** Are requests succeeding, and how long do they take? Track failed requests and response times.
- **Data drift.** Have the incoming listings changed? Compare current listing sizes with the sizes seen during training. The team can check inputs as soon as listings arrive.
- **Model performance.** Are completed sales coming in farther from their original estimates? After actual prices arrive, match them to the saved estimates and track a measure such as mean absolute error across recent sales. Use changes to guide investigation and evaluate any model update before replacing Ames v1.

**Ask.** “If every request succeeds, could the price estimates still get worse?” Yes. A service can respond successfully while the relationship between a home’s details and its eventual sale price changes. Outcome monitoring helps the team see that decline.

**If someone asks about tools.** Open the examples and point to the stage they support. The goal here is to know what teams check and why.

#### Can we update a saved model with new sales?

**Optional classroom question.** “We trained on one million sales. Two months later we have 200,000 more. Can we load the old model and keep training from there?” Yes, if the estimator supports incremental training. Save the fitted estimator and its fitted preprocessing so you can restore what the model learned and give it the same inputs in the same units.

1. **Refit the class model.** With the notebook’s `LinearRegression`, `.fit()` uses the rows you pass in. To give all 1.2 million sales equal weight in an ordinary least-squares fit, pass all 1.2 million. Passing 200,000 fits a fresh line using that batch. [scikit-learn LinearRegression](https://scikit-learn.org/stable/modules/generated/sklearn.linear_model.LinearRegression.html)
2. **Resume an incremental estimator.** Train an `SGDRegressor` on the first million, then save its fitted state and preprocessing. When the next sales have actual closing prices, reload the estimator, transform those rows with the saved preprocessing, and call `partial_fit()` on each new batch. It updates the previous coefficients. The learning rate and sequence of batches affect the result, so the updated line can differ from a pooled least-squares fit. [Save and load a fitted model](https://scikit-learn.org/stable/model_persistence.html) · [SGDRegressor.partial_fit](https://scikit-learn.org/stable/modules/generated/sklearn.linear_model.SGDRegressor.html#sklearn.linear_model.SGDRegressor.partial_fit)
3. **Reuse summaries for an exact pooled fit.** Show the idea with a constant-price model. One million sales averaging $200,000 plus 200,000 averaging $260,000 give a combined mean of $210,000. Add the new count and price sum to the saved count and price sum. For an area-only line, keeping the count and sums of area, price, squared area, and area × price is enough to recover the pooled fit with the same features and weights. Those summaries retain information beyond the two fitted coefficients.

**Connect it to monitoring.** New listings can be scored immediately. Closed sales supply labels for an update. Collect them continuously and train a candidate on a schedule or when the evidence calls for it. If the market has changed, compare the current model, a full-history refit, and a model fitted to more recent sales on the same later period held out from training. Promote the update when the evaluation supports it. [Time-ordered evaluation](https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.TimeSeriesSplit.html)

#### When do we need more RAM or a GPU?

**Optional classroom question.** “Will millions of rows need a GPU?” Start by counting the numeric columns that actually enter the model after preprocessing and checking the solver. For a dense feature matrix with 8 bytes per value, multiply `rows × columns × 8 bytes`. At 1.2 million rows, three numeric columns take **28.8 MB** and 1,000 columns take **9.6 GB**. Those figures cover the feature matrix alone. Include the target, preprocessing, temporary copies, and solver workspace when measuring peak memory.

- **If RAM is limiting the job.** Consider loading rows in batches with a compatible estimator, using a sparse representation when most feature values are zero, or using a machine with more memory. The compressed file size on disk measures storage. The expanded training data and workspace determine the RAM required. [scikit-learn scaling strategies](https://scikit-learn.org/stable/computing/scaling_strategies.html)
- **If the data fits and training takes too long.** Start with a CPU benchmark on representative data. CPU is a reasonable starting point for the three Ames inputs. For a large parallel workload, compare with a solver that supports GPUs. Measure end-to-end time, including preparation and data transfer, and check the GPU’s own memory. [RAPIDS GPU linear regression](https://docs.rapids.ai/api/cuml/legacy/api/generated/cuml.linear_model.linearregression/)

### 1:48–2:00 · Practice an interview answer and recap

[Interview questions and answers](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#interviews)

**Sales transfer.** “A retail planner uses prior weeks’ sales to estimate next week’s sales from a known promotion budget. An illustrative line of `3 × budget + $4,000` predicts $10,000 from a $2,000 budget.” Train on earlier weeks and evaluate on later weeks. Describe the slope as a predictive association.

Ask for a 30-second answer before opening each explanation.

- **What makes the model linear?** The prediction is an intercept plus a weighted sum of the input features. With one untransformed feature, the plot is a straight line. With several inputs, read each slope holding the other model inputs fixed.
- **What does fitting minimize?** Ordinary least squares minimizes the sum of squared residuals on training data. With a fixed number of training rows, minimizing MSE gives the same coefficients. Gradient descent uses the cost’s derivatives to make a series of updates. The direct solver in our Colab fit computes the least-squares coefficients from the training rows. Validation tells us how the resulting model predicts elsewhere.
- **When might we report MAE instead of RMSE?** Both are in dollars. MAE weights a $20,000 miss twice as much as a $10,000 miss. In the squared error that RMSE is based on, that miss contributes four times as much to the average. Use the metric that reflects what costly errors mean for the decision.
- **How do you detect and respond to overfitting?** Compare training and validation errors on appropriate splits. A widening gap as flexibility increases is a sign to investigate. Try a simpler model or regularization and compare again on validation. Reserve test for the final choice.
- **What about a house far larger than anything in training?** Check the training area range. The line can extrapolate, but there is little evidence the relationship holds that far. Flag the estimate for closer review or gather comparable sales.
- **Does a positive area coefficient prove a renovation pays for itself?** The coefficient describes a fitted prediction for a change in an input. Larger houses can also differ in neighborhood, age, and condition. Estimating the effect of a renovation needs a suitable causal design.

**Quiz 7 (Quiz 9 with evaluation).** Ask how to handle an estimate for a house outside the training range.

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

### Quiz 4 · Find the least-squares line

[Open Quiz 4](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#quiz-4)

**When to use it.** After pointing out the flat tangent on the Ames cost graph and comparing the direct fit with gradient descent.

**Question.** On the Ames cost graph, the tangent is flat at the bottom. How does the direct least-squares calculation use this to find the best-fitting house-price line?

- A. Set the house-price slope to zero so the fitted line is flat.
- B. Set the total squared error to zero so every sale price is predicted exactly.
- C. Set the cost derivatives to zero and solve for the slope and intercept.
- D. Take repeated downhill steps that update the slope and intercept.

**Correct answer.** C

**Explain.** The graph gives each tilt its best intercept, so the line passes through the average point. At the bottom of the U, the cost gradient is zero and total squared error is smallest. The fitted house-price slope there is $112.98 per square foot, and some predictions still miss the actual sale price. The direct fit solves two zero-gradient equations, one for slope and one for intercept. Gradient descent takes repeated downhill steps toward the same fit.

### Quiz 5 · Protect the final evaluation

[Open Quiz 5](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#quiz-5)

**When to use it.** After training and predicting for the validation house, before comparing candidates.

**Question.** You fit several models on training houses and chose one using validation error. Which rows should you use to report one final estimate of how it performs on new sales?

- A. The untouched local test houses
- B. The same training houses
- C. The same validation houses used to choose the model
- D. All houses combined, including the training houses

**Correct answer.** A

**Explain.** Training fits the models and validation helps select one. The untouched test rows provide an independent check once the choice is locked.

### Quiz 6 · Check a live prediction

[Open Quiz 6](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#quiz-6) · [Open Quiz 8 with evaluation](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/?include=evaluation#quiz-8)

**When to use it.** After tracing a prediction from a listing to the actual sale price.

**Question.** Two months ago, the team gave an analyst a price estimate for a house. The house sells today. Which two prices should the team compare to measure the error of the original estimate?

- A. The actual sale price and the original estimate for that house
- B. The actual sale price and the estimate for the next listing
- C. The original estimate and the model’s average training price
- D. The actual sale price and an estimate generated today by a newer model

**Correct answer.** A

**Explain.** For House 1319, compare the $275,000 sale price with the original estimate of $261,755.14. Actual minus estimated is +$13,244.86, so the original estimate was too low. Comparing the sale price with a new estimate would measure the newer model’s error on this sale. You can evaluate that model separately on sales kept out of its training and selection.

### Quiz 7 · Read a prediction outside the training range

[Open Quiz 7](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#quiz-7) · [Open Quiz 9 with evaluation](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/?include=evaluation#quiz-9)

**When to use it.** After the interview recap, before the closing summary.

**Question.** A new house is much larger than every house in training. How should the analyst handle the model’s price estimate?

- A. Use it with the same confidence as a typical training-range estimate.
- B. Treat it as a guaranteed minimum sale price.
- C. Trust it if the model had low overall training error.
- D. Flag it for review and look for comparable large houses.

**Correct answer.** D

**Explain.** The line can extend beyond the sizes it learned from. The estimate relies on that relationship continuing, so review it against relevant sales.

### Evaluation route quizzes

Use these polls after Quiz 5 on the route that includes **Did the model improve?**.

#### Quiz 6 · Compare models fairly

[Open Quiz 6](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/?include=evaluation#quiz-6)

**When to use it.** After comparing the same metric for both models on the same validation houses.

**Question.** You have a size-only model and a model that also uses quality and year built. Which comparison helps you judge whether the extra features helped?

- A. Use the candidate with the largest coefficients.
- B. Compare training RMSE for one with validation RMSE for the other.
- C. Evaluate each model on different validation houses.
- D. Compare RMSE for both on the same validation houses.

**Correct answer.** D

**Explain.** Use the same houses and the same metric for both models. This keeps the scoring conditions fixed when you compare their predictions.

#### Quiz 7 · Spot a warning sign

[Open Quiz 7](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/?include=evaluation#quiz-7)

**When to use it.** After showing the complexity demo, before the production flow.

**Question.** A more flexible model lowers training error but raises validation error on the same split. What should you investigate first?

- A. Whether the flexible model needs even more complexity
- B. Whether the flexible model is overfitting
- C. Whether the validation labels should be used for fitting
- D. Whether training error alone is enough to choose it

**Correct answer.** B

**Explain.** The model improved on examples it fitted and got worse on new examples. Compare simpler candidates on the same validation rows before choosing.

## Optional third hour

[Practice lab](https://sharanharsoor.github.io/ml-learning-lab/industry-sessions/#extension)

- **2:00–2:15 · Diagnose errors.** In Colab, open the largest-miss tables for the size-only model on the same 292 labeled validation houses. Pick an overestimate and an underestimate. Read the predicted price, actual price, and residual for each, then use the quality column to ask what a one-feature model could miss.
- **2:15–2:35 · Compare another feature set.** Start with area and year built in the notebook. Ask learners to swap year built for quality and rerun the comparison on the same validation split. Treat this comparison as practice and keep the core lesson’s reported test result attached to the model evaluated there.
- **2:35–2:50 · Prepare a submission.** The classroom’s final test uses labeled rows held out from `train.csv`. For the competition exercise, upload the separate, unlabeled Kaggle `test.csv`. Predict its rows with the selected model and show the required `Id` and `SalePrice` columns. Kaggle evaluates RMSE between the logs of positive predictions and observed prices. Our classroom evaluation reports plain-dollar RMSE and MAE. [Kaggle metric and format](https://www.kaggle.com/competitions/house-prices-advanced-regression-techniques/overview/description)
- **2:50–3:00 · Reverse teach.** Ask one learner to explain how the house prediction was calculated and another to explain how they would check and deliver it. Open the interview answers after they respond.

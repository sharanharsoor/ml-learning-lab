(() => {
  const read = (id) => document.getElementById(id);
  const { passages, cases, trace_examples: traces } = JSON.parse(read("scenario-data").textContent);
  const openingCase = cases[0];
  const retrievalCase = cases.find((item) => item.id === "clearance-return");
  const detailLabels = {
    eligible: "Return eligibility",
    deadline_days: "Return deadline",
    clock_start: "Window starts at",
    clearance_eligible: "Final-sale item eligibility",
    asks_delivery_date: "Asks for the delivery date",
  };
  const number = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });
  const percent = (n, d) => `${number.format(100 * n / d)}%`;

  function useTeachingCopy() {
    const [, options = ""] = location.hash.split("?", 2);
    const notebook = new URLSearchParams(location.search).get("notebook")
      ?? new URLSearchParams(options).get("notebook");
    if (!notebook || !/^[\w-]{20,100}$/.test(notebook)) return;
    for (const link of document.querySelectorAll('a[href^="https://colab.research.google.com/drive/"]')) {
      const destination = new URL(link.href);
      destination.pathname = `/drive/${notebook}`;
      destination.search = "";
      if (link.dataset.classCell) destination.hash = `scrollTo=${link.dataset.classCell}`;
      link.href = destination.href;
    }
    for (const item of document.querySelectorAll("[data-class-notebook]")) item.hidden = false;
    for (const item of document.querySelectorAll("[data-original-notebook]")) item.hidden = true;
  }

  function element(tag, value = "", className = "") {
    const node = document.createElement(tag);
    node.textContent = value;
    if (className) node.className = className;
    return node;
  }

  function status(label, state) {
    const badge = element("span", label, "status-chip");
    badge.dataset.status = state;
    return badge;
  }

  function passedBadge(passed) {
    return passed ? status("Pass", "pass") : status("Fail", "fail");
  }

  function tableRow(header, ...cells) {
    const row = element("tr");
    const label = element("th", header);
    label.scope = "row";
    row.append(label);
    for (const value of cells) {
      const cell = element("td");
      cell.append(value);
      row.append(cell);
    }
    return row;
  }

  function formatFact(key, value) {
    if (value === undefined) return "Missing";
    if (key === "deadline_days") return `${value} days`;
    if (typeof value === "boolean") return value ? "Yes" : "No";
    return value;
  }

  function evalCase(item, version) {
    const checked = Object.entries(item.expected_facts).map(([key, expected]) => {
      const observed = item[version].facts[key];
      return { key, expected, observed, correct: expected === observed };
    });
    return { checked, passed: checked.every((fact) => fact.correct) };
  }

  function showScore(version) {
    const { checked, passed } = evalCase(openingCase, version);
    read("selected-answer").textContent = openingCase[version].answer;
    read("fact-results").replaceChildren(...checked.map(({ key, expected, observed, correct }) =>
      tableRow(detailLabels[key], formatFact(key, expected), formatFact(key, observed), passedBadge(correct)),
    ));
    read("case-outcome").replaceChildren(
      passedBadge(passed),
      passed ? " All required facts match." : " One or more required facts differ.",
    );
  }

  function showBatch(version) {
    let passes = 0;
    const rows = cases.map((item) => {
      const { checked, passed } = evalCase(item, version);
      if (passed) passes++;
      const mismatches = checked.filter((fact) => !fact.correct).map(({ key, observed }) =>
        `${detailLabels[key]} ${observed === undefined ? "missing" : "differs"}`,
      );
      const row = tableRow(item.question, passedBadge(passed), passed ? item.pass_reason : mismatches.join(" · "));
      const reply = element("p", "", "eval-reply");
      reply.append(element("span", "Chatbot reply", "message-label"), item[version].answer);
      row.firstElementChild.append(reply);
      return row;
    });
    read("eval-results").replaceChildren(...rows);
    read("eval-rate").textContent = `Eval pass rate = cases passed ÷ cases run = ${passes} ÷ ${cases.length} = ${percent(passes, cases.length)}`;
  }

  function connectPipeline() {
    const buttons = Array.from(read("pipeline-steps").querySelectorAll("button"));
    const { checked, passed } = evalCase(openingCase, "baseline");
    const facts = checked.map(({ key, expected }) =>
      `${detailLabels[key]} · ${formatFact(key, expected)}`,
    );
    const changes = checked.filter((fact) => !fact.correct).map(({ key, observed, expected }) =>
      `${detailLabels[key]} · Observed ${formatFact(key, observed)}, expected ${formatFact(key, expected)}`,
    );
    const response = {
      test: [openingCase.question, ...facts],
      app: [openingCase.baseline.answer],
      evaluator: changes,
      result: [passedBadge(passed), "The scorer keeps the case and its failed checks together for review."],
    };
    function showStep(active) {
      for (const button of buttons) button.setAttribute("aria-pressed", String(button === active));
      read("pipeline-step").replaceChildren(...response[active.dataset.step].map(
        (line) => typeof line === "string" ? element("p", line) : line,
      ));
    }
    for (const button of buttons) button.addEventListener("click", () => showStep(button));
    showStep(buttons[0]);
  }

  function connectStepper(controlsId, outputId, key, render, showTrack = true) {
    const controls = read(controlsId);
    const buttons = Array.from(controls.querySelectorAll("button"));
    const output = read(outputId);
    const track = showTrack ? element("div", "", "demo-track") : null;
    if (track) {
      track.setAttribute("aria-hidden", "true");
      track.append(element("span"));
      controls.after(track);
    }

    function selectStep(button) {
      for (const item of buttons) item.setAttribute("aria-pressed", String(item === button));
      track?.style.setProperty("--position", `${100 * buttons.indexOf(button) / (buttons.length - 1)}%`);
      const pane = element("div", "", "demo-arrival");
      pane.append(...render(button.dataset[key]));
      output.replaceChildren(pane);
    }

    for (const button of buttons) button.addEventListener("click", () => selectStep(button));
    selectStep(buttons[0]);
  }

  function showEvaluator(choice) {
    const choices = {
      label: [
        "Use a direct comparison",
        "The policy allows 30 days from delivery. At day 45, the expected decision is ineligible. A reply that approves the return fails.",
        "In Colab, the same comparison checks a movie review’s predicted sentiment against its dataset label.",
      ],
      format: [
        "Use a programmatic rule",
        "A response can include the required eligible and days fields with the right data types and still give a 60-day deadline.",
        "Use a schema check for structure and a separate policy check for the values.",
      ],
      similarity: [
        "Compare the words or meaning with a reference",
        "“60 days from delivery” shares three of four words with “30 days from delivery.” The shared wording gives overlap credit.",
        "Use BLEU or ROUGE for overlap, BERTScore for contextual token similarity, and a policy check for the actual deadline.",
      ],
      rubric: [
        "Use a rubric with a human reviewer or an LLM judge",
        "Does the reply politely give the customer a clear next step? Consider “Sorry, the return window has closed. If the delivery date on your order looks wrong, contact support.”",
        "This is a reference-free check. The grader uses the rubric to score tone and clarity.",
      ],
    };
    const [method, example, interpretation] = choices[choice];
    return [element("strong", method), element("p", example), element("p", interpretation)];
  }

  function showInference(stage) {
    const review = "It’s a charming and often affecting journey.";
    const response = '{"sentiment":"positive"}';
    const stages = {
      prompt: [
        "Combine instructions and the review",
        `Review: “${review}”`,
        "Ask for a JSON object with one sentiment label: positive or negative. The dataset’s reference label stays with the evaluator.",
      ],
      call: [
        "Read the text returned by the model",
        response,
        "This is an illustrative response. The live Colab function calls the configured model and reads its generated message.",
      ],
      parse: [
        "Extract a usable label",
        `${response} → positive`,
        "The parser reads the sentiment field. An empty response or invalid label needs its own error result.",
      ],
      score: [
        "Compare the prediction with the reference",
        "Predicted: positive · Reference: positive · Score: 1",
        "Repeat for every review in the same sample. Accuracy is the share of reviews with a correct label.",
      ],
    };
    const [title, example, explanation] = stages[stage];
    return [element("strong", title), element("p", example, "formula"), element("p", explanation)];
  }

  function showAppStage(stage) {
    const { baseline } = openingCase;
    const stages = {
      question: ["Read the customer’s request", openingCase.question, "We know the headphones arrived 45 days ago. The chatbot still needs the store’s current return policy."],
      retrieve: [
        "Search retrieves a ranked list of passages",
        baseline.ranked.map((id) => passages[id].title).join(" → "),
        "Search found the current policy in second place. Next, check which passages the app sends to the model.",
      ],
      context: [
        "The app supplies just one passage",
        passages[baseline.context[0]].text,
        "This is the text the model actually received. The current policy was in the search results and was left out of the prompt.",
      ],
      generate: ["The model writes a reply using its input", baseline.answer, "The reply follows the expired passage. Check the advice against the store’s current return policy."],
      answer: ["The customer sees the final answer", baseline.answer, "The chatbot replied successfully, but the answer fails the policy check. The headphones arrived 45 days ago, outside the 30-day window."],
    };
    const [title, evidence, reasoning] = stages[stage];
    return [element("strong", title), element("p", evidence), element("p", reasoning)];
  }

  function showRubricAnswer(example) {
    const answers = {
      complete: { score: 2, text: "No. The 30-day window starts at delivery, and your headphones arrived 45 days ago.", reason: "The decision matches the policy and explains the applicable rule." },
      partial: { score: 1, text: "No, the return window has passed.", reason: "The decision is correct. The answer leaves out the deadline and when the window starts." },
      wrong: { score: 0, text: openingCase.baseline.answer, reason: "The reply contradicts the current policy and approves a return after the deadline." },
    };
    const { score, text, reason } = answers[example];
    const meter = element("div", "", "rubric-meter");
    meter.setAttribute("aria-hidden", "true");
    for (const point of [1, 2]) {
      const cell = element("span", String(point));
      if (point <= score) cell.className = "earned";
      meter.append(cell);
    }
    return [
      element("strong", `${score} of 2`),
      meter,
      element("p", text, "bot-message"),
      score >= 1 ? status("Correct decision", "pass") : status("Wrong decision", "fail"),
      " ",
      score === 2 ? status("Policy reason present", "pass") : status("Policy reason missing or wrong", "neutral"),
      element("p", reason),
    ];
  }

  function passageDetails(id, matches) {
    const item = passages[id];
    const content = element("details");
    const summary = element("summary", item.title);
    if (matches !== undefined) {
      summary.append(" ", matches ? status("Expected evidence", "pass") : status("Outside expected evidence", "neutral"));
    }
    content.append(summary, element("p", item.text));
    return content;
  }

  function connectSamplingLab() {
    const tokens = [
      { name: "confirm", logit: 3 },
      { name: "check", logit: 2 },
      { name: "share", logit: 1 },
      { name: "guess", logit: 0 },
    ];
    const temperature = read("sampling-temperature");
    const k = read("sampling-k");
    const p = read("sampling-p");
    const modeButtons = read("sampling-modes").querySelectorAll("button");
    const flow = read("sampling-flow").querySelectorAll("[data-sampling-stage]");
    const lab = read("sampling-lab");
    const guide = read("sampling-stage-guide");
    const stageGuide = {
      logits: "Look at the raw scores beside the words. The transformer gives confirm a score of 3 and check a score of 2 for this example. A higher score ranks the word ahead of a lower one.",
      temperature: "Try temperatures 0.5 and 2. Read the three calculation rows below the slider and follow confirm in the After temperature column.",
      filter: "Choose Top-k or Top-p. Read Ready to sample to see which words stay eligible and how their probabilities have been rescaled.",
      draw: "Try 20% and then 80%. Watch where the marker lands and which word fills the blank.",
    };
    const marker = read("sampling-marker");
    const drawWord = read("sampling-draw-word");
    const sweep = read("sampling-sweep");
    const temperatureButtons = document.querySelectorAll("[data-sampling-temperature]");
    const comparisonButtons = document.querySelectorAll("[data-sampling-compare]");
    const comparisonResult = read("sampling-comparison-result");
    const exampleTopP = 0.8;
    const comparisonMarker = 0.8;
    const scientificNumber = new Intl.NumberFormat("en", { notation: "scientific", maximumFractionDigits: 2 });
    const formatWeight = (value) => (value >= 100000 ? scientificNumber : number).format(value);
    let mode = "all";
    let draw;
    let sweepTimer;

    function makeBar(label) {
      const value = element("span", "", "sampling-prob-value");
      const track = element("span", "", "sampling-bar");
      const bar = element("i");
      track.setAttribute("aria-hidden", "true");
      track.append(bar);
      const wrapper = element("div", "", "sampling-probability");
      wrapper.append(element("span", label + " ", "sr-only"), value, track);
      return { wrapper, value, bar };
    }

    const rows = tokens.map(({ name, logit }) => {
      const row = element("div", "", "sampling-token-row");
      row.dataset.token = name;
      const token = element("div", "", "sampling-token");
      const before = makeBar("After temperature");
      const after = makeBar("Ready to sample");
      token.append(element("strong", name), element("span", "Raw score " + logit));
      row.append(token, before.wrapper, after.wrapper);
      const segment = element("span", "", "sampling-segment");
      segment.dataset.token = name;
      const legend = element("li", name);
      legend.dataset.token = name;
      const interval = element("li");
      interval.dataset.token = name;
      const intervalWork = element("span");
      interval.append(element("strong", name), intervalWork);
      return { row, before, after, segment, legend, interval, intervalWork };
    });
    read("sampling-candidates").replaceChildren(...rows.map(({ row }) => row));
    read("sampling-draw-strip").replaceChildren(...rows.map(({ segment }) => segment));
    read("sampling-draw-words").replaceChildren(...rows.map(({ legend }) => legend));
    read("sampling-intervals").replaceChildren(...rows.map(({ interval }) => interval));

    function showStage(stage) {
      if (lab.dataset.samplingFocus === stage) return;
      lab.dataset.samplingFocus = stage;
      guide.textContent = stageGuide[stage];
      for (const step of flow) {
        const active = step.dataset.samplingStage === stage;
        if (active) step.setAttribute("aria-current", "step");
        else step.removeAttribute("aria-current");
      }
    }

    function render(stage) {
      const t = Number(temperature.value);
      const scaledScores = tokens.map(({ logit }) => logit / t);
      const weights = scaledScores.map((score) => Math.exp(score));
      const total = weights.reduce((sum, weight) => sum + weight, 0);
      const probabilities = weights.map((weight) => weight / total);

      let kept = tokens.length;
      if (mode === "k") kept = Number(k.value);
      if (mode === "p") {
        let cumulative = 0;
        const threshold = Number(p.value);
        const last = probabilities.findIndex((probability) => {
          cumulative += probability;
          return cumulative >= threshold;
        });
        if (last !== -1) kept = last + 1;
      }
      const mass = probabilities.slice(0, kept).reduce((sum, probability) => sum + probability, 0);
      const final = probabilities.map((probability, index) => index < kept ? probability / mass : 0);

      let selected = -1;
      let start = 0;
      let selectedComparison = "";
      const drawPosition = draw === undefined ? "" : percent(draw, 1);
      for (const [index, probability] of final.entries()) {
        const eligible = index < kept;
        const end = index === kept - 1 ? 1 : start + probability;
        const containsDraw = eligible && draw >= start && draw < end;
        const left = percent(start, 1);
        const right = percent(end, 1);
        if (containsDraw) {
          selected = index;
          selectedComparison = drawPosition === right
            ? drawPosition + " falls below the right endpoint before rounding."
            : left + " ≤ " + drawPosition + " < " + right;
        }
        const { row, before, after, segment, legend, interval, intervalWork } = rows[index];
        row.dataset.kept = String(eligible);
        row.dataset.selected = String(containsDraw);
        before.value.textContent = percent(probabilities[index], 1);
        before.bar.style.width = 100 * probabilities[index] + "%";
        after.value.textContent = percent(probability, 1);
        after.bar.style.width = 100 * probability + "%";
        segment.style.left = 100 * start + "%";
        segment.style.width = 100 * probability + "%";
        legend.hidden = !eligible;
        legend.dataset.selected = String(containsDraw);
        interval.hidden = !eligible;
        interval.dataset.selected = String(containsDraw);
        intervalWork.textContent = left + " + " + percent(probability, 1) + " ≈ " + right;
        start = end;
      }

      read("sampling-temperature-value").textContent = t.toFixed(1);
      read("sampling-k-value").textContent = k.value;
      read("sampling-p-value").textContent = Number(p.value).toFixed(2);
      read("sampling-k-control").hidden = mode !== "k";
      read("sampling-p-control").hidden = mode !== "p";
      for (const button of modeButtons) {
        button.setAttribute("aria-pressed", String(button.dataset.samplingMode === mode));
      }
      for (const button of temperatureButtons) {
        button.setAttribute("aria-pressed", String(Number(button.dataset.samplingTemperature) === t));
      }
      showStage(stage);

      marker.hidden = draw === undefined;
      if (draw !== undefined) marker.style.left = 100 * draw + "%";
      const countLabel = kept === 1 ? "1 candidate" : kept + " candidates";
      const keptNames = tokens.slice(0, kept).map(({ name }) => name).join(", ");
      const announcement = mode === "all" ? "All four candidates stay eligible."
        : (mode === "k" ? "Top-k" : "Top-p") + " keeps " + countLabel + " (" + keptNames
          + "). They held " + percent(mass, 1) + " of the probability before rescaling.";
      read("sampling-filter-status").textContent = announcement;

      const name = selected < 0 ? "" : tokens[selected].name;
      const word = name || "___";
      read("sampling-selected").textContent = word;
      if (drawWord.textContent !== word) drawWord.textContent = word;

      const fixedComparison = mode === "p" && Number(p.value) === exampleTopP && draw === comparisonMarker;
      let comparisonActive = false;
      for (const button of comparisonButtons) {
        const active = fixedComparison && t === Number(button.dataset.samplingCompare);
        button.setAttribute("aria-pressed", String(active));
        comparisonActive ||= active;
      }
      comparisonResult.hidden = !comparisonActive;
      if (comparisonActive) {
        comparisonResult.textContent = "Confirm’s block ends at " + percent(final[0], 1)
          + ". The marker at 80% picks “" + name + ".”";
      }

      const logits = tokens.map(({ logit }) => logit).join(", ");
      const scaled = scaledScores.map((score) => number.format(score)).join(", ");
      read("sampling-scale-work").textContent = "(" + logits + ") ÷ " + number.format(t) + " ≈ (" + scaled + ")";
      const exponentials = scaledScores.map((score) => "exp(" + number.format(score) + ")").join(" + ");
      read("sampling-weight-work").textContent = "Confirm’s weight = exp(" + number.format(scaledScores[0])
        + ") ≈ " + formatWeight(weights[0]);
      read("sampling-total-work").textContent = "Total = " + exponentials + " ≈ " + formatWeight(total);
      read("sampling-softmax-work").textContent = formatWeight(weights[0]) + " ÷ " + formatWeight(total)
        + " ≈ " + percent(probabilities[0], 1);

      let filterWork = "All four tokens stay. Their probabilities already add up to 100%.";
      if (mode === "k") {
        filterWork = "k = " + k.value + ". Keep " + keptNames + " (total " + percent(mass, 1) + ").";
      }
      if (mode === "p") {
        const threshold = percent(Number(p.value), 1);
        const previousMass = mass - probabilities[kept - 1];
        const lastToken = tokens[kept - 1].name;
        const added = percent(probabilities[kept - 1], 1);
        filterWork = "p = " + threshold + ". Add " + lastToken + " at rank " + kept + ". "
          + percent(previousMass, 1) + " + " + added + " ≈ " + percent(mass, 1)
          + ". This is the first total to reach " + threshold + ". Keep " + countLabel + ".";
      }
      read("sampling-filter-work").textContent = filterWork;
      read("sampling-rescale-row").hidden = mode === "all";
      read("sampling-rescale-work").textContent = percent(probabilities[0], 1) + " ÷ " + percent(mass, 1)
        + " ≈ " + percent(final[0], 1);
      read("sampling-draw-work").textContent = name
        ? selectedComparison + " → " + name
        : "Try a pick to see where its marker lands.";
    }

    function stopSweep() {
      window.clearTimeout(sweepTimer);
      sweepTimer = undefined;
      sweep.textContent = "Play temperature sweep";
      sweep.setAttribute("aria-pressed", "false");
    }

    for (const step of flow) {
      step.addEventListener("click", () => {
        stopSweep();
        showStage(step.dataset.samplingStage);
      });
    }
    for (const button of modeButtons) {
      button.addEventListener("click", () => {
        stopSweep();
        mode = button.dataset.samplingMode;
        render("filter");
      });
    }
    for (const range of [temperature, k, p]) {
      range.addEventListener("input", () => {
        stopSweep();
        render(range === temperature ? "temperature" : "filter");
      });
    }
    for (const button of temperatureButtons) {
      button.addEventListener("click", () => {
        stopSweep();
        temperature.value = button.dataset.samplingTemperature;
        render("temperature");
      });
    }
    for (const button of document.querySelectorAll("[data-sampling-draw]")) {
      button.addEventListener("click", () => {
        stopSweep();
        draw = Number(button.dataset.samplingDraw);
        render("draw");
      });
    }
    function loadDrawExample(exampleTemperature, position) {
      stopSweep();
      temperature.value = exampleTemperature;
      mode = "p";
      p.value = String(exampleTopP);
      draw = position;
      render("draw");
    }
    read("sampling-quick-demo").addEventListener("click", () => {
      loadDrawExample("0.7", comparisonMarker);
      const lowerTemperatureWord = drawWord.textContent;
      loadDrawExample("1.2", comparisonMarker);
      const result = element("div", "", "policy-evidence");
      result.append(
        element("p", "Keep top-p at 0.80 and the draw marker at 80%. Only the temperature changes."),
        element("p", `At 0.7, “Please ${lowerTemperatureWord} the delivery date.”`),
        element("p", `At 1.2, “Please ${drawWord.textContent} the delivery date.”`),
      );
      read("sampling-quick-result").replaceChildren(result);
    });
    read("sampling-draw-example").addEventListener("click", () => loadDrawExample("1"));
    for (const button of comparisonButtons) {
      button.addEventListener("click", () => loadDrawExample(button.dataset.samplingCompare, comparisonMarker));
    }
    read("sampling-random").addEventListener("click", () => {
      stopSweep();
      draw = Math.random();
      render("draw");
    });
    sweep.addEventListener("click", () => {
      if (sweepTimer !== undefined) {
        stopSweep();
        return;
      }
      const temperatures = ["0.5", "1", "2"];
      let index = 0;
      function advance() {
        temperature.value = temperatures[index++];
        render("temperature");
        if (index < temperatures.length) sweepTimer = window.setTimeout(advance, 1250);
        else stopSweep();
      }
      sweep.textContent = "Stop sweep";
      sweep.setAttribute("aria-pressed", "true");
      advance();
    });
    window.addEventListener("hashchange", stopSweep);
    render("logits");
  }

  function showRetrieval(version) {
    const k = Number(read("retrieval-k").value);
    const ranked = retrievalCase[version].ranked.slice(0, k);
    const relevant = retrievalCase.evidence.filter((id) => ranked.includes(id));
    const missing = retrievalCase.evidence.filter((id) => !ranked.includes(id));
    read("ranked-results").replaceChildren(...ranked.map((id) => {
      const row = element("li", "", "result-card demo-arrival");
      row.append(passageDetails(id, relevant.includes(id)));
      return row;
    }));
    const count = relevant.length;
    for (const label of document.querySelectorAll("[data-retrieval-k]")) label.textContent = k;
    read("retrieval-hit").textContent = count > 0 ? `${count} ≥ 1 → 1 (hit)` : "0 < 1 → 0 (miss)";
    for (const [id, total] of [
      ["retrieval-precision", ranked.length],
      ["retrieval-recall", retrievalCase.evidence.length],
    ]) {
      const equation = read(id);
      const [numerator, denominator, result] = equation.querySelectorAll("mn");
      numerator.textContent = count;
      denominator.textContent = total;
      result.textContent = number.format(100 * count / total);
      equation.querySelector("[data-relation]").textContent = (10000 * count) % total === 0 ? "=" : "≈";
    }
    read("retrieval-missing").textContent = missing.length
      ? `Missing from the first ${k} ${k === 1 ? "result" : "results"}: ${missing.map((id) => passages[id].title).join(", ")}.`
      : "Both required passages are among these results.";
  }

  function connectDeadlineComparison() {
    const reference = ["30", "days", "from", "delivery"];
    read("deadline-ngram-reference").textContent = reference.join(" ");
    const replies = {
      wrong: {
        text: "60 days from delivery",
        result: "Fail",
        reason: "The reply starts the window at delivery, but it gives 60 days instead of 30.",
      },
      short: {
        text: "30 days",
        result: "Incomplete",
        reason: "The duration is correct. The reply leaves out when the 30 days start.",
      },
      reworded: {
        text: "thirty days after delivery",
        result: "Pass",
        reason: "The wording changed. The customer still gets the correct duration and starting point.",
      },
    };
    const reveal = read("reveal-deadline-checks");
    const checks = read("deadline-checks");
    let selected;

    const groups = (words, size) => words.slice(size - 1)
      .map((_, index) => words.slice(index, index + size).join(" "));
    const ratio = (matches, count) => `${matches} ÷ ${count} = ${percent(matches, count)}`;
    const names = ["Unigrams", "Bigrams", "Trigrams"];

    function scoreGroups(words, size) {
      const referenceGroups = groups(reference, size);
      const remaining = new Map();
      for (const group of referenceGroups) remaining.set(group, (remaining.get(group) || 0) + 1);
      const replyGroups = groups(words, size).map((group) => {
        const available = remaining.get(group) || 0;
        if (available > 0) remaining.set(group, available - 1);
        return { group, matched: available > 0 };
      });
      const matches = replyGroups.filter(({ matched }) => matched).map(({ group }) => group);
      return { replyGroups, referenceCount: referenceGroups.length, matches };
    }

    function showBleu(order, statistics, penalty, penaltyFactor) {
      const scores = statistics.slice(0, order);
      const geometric = read("deadline-geometric-" + order);
      const score = read(order === 2 ? "deadline-bleu" : "deadline-bleu-3");
      geometric.hidden = scores.some(({ replyGroups }) => replyGroups.length === 0);
      if (geometric.hidden) {
        score.textContent = `BLEU-${order} is unavailable because the reply has no ${order}-word groups.`;
        return;
      }
      const terms = scores.map(({ matches, replyGroups }) => `(${matches.length} ÷ ${replyGroups.length})`);
      const product = scores.reduce((value, { matches, replyGroups }) => value * matches.length / replyGroups.length, 1);
      const mean = order === 2 ? Math.sqrt(product) : Math.cbrt(product);
      const root = order === 2 ? "√" : "∛";
      const groupSizes = order === 2 ? "unigrams and bigrams" : "unigrams through trigrams";
      const meanPercent = percent(mean, 1);
      geometric.textContent = `Geometric mean (${groupSizes}) = ${root}[${terms.join(" × ")}] ≈ ${meanPercent}`;
      score.textContent = `BLEU-${order} = BP × GM = ${penaltyFactor} × ${meanPercent} ≈ ${percent(penalty * mean, 1)}`;
    }

    function showWords(id, words, matchedWords) {
      read(id).replaceChildren(...words.flatMap((word) => [
        element("span", word, matchedWords.includes(word) ? "deadline-match" : ""),
        " ",
      ]));
    }

    function showChecks(visible) {
      const { text, result, reason } = selected;
      const words = text.split(" ");
      const statistics = [1, 2, 3].map((size) => scoreGroups(words, size));
      const matches = statistics[0].matches;
      showWords("deadline-reference", reference, visible ? matches : []);
      showWords("deadline-reply", words, visible ? matches : []);
      checks.hidden = !visible;
      reveal.setAttribute("aria-expanded", String(visible));
      reveal.textContent = visible ? "Hide the checks" : "Reveal the checks";
      if (!visible) return;

      read("deadline-precision").textContent = "Unigram precision = " + ratio(matches.length, words.length);
      read("deadline-recall").textContent = "Unigram recall = " + ratio(matches.length, reference.length);
      const state = result === "Incomplete" ? "neutral" : result.toLowerCase();
      read("deadline-verdict").replaceChildren(status(result, state));
      read("deadline-reason").textContent = reason;

      const rows = statistics.map(({ replyGroups, matches, referenceCount }, index) => {
        const chips = element("div", "", "deadline-ngrams");
        for (const { group, matched } of replyGroups) {
          const chip = element("span", group, "deadline-ngram");
          chip.dataset.match = String(matched);
          chip.prepend(element("span", matched ? "✓ " : "× ", "deadline-ngram-mark"));
          chips.append(chip);
        }
        if (!replyGroups.length) chips.textContent = "None";
        return tableRow(
          names[index],
          chips,
          replyGroups.length ? ratio(matches.length, replyGroups.length) : "Unavailable (0 groups)",
          ratio(matches.length, referenceCount),
        );
      });
      read("deadline-ngram-counts").replaceChildren(...rows);

      const exponent = Math.min(0, 1 - reference.length / words.length);
      const penalty = Math.exp(exponent);
      const penaltyFactor = exponent < 0 ? `exp(1 − ${reference.length} ÷ ${words.length})` : "1";
      const lengths = `c = ${words.length}, r = ${reference.length}`;
      read("deadline-penalty").textContent = exponent < 0
        ? `BP = ${penaltyFactor} ≈ ${number.format(penalty)} (${lengths})`
        : `BP = 1 (${lengths})`;
      showBleu(2, statistics, penalty, penaltyFactor);
      showBleu(3, statistics, penalty, penaltyFactor);
      read("deadline-bleu-explanation").textContent = selected === replies.short
        ? "“30 days” leaves out “from delivery.” Both precisions are 100%, so their geometric mean is 1 and BLEU-2 equals the penalty expressed as a percentage."
        : "The Short reply example shows how “30 days” gets a multiplier below 1.";
      for (const order of [1, 2]) {
        const { matches, referenceCount } = statistics[order - 1];
        read("deadline-rouge-" + order).textContent = `ROUGE-${order} recall = ${ratio(matches.length, referenceCount)}`;
      }
      renderDeadlineBertScore(words, reference);
    }

    reveal.addEventListener("click", () => showChecks(checks.hidden));
    connectVersions("deadline-replies", (key) => {
      selected = replies[key];
      showChecks(false);
    });
  }

  function renderDeadlineBertScore(words, reference) {
    const vectors = new Map(reference.map((word, index) => [
      word,
      reference.map((_, dimension) => Number(dimension === index)),
    ]));
    vectors.set("60", [0.8, 0.6, 0, 0]);
    vectors.set("thirty", [0.96, 0.28, 0, 0]);
    vectors.set("after", [0, 0, 0.8, 0.6]);

    const replyVectors = words.map((word) => vectors.get(word));
    const approvedVectors = reference.map((word) => vectors.get(word));
    const cosine = (a, b) => {
      const dot = a.reduce((sum, value, index) => sum + value * b[index], 0);
      return dot / (Math.hypot(...a) * Math.hypot(...b));
    };
    const matrix = replyVectors.map((a) => approvedVectors.map((b) => cosine(a, b)));
    const columns = reference.map((_, column) => matrix.map((row) => row[column]));
    const rowMaximums = matrix.map((row) => Math.max(...row));
    const columnMaximums = columns.map((column) => Math.max(...column));

    const headings = ["Reply ↓ · Approved →", ...reference].map((label) => {
      const heading = element("th", label);
      heading.scope = "col";
      return heading;
    });
    read("deadline-bert-head").replaceChildren(...headings);

    function bestMatchArrow(direction, symbol, label) {
      const arrow = element("span", symbol, "deadline-bert-arrow");
      arrow.dataset.direction = direction;
      arrow.setAttribute("aria-hidden", "true");
      return [arrow, element("span", label, "sr-only")];
    }

    const rows = matrix.map((row, rowIndex) => {
      const label = element("th", words[rowIndex]);
      label.scope = "row";
      const cells = row.map((value, columnIndex) => {
        const cell = element("td", value.toFixed(2));
        cell.style.setProperty("--deadline-cosine", value);
        if (value > 0 && columnIndex === row.indexOf(rowMaximums[rowIndex])) {
          cell.append(...bestMatchArrow("row", "→", " Best in reply row"));
        }
        if (value > 0 && rowIndex === columns[columnIndex].indexOf(columnMaximums[columnIndex])) {
          cell.append(...bestMatchArrow("column", "↓", " Best in approved column"));
        }
        return cell;
      });
      const result = element("tr");
      result.append(label, ...cells);
      return result;
    });
    read("deadline-bert-cells").replaceChildren(...rows);

    const [a] = replyVectors;
    const [b] = approvedVectors;
    const products = a.map((value, index) => `${value} × ${b[index]}`).join(" + ");
    const lengths = `${number.format(Math.hypot(...a))} × ${number.format(Math.hypot(...b))}`;
    read("deadline-bert-cosine").textContent =
      `cos(${words[0]}, ${reference[0]}) = (${products}) ÷ (${lengths}) = ${matrix[0][0].toFixed(2)}`;

    const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
    const precision = mean(rowMaximums);
    const recall = mean(columnMaximums);
    const showMean = (values) => `(${values.map((value) => value.toFixed(2)).join(" + ")}) ÷ ${values.length}`;
    const f1 = (2 * precision * recall) / (precision + recall);
    read("deadline-bert-precision").textContent = `Precision = ${showMean(rowMaximums)} = ${precision.toFixed(2)}`;
    read("deadline-bert-recall").textContent = `Recall = ${showMean(columnMaximums)} = ${recall.toFixed(2)}`;
    read("deadline-bert-f1").textContent =
      `F1 = 2PR ÷ (P + R) = (2 × ${precision.toFixed(2)} × ${recall.toFixed(2)}) ÷ (${precision.toFixed(2)} + ${recall.toFixed(2)}) ≈ ${f1.toFixed(2)}`;
  }

  function traceStep(title, ...content) {
    const block = element("details", "", "span");
    const body = element("div", "", "span-body");
    body.append(...content);
    block.append(element("summary", title), body);
    return block;
  }

  function showTraces() {
    const cards = traces.map((trace, index) => {
      const card = element("article", "", "trace-card");
      const ranked = element("ol", "", "result-list");
      for (const id of trace.ranked) {
        ranked.append(element("li", passages[id].title, "result-card"));
      }
      const context = trace.context.map((id) => {
        const policy = element("blockquote", "", "policy-evidence");
        policy.append(element("strong", passages[id].title), element("p", passages[id].text));
        return policy;
      });
      card.append(
        element("h2", `Trace ${"AB"[index]}`),
        element("p", openingCase.question, "trace-line"),
        traceStep("Search results", ranked),
        traceStep("Context sent to the model", ...context),
        traceStep("Model answer", element("p", trace.answer, "bot-message"), status("Fails current policy", "fail")),
      );
      return card;
    });
    read("trace-comparison").replaceChildren(...cards);
  }

  function connectTraceReplay() {
    const replay = read("replay-trace");
    const statusLine = read("trace-animation-status");
    const cards = read("trace-comparison").querySelectorAll(".trace-card");
    const descriptions = [
      "Search. Trace A ranked the expired policy first, even though the current version was also found.",
      "Context. Trace A sent the expired policy. Trace B sent the current policy.",
      "Answer. Both returned the same 60-day claim. The difference is in the evidence each model received.",
    ];
    let timer = null;
    let stage = 0;

    function stopReplay() {
      if (timer !== null) window.clearTimeout(timer);
      timer = null;
      replay.textContent = "Replay both traces";
    }

    function advance() {
      for (const card of cards) {
        card.querySelectorAll(".span").forEach((step, index) => {
          step.open = index <= stage;
          step.classList.toggle("active-span", index === stage);
        });
      }
      statusLine.textContent = descriptions[stage];
      stage++;
      if (stage < descriptions.length) timer = window.setTimeout(advance, 1600);
      else stopReplay();
    }

    replay.hidden = false;
    replay.addEventListener("click", () => {
      if (timer !== null) {
        stopReplay();
        return;
      }
      stage = 0;
      replay.textContent = "Stop replay";
      advance();
    });
    window.addEventListener("hashchange", stopReplay);
  }

  function showComparison() {
    let baselinePasses = 0;
    let revisedPasses = 0;
    const rows = cases.map((item) => {
      const baseline = evalCase(item, "baseline").passed;
      const revised = evalCase(item, "revised").passed;
      if (baseline) baselinePasses++;
      if (revised) revisedPasses++;
      return tableRow(item.question, passedBadge(baseline), passedBadge(revised));
    });
    read("compare-rows").replaceChildren(...rows);
    const count = cases.length;
    read("compare-rate").textContent = `Pass rate · ${baselinePasses} ÷ ${count} = ${percent(baselinePasses, count)} → ${revisedPasses} ÷ ${count} = ${percent(revisedPasses, count)}`;
  }

  function showIncidentStep(stage) {
    const { question, baseline, evidence, expected_facts: expectedFacts } = openingCase;

    function card(title, ...content) {
      const box = element("div", "", "incident-card");
      box.append(element("h3", title), ...content);
      return box;
    }

    function columns(...cards) {
      const grid = element("div", "", "incident-columns");
      grid.append(...cards);
      return grid;
    }

    if (stage === "flag") {
      const signals = element("dl", "", "metrics-grid");
      for (const [label, value] of [
        ["Service result", "HTTP 200"],
        ["Request latency", "320 ms"],
        ["Answer quality", "Flagged"],
      ]) {
        const signal = element("div", "", "metric");
        signal.append(element("dt", label), element("dd", value));
        signals.append(signal);
      }
      return [
        signals,
        columns(
          card("Customer question", element("p", question)),
          card("Reply under review", element("p", baseline.answer)),
        ),
        element("p", "The service returned a response successfully. The quality review found a 60-day claim that conflicts with the store’s current 30-day rule.", "incident-note"),
      ];
    }

    if (stage === "trace") {
      const ranked = element("ol", "", "incident-ranked");
      for (const id of baseline.ranked) {
        const result = element("li", passages[id].title);
        if (baseline.context.includes(id)) result.append(" ", status("Sent to model", "fail"));
        if (evidence.includes(id)) result.append(" ", status("Current rule", "neutral"));
        ranked.append(result);
      }
      const selected = baseline.context.map((id) => element("p", passages[id].text));
      return [
        columns(
          card("Policy search results", ranked),
          card("Context the model received", ...selected),
        ),
        element("p", "Search found the current policy in second place. The context-selection step sent only the expired rule to the model. That is the first step to fix.", "incident-note"),
      ];
    }

    if (stage === "test") {
      const facts = element("dl", "", "incident-facts");
      for (const [key, value] of Object.entries(expectedFacts)) {
        facts.append(element("dt", detailLabels[key]), element("dd", formatFact(key, value)));
      }
      return [
        columns(
          card("Saved input", element("p", question)),
          card("Expected facts", facts),
          card("Required evidence", ...evidence.map((id) => element("p", passages[id].title))),
        ),
        element("p", "Save the question, the verified facts, and the current policy passage as a regression test. Check both the answer and the passage sent to the model on future releases.", "incident-note"),
      ];
    }

    const outcomes = [
      ["baseline", "Original reply"],
      ["revised", "Revised reply"],
    ].map(([version, title]) => {
      const snapshot = openingCase[version];
      const { passed: factsMatch } = evalCase(openingCase, version);
      const evidenceMatches = evidence.every((id) => snapshot.context.includes(id));
      return card(title,
        element("p", snapshot.answer),
        passedBadge(factsMatch && evidenceMatches),
        element("p", factsMatch && evidenceMatches
          ? "The facts match and the model received the current policy."
          : "The facts differ and the model received the expired policy.", "incident-note"),
      );
    });
    const suite = element("a", "Review the full test suite");
    suite.href = "#verify-fix";
    const takeaway = element("p", "This replay checks one saved request. ", "incident-note");
    takeaway.append(suite, " before deciding whether to release the fix.");
    return [columns(...outcomes), takeaway];
  }

  function connectVersions(id, render) {
    const buttons = Array.from(read(id).querySelectorAll("button"));
    for (const button of buttons) {
      button.addEventListener("click", () => {
        for (const item of buttons) item.setAttribute("aria-pressed", String(item === button));
        render(button.dataset.version);
      });
    }
    render(buttons[0].dataset.version);
  }

  function connectSections() {
    const outline = Array.from(read("outline").querySelectorAll("a:not([hidden])"));
    const sections = outline.map((link) => read(link.hash.slice(1)));
    const menu = read("chapter");
    const previous = read("previous");
    const next = read("next");
    let selected = 0;

    function showSection() {
      const [anchor] = location.hash.split("?", 1);
      const index = sections.findIndex((section) => `#${section.id}` === anchor);
      if (anchor !== "#lesson") selected = Math.max(0, index);
      for (const [position, section] of sections.entries()) {
        section.hidden = selected !== position;
        if (selected === position) outline[position].setAttribute("aria-current", "location");
        else outline[position].removeAttribute("aria-current");
      }
      menu.value = sections[selected].id;
      previous.disabled = selected === 0;
      next.disabled = selected === sections.length - 1;
      if (anchor !== "#lesson") window.scrollTo(0, 0);
    }

    for (const [index, section] of sections.entries()) {
      menu.add(new Option(outline[index].textContent, section.id));
    }
    menu.addEventListener("change", () => { location.hash = menu.value; });
    previous.addEventListener("click", () => { location.hash = sections[selected - 1].id; });
    next.addEventListener("click", () => { location.hash = sections[selected + 1].id; });
    window.addEventListener("hashchange", showSection);
    menu.closest("nav").hidden = false;
    showSection();
  }

  for (const [selector, value] of [
    ["[data-opening-question]", openingCase.question],
    ["[data-opening-answer]", openingCase.baseline.answer],
    ["[data-current-policy]", passages["window-current"].text],
  ]) {
    for (const node of document.querySelectorAll(selector)) node.textContent = value;
  }
  connectVersions("answer-versions", showScore);
  connectVersions("eval-versions", showBatch);
  connectSamplingLab();
  connectPipeline();
  connectStepper("evaluator-choices", "evaluator-choice", "evaluator", showEvaluator, false);
  connectStepper("inference-steps", "inference-step", "inference", showInference);
  connectStepper("rag-walkthrough", "rag-step-output", "ragStep", showAppStage);
  connectStepper("rubric-cases", "rubric-output", "rubricCase", showRubricAnswer);
  connectStepper("incident-stages", "incident-screen", "incidentStage", showIncidentStep);
  connectVersions("retrieval-versions", showRetrieval);
  connectDeadlineComparison();
  read("retrieval-k").addEventListener("change", () => {
    const button = read("retrieval-versions").querySelector('[aria-pressed="true"]');
    showRetrieval(button.dataset.version);
  });
  showTraces();
  connectTraceReplay();
  showComparison();
  read("reveal-comparison").addEventListener("click", (event) => {
    const results = read("comparison-results");
    results.hidden = !results.hidden;
    event.currentTarget.setAttribute("aria-expanded", String(!results.hidden));
    event.currentTarget.textContent = results.hidden ? "Reveal before and after" : "Hide before and after";
  });
  read("teaching-view").addEventListener("click", (event) => {
    const teaching = document.body.classList.toggle("teaching");
    event.currentTarget.setAttribute("aria-pressed", String(teaching));
    event.currentTarget.textContent = teaching ? "Exit teaching view" : "Teaching view";
  });
  useTeachingCopy();
  connectSections();
})();

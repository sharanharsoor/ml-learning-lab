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
    const notebook = new URLSearchParams(options).get("notebook");
    if (!notebook || !/^[\w-]{20,100}$/.test(notebook)) return;
    for (const link of document.querySelectorAll('a[href^="https://colab.research.google.com/drive/"]')) {
      const destination = new URL(link.href);
      destination.pathname = `/drive/${notebook}`;
      destination.search = "";
      link.href = destination.href;
    }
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
      return tableRow(item.question, passedBadge(passed), passed ? "All required facts match." : mismatches.join(" · "));
    });
    read("eval-results").replaceChildren(...rows);
    read("eval-rate").textContent = `Pass rate = cases passed ÷ cases run = ${passes} ÷ ${cases.length} = ${percent(passes, cases.length)}`;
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

  function connectStepper(controlsId, outputId, key, render) {
    const controls = read(controlsId);
    const buttons = Array.from(controls.querySelectorAll("button"));
    const output = read(outputId);
    const track = element("div", "", "demo-track");
    track.setAttribute("aria-hidden", "true");
    track.append(element("span"));
    controls.after(track);

    function selectStep(button) {
      const index = buttons.indexOf(button);
      for (const item of buttons) item.setAttribute("aria-pressed", String(item === button));
      track.style.setProperty("--position", `${100 * index / (buttons.length - 1)}%`);
      const pane = element("div", "", "demo-arrival");
      pane.append(...render(button.dataset[key]));
      output.replaceChildren(pane);
    }

    for (const button of buttons) button.addEventListener("click", () => selectStep(button));
    selectStep(buttons[0]);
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
    const precisionOperator = (100 * count) % ranked.length === 0 ? "=" : "≈";
    read("retrieval-hit").textContent = `Hit@${k} = ${count > 0 ? "Yes" : "No"} · Did we find at least one expected passage?`;
    read("retrieval-precision").textContent = `Precision@${k} = expected results found ÷ results shown = ${count} ÷ ${ranked.length} ${precisionOperator} ${percent(count, ranked.length)}`;
    read("retrieval-recall").textContent = `Recall@${k} = expected results found ÷ expected passages = ${count} ÷ ${retrievalCase.evidence.length} = ${percent(count, retrievalCase.evidence.length)}`;
    read("retrieval-missing").textContent = missing.length
      ? `Missing from the first ${k} ${k === 1 ? "result" : "results"}: ${missing.map((id) => passages[id].title).join(", ")}.`
      : "Both required passages are among these results.";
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
    const outline = Array.from(read("outline").querySelectorAll("a"));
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
  connectPipeline();
  connectStepper("rag-walkthrough", "rag-step-output", "ragStep", showAppStage);
  connectStepper("rubric-cases", "rubric-output", "rubricCase", showRubricAnswer);
  connectVersions("retrieval-versions", showRetrieval);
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

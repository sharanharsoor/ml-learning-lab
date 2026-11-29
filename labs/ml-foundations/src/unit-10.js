(() => {
  'use strict';

  const get = id => document.getElementById('u10-' + id);
  const set = (id, value) => { get(id).textContent = value; };
  const fixture = number => JSON.parse(document.getElementById('foundations-unit-' + number + '-data').textContent);
  const { rows } = fixture(8);
  const bags = fixture(9);
  const data = fixture(10);
  const { count, value, label, featureName, question, nodeName, hasChildren, trace, stepText, build, center } = window.FoundationTree;
  const percent = probability => (probability * 100).toFixed(2) + '%';
  const fmt = number => number.toFixed(4).replace('-', '−');
  const signed = number => (number > 0 ? '+' : '') + fmt(number);
  const byId = new Map([...rows.train, ...rows.validation].map(row => [row.id, row]));
  const { baseline } = data;
  const bagTrees = bags.models.bagging;
  const email = get('email');
  const slider = get('round');
  const curveSlider = get('curve-round');
  const rate = get('rate');
  const curveRate = get('curve-rate');
  const bagChoice = get('bag-tree-choice');
  const canvas = get('curve');
  const lockChoice = get('lock-round');
  const lock = get('lock');
  const reveal = get('reveal');
  const maxRound = data.runs[data.defaultRate].rounds.length;
  const losses = Object.values(data.runs).flatMap(run => run.rounds.flatMap(stage => [stage.trainingLoss, stage.validationLoss]));
  const axisMin = Math.floor(Math.min(...losses, data.baselineLoss.training, data.baselineLoss.validation) * 20) / 20;
  const axisMax = Math.ceil(Math.max(...losses, data.baselineLoss.training, data.baselineLoss.validation) * 20) / 20;
  let roundsShown = 0;
  let selection;

  email.replaceChildren(...data.exampleIds.map(id => new Option(id, id)));
  email.value = 'E196';
  bagChoice.replaceChildren(...bagTrees.map((_, index) => new Option('Tree ' + (index + 1), index + 1)));
  for (const control of [rate, curveRate]) {
    control.replaceChildren(...data.learningRates.map(value => new Option(value.toFixed(2), value)));
    control.value = data.defaultRate;
  }
  for (const control of [slider, curveSlider]) {
    control.min = 0;
    control.max = maxRound;
    control.value = 0;
  }
  lockChoice.replaceChildren(new Option('Choose a round', ''), ...data.checkpoints.map(n => new Option('Round ' + n, n)));

  function addRow(body, cells) {
    const row = get(body).insertRow();
    const heading = document.createElement('th');
    heading.scope = 'row';
    heading.textContent = cells[0];
    row.append(heading);
    for (const text of cells.slice(1)) row.insertCell().textContent = text;
  }

  function renderTree(prefix, root, row, nodeDetails, leafOptions) {
    const tree = get(prefix + '-tree');
    const path = trace(row, root);
    const leaf = path.at(-1).node;
    let nodes;
    function inspect(id, centerSelected = false) {
      const { node, button } = nodes.get(id);
      for (const entry of nodes.values()) entry.button.setAttribute('aria-pressed', String(entry.node === node));
      const title = document.createElement('h5');
      title.textContent = nodeName(id);
      const paragraphs = nodeDetails(node).map(text => {
        const detail = document.createElement('p');
        detail.textContent = text;
        return detail;
      });
      get(prefix + '-node-detail').replaceChildren(title, ...paragraphs);
      if (centerSelected) center(tree.parentElement, button);
    }
    const diagram = build(root, path, 'u10', inspect, leafOptions);
    nodes = diagram.nodes;
    tree.replaceChildren(diagram.branch);
    get(prefix + '-path').replaceChildren(...path.map(step => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'u10-path-step';
      button.textContent = step.node === leaf && prefix === 'boost'
        ? 'Leaf · Scale the correction ' + signed(leaf.correction) + ' by ' + rate.value
        : stepText(step, row);
      button.addEventListener('click', () => inspect(step.node.id, true));
      item.append(button);
      return item;
    }));
    inspect(root.id, true);
  }

  const classMix = (node, unit) => count(node.n) + ' ' + unit + ' · ' + count(node.spam) + ' Spam · ' + count(node.legitimate) + ' Legitimate.';
  function bagDetails(node) {
    return [classMix(node, 'training draws'), hasChildren(node)
      ? 'Weighted child Gini ' + fmt(node.weightedImpurity) + ' gives a gain of ' + fmt(node.gain) + '.'
      : count(node.spam) + ' ÷ ' + count(node.n) + ' ≈ ' + percent(node.score) + ' Spam. Predict ' + label(node.prediction) + '.'];
  }

  function showBagTree() {
    const index = Number(bagChoice.value) - 1;
    const sample = bags.samples[index];
    for (const [i, button] of [...get('bag-trays').querySelectorAll('button')].entries()) {
      button.setAttribute('aria-pressed', String(i === index));
    }
    set('bag-tree-caption', 'Tree ' + (index + 1) + ' · ' + count(sample.drawCount) + ' draws from ' +
      count(sample.uniqueCount) + ' distinct emails. First draws · ' + sample.draws.slice(0, 3).join(', ') + '.');
    renderTree('bag', bagTrees[index], byId.get(email.value), bagDetails, { sampleName: 'draws' });
  }

  function showBagging() {
    const n = bagTrees.length;
    const scores = bags.probabilities.bagging[email.value].slice(0, n);
    const mean = scores.reduce((sum, score) => sum + score, 0) / n;
    get('bag-trays').replaceChildren(...scores.map((score, index) => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Tray ' + (index + 1) + ' → Tree ' + (index + 1) + ' → ' + percent(score);
      button.addEventListener('click', () => {
        bagChoice.value = index + 1;
        showBagTree();
      });
      item.append(button);
      return item;
    }));
    set('bag-mean', '(' + scores.map(fmt).join(' + ') + ') ÷ ' + n + ' ≈ ' + percent(mean) + ' Spam · Predict ' +
      label(mean >= data.threshold) + '.');
    showBagTree();
  }

  function boostDetails(node) {
    if (hasChildren(node)) {
      return [classMix(node, 'training emails'),
        'The tree fits the target y − p. Before splitting, the residual sum of squared errors (SSE) is ' + fmt(node.sse) + '. ' +
        'The winning split leaves ' + fmt(node.left.sse) + ' + ' + fmt(node.right.sse) + ' ≈ ' + fmt(node.childSse) +
        ' squared error, a reduction of ' + fmt(node.gain) + '.',
        ...node.candidates.map(candidate => question(candidate) + '? Children ' + count(candidate.leftN) + ' and ' +
          count(candidate.rightN) + ' · SSE ' + fmt(candidate.childSse) + '.')];
    }
    return [classMix(node, 'training emails'),
      'Sum of residuals ÷ sum of p(1 − p) = ' + fmt(node.residualSum) + ' ÷ ' + fmt(node.curvature) +
      ' ≈ ' + signed(node.correction) + ' log-odds correction.',
      'Example training emails in this leaf · ' + node.sampleIds.join(', ') + '.'];
  }

  function showTargets(stage) {
    get('target-rows').replaceChildren();
    for (const id of data.trainingExampleIds) {
      const { y } = byId.get(id);
      const example = stage?.trainingExamples[id];
      const p = example?.beforeProbability ?? baseline.probability;
      const residual = example?.residual ?? y - p;
      addRow('target-rows', [id, label(y) + ' · ' + y, percent(p), y + ' − ' + fmt(p) + ' ≈ ' + signed(residual)]);
    }
  }

  function showTimeline(run) {
    const sequence = roundsShown < 5 ? Array.from({ length: roundsShown }, (_, i) => i + 1)
      : [1, null, roundsShown - 1, roundsShown];
    const labels = ['Start · ' + percent(baseline.probability) + ' Spam', ...sequence.map(round => {
      if (round === null) return count(roundsShown - 3) + ' earlier corrections applied';
      const example = run.rounds[round - 1].examples[email.value];
      return 'Tree ' + round + ' · ' + signed(example.step) + ' log-odds → ' + percent(example.afterProbability) + ' Spam';
    })];
    get('boost-flow').replaceChildren(...labels.map((caption, index) => {
      const item = document.createElement('li');
      item.textContent = caption;
      if (index === labels.length - 1) item.setAttribute('aria-current', 'step');
      return item;
    }));
  }

  function showRound() {
    const run = data.runs[rate.value];
    const stage = run.rounds[roundsShown - 1];
    const row = byId.get(email.value);
    for (const control of [slider, curveSlider]) control.value = roundsShown;
    set('round-display', roundsShown === 0 ? 'Round 0 · baseline' : 'Round ' + roundsShown + ' of ' + maxRound);
    get('previous').disabled = roundsShown === 0;
    get('reset').disabled = roundsShown === 0;
    get('next').disabled = roundsShown === maxRound;
    set('email-features', row.id + ' · ' + value('x', row.x) + ' exclamation marks · ' + count(row.uppercase) +
      ' letters in the longest uppercase run · Ground truth ' + label(row.y) + '.');
    showTargets(stage);
    showTimeline(run);

    const prediction = stage?.examples[row.id];
    const score = prediction?.afterProbability ?? baseline.probability;
    set('boost-score', percent(score) + ' Spam · Predict ' + label(score >= data.threshold) + '.');
    if (stage) {
      set('boost-tree-caption', 'Round ' + roundsShown + ' · one correction tree');
      renderTree('boost', stage.tree, row, boostDetails, { leafTitle: node => signed(node.correction) + ' correction' });
      const equation = fmt(prediction.beforeScore) + ' + ' + rate.value + ' × (' + signed(prediction.correction) +
        ') ≈ ' + fmt(prediction.afterScore) + ' log-odds.';
      set('boost-equation', equation);
      set('update', equation + ' The scaled step is ' + signed(prediction.step) + '. Sigmoid(' +
        fmt(prediction.afterScore) + ') ≈ ' + percent(prediction.afterProbability) + ' Spam.');
    } else {
      set('boost-tree-caption', 'Round 0 · training prevalence');
      set('boost-tree', 'Select Next round to see the first fitted correction tree.');
      get('boost-path').replaceChildren();
      get('boost-node-detail').replaceChildren();
      set('boost-equation', count(baseline.spam) + ' ÷ ' + count(baseline.n) + ' ≈ ' + percent(baseline.probability) + ' Spam at baseline.');
      set('update', count(baseline.spam) + ' ÷ ' + count(baseline.n) + ' ≈ ' + percent(baseline.probability) +
        ' Spam. Log-odds = ln(' + count(baseline.spam) + ' ÷ ' + count(baseline.n - baseline.spam) + ') ≈ ' + fmt(baseline.score) + '.');
    }
    const { trainingLoss, validationLoss } = stage ?? {
      trainingLoss: data.baselineLoss.training, validationLoss: data.baselineLoss.validation
    };
    set('curve-position', 'Round ' + roundsShown + ' · Mean training log loss ' + fmt(trainingLoss) +
      ' · Mean validation log loss ' + fmt(validationLoss) + '.');
    drawCurve();
  }

  function drawCurve() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (width < 180 || height < 120) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const scale = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.scale(scale, scale);
    const left = 43, right = width - 20, top = 18, bottom = height - 32;
    const x = round => left + (right - left) * round / maxRound;
    const y = loss => bottom - (bottom - top) * (loss - axisMin) / (axisMax - axisMin);
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = '#445750';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = '#cad8ce';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const loss = axisMin + i * (axisMax - axisMin) / 4;
      ctx.fillText(loss.toFixed(3), left - 5, y(loss));
      ctx.beginPath();
      ctx.moveTo(left, y(loss));
      ctx.lineTo(right, y(loss));
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    for (let i = 0; i <= 4; i++) {
      const round = i * maxRound / 4;
      ctx.fillText(String(round), x(round), bottom + 15);
    }
    ctx.strokeStyle = '#7c8d83';
    ctx.beginPath();
    ctx.moveTo(x(roundsShown), top);
    ctx.lineTo(x(roundsShown), bottom);
    ctx.stroke();

    const run = data.runs[rate.value];
    for (const [fold, color, dash] of [['training', '#176859', []], ['validation', '#643b91', [6, 4]]]) {
      const scores = [data.baselineLoss[fold], ...run.rounds.map(stage => stage[fold + 'Loss'])];
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.setLineDash(dash);
      ctx.beginPath();
      ctx.moveTo(x(0), y(scores[0]));
      for (let round = 1; round < scores.length; round++) ctx.lineTo(x(round), y(scores[round]));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x(roundsShown), y(scores[roundsShown]), 4.5, 0, 2 * Math.PI);
      ctx.fill();
    }
  }

  function showValidation() {
    const run = data.runs[rate.value];
    get('validation-rows').replaceChildren();
    get('curve-values').replaceChildren();
    const values = [[0, data.baselineLoss.training, data.baselineLoss.validation],
      ...run.rounds.map(stage => [stage.round, stage.trainingLoss, stage.validationLoss])];
    for (const [round, trainingLoss, validationLoss] of values) {
      const cells = [round, fmt(trainingLoss), fmt(validationLoss)];
      addRow('curve-values', cells);
      if (data.checkpoints.includes(round)) addRow('validation-rows', cells);
    }
    set('validation-summary', 'Learning rate ' + rate.value + ' · One value per candidate round on the same ' +
      count(rows.validation.length) + ' validation emails. The table rounds loss values to four decimals.');
    if (!selection) {
      lockChoice.value = '';
      lock.disabled = true;
      set('lock-feedback', 'Choose a round using the validation results at learning rate ' + rate.value + '.');
    }
  }

  function selectRound(round) {
    roundsShown = Math.max(0, Math.min(maxRound, round));
    showRound();
  }

  for (const control of [slider, curveSlider]) control.addEventListener('input', () => selectRound(Number(control.value)));
  for (const control of [rate, curveRate]) control.addEventListener('change', () => {
    rate.value = curveRate.value = control.value;
    showValidation();
    showRound();
  });
  get('previous').addEventListener('click', () => selectRound(roundsShown - 1));
  get('next').addEventListener('click', () => selectRound(roundsShown + 1));
  get('reset').addEventListener('click', () => selectRound(0));
  email.addEventListener('change', () => {
    showBagging();
    showRound();
  });
  bagChoice.addEventListener('change', showBagTree);
  if (typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(entries => {
      for (const { target } of entries) {
        if (target === canvas) drawCurve();
        else {
          const active = target.querySelector('button[aria-pressed="true"]');
          if (active && target.clientWidth) center(target, active);
        }
      }
    });
    observer.observe(canvas);
    for (const diagram of ['bag-tree', 'boost-tree']) observer.observe(get(diagram).parentElement);
  }

  lockChoice.addEventListener('change', () => { lock.disabled = !lockChoice.value; });
  lock.addEventListener('click', () => {
    const run = data.runs[rate.value];
    const round = Number(lockChoice.value);
    if (round !== run.selectedRound) {
      set('lock-feedback', 'Compare validation log loss at learning rate ' + rate.value + '. Pick the lowest value and use the earlier round if there is a tie.');
      return;
    }
    selection = { rate: rate.value, round };
    lock.disabled = lockChoice.disabled = true;
    reveal.disabled = false;
    set('lock-feedback', 'Locked round ' + round + ' at learning rate ' + selection.rate + ' using validation log loss ' +
      fmt(run.rounds[round - 1].validationLoss) + '.');
  });
  reveal.addEventListener('click', () => {
    if (!selection) return;
    const boosted = data.runs[selection.rate].test;
    const { size, bagging, forest, single } = data.comparison;
    for (const [name, model] of [
      ['Gradient boost · ' + selection.round + ' rounds, η = ' + selection.rate, boosted],
      ['Bagged trees · ' + size, bagging], ['Random forest · ' + size, forest], ['Single tree', single]
    ]) {
      const accuracy = '(' + count(model.tp) + ' + ' + count(model.tn) + ') ÷ ' + count(rows.test.length) +
        ' ≈ ' + percent(model.accuracy);
      addRow('test-rows', [name, count(model.tp), count(model.fp), count(model.fn), count(model.tn), accuracy]);
    }
    set('test-summary', 'Boosting missed ' + count(boosted.fn) + ' Spam emails and sent ' + count(boosted.fp) +
      ' Legitimate emails to Spam. The bagged trees missed ' + count(bagging.fn) + ' and flagged ' + count(bagging.fp) +
      '. Teams can weigh those mistakes differently even with a fixed cutoff.');
    get('heldout').hidden = false;
    reveal.setAttribute('aria-expanded', 'true');
    reveal.disabled = true;
    get('heldout').scrollIntoView({ block: 'nearest' });
  });

  showBagging();
  showValidation();
  showRound();
})();

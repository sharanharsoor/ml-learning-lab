(() => {
  'use strict';

  const get = id => document.getElementById('u11-' + id);
  const set = (id, text) => { get(id).textContent = text; };
  const fixture = number => JSON.parse(document.getElementById('foundations-unit-' + number + '-data').textContent);
  const { rows } = fixture(8);
  const data = fixture(11);
  const unit10 = fixture(10).runs[data.rate];
  const { count, value, label, question, nodeName, hasChildren, trace, stepText, build, center } = window.FoundationTree;
  const percent = p => (p * 100).toFixed(2) + '%';
  const fmt = n => n.toFixed(4).replace('-', '−');
  const signed = n => (n > 0 ? '+' : '') + fmt(n);
  const sigmoid = score => 1 / (1 + Math.exp(-score));
  const byId = new Map(rows.validation.map(row => [row.id, row]));
  const { baseline, workedSplit } = data;
  const lambdaInput = get('lambda');
  const gammaInput = get('gamma');
  const email = get('email');
  const preset = get('preset');
  const slider = get('round');
  const chart = get('score-chart');
  const lockChoice = get('lock-preset');
  const lock = get('lock');
  const reveal = get('reveal');
  const maxRound = unit10.rounds.length;
  let round = 0;
  let scores = [];
  let lockedPreset;

  function addRow(body, cells) {
    const row = get(body).insertRow();
    const heading = document.createElement('th');
    heading.scope = 'row';
    heading.textContent = cells[0];
    row.append(heading);
    for (const text of cells.slice(1)) row.insertCell().textContent = text;
    return row;
  }

  const strength = ({ G, H }, lambda) => G ** 2 / (H + lambda);
  const gain = (candidate, lambda) => 0.5 * (strength(candidate.left, lambda) +
    strength(candidate.right, lambda) - strength(workedSplit.parent, lambda));
  gammaInput.max = Math.ceil(Math.max(...workedSplit.candidates.map(candidate => gain(candidate, 0))) / 10) * 10 + 10;

  function showRegularization() {
    const lambda = Number(lambdaInput.value);
    const gamma = Number(gammaInput.value);
    const heldLeaf = workedSplit.candidates[0].right;
    const correction = -heldLeaf.G / (heldLeaf.H + lambda);
    const logOdds = baseline.score + data.rate * correction;
    const p = sigmoid(logOdds);
    set('lambda-display', lambda);
    set('lambda-equation', fmt(-heldLeaf.G) + ' ÷ (' + fmt(heldLeaf.H) + ' + ' + lambda + ') ≈ ' + signed(correction) +
      '. New log-odds ≈ ' + fmt(baseline.score) + ' + ' + data.rate + ' × ' + fmt(correction) + ' = ' + fmt(logOdds) + '.');
    set('lambda-probability', percent(p) + ' Spam · Predict ' + label(p >= data.threshold) + '.');
    get('lambda-bar').style.width = percent(p);
    set('gamma-display', gamma);

    const stats = ({ G, H }) => 'G ' + fmt(G) + ' · H ' + fmt(H);
    const candidates = workedSplit.candidates.map(candidate => ({ ...candidate, improvement: gain(candidate, lambda) }));
    const [first, second] = candidates;
    const best = first.improvement >= second.improvement ? first : second;
    get('gain-rows').replaceChildren();
    for (const candidate of candidates) {
      const row = addRow('gain-rows', [question(candidate) + '?', stats(candidate.left), stats(candidate.right),
        fmt(candidate.improvement), fmt(candidate.improvement - gamma)]);
      if (candidate === best) row.classList.add('u11-top-candidate');
    }
    const ratio = ({ G, H }) => '(' + fmt(G) + ')² ÷ (' + fmt(H) + ' + ' + lambda + ')';
    set('gain-working', 'Best candidate’s net gain = ½ × [' + ratio(best.left) + ' + ' + ratio(best.right) +
      ' − ' + ratio(workedSplit.parent) + '] − ' + gamma + ' ≈ ' + fmt(best.improvement - gamma) + '.');
    const keepSplit = best.improvement > gamma;
    set('gain-outcome', keepSplit
      ? 'Keep the split. ' + question(best) + '? has the highest positive net gain.'
      : 'Keep one leaf. Neither candidate pays for the extra leaf at this penalty.');
    const root = document.createElement('span');
    root.className = 'u11-gain-root';
    root.textContent = keepSplit ? question(best) + '?' : 'One leaf · ' + count(workedSplit.parent.n) + ' training rows';
    get('gain-tree').replaceChildren(root);
    if (keepSplit) {
      const children = document.createElement('div');
      children.className = 'u11-gain-children';
      for (const [branch, outcome] of [[best.left, 'Yes'], [best.right, 'No']]) {
        const leaf = document.createElement('span');
        leaf.textContent = outcome + ' · ' + count(branch.n) + ' training rows';
        children.append(leaf);
      }
      get('gain-tree').append(children);
    }
  }

  for (const input of [lambdaInput, gammaInput]) input.addEventListener('input', showRegularization);
  showRegularization();

  email.replaceChildren(...data.exampleIds.map(id => new Option(id, id)));
  email.value = 'E196';
  const presetOptions = () => data.presetOrder.map(id => {
    const { label, lambda, gamma } = data.presets[id];
    return new Option(label + ' · λ ' + lambda + ' · γ ' + gamma, id);
  });
  preset.replaceChildren(...presetOptions());
  preset.value = data.defaultPreset;
  lockChoice.replaceChildren(new Option('Choose a preset', ''), ...presetOptions());
  slider.min = 0;
  slider.max = maxRound;
  slider.value = 0;

  function renderTree(prefix, root, emailRow) {
    const tree = get(prefix + '-tree');
    const native = prefix === 'xgb';
    const path = trace(emailRow, root);
    let nodes;
    function inspect(id, centerSelected = false) {
      const { node, button } = nodes.get(id);
      for (const entry of nodes.values()) entry.button.setAttribute('aria-pressed', String(entry.node === node));
      const title = document.createElement('h5');
      title.textContent = nodeName(id);
      const mix = document.createElement('p');
      mix.textContent = count(node.n) + ' training emails · ' + count(node.spam) + ' Spam · ' + count(node.legitimate) + ' Legitimate.';
      const detail = document.createElement('p');
      if (hasChildren(node)) {
        detail.textContent = native
          ? 'Native split gain ' + fmt(node.gain) + ' · Sum of curvature ' + fmt(node.cover) + '.'
          : 'Residual sum of squared errors ' + fmt(node.sse) + ' − ' + fmt(node.childSse) + ' ≈ ' + fmt(node.gain) + ' reduction.';
      } else if (native) {
        detail.textContent = (node === root ? 'All rows reach this round’s single leaf. ' : '') + 'Sum of curvature ' + fmt(node.cover) +
          '. The native leaf stores the already scaled update of ' + signed(node.step) + ' log-odds.';
      } else {
        detail.textContent = fmt(node.residualSum) + ' ÷ ' + fmt(node.curvature) + ' ≈ ' + signed(node.correction) +
          ' correction. Scale it by ' + data.rate + ' to get ' + signed(data.rate * node.correction) + ' log-odds.';
      }
      get(prefix + '-node-detail').replaceChildren(title, mix, detail);
      if (centerSelected) center(tree.parentElement, button);
    }
    const leafUpdate = node => native ? node.step : data.rate * node.correction;
    const diagram = build(root, path, 'u11', inspect, { leafTitle: node => signed(leafUpdate(node)) + ' log-odds' });
    nodes = diagram.nodes;
    tree.replaceChildren(diagram.branch);
    get(prefix + '-path').replaceChildren(...path.map(step => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'u11-path-step';
      button.textContent = hasChildren(step.node) ? stepText(step, emailRow) : 'Leaf · Add ' + signed(leafUpdate(step.node)) + ' log-odds';
      button.addEventListener('click', () => inspect(step.node.id, true));
      item.append(button);
      return item;
    }));
    inspect(root.id, true);
  }

  function showModel(prefix, stage, row) {
    const prediction = stage?.examples[row.id];
    const probability = prediction?.afterProbability ?? baseline.probability;
    set(prefix + '-score', percent(probability) + ' Spam · Predict ' + label(probability >= data.threshold) + '.');
    if (stage) {
      set(prefix + '-tree-caption', 'Round ' + round + (hasChildren(stage.tree) ? ' · One split' : ' · One leaf'));
      set(prefix + '-equation', fmt(prediction.beforeScore) + ' + (' + signed(prediction.step) + ') ≈ ' + fmt(prediction.afterScore) +
        ' log-odds. Sigmoid → ' + percent(probability) + ' Spam.');
      renderTree(prefix, stage.tree, row);
    } else {
      set(prefix + '-tree-caption', 'Round 0 · Training prevalence');
      set(prefix + '-tree', 'Select Next round to reveal the first fitted tree.');
      get(prefix + '-path').replaceChildren();
      get(prefix + '-node-detail').replaceChildren();
      set(prefix + '-equation', 'Starting log-odds ' + fmt(baseline.score) + ' from ' + count(baseline.spam) + ' ÷ ' +
        count(baseline.n) + ' Spam emails.');
    }
  }

  function showRound() {
    const row = byId.get(email.value);
    const xgb = data.presets[preset.value];
    slider.value = round;
    set('round-display', round === 0 ? 'Round 0 · baseline' : 'Round ' + round + ' of ' + maxRound);
    get('previous').disabled = round === 0;
    get('reset').disabled = round === 0;
    get('next').disabled = round === maxRound;
    const baseStage = unit10.rounds[round - 1];
    const xgbStage = xgb.rounds[round - 1];
    showModel('base', baseStage, row);
    showModel('xgb', xgbStage, row);
    set('score-position', row.id + ' at round ' + round + ' · Unit 10 ' + percent(scores[round][0]) +
      ' · XGBoost ' + percent(scores[round][1]) + '. Validation log loss · Unit 10 ' +
      fmt(baseStage?.validationLoss ?? data.baselineLoss.validation) + ' · XGBoost ' +
      fmt(xgbStage?.validationLoss ?? data.baselineLoss.validation) + '.');
    drawChart();
  }

  function showEmail() {
    const row = byId.get(email.value);
    const { rounds } = data.presets[preset.value];
    set('email-features', row.id + ' · ' + value('x', row.x) + ' exclamation marks · ' + count(row.uppercase) +
      ' letters in the longest uppercase run · Ground truth ' + label(row.y) + '.');
    scores = [[baseline.probability, baseline.probability], ...unit10.rounds.map((stage, i) =>
      [stage.examples[row.id].afterProbability, rounds[i].examples[row.id].afterProbability])];
    get('score-values').replaceChildren();
    for (const [index, pair] of scores.entries()) addRow('score-values', [index, ...pair.map(percent)]);
    showRound();
  }

  function drawChart() {
    const { clientWidth: width, clientHeight: height } = chart;
    if (width < 180 || height < 120 || !scores.length) return;
    const ctx = chart.getContext('2d');
    if (!ctx) return;
    const scale = window.devicePixelRatio || 1;
    chart.width = Math.round(width * scale);
    chart.height = Math.round(height * scale);
    ctx.scale(scale, scale);
    const left = 46, right = width - 20, top = 16, bottom = height - 27;
    const x = index => left + (right - left) * index / maxRound;
    const y = prob => bottom - (bottom - top) * prob;
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#445750';
    for (const prob of [0, 0.25, 0.5, 0.75, 1]) {
      ctx.fillText(Math.round(100 * prob) + '%', left - 5, y(prob));
      ctx.strokeStyle = prob === data.threshold ? '#617267' : '#cad8ce';
      ctx.setLineDash(prob === data.threshold ? [2, 3] : []);
      ctx.beginPath();
      ctx.moveTo(left, y(prob));
      ctx.lineTo(right, y(prob));
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.textAlign = 'center';
    for (let i = 0; i <= 4; i++) ctx.fillText(String(i * maxRound / 4), x(i * maxRound / 4), bottom + 14);
    ctx.strokeStyle = '#7c8d83';
    ctx.beginPath();
    ctx.moveTo(x(round), top);
    ctx.lineTo(x(round), bottom);
    ctx.stroke();
    for (const [column, color, dash] of [[0, '#176859', []], [1, '#683d92', [5, 4]]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.setLineDash(dash);
      ctx.beginPath();
      ctx.moveTo(x(0), y(scores[0][column]));
      for (let i = 1; i < scores.length; i++) ctx.lineTo(x(i), y(scores[i][column]));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x(round), y(scores[round][column]), 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function selectRound(index) {
    round = Math.max(0, Math.min(index, maxRound));
    showRound();
  }

  email.addEventListener('change', showEmail);
  preset.addEventListener('change', showEmail);
  slider.addEventListener('input', () => selectRound(Number(slider.value)));
  get('previous').addEventListener('click', () => selectRound(round - 1));
  get('next').addEventListener('click', () => selectRound(round + 1));
  get('reset').addEventListener('click', () => selectRound(0));
  const splitPenalty = data.presetOrder.find(id => data.presets[id].gamma > 0);
  const oneLeaf = data.presets[splitPenalty]?.rounds.find(stage => !hasChildren(stage.tree));
  get('one-leaf').hidden = !oneLeaf;
  if (oneLeaf) get('one-leaf').addEventListener('click', () => {
    preset.value = splitPenalty;
    round = oneLeaf.round;
    showEmail();
  });
  if (typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(entries => {
      for (const { target } of entries) {
        if (target === chart) drawChart();
        else {
          const active = target.querySelector('button[aria-pressed="true"]');
          if (active && target.clientWidth) center(target, active);
        }
      }
    });
    observer.observe(chart);
    for (const diagram of ['base-tree', 'xgb-tree']) observer.observe(get(diagram).parentElement);
  }

  const selectedLoss = candidate => candidate.rounds[candidate.selectedRound - 1].validationLoss;
  const bestPreset = data.presetOrder.reduce((best, id) => {
    const current = data.presets[id];
    const prior = data.presets[best];
    return selectedLoss(current) < selectedLoss(prior) ||
      (selectedLoss(current) === selectedLoss(prior) && current.selectedRound < prior.selectedRound) ? id : best;
  });
  for (const id of data.presetOrder) {
    const candidate = data.presets[id];
    addRow('candidate-rows', [candidate.label + ' · λ ' + candidate.lambda + ' · γ ' + candidate.gamma,
      candidate.selectedRound, fmt(selectedLoss(candidate))]);
  }
  set('validation-baseline', 'Unit 10’s locked reference is round ' + unit10.selectedRound + ' at learning rate ' + data.rate +
    ' with validation log loss ' + fmt(selectedLoss(unit10)) + '.');
  lockChoice.addEventListener('change', () => { lock.disabled = !lockChoice.value; });
  lock.addEventListener('click', () => {
    if (lockChoice.value !== bestPreset) {
      set('lock-feedback', 'Find the preset with the lowest validation log loss. If loss ties, pick the earlier round, then the earlier preset.');
      return;
    }
    lockedPreset = data.presets[bestPreset];
    lockChoice.disabled = lock.disabled = true;
    reveal.disabled = false;
    set('lock-feedback', 'Locked ' + lockedPreset.label + ' at round ' + lockedPreset.selectedRound + ' using validation log loss ' +
      fmt(selectedLoss(lockedPreset)) + '.');
  });
  reveal.addEventListener('click', () => {
    if (!lockedPreset) return;
    for (const [name, model] of [
      ['Unit 10 · round ' + unit10.selectedRound, unit10.test],
      ['XGBoost · ' + lockedPreset.label + ' · round ' + lockedPreset.selectedRound, lockedPreset.test]
    ]) {
      const accuracy = '(' + count(model.tp) + ' + ' + count(model.tn) + ') ÷ ' + count(rows.test.length) + ' ≈ ' + percent(model.accuracy);
      addRow('test-rows', [name, count(model.tp), count(model.fp), count(model.fn), count(model.tn), accuracy]);
    }
    set('test-summary', 'Unit 10 missed ' + count(unit10.test.fn) + ' Spam emails and sent ' + count(unit10.test.fp) +
      ' Legitimate emails to Spam. XGBoost missed ' + count(lockedPreset.test.fn) + ' and flagged ' + count(lockedPreset.test.fp) + '.');
    get('heldout').hidden = false;
    reveal.setAttribute('aria-expanded', 'true');
    reveal.disabled = true;
    get('heldout').scrollIntoView({ block: 'nearest' });
  });

  showEmail();
})();

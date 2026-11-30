(() => {
  'use strict';

  const get = id => document.getElementById('u12-' + id);
  const set = (id, text) => { get(id).textContent = text; };
  const fixture = number => JSON.parse(document.getElementById('foundations-unit-' + number + '-data').textContent);
  const { rows } = fixture(8);
  const data = fixture(12);
  const { folds, families, winner, features, scalers, developmentCount, benchmarkCount } = data;
  const { count, value, label, featureName } = window.FoundationTree;
  const allRows = new Map([...rows.train, ...rows.validation].map(row => [row.id, row]));
  const focal = allRows.get(data.focalId);
  const familyById = new Map(families.map(family => [family.id, family]));
  const depthFamily = familyById.get('tree');
  const finalists = families.map(family => ({ family, candidate: family.candidates.find(candidate => candidate.id === family.bestId) }));
  const winnerCandidate = familyById.get(winner.familyId).candidates.find(candidate => candidate.id === winner.candidateId);
  const chart = get('plot');
  const chartFold = get('plot-fold');
  const lockChoice = get('lock-candidate');
  const lock = get('lock');
  const reveal = get('reveal');
  const percent = p => (p * 100).toFixed(2) + '%';
  const fmt = n => n.toFixed(4).replace('-', '−');
  const sum = values => values.reduce((total, item) => total + item, 0);
  let activeFold = 0;
  let selectedDepth = depthFamily.candidates.find(candidate => candidate.params.max_depth === 3) ?? depthFamily.candidates[1];
  let selectedModel = finalists[0];
  let locked = false;

  function addRow(body, cells) {
    const row = get(body).insertRow();
    const header = document.createElement('th');
    header.scope = 'row';
    header.textContent = cells[0];
    row.append(header);
    for (const text of cells.slice(1)) {
      const cell = row.insertCell();
      if (text instanceof HTMLElement) cell.append(text);
      else cell.textContent = text;
    }
    return row;
  }

  const description = (family, candidate) => family.label + ' · ' + candidate.label;
  const cases = get('fold-cards');
  for (const [index, fold] of folds.entries()) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'u12-fold-card';
    const title = document.createElement('strong');
    title.textContent = 'Fold ' + fold.id;
    const mix = document.createElement('span');
    mix.textContent = count(fold.validationCount) + ' emails · ' + count(fold.validationSpam) + ' Spam';
    const role = document.createElement('span');
    role.className = 'u12-fold-role';
    button.append(title, mix, role);
    if (fold.id === data.focalFold) {
      const marker = document.createElement('span');
      marker.className = 'u12-focal-mark';
      marker.textContent = 'Contains ' + focal.id;
      button.append(marker);
    }
    button.addEventListener('click', () => selectFold(index));
    cases.append(button);
  }

  function showFold() {
    const fold = folds[activeFold];
    for (const [index, button] of [...cases.children].entries()) {
      const active = index === activeFold;
      button.querySelector('.u12-fold-role').textContent = active ? 'Validation' : 'Training';
      button.setAttribute('aria-pressed', String(active));
    }
    set('fold-status', 'Fold ' + fold.id + ' · Train on ' + count(fold.trainCount) + ' emails (' + count(fold.trainSpam) +
      ' Spam), then score ' + count(fold.validationCount) + ' validation emails (' + count(fold.validationSpam) + ' Spam).');
    const validation = fold.id === data.focalFold;
    set('focal-role', focal.id + (validation ? ' is held out for validation in Fold ' + data.focalFold + '.'
      : ' is in training for this fit. Its validation turn is Fold ' + data.focalFold + '.'));
    if (validation) {
      const p = selectedDepth.folds[activeFold].examples[focal.id];
      const clipped = Math.max(Number.EPSILON, Math.min(1 - Number.EPSILON, p));
      const observed = focal.y ? clipped : 1 - clipped;
      set('focal-prediction', selectedDepth.label + ' gives ' + focal.id + ' an out-of-fold Spam probability of ' + percent(p) +
        '. Predict ' + label(p >= data.threshold) + '.');
      const lossInput = observed < .00005 ? observed.toExponential(4).replace('e-', 'e−') : fmt(observed);
      set('focal-loss', 'Ground truth ' + label(focal.y) + ' · Loss for ' + focal.id + ' = −ln(' + lossInput + ') ≈ ' +
        fmt(-Math.log(observed)) + (clipped !== p ? ' using a clipped probability.' : '.'));
    } else {
      set('focal-prediction', 'This fit scores the emails in Fold ' + fold.id + '. Step to Fold ' + data.focalFold + ' for ' + focal.id + '’s out-of-fold prediction.');
      set('focal-loss', '');
    }

    get('fold-examples').replaceChildren();
    for (const id of fold.exampleIds) {
      const row = allRows.get(id);
      addRow('fold-examples', [id, value('x', row.x), count(row.uppercase), label(row.y)]);
    }

    const scaler = scalers[activeFold];
    get('scaler-rows').replaceChildren();
    for (const [index, feature] of features.entries()) {
      const original = focal[feature];
      const mean = scaler.mean[index];
      const scale = scaler.scale[index];
      addRow('scaler-rows', [featureName(feature), value(feature, original), fmt(mean), fmt(scale),
        '(' + fmt(original) + ' − ' + fmt(mean) + ') ÷ ' + fmt(scale) + ' ≈ ' + fmt((original - mean) / scale)]);
    }
    const full = data.developmentScaler;
    const trained = (focal.x - scaler.mean[0]) / scaler.scale[0];
    const leaked = (focal.x - full.mean[0]) / full.scale[0];
    set('scaler-contrast', 'Using every development email would give E196’s exclamation-mark value a z score of ' + fmt(leaked) +
      '. The training-only fit for Fold ' + fold.id + ' gives ' + fmt(trained) +
      '. The first scaler learned from rows in the validation fold. The second reflects what this fit knows at prediction time.');
  }

  function foldButton(candidate, index, context, handler) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'u12-score-button';
    button.dataset.candidate = candidate.id;
    button.dataset.fold = index;
    button.textContent = fmt(candidate.folds[index].logLoss);
    button.setAttribute('aria-label', context + ', fold ' + folds[index].id + ', log loss ' + button.textContent);
    button.addEventListener('click', handler);
    return button;
  }

  for (const candidate of depthFamily.candidates) {
    const buttons = folds.map((_, index) => foldButton(candidate, index, candidate.label, () => {
      selectedDepth = candidate;
      selectFold(index);
    }));
    addRow('depth-rows', [candidate.label, ...buttons, fmt(candidate.meanLogLoss), fmt(candidate.stdLogLoss)]);
  }

  for (const family of families) {
    for (const candidate of family.candidates) {
      const buttons = folds.map((_, index) => foldButton(candidate, index, description(family, candidate), () => {
        selectedModel = { family, candidate };
        selectFold(index);
      }));
      const row = addRow('model-rows', [family.label, candidate.label, ...buttons, fmt(candidate.meanLogLoss), fmt(candidate.stdLogLoss)]);
      if (candidate.id === family.bestId) row.classList.add('u12-family-best');
    }
  }

  function markScores(body, candidate) {
    for (const button of get(body).querySelectorAll('button')) {
      const sameFold = Number(button.dataset.fold) === activeFold;
      button.classList.toggle('u12-active-fold', sameFold);
      button.setAttribute('aria-pressed', String(sameFold && button.dataset.candidate === candidate.id));
    }
  }

  function foldCalculation(candidate) {
    const loss = candidate.folds[activeFold].logLoss;
    const fold = folds[activeFold];
    return 'Fold ' + fold.id + ' mean log loss ≈ ' + fmt(loss * fold.validationCount) + ' total loss ÷ ' +
      count(fold.validationCount) + ' validation emails ≈ ' + fmt(loss) + '.';
  }

  function meanCalculation(candidate) {
    return '(' + candidate.folds.map(fold => fmt(fold.logLoss)).join(' + ') + ') ÷ ' + folds.length + ' ≈ ' + fmt(candidate.meanLogLoss) + '.';
  }

  function showCalculations() {
    markScores('depth-rows', selectedDepth);
    markScores('model-rows', selectedModel.candidate);
    set('depth-detail', selectedDepth.label + ' · ' + foldCalculation(selectedDepth));
    set('depth-mean', 'Five-fold mean ≈ ' + meanCalculation(selectedDepth));
    const differences = selectedDepth.folds.map(fold => '(' + fmt(fold.logLoss) + ' − ' + fmt(selectedDepth.meanLogLoss) + ')²');
    set('depth-spread', 'Fold SD ≈ √[(' + differences.join(' + ') + ') ÷ ' + folds.length + '] ≈ ' + fmt(selectedDepth.stdLogLoss) + '.');
    const focalProbability = selectedModel.candidate.folds[activeFold].examples[focal.id];
    const prediction = focalProbability === undefined ? '' : ' ' + focal.id + ' has an out-of-fold Spam probability of ' +
      percent(focalProbability) + ' with this setting. Predict ' + label(focalProbability >= data.threshold) + '.';
    set('model-detail', description(selectedModel.family, selectedModel.candidate) + ' · ' + foldCalculation(selectedModel.candidate) +
      ' Five-fold mean ≈ ' + meanCalculation(selectedModel.candidate) + prediction);
  }

  const leaderScores = finalists.flatMap(({ candidate }) => candidate.folds.map(fold => fold.logLoss));
  const floor = Math.floor(Math.min(...leaderScores) * 20) / 20;
  const ceiling = Math.ceil(Math.max(...leaderScores) * 20) / 20;
  const shortLabel = { logistic: 'Logistic', tree: 'Decision tree', bagging: 'Bagging', forest: 'Random forest',
    boosting: 'Grad. boosting', xgboost: 'XGBoost' };
  function drawPlot() {
    const { clientWidth: width, clientHeight: height } = chart;
    if (width < 180 || height < 150) return;
    const ctx = chart.getContext('2d');
    if (!ctx) return;
    const scale = window.devicePixelRatio || 1;
    chart.width = Math.round(width * scale);
    chart.height = Math.round(height * scale);
    ctx.scale(scale, scale);
    const left = width < 400 ? 104 : 120, right = width - 18;
    const top = 17, bottom = height - 27;
    const x = loss => left + (right - left) * (loss - floor) / (ceiling - floor);
    const rowY = index => top + ((index + .5) / finalists.length) * (bottom - top);
    ctx.font = '12px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#445750';
    ctx.strokeStyle = '#d0dbd2';
    for (let i = 0; i <= 4; i++) {
      const loss = floor + i * (ceiling - floor) / 4;
      ctx.fillText(loss.toFixed(2), x(loss), bottom + 13);
      ctx.beginPath();
      ctx.moveTo(x(loss), top);
      ctx.lineTo(x(loss), bottom);
      ctx.stroke();
    }
    const highlighted = chartFold.value ? Number(chartFold.value) - 1 : -1;
    ctx.textAlign = 'right';
    for (const [index, { family, candidate }] of finalists.entries()) {
      const y = rowY(index);
      ctx.fillStyle = '#203e37';
      ctx.fillText(shortLabel[family.id], left - 7, y);
      const losses = candidate.folds.map(fold => fold.logLoss);
      ctx.strokeStyle = '#91aaa0';
      ctx.beginPath();
      ctx.moveTo(x(Math.min(...losses)), y);
      ctx.lineTo(x(Math.max(...losses)), y);
      ctx.stroke();
      for (const [fold, loss] of losses.entries()) {
        const shown = highlighted === fold;
        ctx.fillStyle = shown || highlighted === -1 ? '#176859' : '#a8c1b8';
        ctx.beginPath();
        ctx.arc(x(loss), y + (fold - 2) * 2.8, shown ? 5.5 : 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      const meanX = x(candidate.meanLogLoss);
      ctx.fillStyle = '#683d92';
      ctx.beginPath();
      ctx.moveTo(meanX, y - 6);
      ctx.lineTo(meanX + 5, y);
      ctx.lineTo(meanX, y + 6);
      ctx.lineTo(meanX - 5, y);
      ctx.closePath();
      ctx.fill();
    }
  }

  function showChart() {
    if (chartFold.value) {
      const index = Number(chartFold.value) - 1;
      set('plot-status', 'Highlighting Fold ' + folds[index].id + ' · ' + finalists.map(({ family, candidate }) =>
        shortLabel[family.id] + ' ' + fmt(candidate.folds[index].logLoss)).join(' · ') + '.');
    } else {
      set('plot-status', 'All five folds shown. Each diamond is the mean for that family’s lowest-loss candidate. Lower log loss is better.');
    }
    drawPlot();
  }

  function selectFold(index) {
    activeFold = (index + folds.length) % folds.length;
    chartFold.value = folds[activeFold].id;
    showFold();
    showCalculations();
    showChart();
  }

  chartFold.replaceChildren(new Option('All five folds', ''), ...folds.map(fold => new Option('Fold ' + fold.id, fold.id)));
  chartFold.addEventListener('change', () => chartFold.value ? selectFold(Number(chartFold.value) - 1) : showChart());
  get('previous-fold').addEventListener('click', () => selectFold(activeFold - 1));
  get('next-fold').addEventListener('click', () => selectFold(activeFold + 1));
  if (typeof ResizeObserver === 'function') new ResizeObserver(drawPlot).observe(chart);

  lockChoice.replaceChildren(new Option('Choose a configuration', ''), ...finalists.map(({ family, candidate }) =>
    new Option(description(family, candidate), candidate.id)));
  lockChoice.addEventListener('change', () => { lock.disabled = !lockChoice.value; });
  lock.addEventListener('click', () => {
    if (lockChoice.value !== winner.candidateId) {
      set('lock-status', 'Compare mean validation log loss across all five folds. Choose the configuration with the lowest mean.');
      return;
    }
    locked = true;
    lockChoice.disabled = lock.disabled = true;
    reveal.disabled = false;
    set('lock-status', 'Locked ' + description(familyById.get(winner.familyId), winnerCandidate) + ' at mean validation log loss ' +
      fmt(winnerCandidate.meanLogLoss) + '. The benchmark uses fresh fits on all ' + count(developmentCount) + ' development emails.');
  });
  reveal.addEventListener('click', () => {
    if (!locked) return;
    for (const { family, candidate } of finalists) {
      const model = family.benchmark;
      const accuracy = '(' + count(model.tp) + ' + ' + count(model.tn) + ') ÷ ' + count(benchmarkCount) +
        ' ≈ ' + percent(model.accuracy);
      const row = addRow('benchmark-rows', [family.label, candidate.label, count(model.tp), count(model.fp), count(model.fn), count(model.tn), accuracy]);
      if (candidate.id === winner.candidateId) row.classList.add('u12-cv-winner');
    }
    const selected = familyById.get(winner.familyId);
    set('benchmark-summary', 'The CV-selected ' + selected.label + ' catches ' + count(selected.benchmark.tp) +
      ' Spam emails, misses ' + count(selected.benchmark.fn) + ', and sends ' + count(selected.benchmark.fp) +
      ' Legitimate emails to Spam at the 50% cutoff. The choices above came from validation log loss.');
    get('benchmark').hidden = false;
    reveal.setAttribute('aria-expanded', 'true');
    reveal.disabled = true;
    get('benchmark').scrollIntoView({ block: 'nearest' });
  });

  showFold();
  showCalculations();
  showChart();
})();

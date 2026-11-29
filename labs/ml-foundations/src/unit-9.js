(() => {
  'use strict';

  const get = id => document.getElementById('u9-' + id);
  const set = (id, text) => { get(id).textContent = text; };
  const data = JSON.parse(document.getElementById('foundations-unit-9-data').textContent);
  const { rows } = JSON.parse(document.getElementById('foundations-unit-8-data').textContent);
  const byId = new Map([...rows.train, ...rows.validation].map(row => [row.id, row]));
  const { count, value, label, featureName, question, hasChildren, nodeName, trace, stepText, build, center } = window.FoundationTree;
  const percent = n => (n * 100).toFixed(2) + '%';
  const fmt = n => n.toFixed(4);

  function addRow(body, cells) {
    const row = get(body).insertRow();
    const heading = document.createElement('th');
    heading.scope = 'row';
    heading.textContent = cells[0];
    row.append(heading);
    for (const text of cells.slice(1)) row.insertCell().textContent = text;
    return row;
  }

  const samplePicker = get('sample');
  let revealedDraws = 0;
  function showSample() {
    const treeNumber = Number(samplePicker.value);
    const sample = data.samples[treeNumber - 1];
    const multiplicity = new Map();
    const strip = get('draw-strip');
    get('draws').replaceChildren();
    strip.replaceChildren();
    for (const [i, id] of sample.draws.slice(0, revealedDraws).entries()) {
      const row = byId.get(id);
      const copies = (multiplicity.get(id) || 0) + 1;
      multiplicity.set(id, copies);
      addRow('draws', [i + 1, id, value('x', row.x), count(row.uppercase), label(row.y), count(copies)]);
      const token = document.createElement('span');
      token.className = 'u9-draw-token';
      token.classList.toggle('u9-draw-repeat', copies > 1);
      token.textContent = id + (copies > 1 ? ' · repeat' : '');
      strip.append(token);
    }
    const remaining = revealedDraws < sample.draws.length;
    get('draw-next').disabled = !remaining;
    get('draw-all').disabled = !remaining;
    get('draw-reset').disabled = revealedDraws === 0;
    set('draw-summary', revealedDraws === 0 ? 'Tree ' + treeNumber + ' · Reveal the first draw.'
      : revealedDraws + ' of ' + sample.draws.length + ' replay draws · ' + multiplicity.size +
        ' distinct emails · ' + (revealedDraws - multiplicity.size) + ' repeat draws.');
    set('bootstrap-summary', 'Full tray for Tree ' + treeNumber + ' · ' + count(sample.drawCount) + ' draws, ' +
      count(sample.uniqueCount) + ' distinct emails, and ' + count(sample.oobCount) + ' emails left out. ' +
      count(rows.train.length) + ' − ' + count(sample.uniqueCount) + ' = ' + count(sample.oobCount) + ' out-of-bag emails.');
    set('oob-example', sample.oobExamples[0] + ' is one of the training emails left out of this tree’s full tray.');
  }

  get('draw-next').addEventListener('click', () => {
    revealedDraws += 1;
    showSample();
  });
  get('draw-all').addEventListener('click', () => {
    revealedDraws = data.samples[Number(samplePicker.value) - 1].draws.length;
    showSample();
  });
  function resetSample() {
    revealedDraws = 0;
    showSample();
  }
  get('draw-reset').addEventListener('click', resetSample);
  samplePicker.addEventListener('change', resetSample);
  showSample();

  const mode = get('mode');
  const treeCount = get('count');
  const email = get('email');
  const treeChoice = get('tree-choice');
  const tree = get('tree');
  const scroller = tree.parentElement;
  let nodes;
  email.replaceChildren(...data.examples.map(id => new Option(id, id)));
  email.value = data.votingCase.id;
  mode.value = data.votingCase.mode;
  treeCount.value = data.votingCase.count;

  function inspect(id, centerSelected = false) {
    const { node, button } = nodes.get(id);
    for (const entry of nodes.values()) entry.button.setAttribute('aria-pressed', String(entry.node === node));
    const title = document.createElement('h4');
    title.textContent = nodeName(id);
    const mix = document.createElement('p');
    mix.textContent = count(node.n) + ' training draws at this node · ' + count(node.spam) +
      ' Spam · ' + count(node.legitimate) + ' Legitimate.';
    const detail = document.createElement('p');
    const features = node.eligibleFeatures.map(featureName).join(' and ');
    if (hasChildren(node)) {
      const { left, right } = node;
      detail.textContent = 'Considered ' + features + '. This question sends ' + count(node.left.n) + ' draws left and ' +
        count(node.right.n) + ' right.';
      const math = document.createElement('p');
      math.className = 'u9-worked';
      math.textContent = 'Weighted child Gini = (' + count(left.n) + ' ÷ ' + count(node.n) + ') × ' + fmt(left.impurity) +
        ' + (' + count(right.n) + ' ÷ ' + count(node.n) + ') × ' + fmt(right.impurity) + ' ≈ ' + fmt(node.weightedImpurity) +
        '. Gain = ' + fmt(node.impurity) + ' − ' + fmt(node.weightedImpurity) + ' ≈ ' + fmt(node.gain) + '.';
      get('node-detail').replaceChildren(title, mix, detail, math);
    } else {
      const stops = { pure: 'All the labels agree.', depth: 'This path reached the depth limit.',
        'no-gain': 'The offered features do not give a positive-gain split here.' };
      detail.textContent = (features ? 'Considered ' + features + '. ' : '') +
        (stops[node.stopReason] ? stops[node.stopReason] + ' ' : '') +
        count(node.spam) + ' ÷ ' + count(node.n) + ' ≈ ' + percent(node.score) + ' Spam score.';
      get('node-detail').replaceChildren(title, mix, detail);
    }
    if (centerSelected) center(scroller, button);
  }

  function showTrace() {
    const row = byId.get(email.value);
    const index = Number(treeChoice.value) - 1;
    const root = data.models[mode.value][index];
    const sample = data.samples[index];
    const path = trace(row, root);
    const diagram = build(root, path, 'u9', inspect, { sampleName: 'draws' });
    nodes = diagram.nodes;
    tree.replaceChildren(diagram.branch);
    set('email-features', row.id + ' · ' + value('x', row.x) + ' exclamation marks · ' +
      count(row.uppercase) + ' letters in the longest uppercase run · Ground truth: ' + label(row.y));
    set('tree-caption', 'Tree ' + (index + 1) + ' · Depth limit ' + data.depth + ' · ' +
      count(sample.drawCount) + ' draws across ' + count(sample.uniqueCount) + ' distinct training emails.');
    const rootLabel = node => hasChildren(node) ? question(node) + '?' : 'Stops at one leaf';
    set('root-compare', 'Same Tree ' + (index + 1) + ' training tray. Bagged root · ' +
      rootLabel(data.models.bagging[index]) + ' Forest root · ' + rootLabel(data.models.forest[index]));
    get('path').replaceChildren(...path.map(step => {
      const item = document.createElement('li');
      const link = document.createElement('button');
      link.type = 'button';
      link.className = 'u9-path-step';
      link.textContent = stepText(step, row);
      link.addEventListener('click', () => inspect(step.node.id, true));
      item.append(link);
      return item;
    }));
    inspect(root.id, true);
  }

  function showEnsemble() {
    const n = Number(treeCount.value);
    const samples = data.leafCounts[mode.value][email.value].slice(0, n);
    const probabilities = data.probabilities[mode.value][email.value].slice(0, n);
    const sum = probabilities.reduce((total, p) => total + p, 0);
    const votes = probabilities.filter(p => p >= data.threshold).length;
    const mean = sum / n;
    const meanPrediction = label(mean >= data.threshold);
    const votePrediction = label(votes > n / 2);
    get('leaf-rows').replaceChildren();
    for (const [i, [spam, total]] of samples.entries()) {
      const p = probabilities[i];
      addRow('leaf-rows', ['Tree ' + (i + 1), count(spam), count(total),
        count(spam) + ' ÷ ' + count(total) + ' ≈ ' + fmt(p), label(p >= data.threshold)]);
    }
    const terms = n <= 5 ? '(' + probabilities.map(fmt).join(' + ') + ')' : fmt(sum);
    set('mean', terms + ' ÷ ' + n + ' ≈ ' + percent(mean) + ' Spam · Predict ' + meanPrediction);
    set('votes', votes + ' Spam votes out of ' + n + ' · Predict ' + votePrediction +
      (meanPrediction === votePrediction ? '' : ' · The two rules disagree for this email.'));
    const inspectable = Math.min(n, data.models[mode.value].length);
    const previouslySelected = Number(treeChoice.value) || 1;
    treeChoice.replaceChildren(...Array.from({ length: inspectable }, (_, i) => new Option('Tree ' + (i + 1), i + 1)));
    treeChoice.value = Math.min(previouslySelected, inspectable);
    set('shortfall', n > inspectable
      ? 'Click any of the first ' + inspectable + ' trees. All ' + n + ' leaf scores contribute to the ensemble calculation below.'
      : '');
    set('feature-note', mode.value === 'forest'
      ? 'Each mixed node draws one feature to consider, then checks its eligible cutoffs for a Gini improvement.'
      : 'Each mixed node can consider both features. It compares their candidate cutoffs using weighted Gini.');
    showTrace();
  }

  for (const control of [mode, treeCount, email]) control.addEventListener('change', showEnsemble);
  treeChoice.addEventListener('change', showTrace);
  get('voting-example').addEventListener('click', () => {
    email.value = data.votingCase.id;
    mode.value = data.votingCase.mode;
    treeCount.value = data.votingCase.count;
    showEnsemble();
  });
  get('feature-example').addEventListener('click', () => {
    mode.value = 'forest';
    if (Number(treeCount.value) < 2) treeCount.value = 5;
    showEnsemble();
    treeChoice.value = 2;
    showTrace();
  });
  showEnsemble();

  function accuracy(metrics, n) {
    return '(' + count(metrics.tp) + ' + ' + count(metrics.tn) + ') ÷ ' + count(n) + ' ≈ ' + percent(metrics.accuracy);
  }

  for (const size of data.sizes) {
    addRow('validation-rows', [count(size), accuracy(data.validation.bagging[size], rows.validation.length),
      accuracy(data.validation.forest[size], rows.validation.length)]);
  }
  set('validation-summary', 'One tree from Unit 8 gets ' + accuracy(data.validation.single, rows.validation.length) +
    ' accuracy on these same validation emails. Each ensemble candidate uses trees with maximum depth ' + data.depth + '.');

  const choice = get('lock-count');
  const lock = get('lock');
  const reveal = get('reveal');
  let locked = false;
  choice.addEventListener('change', () => { lock.disabled = !choice.value; });
  lock.addEventListener('click', () => {
    const size = Number(choice.value);
    if (size !== data.selectedSize) {
      set('lock-feedback', 'Compare the validation accuracy for the three forest sizes. Lock the highest value, using the smaller forest if there is a tie.');
      return;
    }
    locked = true;
    choice.disabled = true;
    lock.disabled = true;
    reveal.disabled = false;
    set('lock-feedback', data.selectedSize + ' trees locked at ' + percent(data.validation.forest[size].accuracy) +
      ' validation accuracy. The bagging comparison uses the same number of trees.');
  });
  reveal.addEventListener('click', () => {
    if (!locked) return;
    for (const [name, key] of [
      ['Single tree', 'single'], ['Bagged trees · ' + data.selectedSize, 'bagging'],
      ['Random forest · ' + data.selectedSize, 'forest']
    ]) {
      const model = data.test[key];
      addRow('test-rows', [name, count(model.tp), count(model.fp), count(model.fn), count(model.tn), accuracy(model, rows.test.length)]);
    }
    const { single, bagging, forest } = data.test;
    set('test-summary', 'Both ensembles catch ' + count(forest.tp) + ' Spam emails versus ' + count(single.tp) +
      ' for the single tree. The bagged trees and the forest flag ' + count(bagging.fp) + ' and ' + count(forest.fp) +
      ' Legitimate emails, respectively. The single tree flags ' + count(single.fp) +
      '. Look at which mistakes matter for the inbox, as well as the overall accuracy.');
    get('heldout').hidden = false;
    reveal.setAttribute('aria-expanded', 'true');
    reveal.disabled = true;
    get('heldout').scrollIntoView({ block: 'nearest' });
  });
})();

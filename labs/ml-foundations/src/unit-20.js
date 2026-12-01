(() => {
  'use strict';

  const get = id => document.getElementById('u20-' + id);
  const set = (id, value) => { get(id).textContent = value; };
  const fixture = unit => JSON.parse(document.getElementById('foundations-unit-' + unit + '-data').textContent);
  const { probes: examples } = fixture(17);
  const lesson = fixture(20);
  const { benchmark, embeddingTerms, models, probes, threshold } = lesson;
  const names = { tfidf: 'Mixed TF-IDF', embedding: 'Averaged embeddings', baseline: 'Always Legitimate' };
  const sides = ['tfidf', 'embedding'];
  const embeddingLookup = new Map(embeddingTerms.map(term => [term.word, term]));
  const format = (value, digits = 4) => {
    const magnitude = Math.abs(value).toFixed(digits);
    return (value < 0 && Number(magnitude) ? '−' : '') + magnitude;
  };
  const signed = value => (value >= .00005 ? '+' : '') + format(value);
  const percent = fraction => format(100 * fraction, 2) + '%';
  const count = value => value.toLocaleString('en-US');
  const sigmoid = value => 1 / (1 + Math.exp(-value));
  const thresholdLogOdds = Math.log(threshold / (1 - threshold));
  const cutoff = 100 * threshold + '%';

  let example = examples.find(item => item.id === 'M05');
  let stage = 0;
  let revealed = false;
  let timer;
  let traces;
  let chartParts;
  let lastStage;

  function element(tag, text, className) {
    const item = document.createElement(tag);
    item.textContent = text;
    if (className) item.className = className;
    return item;
  }

  function addRow(table, label, cells) {
    const row = table.insertRow();
    const heading = element('th', label);
    heading.scope = 'row';
    row.append(heading);
    for (const text of cells) row.insertCell().textContent = text;
  }

  function makeTraces(probe) {
    const displayed = {
      tfidf: probe.tfidf.terms.filter(term => term.feature > 0).map(term => ({
        label: term.term,
        tokenIndices: term.tokenIndices.flat(),
        contribution: term.logOdds,
        feature: term,
      })),
      embedding: probe.embedding.tokens.filter(token => token.hasVector).map(token => ({
        label: token.word,
        tokenIndices: [token.tokenIndex],
        contribution: token.logOdds,
        feature: token,
      })),
    };
    return Object.fromEntries(sides.map(side => {
      const steps = displayed[side];
      const totals = [models[side].intercept];
      for (const { contribution } of steps) totals.push(totals.at(-1) + contribution);
      return [side, { steps, totals, prediction: probe[side].prediction, score: probe[side].spamScore }];
    }));
  }

  const plottedValues = Object.values(probes).flatMap(probe =>
    Object.values(makeTraces(probe)).flatMap(trace => trace.totals));
  const low = Math.floor(Math.min(thresholdLogOdds, ...plottedValues) - .1);
  const high = Math.max(.5, Math.ceil(Math.max(thresholdLogOdds, ...plottedValues) + .1));
  const scale = coordinate => 100 * (coordinate - low) / (high - low);
  const ticks = Array.from({ length: high - low + 1 }, (_, i) => i + low);

  function makeAxis() {
    const axis = element('div', '', 'u20-axis');
    const track = element('span', '', 'u20-axis-track');
    for (const tick of ticks) {
      const label = element('span', tick ? format(tick, 0) : '0');
      label.style.left = scale(tick) + '%';
      track.append(label);
    }
    axis.setAttribute('aria-hidden', 'true');
    axis.append(element('span', 'Step', 'u20-chart-label'), track, element('span', 'Change', 'u20-chart-value'));
    return axis;
  }

  function makeChartRow(label, index) {
    const isTotal = index == null;
    const row = element(isTotal ? 'div' : 'button', '', 'u20-waterfall-row' + (isTotal ? ' u20-total' : ''));
    if (!isTotal) {
      row.type = 'button';
      row.addEventListener('click', () => goTo(index));
    }
    const heading = element('span', label, 'u20-chart-label');
    const track = element('span', '', 'u20-track');
    const bar = element('span', '', 'u20-bar');
    const guide = element('span', '', 'u20-guide');
    const value = element('span', '', 'u20-chart-value');
    track.setAttribute('aria-hidden', 'true');
    track.append(guide, bar);
    row.append(heading, track, value);
    return { row, bar, guide, value, label };
  }

  function buildCharts() {
    return Object.fromEntries(sides.map(side => {
      const plot = get(side + '-waterfall');
      plot.style.setProperty('--zero', scale(thresholdLogOdds) + '%');
      const rows = ['Intercept', ...traces[side].steps.map(step => step.label)].map(makeChartRow);
      const total = makeChartRow('Total log-odds', null);
      plot.replaceChildren(makeAxis(), ...rows.map(item => item.row), total.row);
      return [side, { rows, total }];
    }));
  }

  function paintRow(parts, start, end, isSummary, isPending, isSelected) {
    const { row, bar, guide, value, label } = parts;
    const difference = end - start;
    const displayed = signed(difference);
    row.classList.toggle('is-pending', isPending);
    bar.classList.toggle('is-total', isSummary);
    bar.classList.toggle('goes-spam', !isSummary && difference > 0);
    bar.classList.toggle('goes-legitimate', !isSummary && difference < 0);
    bar.style.left = scale(Math.min(start, end)) + '%';
    bar.style.width = Math.abs(scale(end) - scale(start)) + '%';
    bar.hidden = isPending || Math.abs(difference) < 1e-12;
    guide.style.left = scale(end) + '%';
    guide.hidden = isPending || isSummary;
    value.textContent = isPending ? '·' : displayed;
    if (row.tagName === 'BUTTON') {
      row.setAttribute('aria-pressed', String(isSelected));
      row.setAttribute('aria-label', label + (isPending ? ', reveal this step' : ', ' + displayed + ' log-odds'));
      row.title = label + (isPending ? '' : ' · ' + displayed + ' log-odds');
    }
  }

  function paint(side, index) {
    const { totals } = traces[side];
    const { rows, total } = chartParts[side];
    for (const [i, parts] of rows.entries()) {
      paintRow(parts, i ? totals[i - 1] : 0, totals[i], i === 0, i > index, i === index);
    }
    paintRow(total, 0, totals[index], true, false, false);
  }

  function showInput() {
    const probe = probes[example.id];
    const active = probe.tfidf.terms.filter(term => term.feature > 0).length;
    set('excerpt', example.text);
    set('trace-context', (example.id === 'M05' ? 'M05 · Held-out excerpt · ' : 'Constructed practice phrase · ') +
      '“' + example.text + '”');
    for (const item of examples) {
      get('example-' + item.id.toLowerCase()).setAttribute('aria-pressed', String(example.id === item.id));
    }
    for (const id of ['swap-words', 'trace-swap-words']) get(id).hidden = example.id === 'M05';
    for (const id of ['tokens', 'trace-tokens']) {
      get(id).replaceChildren(...example.tokens.map(({ value }) => element('span', value, 'u20-token')));
    }
    set('input-summary', 'Mixed TF-IDF · ' + active + ' nonzero columns out of ' + count(models.tfidf.vocabularySize) +
      '. Averaged embeddings · ' + probe.embedding.knownCount + ' of ' + example.tokens.length + ' token occurrences enter the 50-coordinate mean.');
    const table = get('input-rows');
    table.replaceChildren();
    for (const { value } of example.tokens) {
      const token = embeddingLookup.get(value);
      const unigram = probe.tfidf.terms.find(term => term.term === value);
      addRow(table, value, [count(token.tokenCount), unigram?.feature > 0 ? format(unigram.feature, 6) : 'No column',
        token.vector ? 'Included' : 'Skipped']);
    }
  }

  function explainTfidf(index) {
    const { steps, totals } = traces.tfidf;
    if (!index) {
      set('tfidf-feature', 'Start with the fitted intercept');
      set('tfidf-working', 'Intercept ≈ ' + signed(totals[0]) + '. This is the log-odds for a row of zeros.');
      return;
    }
    const { feature } = steps[index - 1];
    const n = benchmark.train.reduce((sum, value) => sum + value, 0);
    set('tfidf-feature', 'Feature · “' + feature.term + '”');
    set('tfidf-working', 'IDF = 1 + ln((' + count(n) + ' + 1) ÷ (' + count(feature.documentFrequency) + ' + 1)) ≈ ' +
      format(feature.idf) + '. Input ≈ ' + feature.count + ' × ' + format(feature.idf) + ' ÷ ' +
      format(probes[example.id].tfidf.l2Norm) + ' = ' + format(feature.feature, 6) + '. Contribution ≈ ' +
      format(feature.feature, 6) + ' × (' + signed(feature.coefficient) + ') = ' + signed(feature.logOdds) + ' log-odds.');
  }

  function explainEmbedding(index) {
    const { steps, totals } = traces.embedding;
    if (!index) {
      set('embedding-feature', 'Start with the fitted intercept');
      set('embedding-working', 'Intercept ≈ ' + signed(totals[0]) + '. The mean contributes a zero vector when no token has a fitted embedding.');
      return;
    }
    const { feature } = steps[index - 1];
    const coordinate = embeddingLookup.get(feature.word).vector[0];
    const weight = models.embedding.coefficients[0];
    const known = probes[example.id].embedding.knownCount;
    set('embedding-feature', 'Token occurrence · “' + feature.word + '”');
    set('embedding-working', 'Dot product ≈ (' + format(coordinate) + ' × ' + format(weight) + ') + (' +
      format(feature.dot - coordinate * weight) + ' from the other 49 products) = ' + signed(feature.dot) +
      '. Divide by ' + known + ' known occurrences. Contribution ≈ ' + signed(feature.dot) + ' ÷ ' + known + ' = ' +
      signed(feature.logOdds) + ' log-odds.');
  }

  function renderTrace() {
    const selected = {};
    for (const side of sides) {
      const current = traces[side];
      const index = Math.min(stage, current.steps.length);
      selected[side] = index;
      const done = index === current.steps.length;
      const odds = current.totals[index];
      const score = done ? current.score : sigmoid(odds);
      paint(side, index);
      set(side + '-score', (done ? 'Final' : 'Current') + ' Spam score ≈ 1 ÷ (1 + exp(' + format(-odds) + ')) = ' +
        percent(score) + (done ? ' · Predict ' + current.prediction : ''));
    }
    explainTfidf(selected.tfidf);
    explainEmbedding(selected.embedding);
    const active = sides.flatMap(side => traces[side].steps[selected[side] - 1]?.tokenIndices ?? []);
    for (const id of ['tokens', 'trace-tokens']) {
      Array.from(get(id).children).forEach((chip, i) => chip.classList.toggle('is-evidence', active.includes(i)));
    }

    const done = stage === lastStage;
    get('next').disabled = done;
    get('finish').disabled = done;
    get('replay').disabled = timer !== undefined || lastStage === 0;
    get('reset').disabled = stage === 0;
    const reveal = get('reveal-label');
    reveal.hidden = example.actual == null;
    reveal.disabled = !done || revealed;
    reveal.setAttribute('aria-expanded', String(revealed));
    get('label-result').hidden = !revealed;
    set('step-status', stage === 0 ? 'Start at the two fitted intercepts.' :
      'TF-IDF · ' + selected.tfidf + ' of ' + traces.tfidf.steps.length + ' features. Averaged embeddings · ' +
      selected.embedding + ' of ' + traces.embedding.steps.length + ' token occurrences.' + (done ? ' Both scores are ready.' : ''));
    if (revealed) {
      set('label-result', 'M05’s ground truth is ' + example.actual + '. ' + names.tfidf + ' predicts ' + traces.tfidf.prediction +
        ' and ' + names.embedding.toLowerCase() + ' predicts ' + traces.embedding.prediction + ' at the same ' + cutoff + ' cutoff.');
    }
  }

  function stopReplay() {
    window.clearInterval(timer);
    timer = undefined;
  }

  function goTo(index) {
    stopReplay();
    stage = index;
    if (stage !== lastStage) revealed = false;
    renderTrace();
  }

  function selectExample(id) {
    example = examples.find(item => item.id === id);
    stopReplay();
    stage = 0;
    revealed = false;
    traces = makeTraces(probes[id]);
    lastStage = Math.max(...sides.map(side => traces[side].steps.length));
    showInput();
    chartParts = buildCharts();
    renderTrace();
  }

  function renderBenchmark() {
    const [trainLegitimate, trainSpam] = benchmark.train;
    const [testLegitimate, testSpam] = benchmark.test;
    const testTotal = testLegitimate + testSpam;
    set('set-summary', count(trainLegitimate + trainSpam) + ' training emails and ' + count(testTotal) + ' test emails (' +
      count(testSpam) + ' Spam, ' + count(testLegitimate) + ' Legitimate). Both fits use C = ' + lesson.logistic.C +
      ' and a ' + cutoff + ' Spam cutoff.');
    const table = get('metric-rows');
    for (const side of [...sides, 'baseline']) {
      const { tp, fp, fn, tn, precision, recall, accuracy } = models[side].metrics;
      addRow(table, names[side], [tp, fp, fn, tn, tp + fp ? percent(precision) : 'Undefined', percent(recall), percent(accuracy)]);
    }
    const bars = sides.map(side => {
      const { tp, recall } = models[side].metrics;
      const row = element('div', '', 'u20-benchmark-row');
      const track = element('div', '', 'u20-benchmark-track');
      const hit = element('div', '', 'u20-benchmark-hit');
      hit.style.width = percent(recall);
      track.setAttribute('aria-hidden', 'true');
      track.append(hit);
      row.append(element('strong', names[side]), track, element('span', tp + ' of ' + testSpam + ' Spam caught', 'u20-benchmark-value'));
      return row;
    });
    get('benchmark-bars').replaceChildren(...bars);
    const working = sides.map(side => {
      const { tp, fp, fn, precision, recall } = models[side].metrics;
      return names[side] + ' precision = ' + tp + ' ÷ (' + tp + ' + ' + fp + ') = ' + percent(precision) +
        ', recall = ' + tp + ' ÷ (' + tp + ' + ' + fn + ') ≈ ' + percent(recall);
    });
    set('benchmark-working', working.join('. ') + '.');
    const { both, embeddingOnly, tfidfOnly, neither } = benchmark.pairedSpam;
    set('paired-outcomes', 'Of the ' + testSpam + ' actual Spam emails, both caught ' + both + ', TF-IDF alone caught ' + tfidfOnly +
      ', embeddings alone caught ' + embeddingOnly + ', and both missed ' + neither + '.');
    const coverage = benchmark.coverage;
    const rate = split => percent(split.knownTokens / split.totalTokens);
    set('coverage', 'The embedding vocabulary covers ' + rate(coverage.train) + ' of training token occurrences and ' +
      rate(coverage.test) + ' of test token occurrences. Training emails with no known tokens · ' + coverage.train.allOov +
      '. Test emails with no known tokens · ' + coverage.test.allOov + '.');
  }

  for (const { id } of examples) get('example-' + id.toLowerCase()).addEventListener('click', () => selectExample(id));
  for (const id of ['swap-words', 'trace-swap-words']) {
    get(id).addEventListener('click', () => selectExample(example.id === 'original' ? 'reordered' : 'original'));
  }
  get('trace-m05').addEventListener('click', () => selectExample('M05'));
  get('trace-phrase').addEventListener('click', () => selectExample('original'));
  get('next').addEventListener('click', () => goTo(Math.min(lastStage, stage + 1)));
  get('finish').addEventListener('click', () => goTo(lastStage));
  get('reset').addEventListener('click', () => goTo(0));
  get('replay').addEventListener('click', () => {
    if (!lastStage) return;
    goTo(0);
    timer = window.setInterval(() => {
      stage++;
      if (stage === lastStage) stopReplay();
      renderTrace();
    }, 420);
    get('replay').disabled = true;
  });
  get('reveal-label').addEventListener('click', () => {
    if (example.actual == null || stage !== lastStage) return;
    revealed = true;
    renderTrace();
  });

  const swapCards = examples.filter(item => item.id !== 'M05').map(item => {
    const card = element('article', '', 'u20-card');
    const { tfidf, embedding } = probes[item.id];
    const bigrams = tfidf.terms.filter(term => term.feature > 0 && term.term.includes(' '));
    card.append(element('h4', item.text),
      element('p', 'Mixed TF-IDF · ' + percent(tfidf.spamScore) + ' Spam score'),
      element('p', 'Active bigrams · ' + bigrams.map(({ term }) => '“' + term + '”').join(', '), 'small'),
      element('p', 'Averaged embeddings · ' + percent(embedding.spamScore) + ' Spam score'));
    return card;
  });
  get('swap-comparison').replaceChildren(...swapCards);
  renderBenchmark();
  selectExample(example.id);
})();

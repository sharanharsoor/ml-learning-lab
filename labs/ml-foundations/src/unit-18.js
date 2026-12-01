(() => {
  'use strict';

  const get = id => document.getElementById('u18-' + id);
  const set = (id, text) => { get(id).textContent = text; };
  const fixture = unit => JSON.parse(document.getElementById('foundations-unit-' + unit + '-data').textContent);
  const previous = fixture(17);
  const lesson = fixture(18);
  const { alpha, benchmark, probes, trainIds } = previous;
  const { logistic, threshold } = lesson;
  const featureSet = get('feature-set');
  const weight = get('weight');
  const benchFeatureSet = get('bench-feature-set');
  const benchWeight = get('bench-weight');
  const reveal = get('reveal-label');
  const names = { nb: 'Naive Bayes', lr: 'Logistic regression' };
  const weightNames = { counts: 'Raw counts', tfidf: 'L2-normalized TF-IDF' };
  const colors = { start: '#654789', down: '#176859', up: '#9b4d31', muted: '#52675e' };
  const charts = Object.entries(names).map(([id, name]) => ({ id, name, canvas: get(id + '-waterfall'), layout: null }));
  const fmt = (value, digits = 4) => {
    const magnitude = Math.abs(value).toFixed(digits);
    return (value < 0 && Number(magnitude) ? '−' : '') + magnitude;
  };
  const signed = value => (value >= .00005 ? '+' : '') + fmt(value);
  const percent = value => fmt(value * 100, 2) + '%';
  const count = value => value.toLocaleString('en-US');
  const sigmoid = value => 1 / (1 + Math.exp(-value));
  const cutoff = 100 * threshold + '%';

  let probe = probes.find(example => example.id === 'M05');
  let stage = 0;
  let labelShown = false;
  let timer;
  let trace;

  function make(tag, text, className) {
    const element = document.createElement(tag);
    element.textContent = text;
    if (className) element.className = className;
    return element;
  }

  function addRow(table, label, values) {
    const row = table.insertRow();
    const heading = make('th', label);
    heading.scope = 'row';
    row.append(heading);
    for (const value of values) row.insertCell().textContent = value;
  }

  function selectFits(setId, weighting) {
    const shared = previous.settings.find(setting => setting.id === setId);
    const comparison = lesson.settings.find(setting => setting.id === setId);
    return { shared, nbFit: shared.modes[weighting], paired: comparison.modes[weighting] };
  }

  function accumulate(start, changes) {
    const values = [start];
    for (const change of changes) values.push(values.at(-1) + change);
    return values;
  }

  function makeTrace() {
    const { shared, nbFit, paired } = selectFits(featureSet.value, weight.value);
    const nbProbe = nbFit.probes[probe.id];
    const lrProbe = paired.logistic.probes[probe.id];
    const terms = nbProbe.terms.flatMap((term, i) =>
      term.feature > 0 ? [{ shared: term, lr: lrProbe.terms[i] }] : []);
    const nbOdds = accumulate(Math.log(nbFit.priors[1] / nbFit.priors[0]), terms.map(({ shared }) => shared.logOdds));
    const lrOdds = accumulate(paired.logistic.intercept, terms.map(({ lr }) => lr.logOdds));
    const maxOdds = Math.max(.25, ...nbOdds.map(Math.abs), ...lrOdds.map(Math.abs));
    return {
      shared, nbFit, nbProbe, lrProbe, terms,
      range: Math.ceil(maxOdds * 4) / 4,
      odds: { nb: nbOdds, lr: lrOdds },
    };
  }

  function renderProbe() {
    set('excerpt', probe.text);
    get('swap-words').hidden = probe.id === 'M05';
    get('trace-swap').hidden = probe.id === 'M05';
    for (const item of probes) get('example-' + item.id.toLowerCase()).setAttribute('aria-pressed', String(item.id === probe.id));
    get('tokens').replaceChildren(...probe.tokens.map(token => make('span', token.value, 'u18-token')));
  }

  function renderTrace() {
    trace = makeTrace();
    const { nbFit, nbProbe, shared, terms } = trace;
    set('fit-summary', trainIds.length + ' training excerpts · ' + nbFit.vocabularySize + ' shared feature columns · ' +
      terms.length + ' nonzero inputs for this text.');
    set('trace-context', (probe.id === 'M05' ? 'M05 · ' : '') + '“' + probe.text + '” · ' + shared.label + ' · ' + weightNames[weight.value]);
    const rows = get('feature-rows');
    rows.replaceChildren();
    const inputValue = weight.value === 'counts' ? count : fmt;
    for (const term of nbProbe.terms) {
      addRow(rows, term.term, [count(term.count), inputValue(term.feature), term.inVocabulary ? 'In training vocabulary' : 'Unseen during training']);
    }
    const buttons = ['Starting values', ...terms.map(({ shared }) => shared.term)].map((caption, index) => {
      const button = make('button', caption, 'button u18-step');
      button.type = 'button';
      button.addEventListener('click', () => goTo(index));
      return button;
    });
    get('steps').replaceChildren(...buttons);
    renderStep();
  }

  function drawChart(chart) {
    chart.layout = null;
    const { canvas, id, name } = chart;
    const { clientWidth: width, clientHeight: height } = canvas;
    if (width < 160 || height < 130) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const pixelRatio = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    ctx.scale(pixelRatio, pixelRatio);
    ctx.font = (width < 330 ? '10' : '12') + 'px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    const left = 49, right = width - 9, top = 30, bottom = height - 34;
    const { range, terms } = trace;
    const odds = trace.odds[id];
    const totalIndex = terms.length + 1;
    const band = (right - left) / (totalIndex + 1);
    const bar = Math.min(53, band * .56);
    const x = index => left + band * (index + .5);
    const y = value => bottom - (bottom - top) * (value + range) / (2 * range);
    chart.layout = { left, right, top, bottom, band };

    function line(fromX, fromY, toX, toY) {
      ctx.beginPath();
      ctx.moveTo(fromX, fromY);
      ctx.lineTo(toX, toY);
      ctx.stroke();
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = colors.muted;
    ctx.fillText('Spam log-odds', left, 9);
    for (const tick of [-range, -range / 2, 0, range / 2, range]) {
      ctx.textAlign = 'right';
      ctx.fillText(tick ? fmt(tick, 2) : '0 · cutoff', left - 5, y(tick));
      ctx.strokeStyle = tick ? '#d8e0d8' : '#84948a';
      ctx.setLineDash(tick ? [] : [5, 4]);
      line(left, y(tick), right, y(tick));
    }

    ctx.strokeStyle = '#9aaca1';
    ctx.setLineDash([3, 3]);
    for (let i = 0; i < stage; i++) line(x(i) + bar / 2, y(odds[i]), x(i + 1) - bar / 2, y(odds[i]));
    line(x(stage) + bar / 2, y(odds[stage]), x(totalIndex) - bar / 2, y(odds[stage]));
    ctx.setLineDash([]);

    function waterfallBar(index, start, end, highlight) {
      const change = end - start;
      const upper = Math.min(y(start), y(end));
      const barHeight = Math.max(2, Math.abs(y(start) - y(end)));
      ctx.fillStyle = index === 0 || index === totalIndex || Math.abs(change) < .00005 ? colors.start :
        change > 0 ? colors.up : colors.down;
      ctx.fillRect(x(index) - bar / 2, upper, bar, barHeight);
      if (highlight) {
        ctx.strokeStyle = '#293e35';
        ctx.strokeRect(x(index) - bar / 2 - 1, upper - 1, bar + 2, barHeight + 2);
      }
      ctx.textAlign = 'center';
      ctx.fillText(signed(change), x(index), upper - 9, band - 2);
    }

    waterfallBar(0, 0, odds[0], stage === 0);
    for (let i = 1; i <= stage; i++) waterfallBar(i, odds[i - 1], odds[i], i === stage);
    waterfallBar(totalIndex, 0, odds[stage], false);

    const columns = ['Start', ...terms.map(({ shared }) => shared.term), 'Total'];
    ctx.textAlign = 'center';
    for (const [index, caption] of columns.entries()) {
      ctx.fillStyle = index <= stage || index === totalIndex ? '#253e35' : '#66776e';
      ctx.fillText(caption, x(index), bottom + 16, band - 2);
    }
    canvas.setAttribute('aria-label', name + ' waterfall. Current Spam log-odds ' + signed(odds[stage]) + '.');
  }

  function renderStep() {
    const { nbFit, nbProbe, lrProbe, terms, odds } = trace;
    const evidence = terms[stage - 1];
    const complete = stage === terms.length;
    const hasTruth = probe.actual != null;

    Array.from(get('steps').children).forEach((button, i) => {
      button.setAttribute('aria-pressed', String(i === stage));
    });
    const tokenIndices = evidence ? evidence.shared.tokenIndices.flat() : [];
    Array.from(get('tokens').children).forEach((chip, i) => chip.classList.toggle('is-evidence', tokenIndices.includes(i)));
    get('next').disabled = complete;
    get('replay').disabled = !terms.length || timer !== undefined;
    get('reset').disabled = stage === 0;
    reveal.hidden = !hasTruth;
    reveal.disabled = !complete || labelShown;
    reveal.setAttribute('aria-expanded', String(labelShown));
    get('label-result').hidden = !labelShown;

    set('step-status', !terms.length ? 'Zero active features. Each model keeps its starting value.' :
      stage === 0 ? 'Start with each model’s log-odds for a row of zeros.' :
      'Added ' + stage + ' of ' + terms.length + ' active features.' + (complete ? ' The predictions are ready.' : ''));
    set('term-input', '');
    if (evidence) {
      const { shared, lr } = evidence;
      const input = weight.value === 'counts' ? count(shared.feature) : fmt(shared.feature);
      set('shared-feature', 'Selected feature · “' + shared.term + '”');
      if (weight.value === 'counts') {
        set('term-input', 'This term occurs ' + shared.count + ' time' + (shared.count === 1 ? '' : 's') + '. Both models multiply by ' + input + '.');
      } else {
        const norm = Math.hypot(...terms.map(({ shared }) => shared.count * shared.idf));
        set('term-input', 'This term appears in ' + shared.documentFrequency + ' of ' + trainIds.length +
          ' training excerpts. Its IDF is 1 + ln((' + trainIds.length + ' + 1) ÷ (' + shared.documentFrequency + ' + 1)) ≈ ' +
          fmt(shared.idf) + '. Shared input ≈ ' + shared.count + ' × ' + fmt(shared.idf) + ' ÷ ' + fmt(norm) + ' = ' + input +
          '. The divisor is the length of the message’s unnormalized TF-IDF row.');
      }
      const [legitimate, spam] = shared.likelihoods;
      const logRatio = Math.log(spam / legitimate);
      set('nb-working', 'Weight ≈ ln(' + fmt(spam, 6) + ' ÷ ' + fmt(legitimate, 6) + ') = ' + signed(logRatio) +
        '. Contribution ≈ ' + input + ' × (' + signed(logRatio) + ') = ' + signed(shared.logOdds) +
        '. Running log-odds ≈ ' + signed(odds.nb[stage - 1]) + ' + (' + signed(shared.logOdds) + ') = ' + signed(odds.nb[stage]) + '.');
      set('lr-working', 'Fitted coefficient ≈ ' + signed(lr.coefficient) + '. Contribution ≈ ' + input + ' × (' +
        signed(lr.coefficient) + ') = ' + signed(lr.logOdds) + '. Running log-odds ≈ ' +
        signed(odds.lr[stage - 1]) + ' + (' + signed(lr.logOdds) + ') = ' + signed(odds.lr[stage]) + '.');
    } else {
      set('shared-feature', 'Starting values before adding any words or pairs');
      set('nb-working', 'Log-prior ratio = ln(' + fmt(nbFit.priors[1], 2) + ' ÷ ' + fmt(nbFit.priors[0], 2) +
        ') = ' + signed(odds.nb[0]) + '. The priors are the fractions of training emails in each class.');
      set('lr-working', 'Fitted intercept ≈ ' + signed(odds.lr[0]) + '. Training learns this value along with the coefficients.');
    }

    for (const [id, result] of [['nb', nbProbe], ['lr', lrProbe]]) {
      const currentOdds = odds[id][stage];
      const score = complete ? result.spamScore : sigmoid(currentOdds);
      set(id + '-score', (complete ? 'Final' : 'Current') + ' Spam score ≈ 1 ÷ (1 + exp(−(' + signed(currentOdds) +
        '))) = ' + percent(score) + (complete ? ' · Predict ' + result.prediction : ''));
    }
    if (labelShown) {
      const outcome = result => result.prediction === probe.actual ? 'correct' : 'false positive';
      set('label-result', 'M05’s ground truth is ' + probe.actual + '. Naive Bayes predicts ' + nbProbe.prediction +
        ' (' + outcome(nbProbe) + '). Logistic regression predicts ' + lrProbe.prediction + ' (' + outcome(lrProbe) + ').');
    }
    charts.forEach(drawChart);
  }

  function stopReplay() {
    window.clearInterval(timer);
    timer = undefined;
  }

  function goTo(index) {
    stopReplay();
    stage = index;
    if (index < trace.terms.length) labelShown = false;
    renderStep();
  }

  function resetTrace() {
    stopReplay();
    stage = 0;
    labelShown = false;
    renderTrace();
  }

  function selectExample(id) {
    probe = probes.find(example => example.id === id);
    renderProbe();
    resetTrace();
  }

  function renderBenchmark() {
    const { shared, nbFit, paired } = selectFits(benchFeatureSet.value, benchWeight.value);
    const { train, test } = benchmark.split;
    const size = train[0] + train[1];
    const testSize = test[0] + test[1];
    set('set-summary', shared.label + ' · ' + weightNames[benchWeight.value] + ' · ' +
      count(nbFit.benchmarkVocabularySize) + ' training columns. ' + count(size) + ' training emails and ' + count(testSize) +
      ' test emails (' + count(test[1]) + ' Spam, ' + count(test[0]) + ' Legitimate). Same ' + cutoff +
      ' cutoff, with α = ' + alpha + ' for Naive Bayes and C = ' + logistic.C + ' for logistic regression.');
    const metricRows = get('metric-rows');
    metricRows.replaceChildren();
    const models = [[names.nb, nbFit.metrics], [names.lr, paired.benchmark.logistic]];
    const bars = models.map(([name, stats]) => {
      const { tp, fp, fn, tn, precision, recall, accuracy } = stats;
      addRow(metricRows, name, [tp, fp, fn, tn, tp + fp ? percent(precision) : 'Undefined', percent(recall), percent(accuracy)]);
      const row = make('div', '', 'u18-benchmark-row');
      const track = make('div', '', 'u18-benchmark-track');
      const hit = make('div', '', 'u18-benchmark-hit');
      hit.style.width = percent(recall);
      track.setAttribute('aria-hidden', 'true');
      track.append(hit);
      row.append(make('strong', name), track, make('span', tp + ' of ' + test[1] + ' Spam caught', 'u18-benchmark-value'));
      return row;
    });
    get('benchmark-bars').replaceChildren(...bars);
    const working = models.map(([name, { tp, fn, recall }]) =>
      name + ' recall = ' + tp + ' ÷ (' + tp + ' + ' + fn + ') ≈ ' + percent(recall));
    set('benchmark-working', working.join('. ') + '.');
    const { both, logisticOnly, naiveBayesOnly, neither } = paired.benchmark.pairedSpam;
    set('paired-outcomes', 'Among the ' + test[1] + ' Spam emails, both models caught ' + both + '. Only logistic regression caught ' +
      logisticOnly + ', only Naive Bayes caught ' + naiveBayesOnly + ', and both missed ' + neither + '.');
  }

  for (const { id } of probes) get('example-' + id.toLowerCase()).addEventListener('click', () => selectExample(id));
  for (const id of ['swap-words', 'trace-swap']) {
    get(id).addEventListener('click', () => selectExample(probe.id === 'original' ? 'reordered' : 'original'));
  }
  for (const [button, id] of [['trace-m05', 'M05'], ['trace-phrase', 'original']]) {
    get(button).addEventListener('click', () => {
      featureSet.value = 'mixed';
      weight.value = 'counts';
      selectExample(id);
    });
  }
  for (const control of [featureSet, weight]) control.addEventListener('change', resetTrace);
  for (const control of [benchFeatureSet, benchWeight]) control.addEventListener('change', renderBenchmark);
  get('next').addEventListener('click', () => goTo(Math.min(stage + 1, trace.terms.length)));
  get('reset').addEventListener('click', () => goTo(0));
  get('replay').addEventListener('click', () => {
    if (!trace.terms.length) return;
    goTo(0);
    timer = window.setInterval(() => {
      stage++;
      if (stage === trace.terms.length) stopReplay();
      renderStep();
    }, 720);
    get('replay').disabled = true;
  });
  reveal.addEventListener('click', () => {
    if (!probe.actual || stage !== trace.terms.length) return;
    labelShown = true;
    renderStep();
  });

  for (const chart of charts) {
    const { canvas } = chart;
    canvas.addEventListener('click', event => {
      if (!chart.layout) return;
      const { left, right, top, bottom, band } = chart.layout;
      const rect = canvas.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      if (x >= left && x <= right && y >= top && y <= bottom) {
        goTo(Math.min(trace.terms.length, Math.floor((x - left) / band)));
      }
    });
    if (typeof ResizeObserver === 'function') new ResizeObserver(() => drawChart(chart)).observe(canvas);
  }

  renderProbe();
  renderTrace();
  renderBenchmark();
})();

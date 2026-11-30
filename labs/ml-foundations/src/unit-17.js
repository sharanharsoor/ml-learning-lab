(() => {
  'use strict';

  const get = id => document.getElementById('u17-' + id);
  const set = (id, text) => { get(id).textContent = text; };
  const lesson = JSON.parse(document.getElementById('foundations-unit-17-data').textContent);
  const { alpha, benchmark, classOrder, probes, settings, threshold, trainIds } = lesson;
  const featureSet = get('feature-set');
  const weight = get('weight');
  const chart = get('waterfall');
  const reveal = get('reveal-label');
  const weightLabels = { counts: 'Counts', tfidf: 'L2-normalized TF-IDF' };
  const fmt = (n, digits = 4) => n.toFixed(digits).replace('-', '−');
  const signed = n => (n > 0 ? '+' : '') + fmt(n);
  const percent = (fraction, digits = 2) => fmt(100 * fraction, digits) + '%';
  const count = n => n.toLocaleString('en-US');
  const sigmoid = odds => 1 / (1 + Math.exp(-odds));
  const cutoff = Math.log(threshold / (1 - threshold));
  const settingFor = id => settings.find(setting => setting.id === id);
  const mode = () => settingFor(featureSet.value).modes[weight.value];
  const activeTerms = trace => trace.terms.filter(term => term.feature > 0);
  const spectrum = { spam: '#9b4d31', legitimate: '#176859', summary: '#654789', muted: '#52675e' };

  let probe = probes[0];
  let pairIndex = 0;
  let stage = 0;
  let labelShown = false;
  let timer;
  let layout;

  function makeElement(tag, text, className) {
    const element = document.createElement(tag);
    element.textContent = text;
    if (className) element.className = className;
    return element;
  }

  function addRow(id, values) {
    const row = get(id).insertRow();
    const heading = makeElement('th', values[0]);
    heading.scope = 'row';
    row.append(heading);
    for (const value of values.slice(1)) row.insertCell().textContent = value;
  }

  function scoreSteps(fit, terms) {
    const scores = [fit.priors.map(Math.log)];
    for (const word of terms) scores.push(scores.at(-1).map((score, i) => score + word.classLogTerms[i]));
    return scores;
  }

  let maxOdds = .25;
  for (const setting of settings) {
    for (const fit of Object.values(setting.modes)) {
      for (const trace of Object.values(fit.probes)) {
        for (const [legitimate, spam] of scoreSteps(fit, activeTerms(trace))) {
          maxOdds = Math.max(maxOdds, Math.abs(spam - legitimate));
        }
      }
    }
  }
  const limit = Math.ceil(maxOdds * 4) / 4;

  function selectPair(index) {
    pairIndex = index;
    renderPair();
  }

  function renderProbe() {
    set('excerpt', probe.text);
    get('swap-words').hidden = probe.id === 'M05';
    for (const { id } of probes) {
      const button = get('example-' + id.toLowerCase());
      button.setAttribute('aria-pressed', String(id === probe.id));
    }
    const chips = probe.tokens.map(token => makeElement('span', token.value, 'u17-token'));
    get('tokens').replaceChildren(...chips);
    const buttons = probe.adjacentPairs.map(({ term }, index) => {
      const button = makeElement('button', term, 'button u17-pair-button');
      button.type = 'button';
      button.addEventListener('click', () => selectPair(index));
      return button;
    });
    get('pairs').replaceChildren(...buttons);
    renderPair();
  }

  function vocabularyStatus(term) {
    if (term.inVocabulary) return 'In training vocabulary';
    return 'Unseen during training';
  }

  function renderPair() {
    const pair = probe.adjacentPairs[pairIndex];
    const fit = mode();
    const pairFit = settingFor('mixed').modes.counts;
    const record = pairFit.probes[probe.id].terms.find(term => term.term === pair.term);
    const chips = Array.from(get('tokens').children);
    chips.forEach((chip, i) => chip.classList.toggle('is-pair', pair.tokenIndices.includes(i)));
    Array.from(get('pairs').children).forEach((button, i) =>
      button.setAttribute('aria-pressed', String(i === pairIndex)));
    get('pair-previous').disabled = pairIndex === 0;
    get('pair-next').disabled = pairIndex === probe.adjacentPairs.length - 1;
    set('pair', 'Pair ' + (pairIndex + 1) + ' of ' + probe.adjacentPairs.length + ' · “' + pair.term + '”');
    if (!record.inVocabulary) {
      set('pair-status', '“' + pair.term + '” is unseen in the four training excerpts. It contributes zero.');
      return;
    }
    const sources = record.trainingCounts.flatMap((n, i) => n ? [trainIds[i] + ' × ' + n] : []);
    const selected = fit.probes[probe.id].terms.find(term => term.term === pair.term);
    set('pair-status', '“' + pair.term + '” appears in training (' + sources.join(', ') + '). ' +
      (selected?.inVocabulary ? 'It is active in this feature set.' : 'Switch to a feature set that includes bigrams to use it.'));
  }

  function renderComparison() {
    const fit = mode();
    const cards = probes.slice(0, 2).map(sample => {
      const trace = fit.probes[sample.id];
      const card = makeElement('article', '', 'u17-swap-result');
      const pairNames = activeTerms(trace).filter(term => term.term.includes(' ')).map(term => '“' + term.term + '”');
      card.append(makeElement('h4', sample.text),
        makeElement('p', percent(trace.spamScore) + ' Spam score · Predict ' + trace.prediction, 'u17-result'),
        makeElement('p', pairNames.length ? 'Active bigram ' + pairNames.join(', ') : 'Active bigrams · none', 'small'));
      return card;
    });
    get('swap-comparison').replaceChildren(...cards);
  }

  function line(ctx, x0, y0, x1, y1) {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }

  function draw() {
    layout = null;
    const { clientWidth: width, clientHeight: height } = chart;
    if (width < 175 || height < 140) return;
    const ctx = chart.getContext('2d');
    if (!ctx) return;
    const scale = window.devicePixelRatio || 1;
    chart.width = Math.round(width * scale);
    chart.height = Math.round(height * scale);
    ctx.scale(scale, scale);
    ctx.font = (width < 420 ? '10' : '12') + 'px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    const left = 52, right = width - 12, top = 32, bottom = height - 36;
    const fit = mode();
    const terms = activeTerms(fit.probes[probe.id]);
    const odds = scoreSteps(fit, terms).map(([legitimate, spam]) => spam - legitimate);
    const band = (right - left) / (terms.length + 2);
    const x = i => left + band * (i + .5);
    const y = value => bottom - (bottom - top) * (value + limit) / (2 * limit);
    const bar = Math.min(72, band * .58);
    layout = { left, right, top, bottom, band, last: terms.length };

    for (const mark of [-limit, -limit / 2, cutoff, limit / 2, limit]) {
      ctx.fillStyle = spectrum.muted;
      ctx.textAlign = 'right';
      ctx.fillText(mark === cutoff ? '0 · cutoff' : fmt(mark, 2), left - 5, y(mark));
      ctx.strokeStyle = mark === cutoff ? '#84948a' : '#d8e0d8';
      ctx.setLineDash(mark === cutoff ? [5, 4] : []);
      line(ctx, left, y(mark), right, y(mark));
    }
    ctx.setLineDash([]);
    ctx.textAlign = 'left';
    ctx.fillText('Spam log-odds', left, 10);

    function drawBar(index, start, end, hue, caption) {
      const upper = Math.min(y(start), y(end));
      ctx.fillStyle = hue;
      ctx.fillRect(x(index) - bar / 2, upper, bar, Math.max(2, Math.abs(y(start) - y(end))));
      ctx.textAlign = 'center';
      ctx.fillText(caption, x(index), upper - 10, band - 3);
    }

    ctx.strokeStyle = '#aebbb1';
    ctx.setLineDash([3, 3]);
    for (let i = 0; i < stage; i++) line(ctx, x(i) + bar / 2, y(odds[i]), x(i + 1) - bar / 2, y(odds[i]));
    line(ctx, x(stage) + bar / 2, y(odds[stage]), x(terms.length + 1) - bar / 2, y(odds[stage]));
    ctx.setLineDash([]);

    drawBar(0, 0, odds[0], spectrum.summary, signed(odds[0]));
    for (const [i, term] of terms.slice(0, stage).entries()) {
      drawBar(i + 1, odds[i], odds[i + 1], term.logOdds >= 0 ? spectrum.spam : spectrum.legitimate, signed(term.logOdds));
    }
    drawBar(terms.length + 1, 0, odds[stage], spectrum.summary, signed(odds[stage]));
    ctx.textAlign = 'center';
    const captions = ['Prior', ...terms.map(term => term.term), 'Total'];
    for (const [i, caption] of captions.entries()) {
      ctx.fillStyle = i <= stage || i === captions.length - 1 ? '#233e36' : '#66776e';
      ctx.fillText(caption, x(i), bottom + 17, band - 3);
    }
  }

  function renderFit() {
    const fit = mode();
    const trace = fit.probes[probe.id];
    const [legitimate, spam] = fit.classDocumentCounts;
    set('fit-summary', trainIds.join(', ') + ' train each fit (' + legitimate + ' Legitimate, ' + spam +
      ' Spam). This setting learns ' + count(fit.vocabularySize) + ' columns with α = ' + alpha + '.');
    set('trace-context', (probe.id === 'M05' ? 'M05 · ' : '') + '“' + probe.text + '” · ' +
      settingFor(featureSet.value).label + ' · ' + weightLabels[weight.value]);
    get('feature-rows').replaceChildren();
    for (const term of trace.terms) {
      addRow('feature-rows', [term.term, count(term.count), weight.value === 'counts' ? count(term.feature) : fmt(term.feature),
        vocabularyStatus(term)]);
    }
    const steps = ['Class prior', ...activeTerms(trace).map(term => term.term)].map((caption, index) => {
      const button = makeElement('button', caption, 'button u17-step');
      button.type = 'button';
      button.addEventListener('click', () => goTo(index));
      return button;
    });
    get('steps').replaceChildren(...steps);
    renderComparison();
    renderPair();
    renderStep();
  }

  function renderStep() {
    const fit = mode();
    const trace = fit.probes[probe.id];
    const terms = activeTerms(trace);
    const [negative, positive] = scoreSteps(fit, terms)[stage];
    const logOdds = positive - negative;
    const spam = sigmoid(logOdds);
    const term = terms[stage - 1];
    const complete = stage === terms.length;
    const hasLabel = probe.actual != null;
    const weighting = weight.value === 'counts' ? count : fmt;
    Array.from(get('steps').children).forEach((button, i) => button.setAttribute('aria-pressed', String(i === stage)));
    get('next').disabled = complete;
    get('replay').disabled = !terms.length || timer !== undefined;
    get('reset').disabled = stage === 0;
    reveal.hidden = !hasLabel;
    reveal.disabled = !complete || labelShown;
    reveal.setAttribute('aria-expanded', String(labelShown));
    get('label-result').hidden = !labelShown;
    set('step-status', !terms.length ? 'Zero active features. The class prior is the final score.' :
      complete ? 'Prediction complete · All ' + terms.length + ' active features added.' :
        'Added ' + stage + ' of ' + terms.length + ' active features.');
    set('score', (complete ? 'Final' : 'Current') + ' Spam score ' + percent(spam) +
      (complete ? ' · Predict ' + trace.prediction + ' at the ' + percent(threshold, 0) + ' cutoff.' : '.'));
    set('log-scores', 'Spam log score ' + fmt(positive) + ' − Legitimate log score (' + fmt(negative) + ') = ' + signed(logOdds) +
      '. Apply the sigmoid 1 ÷ (1 + exp(−(' + signed(logOdds) + '))) ≈ ' + percent(spam) + '.');
    get('work-table').hidden = !term;
    get('likelihood-rows').replaceChildren();
    set('input-working', '');
    if (term) {
      if (weight.value === 'tfidf') {
        const norm = Math.hypot(...terms.map(feature => feature.count * feature.idf));
        set('input-working', '“' + term.term + '” appears in ' + term.documentFrequency + ' of ' + trainIds.length +
          ' training excerpts. Smoothed IDF = 1 + ln((' + trainIds.length + ' + 1) ÷ (' + term.documentFrequency +
          ' + 1)) ≈ ' + fmt(term.idf) + '. Input weight = ' + term.count + ' × ' + fmt(term.idf) + ' ÷ ' +
          fmt(norm) + ' ≈ ' + fmt(term.feature) + '. The divisor is the L2 length of this message’s raw TF-IDF vector.');
      }
      for (const i of [0, 1]) {
        const smoothed = '(' + weighting(term.featureMass[i]) + ' + ' + alpha + ') ÷ (' + weighting(fit.classMass[i]) + ' + ' +
          alpha + ' × ' + fit.vocabularySize + ') ≈ ' + fmt(term.likelihoods[i]);
        addRow('likelihood-rows', [classOrder[i], weighting(term.featureMass[i]), weighting(fit.classMass[i]), smoothed,
          weighting(term.feature), weighting(term.feature) + ' × ln(' + fmt(term.likelihoods[i]) + ') ≈ ' + fmt(term.classLogTerms[i])]);
      }
      const direction = term.logOdds > 0 ? 'This moves the score toward Spam.' :
        term.logOdds < 0 ? 'This moves the score toward Legitimate.' : 'This leaves the score unchanged.';
      set('contribution', '“' + term.term + '” adds ' + weighting(term.feature) + ' × ln(' + fmt(term.likelihoods[1]) + ' ÷ ' +
        fmt(term.likelihoods[0]) + ') ≈ ' + signed(term.logOdds) + ' to the Spam log-odds. ' + direction);
    } else {
      const documents = fit.classDocumentCounts[0] + fit.classDocumentCounts[1];
      set('contribution', 'Spam and Legitimate each start with a class prior of ' + fit.classDocumentCounts[1] + ' ÷ ' +
        documents + ' = ' + percent(fit.priors[1], 0) + '. The starting Spam log-odds are ln(' + fit.priors[1] + ' ÷ ' +
        fit.priors[0] + ') = ' + signed(logOdds) + '.' + (!terms.length ?
          ' With no active features, the lesson’s ≥ 50% rule assigns this tie to Spam.' : ''));
    }
    if (labelShown) {
      set('label-result', 'M05’s ground truth is ' + probe.actual + '. This fit predicts ' + trace.prediction + ' (' +
        percent(trace.spamScore) + ' Spam score).' + (trace.prediction === probe.actual ?
          ' It matches the ground truth.' : ' A legitimate email sent to Spam is a false positive.'));
    }
    chart.setAttribute('aria-label', 'Waterfall of Spam log-odds. ' + get('step-status').textContent +
      ' Current log-odds ' + signed(logOdds) + '.');
    draw();
  }

  function stopReplay() {
    window.clearInterval(timer);
    timer = undefined;
  }

  function goTo(index) {
    stopReplay();
    stage = index;
    if (stage !== activeTerms(mode().probes[probe.id]).length) labelShown = false;
    renderStep();
  }

  function renderBenchmark() {
    const name = get('benchmark-weight').value;
    const { train, test } = benchmark.split;
    get('metric-rows').replaceChildren();
    const bars = settings.map(setting => {
      const { metrics, benchmarkVocabularySize } = setting.modes[name];
      const { tp, fp, fn, tn, precision, recall, accuracy } = metrics;
      addRow('metric-rows', [setting.label, count(benchmarkVocabularySize), count(tp), count(fp), count(fn), count(tn),
        tp + fp ? percent(precision) : 'Undefined', percent(recall), percent(accuracy)]);
      const row = makeElement('div', '', 'u17-benchmark-row');
      const track = makeElement('div', '', 'u17-benchmark-track');
      const hit = makeElement('div', '', 'u17-benchmark-hit');
      hit.style.width = percent(recall, 6);
      track.setAttribute('aria-hidden', 'true');
      track.append(hit);
      row.append(makeElement('strong', setting.label), track,
        makeElement('span', tp + ' of ' + test[1] + ' Spam caught', 'u17-benchmark-value'));
      return row;
    });
    get('benchmark-bars').replaceChildren(...bars);
    const recallWorking = stats => stats.tp + ' ÷ (' + stats.tp + ' + ' + stats.fn + ') ≈ ' + percent(stats.recall);
    const calculations = settings.map(setting => setting.label + ' ' + recallWorking(setting.modes[name].metrics));
    set('benchmark-working', weightLabels[name] + ' Spam recall · ' + calculations.join('. ') + '.');
    set('set-summary', count(train[0] + train[1]) + ' training emails (' + count(train[0]) + ' Legitimate, ' +
      count(train[1]) + ' Spam). The same ' + count(test[0] + test[1]) + ' test emails for every fit (' + count(test[0]) +
      ' Legitimate, ' + count(test[1]) + ' Spam). All settings use α = ' + alpha + ' and a ' + percent(threshold, 0) + ' cutoff.');
  }

  function selectExample(id) {
    stopReplay();
    probe = probes.find(example => example.id === id);
    pairIndex = 0;
    stage = 0;
    labelShown = false;
    renderProbe();
    renderFit();
  }

  for (const { id } of probes) get('example-' + id.toLowerCase()).addEventListener('click', () => selectExample(id));
  get('swap-words').addEventListener('click', () => selectExample(probe.id === 'original' ? 'reordered' : 'original'));
  get('trace-mixed').addEventListener('click', () => {
    featureSet.value = 'mixed';
    weight.value = 'counts';
    selectExample('original');
  });
  get('trace-m05').addEventListener('click', () => selectExample('M05'));
  get('pair-previous').addEventListener('click', () => selectPair(pairIndex - 1));
  get('pair-next').addEventListener('click', () => selectPair(pairIndex + 1));
  for (const control of [featureSet, weight]) control.addEventListener('change', () => {
    stopReplay();
    stage = 0;
    labelShown = false;
    renderFit();
  });
  get('next').addEventListener('click', () => goTo(Math.min(activeTerms(mode().probes[probe.id]).length, stage + 1)));
  get('reset').addEventListener('click', () => goTo(0));
  get('replay').addEventListener('click', () => {
    const last = activeTerms(mode().probes[probe.id]).length;
    if (!last) return;
    goTo(0);
    timer = window.setInterval(() => {
      stage++;
      if (stage >= last) stopReplay();
      renderStep();
    }, 720);
    get('replay').disabled = true;
  });
  reveal.addEventListener('click', () => {
    if (!probe.actual || stage !== activeTerms(mode().probes[probe.id]).length) return;
    labelShown = true;
    renderStep();
  });
  chart.addEventListener('click', event => {
    if (!layout) return;
    const rect = chart.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (x >= layout.left && x <= layout.right && y >= layout.top && y <= layout.bottom) {
      goTo(Math.min(layout.last, Math.floor((x - layout.left) / layout.band)));
    }
  });
  if (typeof ResizeObserver === 'function') new ResizeObserver(draw).observe(chart);
  get('benchmark-weight').addEventListener('change', renderBenchmark);

  renderProbe();
  renderFit();
  renderBenchmark();
})();

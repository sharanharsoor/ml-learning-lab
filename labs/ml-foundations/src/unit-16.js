(() => {
  'use strict';

  const get = id => document.getElementById('u16-' + id);
  const set = (id, text) => { get(id).textContent = text; };
  const fixture = number => JSON.parse(document.getElementById('foundations-unit-' + number + '-data').textContent);
  const source = fixture(15);
  const lesson = fixture(16);
  const { teaching, benchmark, classOrder, alpha, threshold } = lesson;
  const m05 = source.documents.find(doc => doc.id === teaching.focusId);
  const vocabulary = new Map(teaching.vocabulary.map((word, i) => [word, i]));
  const mode = get('mode');
  const chart = get('waterfall');
  const stages = get('steps');
  const reveal = get('reveal-label');
  const labels = { counts: 'Bag of words', tfidf: 'L2-normalized TF-IDF' };
  const color = { spam: '#9b4d31', legitimate: '#176859', summary: '#654789', ink: '#233e36', muted: '#52675e' };
  const fmt = (n, digits = 4) => n.toFixed(digits).replace('-', '−');
  const signed = n => (n > 0 ? '+' : '') + fmt(n);
  const percent = fraction => fmt(100 * fraction, 2) + '%';
  const count = n => n.toLocaleString('en-US');
  const sigmoid = odds => 1 / (1 + Math.exp(-odds));
  const cutoff = Math.log(threshold / (1 - threshold));
  const target = teaching.modes.counts.contributions.length;
  let stage = 0;
  let labelShown = false;
  let timer;
  let layout;

  set('m05-excerpt', m05.text);
  set('m05-features', 'M05’s nonzero training-vocabulary columns are “' + teaching.modes.counts.contributions.map(term => term.term).join('” and “') +
    '”. The remaining columns carry zero.');

  function addRow(id, values) {
    const row = get(id).insertRow();
    const heading = document.createElement('th');
    heading.scope = 'row';
    heading.textContent = values[0];
    row.append(heading);
    for (const text of values.slice(1)) row.insertCell().textContent = text;
  }

  function scoresFor(fit, upTo) {
    const [negative, positive] = fit.priors.map(Math.log);
    const totals = [negative, positive];
    for (const word of fit.contributions.slice(0, upTo)) {
      totals[0] += word.classLogTerms[0];
      totals[1] += word.classLogTerms[1];
    }
    return totals;
  }

  function runningOdds(fit) {
    const points = [Math.log(fit.priors[1] / fit.priors[0])];
    for (const { logOdds } of fit.contributions) points.push(points.at(-1) + logOdds);
    return points;
  }

  const bounds = [...Object.values(teaching.modes).flatMap(runningOdds), cutoff];
  const limit = Math.max(.05, Math.ceil(Math.max(...bounds.map(Math.abs)) * 10) / 10);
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
    ctx.font = '12px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    const left = 63, right = width - 15, top = 21, bottom = height - 42;
    const band = (right - left) / (target + 2);
    const x = i => left + band * (i + .5);
    const y = value => bottom - (bottom - top) * (value + limit) / (2 * limit);
    const bar = Math.min(58, band * .59);
    layout = { left, right, top, bottom, band };

    for (const mark of [-limit, -limit / 2, 0, limit / 2, limit]) {
      ctx.fillStyle = color.muted;
      ctx.textAlign = 'right';
      ctx.fillText(mark === cutoff ? '0 · cutoff' : fmt(mark, 2), left - 5, y(mark));
      ctx.strokeStyle = mark === cutoff ? '#84948a' : '#d8e0d8';
      ctx.setLineDash(mark === cutoff ? [5, 4] : []);
      line(ctx, left, y(mark), right, y(mark));
    }
    ctx.setLineDash([]);
    ctx.textAlign = 'left';
    ctx.fillText('Spam log-odds', left, 9);

    function drawBar(i, start, end, hue, caption) {
      const y0 = Math.min(y(start), y(end));
      ctx.fillStyle = hue;
      ctx.fillRect(x(i) - bar / 2, y0, bar, Math.max(2, Math.abs(y(start) - y(end))));
      ctx.textAlign = 'center';
      ctx.fillText(caption, x(i), y0 - 9);
    }

    const fit = teaching.modes[mode.value];
    const odds = runningOdds(fit);
    const current = odds[stage];
    const captions = ['Prior', ...fit.contributions.map(word => word.term), 'Total'];
    drawBar(0, 0, odds[0], color.summary, signed(odds[0]));
    for (const [i, contribution] of fit.contributions.entries()) {
      if (i >= stage) break;
      const hue = contribution.logOdds >= 0 ? color.spam : color.legitimate;
      drawBar(i + 1, odds[i], odds[i + 1], hue, signed(contribution.logOdds));
    }
    drawBar(target + 1, 0, current, color.summary, signed(current));
    ctx.strokeStyle = '#aebbb1';
    ctx.setLineDash([3, 3]);
    for (let i = 0; i < stage; i++) line(ctx, x(i) + bar / 2, y(odds[i]), x(i + 1) - bar / 2, y(odds[i]));
    line(ctx, x(stage) + bar / 2, y(current), x(target + 1) - bar / 2, y(current));
    ctx.setLineDash([]);
    ctx.textAlign = 'center';
    for (const [i, caption] of captions.entries()) {
      ctx.fillStyle = i <= stage || i === target + 1 ? color.ink : '#78857d';
      ctx.fillText(caption, x(i), bottom + 17);
    }
  }

  const stepButtons = ['Prior', ...teaching.modes.counts.contributions.map(word => word.term)].map((text, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'u16-step';
    button.textContent = text;
    button.addEventListener('click', () => goTo(index));
    return button;
  });
  stages.replaceChildren(...stepButtons);

  function show() {
    const fit = teaching.modes[mode.value];
    const scores = scoresFor(fit, stage);
    const odds = scores[1] - scores[0];
    const spam = sigmoid(odds);
    const weighting = mode.value === 'counts' ? count : fmt;
    const focus = fit.contributions[stage - 1];
    const complete = stage === target;
    stepButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === stage)));
    get('next').disabled = complete;
    if (!complete) labelShown = false;
    get('label-result').hidden = !labelShown;
    reveal.setAttribute('aria-expanded', String(labelShown));
    reveal.disabled = !complete || labelShown;
    set('step-status', labels[mode.value] + (complete ? (labelShown ? ' · Prediction complete. Recorded label revealed.' :
      ' · Prediction complete. Reveal the recorded label to check it.') :
      stage === 0 ? ' · Start at the class prior, then add terms from M05.' : ' · Added ' + stage + ' of ' + target + ' nonzero terms.'));
    set('score', (complete ? 'Final' : 'Current') + ' Spam score ' + percent(spam) +
      (complete ? ' · Predict ' + (spam >= threshold ? 'Spam' : 'Legitimate') + ' at the ' + percent(threshold) + ' cutoff.' : '.'));
    set('log-scores', 'Spam log score ' + fmt(scores[1]) + ' − Legitimate log score (' + fmt(scores[0]) + ') = ' + signed(odds) +
      ' log-odds. 1 ÷ (1 + exp(−(' + signed(odds) + '))) ≈ ' + percent(spam) + ' Spam.');
    get('likelihood-rows').replaceChildren();
    if (focus) {
      const index = vocabulary.get(focus.term);
      for (const i of [1, 0]) {
        const mass = fit.featureMass[i][index];
        const smoothed = '(' + weighting(mass) + ' + ' + alpha + ') ÷ (' + weighting(fit.classMass[i]) + ' + ' +
          alpha + ' × ' + teaching.vocabulary.length + ') ≈ ' + fmt(focus.likelihoods[i]);
        addRow('likelihood-rows', [classOrder[i], weighting(mass), weighting(fit.classMass[i]), smoothed,
          weighting(focus.feature), weighting(focus.feature) + ' × ln(' + fmt(focus.likelihoods[i]) + ') ≈ ' + fmt(focus.classLogTerms[i])]);
      }
      set('contribution', '“' + focus.term + '” adds ' + weighting(focus.feature) + ' × ln(' + fmt(focus.likelihoods[1]) + ' ÷ ' +
        fmt(focus.likelihoods[0]) + ') ≈ ' + signed(focus.logOdds) + ' to the Spam log-odds. It pushes toward ' +
        (focus.logOdds >= 0 ? 'Spam' : 'Legitimate') + '.');
    } else {
      const prior = Math.log(fit.priors[1] / fit.priors[0]);
      set('contribution', 'The ' + teaching.classDocumentCounts[1] + ' Spam and ' + teaching.classDocumentCounts[0] +
        ' Legitimate training excerpts each give a prior of ' + percent(fit.priors[1]) + '. Start at ln(' + fmt(fit.priors[1]) + ' ÷ ' +
        fmt(fit.priors[0]) + ') = ' + fmt(prior) + '. Select a word step to work through its likelihoods.');
    }
    if (labelShown) {
      set('label-result', 'M05’s recorded label is ' + teaching.actual + '. Bag of words scored it ' +
        percent(teaching.modes.counts.spamScore) + ' Spam and TF-IDF scored it ' + percent(teaching.modes.tfidf.spamScore) +
        '. Both teaching fits make a false positive at the ' + percent(threshold) + ' cutoff.');
    }
    draw();
  }

  function stopReplay() {
    window.clearInterval(timer);
    timer = undefined;
    get('replay').disabled = false;
  }

  function goTo(index) {
    stopReplay();
    stage = index;
    show();
  }

  get('next').addEventListener('click', () => goTo(Math.min(target, stage + 1)));
  get('reset').addEventListener('click', () => goTo(0));
  get('replay').addEventListener('click', () => {
    goTo(0);
    get('replay').disabled = true;
    timer = window.setInterval(() => {
      stage += 1;
      show();
      if (stage === target) stopReplay();
    }, 730);
  });
  mode.addEventListener('change', () => goTo(stage));
  reveal.addEventListener('click', () => {
    if (stage !== target) return;
    labelShown = true;
    show();
  });
  chart.addEventListener('click', event => {
    if (!layout) return;
    const rect = chart.getBoundingClientRect();
    const relativeX = event.clientX - rect.left;
    const relativeY = event.clientY - rect.top;
    if (relativeX >= layout.left && relativeX <= layout.right && relativeY >= layout.top && relativeY <= layout.bottom) {
      goTo(Math.min(target, Math.floor((relativeX - layout.left) / layout.band)));
    }
  });
  if (typeof ResizeObserver === 'function') new ResizeObserver(draw).observe(chart);

  const { train, test } = benchmark.split;
  set('set-summary', count(benchmark.cleaning.eligibleMessages) + ' eligible emails. ' + count(train[0] + train[1]) +
    ' training emails (' + count(train[0]) + ' Legitimate, ' + count(train[1]) +
    ' Spam). ' + count(test[0] + test[1]) + ' test emails (' + count(test[0]) + ' Legitimate, ' + count(test[1]) +
    ' Spam). Both models use the same ' + count(benchmark.vocabularySize) + ' training-vocabulary terms.');
  for (const name of ['counts', 'tfidf']) {
    const { tp, fp, fn, tn, precision, recall, accuracy } = benchmark.modes[name];
    addRow(name + '-matrix', ['Actual Spam', count(tp), count(fn)]);
    addRow(name + '-matrix', ['Actual Legitimate', count(fp), count(tn)]);
    addRow('metric-rows', [labels[name], count(tp), count(fp), count(fn), count(tn), percent(precision), percent(recall), percent(accuracy)]);
  }
  const wordCounts = benchmark.modes.counts;
  const weighted = benchmark.modes.tfidf;
  const baseline = benchmark.modes.baseline;
  const precisionWorking = stats => count(stats.tp) + ' ÷ (' + count(stats.tp) + ' + ' + count(stats.fp) + ') ≈ ' + percent(stats.precision);
  const recallWorking = stats => count(stats.tp) + ' ÷ (' + count(stats.tp) + ' + ' + count(stats.fn) + ') ≈ ' + percent(stats.recall);
  set('benchmark-working', 'Bag-of-words precision = ' + precisionWorking(wordCounts) + ' and recall = ' + recallWorking(wordCounts) +
    '. TF-IDF precision = ' + precisionWorking(weighted) + ' and recall = ' + recallWorking(weighted) +
    '. The precision denominators are ' + count(wordCounts.tp + wordCounts.fp) + ' flagged emails for counts and ' +
    count(weighted.tp + weighted.fp) + ' for TF-IDF. Predicting Legitimate for every email reaches ' + percent(baseline.accuracy) +
    ' accuracy and catches ' + count(baseline.tp) + ' Spam emails.');
  show();
})();

(() => {
  'use strict';

  const get = id => document.getElementById('u14-' + id);
  const set = (id, text) => { get(id).textContent = text; };
  const fixture = number => JSON.parse(document.getElementById('foundations-unit-' + number + '-data').textContent);
  const { rows } = fixture(8);
  const data = fixture(14);
  const { count, value, label } = window.FoundationTree;
  const source = new Map([...rows.train, ...rows.validation].map(row => [row.id, row]));
  const { focalId, exampleIds, fitRowIds, modes } = data;
  const secondId = 'E2008';
  const ids = new Set(fitRowIds);
  const pcColors = ['#7b488f', '#a96c22'];
  const trialColor = '#176859';
  const pointColor = '#7a817d';
  const spamColor = '#9b4d31';
  const ink = '#213e37';
  const scale = get('scale');
  const extent = get('extent');
  const email = get('email');
  const angle = get('angle');
  const components = get('show-components');
  const retained = get('reconstruction');
  const scatter = get('scatter');
  const rug = get('rug');
  const variance = get('variance');
  const lock = get('lock');
  const reveal = get('reveal');
  const unlock = get('unlock');
  const snap = [get('use-pc1'), get('use-pc2')];
  const fmt = (n, digits = 4) => (Math.abs(n) < .5 * 10 ** -digits ? 0 : n).toFixed(digits).replace('-', '−');
  const percent = ratio => fmt(100 * ratio, ratio > .9999 || ratio < .001 ? 4 : 2) + '%';
  const vector = ([x, y], digits = 4) => '(' + fmt(x, digits) + ', ' + fmt(y, digits) + ')';
  const product = ([x, y], [a, b]) => x * a + y * b;
  const difference = ([x, y], [a, b]) => [x - a, y - b];
  const multiply = ([x, y], factor) => [x * factor, y * factor];
  const direction = degrees => [Math.cos(degrees * Math.PI / 180), Math.sin(degrees * Math.PI / 180)];
  let degrees = 0;
  let view;
  let plane;
  let locked = false;
  let shownLabels = false;
  let scene;

  const featureViews = modes.map(mode => {
    const points = fitRowIds.map(id => {
      const row = source.get(id);
      const point = [row.x, row.uppercase].map((number, i) => {
        const adjusted = mode.transform.log1p ? Math.log1p(number) : number;
        return (adjusted - mode.transform.mean[i]) / mode.transform.scale[i] - mode.mean[i];
      });
      return { id, point };
    });
    return { ...mode, points, centered: new Map(points.map(item => [item.id, item.point])) };
  });

  scale.replaceChildren(...modes.map(mode => new Option(mode.label, mode.id)));
  scale.value = 'log-standardized';
  extent.value = 'zoom';
  email.replaceChildren(...exampleIds.map(id => new Option(id, id)));
  email.value = focalId;
  angle.value = degrees;

  function addVarianceRow(cells) {
    const row = get('variance-rows').insertRow();
    const heading = document.createElement('th');
    heading.scope = 'row';
    heading.textContent = cells[0];
    row.append(heading);
    for (const value of cells.slice(1)) row.insertCell().textContent = value;
  }

  function context(canvas, minHeight) {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (width < 175 || height < minHeight) return null;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const resolution = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * resolution);
    canvas.height = Math.round(height * resolution);
    ctx.scale(resolution, resolution);
    ctx.font = '11px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    return { ctx, width, height };
  }

  function line(ctx, fromX, fromY, toX, toY) {
    ctx.beginPath();
    ctx.moveTo(fromX, fromY);
    ctx.lineTo(toX, toY);
    ctx.stroke();
  }

  function mark(ctx, x, y, radius, triangle = false) {
    ctx.beginPath();
    if (triangle) {
      ctx.moveTo(x, y - radius - 1);
      ctx.lineTo(x + radius, y + radius);
      ctx.lineTo(x - radius, y + radius);
      ctx.closePath();
    } else ctx.arc(x, y, radius, 0, 2 * Math.PI);
    ctx.fill();
  }

  function plotScatter() {
    const canvas = context(scatter, 150);
    plane = null;
    if (!canvas) return;
    const { ctx, width, height } = canvas;
    const { bounds, direction: u, present, selected, original, approximation } = scene;
    const left = 57, right = width - 19, top = 14, bottom = height - 35;
    const unit = Math.min((right - left) / (bounds.x[1] - bounds.x[0]),
      (bottom - top) / (bounds.y[1] - bounds.y[0]));
    const midX = (bounds.x[0] + bounds.x[1]) / 2, midY = (bounds.y[0] + bounds.y[1]) / 2;
    const x = value => (left + right) / 2 + (value - midX) * unit;
    const y = value => (top + bottom) / 2 - (value - midY) * unit;
    plane = { x, y };
    const horizontalSpan = (right - left) / unit, verticalSpan = (bottom - top) / unit;
    ctx.fillStyle = '#445750';
    ctx.strokeStyle = '#d0dbd2';
    for (let i = 0; i <= 4; i++) {
      const tickX = midX + (i / 4 - .5) * horizontalSpan;
      const tickY = midY + (i / 4 - .5) * verticalSpan;
      line(ctx, x(tickX), top, x(tickX), bottom);
      line(ctx, left, y(tickY), right, y(tickY));
      ctx.textAlign = 'center';
      ctx.fillText(fmt(tickX, 1), x(tickX), bottom + 10);
      ctx.textAlign = 'right';
      ctx.fillText(fmt(tickY, 1), left - 5, y(tickY));
    }
    ctx.textAlign = 'center';
    ctx.fillText('Centered exclamation-mark feature', (left + right) / 2, bottom + 26);
    ctx.save();
    ctx.translate(9, (top + bottom) / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('Centered uppercase-run feature', 0, 0);
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, right - left, bottom - top);
    ctx.clip();
    ctx.globalAlpha = .42;
    for (const { id, point: [px, py] } of present) {
      const spam = shownLabels && source.get(id).y === 1;
      ctx.fillStyle = shownLabels ? (spam ? spamColor : trialColor) : pointColor;
      mark(ctx, x(px), y(py), 2, spam);
    }
    ctx.globalAlpha = 1;
    const far = 2 * (horizontalSpan + verticalSpan + Math.abs(midX) + Math.abs(midY));
    function axis([a, b], color, width, dash) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(dash);
      line(ctx, x(-a * far), y(-b * far), x(a * far), y(b * far));
      ctx.setLineDash([]);
    }
    if (components.checked) {
      view.components.forEach((component, i) => axis(component, pcColors[i], 1.7, [6, 5]));
    }
    axis(u, trialColor, 1.9, []);
    ctx.fillStyle = ink;
    mark(ctx, x(0), y(0), 3);

    // Draw only the featured emails’ guides so the point cloud stays readable.
    const featured = new Set([focalId, secondId, selected]);
    for (const id of featured) {
      if (!scene.visibleIds.has(id)) continue;
      const [a, b] = view.centered.get(id);
      const score = product([a, b], u);
      const [px, py] = multiply(u, score);
      const highlighted = id === selected;
      ctx.strokeStyle = highlighted ? ink : '#b29aca';
      ctx.lineWidth = highlighted ? 1.5 : 1;
      ctx.setLineDash([4, 3]);
      line(ctx, x(a), y(b), x(px), y(py));
      ctx.setLineDash([]);
      ctx.fillStyle = highlighted ? ink : pcColors[0];
      mark(ctx, x(a), y(b), highlighted ? 5.8 : 4.6, shownLabels && source.get(id).y === 1);
      mark(ctx, x(px), y(py), 3.6);
      ctx.textAlign = x(a) + 46 > right ? 'right' : 'left';
      ctx.fillText(id, x(a) + (x(a) + 46 > right ? -7 : 7), y(b) - 7);
    }
    if (scene.visibleIds.has(selected)) {
      const [a, b] = approximation;
      ctx.strokeStyle = '#a96c22';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(x(a), y(b), 8, 0, 2 * Math.PI);
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 4]);
      line(ctx, x(a), y(b), x(original[0]), y(original[1]));
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  function plotRug() {
    const canvas = context(rug, 78);
    if (!canvas) return;
    const { ctx, width, height } = canvas;
    const { direction: u, present, rugRadius } = scene;
    // The horizontal scale stays fixed while the angle changes.
    const left = 58, right = width - 18;
    const x = score => left + (right - left) * (score / rugRadius + 1) / 2;
    const y = index => shownLabels ? height * (.23 + index * .28) : height * .41;
    ctx.strokeStyle = '#a7b7ad';
    ctx.fillStyle = '#445750';
    for (let lane = 0; lane < (shownLabels ? 2 : 1); lane++) {
      line(ctx, left, y(lane), right, y(lane));
      ctx.textAlign = 'right';
      ctx.fillText(shownLabels ? (lane === 1 ? 'Spam' : 'Legitimate') : 'Emails', left - 4, y(lane));
    }
    ctx.globalAlpha = .24;
    for (const { id, point } of present) {
      const spam = shownLabels && source.get(id).y === 1;
      ctx.strokeStyle = shownLabels ? (spam ? spamColor : trialColor) : pointColor;
      const px = x(product(point, u)), center = y(Number(spam));
      line(ctx, px, center - 4, px, center + 4);
    }
    ctx.globalAlpha = 1;
    const marks = new Set([focalId, secondId, scene.selected]);
    for (const id of marks) {
      if (!scene.visibleIds.has(id)) continue;
      const spam = shownLabels && source.get(id).y === 1;
      const px = x(product(view.centered.get(id), u));
      const center = y(Number(spam));
      ctx.fillStyle = id === scene.selected ? ink : pcColors[0];
      mark(ctx, px, center, 4.5, spam);
      ctx.textAlign = id === secondId ? 'left' : 'right';
      ctx.fillText(id, px + (id === secondId ? 6 : -6), center - 12);
    }
    ctx.fillStyle = '#445750';
    ctx.textAlign = 'center';
    for (const ratio of [-1, -.5, 0, .5, 1]) ctx.fillText(fmt(rugRadius * ratio, 1), x(rugRadius * ratio), height - 26);
    ctx.fillText('Signed score along the trial direction', (left + right) / 2, height - 10);
  }

  const projectedVariance = ([a, b], [[xx, xy], [, yy]]) => a * a * xx + 2 * a * b * xy + b * b * yy;
  function plotVariance() {
    const canvas = context(variance, 145);
    if (!canvas) return;
    const { ctx, width, height } = canvas;
    const left = 43, right = width - 22, top = 14, bottom = height - 32;
    const x = a => left + (right - left) * (a + 90) / 180;
    const y = share => bottom - (bottom - top) * share;
    ctx.fillStyle = '#445750';
    ctx.strokeStyle = '#d0dbd2';
    for (const share of [0, .25, .5, .75, 1]) {
      ctx.textAlign = 'right';
      ctx.fillText(Math.round(share * 100) + '%', left - 5, y(share));
      line(ctx, left, y(share), right, y(share));
    }
    ctx.textAlign = 'center';
    for (const degree of [-90, -45, 0, 45, 90]) ctx.fillText(degree + '°', x(degree), bottom + 11);
    ctx.fillText('Trial angle', (left + right) / 2, bottom + 26);
    ctx.strokeStyle = trialColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let a = -90; a <= 90; a++) {
      const py = y(projectedVariance(direction(a), view.covariance) / scene.total);
      if (a === -90) ctx.moveTo(x(a), py);
      else ctx.lineTo(x(a), py);
    }
    ctx.stroke();
    view.angles.forEach((a, i) => {
      ctx.fillStyle = pcColors[i];
      mark(ctx, x(a), y(view.ratios[i]), 4.5);
    });
    ctx.fillStyle = ink;
    mark(ctx, x(degrees), y(scene.projected / scene.total), 5.5);
  }

  function show() {
    view = featureViews.find(mode => mode.id === scale.value);
    const [[xx, xy], [, yy]] = view.covariance;
    const total = xx + yy;
    const u = direction(degrees);
    const selected = email.value;
    const original = view.centered.get(selected);
    const row = source.get(selected);
    const projected = projectedVariance(u, view.covariance);
    const score = product(original, u);
    const basisScores = view.components.map(component => product(original, component));
    const approximation = view.components.slice(0, Number(retained.value)).reduce((sum, axis, i) =>
      [sum[0] + axis[0] * basisScores[i], sum[1] + axis[1] * basisScores[i]], [0, 0]);
    const plotted = view.bounds[extent.value];
    const bounds = { x: plotted.x.map(n => n - view.mean[0]), y: plotted.uppercase.map(n => n - view.mean[1]) };
    const present = view.points.filter(({ point: [a, b] }) => a >= bounds.x[0] - 1e-9 && a <= bounds.x[1] + 1e-9 &&
      b >= bounds.y[0] - 1e-9 && b <= bounds.y[1] + 1e-9);
    const visibleIds = new Set(present.map(item => item.id));
    const rugRadius = Math.max(1e-9, ...present.map(({ point: [a, b] }) => Math.hypot(a, b))) * 1.04;
    scene = { direction: u, selected, original, approximation, bounds, present, visibleIds, total, projected, rugRadius };

    set('angle-value', fmt(degrees, 2) + '°');
    snap.forEach((button, i) => button.setAttribute('aria-pressed', String(Math.abs(degrees - view.angles[i]) < 1e-6)));
    set('view-status', view.label + ' · ' + count(fitRowIds.length) + ' emails in the fit · ' + count(present.length) +
      ' plotted. Both axes use equal units per pixel.' + (visibleIds.has(selected) ? '' : ' Switch to Overview to see ' + selected + '.'));
    set('email-detail', selected + ' · ' + value('x', row.x) + ' exclamation marks · ' + count(row.uppercase) + ' uppercase characters.' +
      (shownLabels ? ' Recorded label ' + label(row.y) + '.' : ''));
    set('rug-status', selected + ' has one signed score, ' + fmt(score) + ', along the ' + fmt(degrees, 2) + '° trial line.');
    set('variance-status', 'At ' + fmt(degrees, 2) + '°, the trial direction captures ' + percent(projected / total) + ' of this representation’s variance.');
    set('variance-working', 'Projected sample variance = ' + fmt(u[0]) + '² × ' + fmt(xx) + ' + 2 × (' + fmt(u[0]) + ') × (' + fmt(u[1]) + ') × ' +
      fmt(xy) + ' + (' + fmt(u[1]) + ')² × ' + fmt(yy) + ' ≈ ' + fmt(projected) + '. Divide by total variance ' + fmt(total) + ' to get ' + percent(projected / total) + '.');
    get('variance-rows').replaceChildren();
    view.components.forEach((axis, i) => addVarianceRow(['PC' + (i + 1), vector(axis), fmt(view.angles[i], 2) + '°', fmt(view.variances[i]), percent(view.ratios[i])]));

    const preprocessed = [original[0] + view.mean[0], original[1] + view.mean[1]];
    set('center-working', 'Center ' + selected + ' in the selected feature coordinates. ' + vector(preprocessed) + ' − ' + vector(view.mean) +
      ' ≈ ' + vector(original) + '.');
    set('score-working', 'Trial score = (' + fmt(original[0]) + ') × (' + fmt(u[0]) + ') + (' + fmt(original[1]) + ') × (' + fmt(u[1]) + ') ≈ ' + fmt(score) + '.');
    set('projection-working', 'Multiply the trial score by the trial unit vector. ' + fmt(score) + ' × ' + vector(u) + ' ≈ ' + vector(multiply(u, score)) + ' on the line.');
    const weighting = fmt(basisScores[0]) + ' × ' + vector(view.components[0]) + (retained.value === '2' ?
      ' + ' + fmt(basisScores[1]) + ' × ' + vector(view.components[1]) : '');
    set('reconstruction-working', 'Centered reconstruction from fitted components = ' + weighting + ' ≈ ' + vector(approximation) + '.');
    const error = difference(original, approximation);
    set('error-working', 'Squared reconstruction error = (' + fmt(error[0]) + ')² + (' + fmt(error[1]) + ')² ≈ ' + fmt(product(error, error)) + '.');
    const a = view.centered.get(focalId), b = view.centered.get(secondId);
    const distance = Math.hypot(...difference(a, b));
    const scoreDifference = Math.abs(product(a, u) - product(b, u));
    set('pair-detail', focalId + ' and ' + secondId + ' are ' + fmt(distance) + ' units apart in two dimensions. On the trial line their scores are ' +
      fmt(product(a, u)) + ' and ' + fmt(product(b, u)) + ', a gap of ' + fmt(scoreDifference) + '.');
    if (shownLabels) {
      set('label-detail', focalId + ' is ' + label(source.get(focalId).y) + ' and ' + secondId + ' is ' + label(source.get(secondId).y) +
        '. Their projected positions were learned from feature variation. The label strips show where Spam and Legitimate emails land along this direction.');
    }
    plotScatter();
    plotRug();
    plotVariance();
  }

  function selectEmail(id) {
    if (!ids.has(id)) return;
    if (![...email.options].some(option => option.value === id)) email.add(new Option(id, id));
    email.value = id;
    if (!scene.visibleIds.has(id)) extent.value = 'overview';
    show();
  }

  scatter.addEventListener('click', event => {
    if (!plane) return;
    const rect = scatter.getBoundingClientRect();
    const click = [event.clientX - rect.left, event.clientY - rect.top];
    let closest;
    let limit = 8 ** 2;
    for (const { id, point: [a, b] } of scene.present) {
      const gap = difference(click, [plane.x(a), plane.y(b)]);
      const squared = product(gap, gap);
      if (squared < limit) {
        limit = squared;
        closest = id;
      }
    }
    if (closest) selectEmail(closest);
  });
  angle.addEventListener('input', () => {
    degrees = Number(angle.value);
    show();
  });
  snap.forEach((button, i) => button.addEventListener('click', () => {
    degrees = view.angles[i];
    angle.value = degrees;
    show();
  }));
  for (const control of [scale, extent, retained, components]) control.addEventListener('change', show);
  email.addEventListener('change', () => selectEmail(email.value));
  lock.addEventListener('click', () => {
    locked = true;
    for (const control of [lock, scale, angle, ...snap]) control.disabled = true;
    reveal.disabled = false;
    unlock.hidden = false;
    set('reveal-status', 'Locked ' + view.label + ' and the ' + fmt(degrees, 2) + '° trial line. Reveal the labels to compare their projected positions.');
  });
  reveal.addEventListener('click', () => {
    if (!locked) return;
    shownLabels = true;
    get('labels').hidden = get('label-legend').hidden = false;
    reveal.disabled = true;
    reveal.setAttribute('aria-expanded', 'true');
    set('reveal-status', 'Labels revealed for the locked projection. Read the two score lanes to see where they overlap.');
    show();
  });
  unlock.addEventListener('click', () => {
    locked = shownLabels = false;
    for (const control of [lock, scale, angle, ...snap]) control.disabled = false;
    reveal.disabled = unlock.hidden = true;
    get('labels').hidden = get('label-legend').hidden = true;
    reveal.setAttribute('aria-expanded', 'false');
    set('reveal-status', 'Labels hidden. Choose a feature representation and angle, then lock the projection.');
    show();
  });
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(plotScatter).observe(scatter);
    new ResizeObserver(plotRug).observe(rug);
    new ResizeObserver(plotVariance).observe(variance);
  }
  show();
})();

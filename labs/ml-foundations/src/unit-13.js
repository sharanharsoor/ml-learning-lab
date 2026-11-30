(() => {
  'use strict';

  const get = id => document.getElementById('u13-' + id);
  const set = (id, text) => { get(id).textContent = text; };
  const fixture = number => JSON.parse(document.getElementById('foundations-unit-' + number + '-data').textContent);
  const { rows } = fixture(8);
  const data = fixture(13);
  const sourceRows = new Map([...rows.train, ...rows.validation].map(row => [row.id, row]));
  const { count, value, label } = window.FoundationTree;
  const { demo, focalId, outlierId, modes, ks } = data;
  const fitRows = data.fitRowIds.map(id => sourceRows.get(id));
  const fitIndex = new Map(data.fitRowIds.map((id, index) => [id, index]));
  const palette = ['#176859', '#7b488f', '#c55c32', '#2766a0', '#8a731d'];
  const group = index => 'Group ' + 'ABCDE'[index];
  const fmt = (number, digits = 4) => number.toFixed(digits).replace('-', '−');
  const raw = row => [row.x, row.uppercase];
  const squared = ([x, y], [u, v]) => (x - u) ** 2 + (y - v) ** 2;

  function addRow(body, values) {
    const row = get(body).insertRow();
    const header = document.createElement('th');
    header.scope = 'row';
    header.textContent = values[0];
    row.append(header);
    for (const value of values.slice(1)) row.insertCell().textContent = value;
    return row;
  }

  function scatter(canvas, bounds, axes) {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (width < 160 || height < 140) return null;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const scale = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.scale(scale, scale);
    const [x0, x1] = bounds.x;
    const [y0, y1] = bounds.uppercase;
    const left = 61, right = width - 20, top = 18, bottom = height - 42;
    const x = dataX => left + (right - left) * (dataX - x0) / (x1 - x0);
    const y = dataY => bottom - (bottom - top) * (dataY - y0) / (y1 - y0);
    const inside = ([a, b]) => a >= x0 && a <= x1 && b >= y0 && b <= y1;
    ctx.strokeStyle = '#d0dbd2';
    ctx.fillStyle = '#445750';
    ctx.textBaseline = 'middle';
    ctx.font = '11px system-ui, sans-serif';
    for (let i = 0; i <= 4; i++) {
      const vx = x0 + (x1 - x0) * i / 4;
      const vy = y0 + (y1 - y0) * i / 4;
      ctx.beginPath();
      ctx.moveTo(x(vx), top);
      ctx.lineTo(x(vx), bottom);
      ctx.moveTo(left, y(vy));
      ctx.lineTo(right, y(vy));
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillText(fmt(vx, 2), x(vx), bottom + 12);
      ctx.textAlign = 'right';
      ctx.fillText(Math.abs(vy) >= 30 ? count(Math.round(vy)) : fmt(vy, 1), left - 5, y(vy));
    }
    ctx.textAlign = 'center';
    ctx.fillText(axes[0], (left + right) / 2, bottom + 30);
    ctx.save();
    ctx.translate(13, (top + bottom) / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(axes[1], 0, 0);
    ctx.restore();
    return { ctx, x, y, inside, left, right, top, bottom };
  }

  function dot(ctx, x, y, radius, triangle = false) {
    ctx.beginPath();
    if (triangle) {
      ctx.moveTo(x, y - radius - 1);
      ctx.lineTo(x + radius, y + radius);
      ctx.lineTo(x - radius, y + radius);
      ctx.closePath();
    } else ctx.arc(x, y, radius, 0, 2 * Math.PI);
    ctx.fill();
  }

  function centerMark(plot, point, color, index) {
    const { ctx, x, y, inside } = plot;
    if (!inside(point)) return;
    const cx = x(point[0]), cy = y(point[1]);
    ctx.fillStyle = '#fffefa';
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 8);
    ctx.lineTo(cx + 8, cy);
    ctx.lineTo(cx, cy + 8);
    ctx.lineTo(cx - 8, cy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.textAlign = 'left';
    ctx.fillText('ABCDE'[index], cx + 11, cy);
  }

  const stepPlot = get('step-plot');
  const stepRows = demo.rowIds.map(id => sourceRows.get(id));
  const demoFocus = demo.rowIds.indexOf(focalId);
  const stepBounds = {
    x: [0, Math.max(...stepRows.map(row => row.x)) + .15],
    uppercase: [0, Math.max(...stepRows.map(row => row.uppercase)) + 3]
  };
  let iteration = 0;
  let action = 'initial';

  function drawStep() {
    const plot = scatter(stepPlot, stepBounds, ['Exclamation marks (%)', 'Longest uppercase run']);
    if (!plot) return;
    const { ctx, x, y } = plot;
    const frame = demo.frames[iteration];
    const centers = action === 'moved' ? frame.updatedCenters : frame.centers;
    const focus = raw(stepRows[demoFocus]);
    if (action === 'moved') {
      for (const [i, [beforeX, beforeY]] of frame.centers.entries()) {
        const [afterX, afterY] = centers[i];
        if (squared([beforeX, beforeY], [afterX, afterY]) < 1e-12) continue;
        ctx.strokeStyle = palette[i];
        ctx.fillStyle = palette[i];
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x(beforeX), y(beforeY));
        ctx.lineTo(x(afterX), y(afterY));
        ctx.stroke();
        dot(ctx, x(beforeX), y(beforeY), 2.4);
      }
    }
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    for (const [a, b] of centers) {
      ctx.strokeStyle = '#758592';
      ctx.beginPath();
      ctx.moveTo(x(focus[0]), y(focus[1]));
      ctx.lineTo(x(a), y(b));
      ctx.stroke();
    }
    ctx.setLineDash([]);
    for (const [index, row] of stepRows.entries()) {
      const px = x(row.x), py = y(row.uppercase);
      ctx.fillStyle = action === 'initial' ? '#78857f' : palette[frame.assignments[index]];
      dot(ctx, px, py, row.id === focalId ? 6 : 4.5);
      ctx.fillStyle = '#203e37';
      ctx.textAlign = row.x > .7 ? 'right' : 'left';
      ctx.fillText(row.id, px + (row.x > .7 ? -7 : 7), py - 8);
    }
    centers.forEach((point, i) => centerMark(plot, point, palette[i], i));
  }

  function showStep() {
    const frame = demo.frames[iteration];
    const assigned = action !== 'initial';
    const moved = action === 'moved';
    get('assign').disabled = action === 'assigned' || (moved && frame.converged);
    get('move').disabled = action !== 'assigned';
    get('reset').disabled = action === 'initial';
    if (moved) {
      set('step-status', 'Iteration ' + frame.iteration + ' · Centers moved to their group means. With the same assignments, inertia went from ' +
        fmt(frame.inertia) + ' to ' + fmt(frame.updatedInertia) + '. ' +
        (frame.converged ? 'The assignments and centers are stable.' : 'Assign again to check the new centers.'));
    } else if (assigned) {
      set('step-status', 'Iteration ' + frame.iteration + ' · ' + focalId + ' joins ' + group(frame.assignments[demoFocus]) +
        '. ' + count(frame.changed) + ' assignments ' + (iteration === 0 ? 'made' : 'changed') + '. Move the centers to the group means.');
    } else {
      set('step-status', 'Start with centers at ' + demo.seedIds[0] + ' and ' + demo.seedIds[1] + '. Click Assign to group the eight emails.');
    }

    get('step-rows').replaceChildren();
    for (const [index, row] of stepRows.entries()) {
      const item = addRow('step-rows', [row.id, value('x', row.x), count(row.uppercase), assigned ? group(frame.assignments[index]) : 'Waiting for Assign']);
      if (row.id === focalId) item.classList.add('u13-focal-row');
    }
    get('distance-rows').replaceChildren();
    const focal = stepRows[demoFocus];
    const centers = moved ? frame.updatedCenters : frame.centers;
    for (const [index, [x, y]] of centers.entries()) {
      addRow('distance-rows', [group(index), '(' + fmt(focal.x) + ' − ' + fmt(x) + ')² + (' + fmt(focal.uppercase) +
        ' − ' + fmt(y) + ')²', fmt(squared(raw(focal), [x, y]))]);
    }
    if (moved) {
      const chosen = frame.assignments[demoFocus];
      const members = stepRows.filter((_, index) => frame.assignments[index] === chosen);
      set('mean-x', group(chosen) + ' exclamation-mark center = (' + members.map(row => value('x', row.x).slice(0, -1)).join(' + ') +
        ') ÷ ' + members.length + ' ≈ ' + fmt(frame.updatedCenters[chosen][0]) + '%.');
      set('mean-y', group(chosen) + ' uppercase-run center = (' + members.map(row => count(row.uppercase)).join(' + ') +
        ') ÷ ' + members.length + ' ≈ ' + fmt(frame.updatedCenters[chosen][1], 2) + '.');
    } else {
      set('mean-x', assigned ? 'Move centers to calculate the new mean for ' + group(frame.assignments[demoFocus]) + '.' : 'Assign the emails to reveal the group membership.');
      set('mean-y', '');
    }
    drawStep();
  }

  get('assign').addEventListener('click', () => {
    if (action === 'moved') iteration += 1;
    action = 'assigned';
    showStep();
  });
  get('move').addEventListener('click', () => {
    action = 'moved';
    showStep();
  });
  get('reset').addEventListener('click', () => {
    iteration = 0;
    action = 'initial';
    showStep();
  });

  const plotElement = get('full-plot');
  const scale = get('scale');
  const viewport = get('extent');
  const kInput = get('k');
  const email = get('email');
  const lock = get('lock');
  const reveal = get('reveal');
  const unlock = get('unlock');
  let full;
  let hitPlot;
  let locked = false;
  let revealed = false;
  const featureViews = modes.map(mode => ({
    ...mode,
    points: fitRows.map(row => raw(row).map((number, index) => {
      const { log1p, mean, scale } = mode.transform;
      return ((log1p ? Math.log1p(number) : number) - mean[index]) / scale[index];
    }))
  }));
  scale.replaceChildren(...modes.map(mode => new Option(mode.label, mode.id)));
  scale.value = 'raw';
  viewport.value = 'overview';
  kInput.min = ks[0];
  kInput.max = ks.at(-1);
  kInput.value = ks[0];
  email.replaceChildren(new Option(focalId, focalId), new Option(outlierId + ' · longest uppercase run', outlierId));

  function drawFull() {
    if (!full) return;
    const { view, fit } = full;
    const axes = view.id === 'raw' ? ['Exclamation marks (%)', 'Longest uppercase run'] :
      [view.transform.log1p ? 'Log exclamation marks (z)' : 'Exclamation marks (z)',
        view.transform.log1p ? 'Log uppercase run (z)' : 'Uppercase run (z)'];
    const plot = scatter(plotElement, view.bounds[viewport.value], axes);
    hitPlot = plot;
    if (!plot) return;
    const { ctx, x, y, inside } = plot;
    ctx.globalAlpha = .43;
    for (const [i, point] of view.points.entries()) {
      if (!inside(point)) continue;
      ctx.fillStyle = palette[fit.assignments[i]];
      dot(ctx, x(point[0]), y(point[1]), 2.35, revealed && fitRows[i].y === 1);
    }
    ctx.globalAlpha = 1;
    fit.centers.forEach((point, i) => centerMark(plot, point, palette[i], i));
    const index = fitIndex.get(email.value);
    const point = view.points[index];
    if (inside(point)) {
      const px = x(point[0]), py = y(point[1]);
      ctx.strokeStyle = '#223831';
      ctx.lineWidth = 1.55;
      ctx.fillStyle = palette[fit.assignments[index]];
      dot(ctx, px, py, 4, revealed && fitRows[index].y === 1);
      ctx.beginPath();
      ctx.arc(px, py, 7, 0, 2 * Math.PI);
      ctx.stroke();
      ctx.fillStyle = '#223831';
      ctx.textAlign = px + 47 > plot.right ? 'right' : 'left';
      ctx.fillText(email.value, px + (px + 47 > plot.right ? -9 : 9), py - 6);
    }
  }

  function showFull() {
    const view = featureViews.find(mode => mode.id === scale.value);
    const fit = view.fits.find(candidate => candidate.k === Number(kInput.value));
    full = { view, fit };
    set('k-value', fit.k);
    const bounds = view.bounds[viewport.value];
    const visible = view.points.filter(([a, b]) => a >= bounds.x[0] && a <= bounds.x[1] &&
      b >= bounds.uppercase[0] && b <= bounds.uppercase[1]).length;
    set('full-status', view.label + ' · ' + fit.k + ' groups · ' + count(fitRows.length) + ' emails in the fit. ' +
      count(visible) + ' visible in this view.');

    const index = fitIndex.get(email.value);
    const row = fitRows[index];
    const position = view.points[index];
    const assigned = fit.assignments[index];
    const distances = fit.centers.map(center => squared(position, center));
    set('email-detail', row.id + ' · ' + value('x', row.x) + ' exclamation marks · ' + count(row.uppercase) + ' uppercase characters. ' +
      'Squared distance by center · ' + distances.map((distance, i) => group(i) + ' ' + fmt(distance)).join(' · ') +
      '. Assigned to ' + group(assigned) + '.' + (revealed ? ' Actual label ' + label(row.y) + '.' : ''));
    if (view.id === 'raw') {
      set('transform-detail', 'Raw values for ' + row.id + ' put ' + value('x', row.x) + ' and ' + count(row.uppercase) +
        ' characters directly into the same squared-distance calculation.');
    } else {
      const adjusted = view.transform.log1p ? Math.log1p(row.x) : row.x;
      const logStep = view.transform.log1p ? 'First calculate ln(1 + ' + fmt(row.x) + ') ≈ ' + fmt(adjusted) + '. ' : '';
      set('transform-detail', logStep + row.id + '’s exclamation-mark coordinate = (' + fmt(adjusted) + ' − ' +
        fmt(view.transform.mean[0]) + ') ÷ ' + fmt(view.transform.scale[0]) + ' ≈ ' + fmt(position[0]) +
        '. The second coordinate after the same steps is ' + fmt(position[1]) + '.');
    }

    get('centers').replaceChildren();
    for (const [i, summary] of fit.groups.entries()) {
      addRow('centers', [group(i), count(summary.size), ...fit.centers[i].map(coordinate => fmt(coordinate))]);
    }
    set('inertia', 'Inertia = ' + fmt(fit.inertia, 2) + ' across all ' + count(fitRows.length) +
      ' emails. ' + row.id + ' contributes ' + fmt(distances[assigned]) + ' to that sum.');
    set('silhouette', 'Mean silhouette = ' + fmt(fit.silhouette) + ' across all ' + count(fitRows.length) + ' emails.');
    const focalSilhouette = fit.focalSilhouette;
    const focalGroup = fit.groups[fit.assignments[fitIndex.get(focalId)]];
    if (focalGroup.size === 1) {
      set('silhouette-detail', focalId + ' is a group of one in this fit. The silhouette convention assigns it a score of 0.');
    } else {
      const { a, b, neighborId, score } = focalSilhouette;
      set('silhouette-detail', focalId + ' has mean distance ' + fmt(a) + ' to its own group and ' + fmt(b) +
        ' to its nearest other group (' + group(neighborId) + '). Its silhouette is (' + fmt(b) + ' − ' + fmt(a) +
        ') ÷ max(' + fmt(a) + ', ' + fmt(b) + ') ≈ ' + fmt(score) + '.');
    }
    get('metric-rows').replaceChildren();
    for (const candidate of view.fits) {
      const row = addRow('metric-rows', [candidate.k, fmt(candidate.inertia, 2), fmt(candidate.silhouette)]);
      if (candidate === fit) row.classList.add('u13-current-fit');
    }
    if (revealed) {
      get('label-rows').replaceChildren();
      for (const summary of fit.groups) {
        addRow('label-rows', [group(summary.id), count(summary.spam), count(summary.legitimate), count(summary.size),
          count(summary.spam) + ' ÷ ' + count(summary.size) + ' ≈ ' + fmt(100 * summary.spam / summary.size, 2) + '%']);
      }
      const selected = fit.groups[assigned];
      set('label-detail', row.id + ' has a recorded label of ' + label(row.y) + ' and belongs to ' + group(assigned) +
        '. That group contains ' + count(selected.spam) + ' Spam and ' + count(selected.legitimate) + ' Legitimate emails.');
    }
    drawFull();
  }

  function selectEmail(id) {
    if (![...email.options].some(option => option.value === id)) {
      email.add(new Option(id, id));
    }
    email.value = id;
    const point = full.view.points[fitIndex.get(id)];
    const bounds = full.view.bounds[viewport.value];
    if (point[0] < bounds.x[0] || point[0] > bounds.x[1] || point[1] < bounds.uppercase[0] || point[1] > bounds.uppercase[1]) {
      viewport.value = 'overview';
    }
    showFull();
  }

  plotElement.addEventListener('click', event => {
    if (!hitPlot) return;
    const rect = plotElement.getBoundingClientRect();
    const clickX = event.clientX - rect.left, clickY = event.clientY - rect.top;
    let closest;
    let distance = 8 ** 2;
    for (const [i, point] of full.view.points.entries()) {
      if (!hitPlot.inside(point)) continue;
      const d = squared([clickX, clickY], [hitPlot.x(point[0]), hitPlot.y(point[1])]);
      if (d < distance) {
        distance = d;
        closest = i;
      }
    }
    if (closest !== undefined) selectEmail(fitRows[closest].id);
  });
  kInput.addEventListener('input', showFull);
  scale.addEventListener('change', showFull);
  viewport.addEventListener('change', showFull);
  email.addEventListener('change', () => selectEmail(email.value));
  lock.addEventListener('click', () => {
    locked = true;
    lock.disabled = scale.disabled = kInput.disabled = true;
    reveal.disabled = false;
    unlock.hidden = false;
    set('reveal-status', 'Locked ' + full.view.label + ' at k = ' + full.fit.k + '. You can now reveal the labels for this fit.');
  });
  reveal.addEventListener('click', () => {
    if (!locked) return;
    revealed = true;
    get('labels').hidden = get('label-legend').hidden = false;
    reveal.disabled = true;
    reveal.setAttribute('aria-expanded', 'true');
    set('reveal-status', 'Labels revealed for the locked fit. Color shows the cluster, and shape shows the recorded label.');
    showFull();
  });
  unlock.addEventListener('click', () => {
    locked = revealed = false;
    lock.disabled = scale.disabled = kInput.disabled = false;
    reveal.disabled = unlock.hidden = true;
    get('labels').hidden = get('label-legend').hidden = true;
    get('label-rows').replaceChildren();
    reveal.setAttribute('aria-expanded', 'false');
    set('reveal-status', 'Labels hidden. Change the settings and lock a fit to reveal its labels.');
    showFull();
  });
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(drawStep).observe(stepPlot);
    new ResizeObserver(drawFull).observe(plotElement);
  }
  showStep();
  showFull();
})();

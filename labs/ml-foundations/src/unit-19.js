(() => {
  'use strict';

  const get = id => document.getElementById('u19-' + id);
  const set = (id, value) => { get(id).textContent = value; };
  const fixture = unit => JSON.parse(document.getElementById('foundations-unit-' + unit + '-data').textContent);
  const excerpts = fixture(15).documents;
  const { config, totals, pca, terms, pairs, m05 } = fixture(19);
  const termsByWord = new Map(terms.map(term => [term.word, term]));
  const displayTerms = pca.words.map(word => termsByWord.get(word));
  const anchor = get('anchor');
  const compare = get('compare');
  const cosineDimension = get('cosine-dimension');
  const poolDimension = get('pool-dimension');
  const windowPosition = get('window-position');
  const practice = excerpts.find(row => row.id === 'M02');
  const heldOut = excerpts.find(row => row.id === m05.id);
  const format = (value, digits = 4) => {
    const magnitude = Math.abs(value).toFixed(digits);
    return (value < 0 && Number(magnitude) ? '−' : '') + magnitude;
  };
  const count = value => value.toLocaleString('en-US');
  const norm = vector => Math.hypot(...vector);
  const dot = (a, b) => a.reduce((sum, value, index) => sum + value * b[index], 0);
  const cosine = (a, b) => dot(a, b) / (norm(a) * norm(b));
  const phrase = value => '“' + value + '”';

  let focusIndex = 0;
  let ranking = [];
  const windowButtons = practice.tokens.map(({ value }, index) => {
    const button = element('button', value, 'u19-token');
    button.type = 'button';
    button.setAttribute('aria-label', value + ', token ' + (index + 1));
    button.addEventListener('click', () => moveWindow(index));
    return button;
  });

  function element(tag, text, className) {
    const item = document.createElement(tag);
    item.textContent = text;
    if (className) item.className = className;
    return item;
  }

  function option(value, label) {
    const item = element('option', label);
    item.value = value;
    return item;
  }

  function addRow(table, heading, values) {
    const row = table.insertRow();
    const cell = element('th', heading);
    cell.scope = 'row';
    row.append(cell);
    for (const value of values) {
      const content = row.insertCell();
      if (typeof value === 'string' || typeof value === 'number') content.textContent = value;
      else content.append(value);
    }
  }

  function moveWindow(index) {
    focusIndex = index;
    const start = Math.max(0, focusIndex - config.window);
    const end = Math.min(practice.tokens.length - 1, focusIndex + config.window);
    const left = focusIndex - start;
    const right = end - focusIndex;
    const focus = practice.tokens[focusIndex].value;
    const contexts = new Map();
    for (let i = start; i <= end; i++) {
      if (i === focusIndex) continue;
      const word = practice.tokens[i].value;
      contexts.set(word, (contexts.get(word) ?? 0) + 1);
    }
    for (const [i, button] of windowButtons.entries()) {
      const selected = i === focusIndex;
      button.setAttribute('aria-pressed', String(selected));
      button.classList.toggle('is-focus', selected);
      button.classList.toggle('is-context', !selected && i >= start && i <= end);
    }
    get('window-previous').disabled = focusIndex === 0;
    get('window-next').disabled = focusIndex === practice.tokens.length - 1;
    windowPosition.value = focusIndex;
    windowPosition.setAttribute('aria-valuetext', focus + ', token ' + (focusIndex + 1) + ' of ' + practice.tokens.length);
    set('window-status', 'Focus ' + phrase(focus) + ' · Token ' + (focusIndex + 1) + ' of ' + practice.tokens.length +
      ' · ' + left + ' left and ' + right + ' right.');
    const table = get('context-rows');
    table.replaceChildren();
    for (const [word, frequency] of contexts) addRow(table, word, [frequency]);
    set('context-summary', 'This window contributes ' + left + ' + ' + right + ' = ' + (left + right) +
      ' observations to the illustrative ' + phrase(focus) + ' row for M02.');
  }

  function compareWith(word) {
    if (word === anchor.value) return;
    compare.value = word;
    renderComparison();
  }

  const mapBound = Math.max(...displayTerms.flatMap(term => term.map.map(Math.abs)));
  const mapPoints = displayTerms.map(({ word, map: [x, y] }) => {
    const button = element('button', '', 'u19-point');
    button.type = 'button';
    button.dataset.word = word;
    button.style.left = (50 + 39 * x / mapBound) + '%';
    button.style.top = (50 - 39 * y / mapBound) + '%';
    button.title = word + ' · PC 1 ' + format(x) + ' · PC 2 ' + format(y);
    button.append(element('span', word, 'u19-point-label'));
    button.addEventListener('click', () => compareWith(word));
    return button;
  });

  function rankNeighbors(word) {
    const vector = termsByWord.get(word).vector;
    return displayTerms.filter(term => term.word !== word)
      .map(term => ({ word: term.word, similarity: cosine(vector, term.vector) }))
      .sort((a, b) => b.similarity - a.similarity || a.word.localeCompare(b.word));
  }

  function selectAnchor() {
    const priorComparison = compare.value;
    ranking = rankNeighbors(anchor.value);
    compare.replaceChildren(...displayTerms
      .filter(term => term.word !== anchor.value)
      .map(term => option(term.word, term.word)));
    compare.value = ranking.some(term => term.word === priorComparison) ? priorComparison : ranking[0].word;
    const rows = get('neighbor-rows');
    rows.replaceChildren();
    for (const [index, { word, similarity }] of ranking.entries()) {
      const button = element('button', word, 'button u19-neighbor-button');
      button.type = 'button';
      button.dataset.word = word;
      button.addEventListener('click', () => compareWith(word));
      addRow(rows, index + 1, [button, format(similarity)]);
    }
    rows.parentElement.parentElement.scrollTop = 0;
    renderComparison();
  }

  function showSharedContexts(left, right) {
    const pair = pairs.find(item => (item.left === left && item.right === right) ||
      (item.left === right && item.right === left));
    const reversed = pair.left !== left;
    const rows = get('shared-context-rows');
    rows.replaceChildren();
    for (const item of pair.sharedContexts) {
      const frequencies = reversed ? [item.rightCount, item.leftCount] : [item.leftCount, item.rightCount];
      const weights = reversed ? [item.rightPpmi, item.leftPpmi] : [item.leftPpmi, item.rightPpmi];
      addRow(rows, item.word, [...frequencies, ...weights.map(value => format(value))]);
    }
    set('pair-notes', 'Direct window count for ' + phrase(left) + ' → ' + phrase(right) + ' = ' + count(pair.directCount) +
      '. Full 50D cosine ≈ ' + format(pair.cosine) + '. ' + (pair.sharedContexts.length
        ? 'The rows below show selected contexts with positive PPMI for both words.'
        : 'The selected teaching contexts contain no row with positive PPMI for both words.'));
    rows.closest('.table-wrap').hidden = !pair.sharedContexts.length;
  }

  function renderComparison() {
    const left = anchor.value;
    const right = compare.value;
    for (const button of mapPoints) {
      const isAnchor = button.dataset.word === left;
      const isComparison = button.dataset.word === right;
      button.classList.toggle('is-anchor', isAnchor);
      button.classList.toggle('is-compare', isComparison);
      button.setAttribute('aria-label', button.dataset.word + (isAnchor ? ', current anchor' : ', compare with ' + left));
      button.setAttribute('aria-pressed', String(isComparison));
      button.setAttribute('aria-disabled', String(isAnchor));
    }
    for (const button of get('neighbor-rows').querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.word === right));
    }
    const [pc1, pc2] = pca.explainedVarianceRatio;
    const comparisonRank = ranking.findIndex(term => term.word === right) + 1;
    set('map-status', 'Comparing ' + phrase(left) + ' with ' + phrase(right) + ' · Rank ' + comparisonRank + ' of ' +
      (displayTerms.length - 1) + ' by 50D cosine. PC 1 = ' + format(pc1 * 100, 1) + '% and PC 2 = ' + format(pc2 * 100, 1) +
      '% of the variation among the ' + displayTerms.length + ' displayed words.');
    showSharedContexts(left, right);
    renderCosine();
  }

  function renderCosine() {
    const dimension = Number(cosineDimension.value);
    const left = termsByWord.get(anchor.value);
    const right = termsByWord.get(compare.value);
    const a = left.vector[dimension];
    const b = right.vector[dimension];
    set('cosine-working', 'D' + (dimension + 1) + ' product for ' + phrase(left.word) + ' and ' + phrase(right.word) +
      ' ≈ ' + format(a, 6) + ' × (' + format(b, 6) + ') = ' + format(a * b, 6) + '. Add this product to the other ' +
      (config.components - 1) + ' coordinate products.');
    set('cosine-summary', 'Full cosine ≈ ' + format(dot(left.vector, right.vector)) + ' ÷ (' + format(norm(left.vector)) +
      ' × ' + format(norm(right.vector)) + ') = ' + format(cosine(left.vector, right.vector)) + '. The fitted vectors each have length one.');
  }

  function renderPool() {
    const dimension = Number(poolDimension.value);
    const table = get('pool-rows');
    table.replaceChildren();
    const values = [];
    for (const token of m05.tokens) {
      if (token.hasVector) {
        const coordinate = termsByWord.get(token.value).vector[dimension];
        values.push(coordinate);
        addRow(table, token.value, [count(token.tokenCount), format(coordinate, 6)]);
      } else {
        addRow(table, token.value, [count(token.tokenCount), 'Skipped']);
      }
    }
    const total = values.reduce((sum, value) => sum + value, 0);
    const addends = values.map(value => value < 0 ? '(' + format(value, 6) + ')' : format(value, 6));
    set('pool-working', 'D' + (dimension + 1) + ' ≈ (' + addends.join(' + ') + ') ÷ ' + values.length +
      ' = ' + format(total, 6) + ' ÷ ' + values.length + ' ≈ ' + format(m05.vector[dimension], 6) + '.');
  }

  set('excerpt', practice.text);
  get('tokens').replaceChildren(...windowButtons);
  windowPosition.max = practice.tokens.length - 1;
  windowPosition.addEventListener('input', () => moveWindow(Number(windowPosition.value)));
  get('window-previous').addEventListener('click', () => moveWindow(focusIndex - 1));
  get('window-next').addEventListener('click', () => moveWindow(focusIndex + 1));
  moveWindow(0);

  const software = termsByWord.get('software');
  const network = termsByWord.get('network');
  const web = pairs.find(pair => pair.left === software.word && pair.right === network.word)
    .sharedContexts.find(item => item.word === 'web');
  const networkExpected = network.contextTotal * web.contextTotal / totals.cooccurrenceMass;
  set('opening-result', 'The windows contain ' + web.leftCount + ' software → web pairs and ' + web.rightCount + ' network → web pairs.');
  set('ppmi-working', 'For network → web, the expected count is (' + count(network.contextTotal) + ' × ' + count(web.contextTotal) +
    ') ÷ ' + count(totals.cooccurrenceMass) + ' ≈ ' + format(networkExpected, 3) + '. PPMI ≈ max(0, ln(' +
    web.rightCount + ' ÷ ' + format(networkExpected, 3) + ')) = ' + format(web.rightPpmi, 3) + '.');

  anchor.replaceChildren(...displayTerms.map(term => option(term.word, term.word)));
  for (const select of [cosineDimension, poolDimension]) {
    select.replaceChildren(...Array.from({ length: config.components }, (_, i) => option(i, 'D' + (i + 1))));
  }
  get('map').replaceChildren(...mapPoints);
  anchor.addEventListener('change', selectAnchor);
  compare.addEventListener('change', renderComparison);
  cosineDimension.addEventListener('change', renderCosine);
  poolDimension.addEventListener('change', renderPool);
  anchor.value = 'software';
  selectAnchor();
  compareWith('network');

  set('pool-excerpt', heldOut.text);
  get('pool-tokens').replaceChildren(...m05.tokens.map(token =>
    element('span', token.value + (token.hasVector ? '' : ' · skipped'), 'u19-pool-token' + (token.hasVector ? '' : ' is-unavailable'))));
  set('pool-summary', m05.knownWords.length + ' of ' + m05.tokens.length +
    ' token occurrences have fitted vectors. Average those ' + m05.knownWords.length + ' vectors coordinate by coordinate.');
  renderPool();
})();

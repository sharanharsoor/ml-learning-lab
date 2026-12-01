(() => {
  'use strict';

  const get = id => document.getElementById('u21-' + id);
  const set = (id, text) => { get(id).textContent = text; };
  const fixture = unit => JSON.parse(document.getElementById('foundations-unit-' + unit + '-data').textContent);
  const { checkpoint, probes, comparison } = fixture(21);
  const staticProbes = fixture(20).probes;
  const byId = new Map(probes.map(item => [item.id, item]));
  const original = byId.get('original');
  const reordered = byId.get('reordered');
  const m05 = byId.get('M05');
  const layerControl = get('layer');
  const compareLayer = get('compare-layer');
  const headControl = get('head');
  const queryControl = get('query');
  const keyControl = get('key');
  const valueDimension = get('value-dimension');
  const cosineDimension = get('cosine-dimension');
  const compareWord = get('compare-word');
  const format = (value, digits = 4) => {
    const magnitude = Math.abs(value).toFixed(digits);
    return (value < 0 && Number(magnitude) ? '−' : '') + magnitude;
  };
  const quote = value => '“' + value + '”';
  const dot = (a, b) => a.reduce((total, value, index) => total + value * b[index], 0);
  const norm = vector => Math.hypot(...vector);
  const cosine = (a, b) => Math.max(-1, Math.min(1, dot(a, b) / (norm(a) * norm(b))));
  const distance = (a, b) => Math.hypot(...a.map((value, index) => value - b[index]));

  let probe = original;
  let query = comparison.tokenIndices[0];
  let key = 1;
  let m05Piece = m05.tokens.findIndex(token => token.token === 'late');
  let attentionCells = [];
  const layerIndex = () => Number(layerControl.value);
  const wordIndex = (sample, word) => sample.tokens.findIndex(token => token.token === word);

  function element(tag, text, className) {
    const item = document.createElement(tag);
    item.textContent = text;
    if (className) item.className = className;
    return item;
  }

  function option(value, text) {
    const item = element('option', text);
    item.value = value;
    return item;
  }

  function vectorAt(sample, layer, index) {
    const hidden = layer === 0 ? sample.inputHidden : sample.layers[layer - 1].hidden;
    return hidden[index];
  }

  function displayText(id, sample, index) {
    const { start, end, special } = sample.tokens[index];
    const node = get(id);
    if (special) {
      node.textContent = sample.text;
      return;
    }
    node.replaceChildren(document.createTextNode(sample.text.slice(0, start)),
      element('mark', sample.text.slice(start, end)), document.createTextNode(sample.text.slice(end)));
  }

  function describeToken(sample, index) {
    const { token, id, start, end, special, position } = sample.tokens[index];
    let description = quote(token) + ' · Token ID ' + id + ' · Position ' + position + '. ';
    if (special) return description + 'The tokenizer adds this marker around the text.';
    description += 'Original text ' + quote(sample.text.slice(start, end)) + '.';
    return description + (token.startsWith('##') ? ' The ## prefix means this piece continues the same word.' : '');
  }

  function tokenButtons(sample, select) {
    return sample.tokens.map(({ token, position, special }, index) => {
      const button = element('button', token, 'u21-token' + (special ? ' is-special' : ''));
      button.type = 'button';
      button.setAttribute('aria-label', token + ', position ' + position);
      button.addEventListener('click', () => select(index));
      return button;
    });
  }

  function markSelected(id, index) {
    Array.from(get(id).children).forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
  }

  function renderM05() {
    const layer = layerIndex();
    const vector = vectorAt(m05, layer, m05Piece);
    displayText('m05-excerpt', m05, m05Piece);
    markSelected('m05-tokens', m05Piece);
    set('m05-piece-detail', describeToken(m05, m05Piece) + ' ' + (layer ? 'Layer ' + layer : 'Encoder input') +
      ' · D1 ≈ ' + format(vector[0], 6) + ' of a ' + checkpoint.hiddenSize + '-coordinate vector.');
  }

  function selectM05Piece(index) {
    m05Piece = index;
    renderM05();
    if (probe.id === m05.id) selectCell(index, key);
  }

  function buildAttentionGrid() {
    const header = get('attention-head');
    const columnHeads = probe.tokens.map(({ token, position }) => {
      const item = element('th', token);
      item.scope = 'col';
      item.title = 'Key · ' + token + ' · Position ' + position;
      return item;
    });
    const corner = element('th', 'Query / Key');
    corner.scope = 'col';
    header.replaceChildren(corner, ...columnHeads);
    const body = get('attention-rows');
    body.replaceChildren();
    attentionCells = probe.tokens.map(({ token }, rowIndex) => {
      const row = body.insertRow();
      const heading = element('th', token);
      heading.scope = 'row';
      row.append(heading);
      return probe.tokens.map((_, columnIndex) => {
        const button = element('button', '', 'u21-attention-cell');
        button.type = 'button';
        button.addEventListener('click', () => selectCell(rowIndex, columnIndex));
        button.addEventListener('keydown', event => {
          const move = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[event.key];
          if (!move) return;
          event.preventDefault();
          const row = Math.min(Math.max(0, rowIndex + move[0]), probe.tokens.length - 1);
          const col = Math.min(Math.max(0, columnIndex + move[1]), probe.tokens.length - 1);
          selectCell(row, col);
          attentionCells[row][col].focus();
        });
        row.insertCell().append(button);
        return button;
      });
    });
  }

  function renderAttention() {
    const layer = layerIndex();
    get('attention-body').hidden = layer === 0;
    if (layer === 0) {
      set('attention-status', 'Select layer 1 or 2 to see its attention. The input stage shows the lookup and position before any tokens attend to one another.');
      return;
    }
    const head = Number(headControl.value);
    const { dotProducts, weights, queryFirst, keyFirst, values } = probe.layers[layer - 1].heads[head];
    const queryToken = probe.tokens[query].token;
    const keyToken = probe.tokens[key].token;
    const dimension = Number(valueDimension.value);
    const rowWeights = weights[query];
    const scores = dotProducts[query].map(value => value / Math.sqrt(checkpoint.headSize));
    const top = Math.max(...scores);
    const exponent = Math.exp(scores[key] - top);
    const denominator = scores.reduce((sum, score) => sum + Math.exp(score - top), 0);
    const weighted = rowWeights[key] * values[key][dimension];
    const headOutput = rowWeights.reduce((sum, probability, i) => sum + probability * values[i][dimension], 0);

    const headers = get('attention-head').children;
    const tableRows = get('attention-rows').rows;
    for (const [i, row] of attentionCells.entries()) {
      headers[i + 1].classList.toggle('is-key', i === key);
      tableRows[i].cells[0].classList.toggle('is-query', i === query);
      for (const [j, button] of row.entries()) {
        const selected = i === query && j === key;
        const probability = weights[i][j];
        button.textContent = format(probability, 3);
        button.style.setProperty('--u21-heat', probability);
        button.classList.toggle('is-selected', selected);
        button.setAttribute('aria-pressed', String(selected));
        button.tabIndex = selected ? 0 : -1;
        button.setAttribute('aria-label', probe.tokens[i].token + ' to ' + probe.tokens[j].token + ', attention ' + format(probability, 4));
      }
    }
    set('attention-status', 'Layer ' + layer + ' · Head ' + (head + 1) + ' · Query ' + quote(queryToken) + ' · Key ' + quote(keyToken));
    const firstProduct = queryFirst[query] * keyFirst[key];
    set('softmax-working', 'Q · K ≈ (' + format(queryFirst[query]) + ' × ' + format(keyFirst[key]) + ') + (' +
      format(dotProducts[query][key] - firstProduct) + ' from the other ' + (checkpoint.headSize - 1) + ' products) = ' +
      format(dotProducts[query][key]) + '. Scale by √' + checkpoint.headSize + ' to get ' + format(scores[key]) +
      '. Subtract the row maximum ' + format(top) + ' before taking exp. The numerator is ' + format(exponent) +
      ', the row sum is ' + format(denominator) + ', and their ratio is ' + format(rowWeights[key]) + '.');
    set('value-working', 'D' + (dimension + 1) + ' from ' + quote(keyToken) + ' ≈ ' + format(rowWeights[key]) +
      ' × (' + format(values[key][dimension]) + ') = ' + format(weighted) + '. Add the other weighted values to get ' +
      format(headOutput) + ' for this head’s output coordinate before the heads are combined.');
  }

  function renderCosine() {
    const layer = layerIndex();
    const word = compareWord.value;
    const first = wordIndex(original, word);
    const second = wordIndex(reordered, word);
    const a = vectorAt(original, layer, first);
    const b = vectorAt(reordered, layer, second);
    const dimension = Number(cosineDimension.value);
    const value = cosine(a, b);
    const aNorm = norm(a);
    const bNorm = norm(b);
    const row = get('vector-rows');
    row.replaceChildren();
    const line = row.insertRow();
    const heading = element('th', 'D' + (dimension + 1));
    heading.scope = 'row';
    line.append(heading);
    for (const n of [a[dimension], b[dimension], a[dimension] * b[dimension]]) line.insertCell().textContent = format(n, 6);
    set('cosine-summary', quote(word) + ' · Position ' + first + ' → ' + second + ' · ' +
      (layer ? 'Layer ' + layer : 'Encoder input') + ' · Cosine ≈ ' + format(value, 6) +
      ' · L2 distance ≈ ' + format(distance(a, b), 6) + '.');
    get('similarity-marker').style.left = format((value + 1) * 50, 6) + '%';
    set('cosine-working', 'Add all ' + checkpoint.hiddenSize + ' coordinate products for a dot product of about ' +
      format(dot(a, b), 6) + '. Divide by the two vector lengths, ' + format(aNorm, 6) + ' × ' + format(bNorm, 6) +
      ', to get ' + format(value, 6) + '.');
  }

  function renderTokenDetail() {
    const layer = layerIndex();
    const vector = vectorAt(probe, layer, query);
    displayText('excerpt', probe, query);
    markSelected('tokens', query);
    set('token-detail', describeToken(probe, query) + ' ' + (layer ? 'Layer ' + layer : 'Encoder input') +
      ' · First three coordinates ≈ [' + vector.slice(0, 3).map(value => format(value)).join(', ') + '].');
  }

  function selectCell(row, column) {
    query = row;
    key = column;
    queryControl.value = query;
    keyControl.value = key;
    if (probe.id === m05.id) {
      m05Piece = query;
      renderM05();
    }
    renderTokenDetail();
    renderAttention();
  }

  function changeLayer() {
    const layer = layerIndex();
    const label = layer ? 'Layer ' + layer : 'Input';
    set('layer-label', label);
    set('compare-layer-label', label);
    compareLayer.value = layer;
    for (const control of [layerControl, compareLayer]) {
      control.setAttribute('aria-valuetext', layer ? 'Encoder layer ' + layer : 'Input embeddings');
    }
    get('layer-one').setAttribute('aria-pressed', String(layer === 1));
    get('layer-two').setAttribute('aria-pressed', String(layer === 2));
    set('layer-status', layer ? 'Layer ' + layer + ' has mixed information across positions and updated each token’s vector.' :
      'Input combines the token lookup, learned position, and segment embedding. Layer normalization gives the input vector for each position.');
    renderTokenDetail();
    renderAttention();
    renderCosine();
    renderM05();
  }

  function setLayer(layer) {
    layerControl.value = layer;
    changeLayer();
  }

  function selectProbe(id) {
    probe = byId.get(id);
    query = id === m05.id ? m05Piece : wordIndex(probe, comparison.anchor);
    key = wordIndex(probe, 'this');
    const options = [{ select: queryControl, index: query }, { select: keyControl, index: key }];
    for (const { select, index } of options) {
      select.replaceChildren(...probe.tokens.map(({ token, position }, i) => option(i, token + ' · ' + position)));
      select.value = index;
    }
    for (const item of probes) get('example-' + item.id.toLowerCase()).setAttribute('aria-pressed', String(item.id === id));
    get('swap-words').hidden = id === m05.id;
    get('tokens').replaceChildren(...tokenButtons(probe, index => selectCell(index, key)));
    buildAttentionGrid();
    changeLayer();
  }

  for (const [id, size] of [['value-dimension', checkpoint.headSize], ['cosine-dimension', checkpoint.hiddenSize]]) {
    get(id).replaceChildren(...Array.from({ length: size }, (_, i) => option(i, 'D' + (i + 1))));
  }
  compareWord.replaceChildren(...original.tokens.filter(token => !token.special).map(({ token }) => option(token, token)));
  compareWord.value = comparison.anchor;
  layerControl.max = checkpoint.layers;
  compareLayer.max = checkpoint.layers;
  for (const { id } of probes) get('example-' + id.toLowerCase()).addEventListener('click', () => selectProbe(id));
  const swap = () => selectProbe(probe.id === 'original' ? 'reordered' : 'original');
  get('swap-words').addEventListener('click', swap);
  for (const [id, probeId] of [['trace-original', 'original'], ['trace-swap', 'reordered'], ['trace-m05', 'M05']]) {
    get(id).addEventListener('click', () => {
      if (layerIndex() === 0) layerControl.value = 1;
      selectProbe(probeId);
    });
  }
  get('layer-one').addEventListener('click', () => setLayer(1));
  get('layer-two').addEventListener('click', () => setLayer(2));
  for (const control of [headControl, valueDimension]) control.addEventListener('change', renderAttention);
  for (const control of [compareWord, cosineDimension]) control.addEventListener('change', renderCosine);
  queryControl.addEventListener('change', () => selectCell(Number(queryControl.value), key));
  keyControl.addEventListener('change', () => selectCell(query, Number(keyControl.value)));
  layerControl.addEventListener('input', changeLayer);
  compareLayer.addEventListener('input', () => setLayer(Number(compareLayer.value)));
  get('m05-tokens').replaceChildren(...tokenButtons(m05, selectM05Piece));

  const previousA = staticProbes.original.embedding.vector;
  const previousB = staticProbes.reordered.embedding.vector;
  set('static-summary', 'Unit 20’s static means have cosine ' + format(cosine(previousA, previousB), 6) +
    ' and L2 distance ' + format(distance(previousA, previousB), 6) + '.');
  set('pooled-summary', 'Mean of the three final token vectors · Cosine ≈ ' + format(comparison.pooled.cosine, 6) +
    ' · L2 distance ≈ ' + format(comparison.pooled.l2, 6) + '.');
  selectProbe('original');
})();

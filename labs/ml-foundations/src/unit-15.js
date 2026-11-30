(() => {
  'use strict';

  const get = id => document.getElementById('u15-' + id);
  const set = (id, text) => { get(id).textContent = text; };
  const fixture = JSON.parse(document.getElementById('foundations-unit-15-data').textContent);
  const { documents, vocabulary, df, idf, trainingCount, focus } = fixture;
  const byId = new Map(documents.map(doc => [doc.id, doc]));
  const columnOf = new Map(vocabulary.map((word, index) => [word, index]));
  const sources = new Map(fixture.sources.map(source => [source.id, source]));
  const heldout = byId.get(focus.heldoutId);
  const email = get('email');
  const term = get('term');
  const normalization = get('normalization');
  const showAll = get('show-all');
  const heldoutAction = get('heldout');
  const role = doc => doc.role === 'train' ? 'Training' : 'Held out';
  const fmt = n => n.toFixed(4);
  let selected = byId.get(focus.documentId);
  let word = focus.term;
  let displayedExcerpt;
  let heldoutShown = false;

  email.replaceChildren(...documents.map(doc => new Option(doc.id + ' · ' + role(doc) + ' · ' + doc.label, doc.id)));
  const newWords = document.createElement('optgroup');
  newWords.label = 'Unseen tokens in ' + heldout.id;
  newWords.append(...heldout.unknown.map(word => new Option(word, word)));
  term.replaceChildren(...vocabulary.map(word => new Option(word, word)), newWords);

  function tokenButton(token, text, className) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.dataset.term = token.value;
    button.textContent = text;
    button.setAttribute('aria-label', 'Select token ' + token.value);
    button.addEventListener('click', () => select(selected.id, token.value));
    return button;
  }

  function showText() {
    if (displayedExcerpt !== selected.id) {
      displayedExcerpt = selected.id;
      set('email-status', selected.id + ' · ' + role(selected) + ' excerpt · Corpus label ' + selected.label + '.');
      const archive = sources.get(selected.sourceId);
      const sourceLink = document.createElement('a');
      sourceLink.href = fixture.sourceNotesUrl;
      sourceLink.textContent = 'SpamAssassin Public Corpus notes';
      get('source').replaceChildren(document.createTextNode('Source archive ' + archive.url.split('/').at(-1) +
        ' · member ' + selected.member + '. '), sourceLink);
      const passage = document.createDocumentFragment();
      const chips = document.createDocumentFragment();
      let end = 0;
      for (const token of selected.tokens) {
        passage.append(document.createTextNode(selected.text.slice(end, token.start)));
        passage.append(tokenButton(token, selected.text.slice(token.start, token.end), 'u15-excerpt-token'));
        chips.append(tokenButton(token, token.value, 'u15-token'));
        end = token.end;
      }
      passage.append(document.createTextNode(selected.text.slice(end)));
      get('excerpt').replaceChildren(passage);
      get('tokens').replaceChildren(chips);
    }
    for (const container of ['excerpt', 'tokens']) {
      for (const button of get(container).querySelectorAll('button[data-term]')) {
        const active = button.dataset.term === word;
        button.setAttribute('aria-pressed', String(active));
        if (container === 'excerpt') button.classList.toggle('u15-highlight', active);
      }
    }
    const hits = selected.tokens.filter(token => token.value === word);
    const originals = [...new Set(hits.map(token => selected.text.slice(token.start, token.end)))];
    const endings = selected.text.match(/!/g)?.length ?? 0;
    set('token-detail', selected.id + ' gives ' + selected.tokens.length + ' tokens. “' + word + '” appears ' + hits.length +
      (hits.length === 1 ? ' time' : ' times') + (originals.length ? ' from ' + originals.map(original => '“' + original + '”').join(' and ') : '') +
      '.' + (endings ? ' The excerpt contains ' + endings + ' exclamation mark, which acts as a separator here.' : ''));
  }

  function header(text) {
    const th = document.createElement('th');
    th.scope = 'col';
    th.textContent = text;
    return th;
  }

  function makeMatrix(prefix) {
    const words = vocabulary.map(header);
    get(prefix + '-head').replaceChildren(header('Email'), header('Split'), ...words);
    const body = get(prefix + '-rows');
    const matrixRows = documents.map(doc => {
      const row = body.insertRow();
      const id = document.createElement('th');
      id.scope = 'row';
      id.textContent = doc.id;
      row.append(id);
      row.insertCell().textContent = role(doc);
      const cells = vocabulary.map((word, index) => {
        const cell = row.insertCell();
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'u15-cell';
        button.dataset.term = word;
        button.dataset.email = doc.id;
        button.addEventListener('click', () => select(doc.id, vocabulary[index]));
        cell.append(button);
        return { cell, button };
      });
      return { doc, row, cells };
    });
    return { words, matrixRows, prefix };
  }

  const matrices = [makeMatrix('count'), makeMatrix('tfidf')];
  const featured = new Set([focus.term, focus.comparisonTerm]);
  function showMatrices() {
    const pinned = [...new Set([word, ...featured].filter(word => columnOf.has(word)))];
    const visible = new Set(showAll.checked ? vocabulary : [...new Set([...pinned, ...vocabulary])].slice(0, 8));
    const columns = vocabulary.map(word => visible.has(word));
    set('matrix-meta', 'Showing ' + visible.size + ' of ' + vocabulary.length + ' vocabulary columns in both matrices. ' +
      'Row normalization uses all ' + vocabulary.length + ' columns.');
    for (const matrix of matrices) {
      const isCount = matrix.prefix === 'count';
      const metric = isCount ? 'counts' : (normalization.value === 'l2' ? 'normalized' : 'weights');
      const peak = Math.max(1, ...documents.flatMap(doc => doc[metric]));
      matrix.words.forEach((heading, i) => {
        heading.hidden = !columns[i];
        heading.classList.toggle('u15-active-column', vocabulary[i] === word);
      });
      for (const { doc, row, cells } of matrix.matrixRows) {
        row.hidden = doc.role === 'heldout' && !heldoutShown;
        row.classList.toggle('u15-heldout-row', doc.role === 'heldout');
        for (const [index, { cell, button }] of cells.entries()) {
          cell.hidden = !columns[index];
          const n = doc[metric][index];
          const shown = isCount ? String(n) : fmt(n);
          button.style.setProperty('--u15-level', n / peak);
          button.textContent = shown;
          button.setAttribute('aria-label', doc.id + ', ' + vocabulary[index] + ', ' + (isCount ? 'count ' : 'TF-IDF ') + shown);
          button.setAttribute('aria-pressed', String(doc.id === selected.id && word === vocabulary[index]));
          cell.classList.toggle('u15-active-column', word === vocabulary[index]);
        }
      }
    }
  }

  function showWorking() {
    const column = columnOf.get(word);
    if (column === undefined) {
      set('tf-working', '“' + word + '” is a token in the held-out excerpt. The frozen vocabulary comes from the ' + trainingCount + ' training excerpts.');
      set('idf-working', 'IDF is fitted for the training vocabulary, so this token gets no IDF or feature column.');
      set('weight-working', 'The transformed row uses the existing ' + vocabulary.length + ' columns. “' + word + '” contributes no weight.');
      set('norm-working', 'The row norm uses the weights for known terms.');
      return;
    }
    const occurrences = selected.counts[column];
    const supporting = documents.filter(doc => doc.role === 'train' && doc.counts[column] > 0).map(doc => doc.id);
    set('tf-working', 'TF for “' + word + '” in ' + selected.id + ' = ' + occurrences + ' token' + (occurrences === 1 ? '' : 's') + '.');
    set('idf-working', 'DF = ' + df[column] + ' training excerpts (' + supporting.join(', ') + '). ' +
      'IDF = ln((' + trainingCount + ' + 1) ÷ (' + df[column] + ' + 1)) + 1 ≈ ' + fmt(idf[column]) + '.');
    set('weight-working', 'Raw TF-IDF = ' + occurrences + ' × ' + fmt(idf[column]) + ' ≈ ' + fmt(selected.weights[column]) + '.');
    const squares = selected.weights.filter(weight => weight > 0).map(weight => '(' + fmt(weight) + ')²');
    const l2 = squares.length
      ? 'L2 norm of the full ' + selected.id + ' row ≈ √[' + squares.join(' + ') + '] ≈ ' + fmt(selected.l2Norm) + '.'
      : 'The row contains only zeros, so its L2 norm is 0 and its normalized weights stay 0.';
    set('norm-working', l2 + (normalization.value === 'l2' && squares.length ?
      ' For “' + word + '”, divide ' + fmt(selected.weights[column]) + ' by ' + fmt(selected.l2Norm) + ' to get ' + fmt(selected.normalized[column]) + '.' : ''));
  }

  function showHeldout() {
    const kept = vocabulary.filter((_, i) => heldout.counts[i] > 0);
    set('heldout-detail', heldoutShown ? heldout.id + ' was transformed with the vocabulary and IDF learned from the ' +
      trainingCount + ' training excerpts. Its nonzero columns are ' + kept.map(word => '“' + word + '”').join(' and ') + '.'
      : 'The ' + trainingCount + ' training excerpts define ' + vocabulary.length + ' columns. Click Transform held-out email to add ' + heldout.id +
        ' to both matrices using those same columns.');
    set('oov', heldoutShown ? 'Out-of-vocabulary tokens in ' + heldout.id + ' · ' + heldout.unknown.join(', ') + '. The frozen columns omit them.' : '');
    heldoutAction.textContent = heldoutShown ? 'Inspect held-out email' : 'Transform held-out email';
  }

  function select(id, token) {
    selected = byId.get(id);
    word = token;
    if (selected.role === 'train' && !columnOf.has(word)) word = focus.term;
    email.value = id;
    term.value = word;
    showText();
    showMatrices();
    showWorking();
    showHeldout();
  }

  email.addEventListener('change', () => select(email.value, word));
  term.addEventListener('change', () => select(columnOf.has(term.value) ? selected.id : heldout.id, term.value));
  normalization.addEventListener('change', () => {
    showMatrices();
    showWorking();
  });
  showAll.addEventListener('change', showMatrices);
  heldoutAction.addEventListener('click', () => {
    if (!heldoutShown) {
      const counts = Array(vocabulary.length).fill(0);
      for (const token of heldout.tokens) {
        const column = columnOf.get(token.value);
        if (column !== undefined) counts[column] += 1;
      }
      const weights = counts.map((count, column) => count * idf[column]);
      const l2Norm = Math.hypot(...weights);
      const normalized = weights.map(weight => l2Norm ? weight / l2Norm : 0);
      Object.assign(heldout, { counts, weights, l2Norm, normalized });
    }
    heldoutShown = true;
    select(heldout.id, heldout.unknown[0]);
  });
  select(selected.id, word);
})();

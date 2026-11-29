(() => {
  'use strict';

  const integer = new Intl.NumberFormat('en-US');
  const decimals = new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 });
  const count = value => integer.format(value);
  const value = (feature, measurement) => decimals.format(measurement) + (feature === 'x' ? '%' : '');
  const label = y => y ? 'Spam' : 'Legitimate';
  const featureName = key => key === 'x' ? 'Exclamation marks' : 'Longest uppercase run';
  const strict = node => node.operator === '<';
  const question = node => featureName(node.feature) + (strict(node) ? ' < ' : ' ≤ ') + value(node.feature, node.threshold);
  const nodeName = id => ['Root', ...id.slice(4).split('').map(step => step === 'L' ? 'Yes' : 'No')].join(' → ');
  const hasChildren = node => Boolean(node.left);

  function trace(row, node) {
    const path = [];
    while (hasChildren(node)) {
      // XGBoost compares float32 inputs to its native split cutoffs.
      const yes = strict(node)
        ? Math.fround(row[node.feature]) < Math.fround(node.threshold)
        : row[node.feature] <= node.threshold;
      path.push({ node, yes });
      node = yes ? node.left : node.right;
    }
    path.push({ node });
    return path;
  }

  function stepText({ node, yes }, row) {
    return hasChildren(node)
      ? featureName(node.feature) + ' · ' + value(node.feature, row[node.feature]) +
        (strict(node) ? (yes ? ' < ' : ' ≥ ') : (yes ? ' ≤ ' : ' > ')) +
        value(node.feature, node.threshold) + (yes ? ' · Yes' : ' · No')
      : 'Leaf · Predict ' + label(node.prediction) + ' from ' + count(node.spam) + ' of ' + count(node.n) + ' Spam';
  }

  function build(root, path, prefix, inspect, { sampleName = 'emails', leafTitle = node => label(node.prediction) } = {}) {
    const nodes = new Map();
    const pathIds = new Set(path.map(({ node }) => node.id));
    function buildBranch(node) {
      const branch = document.createElement('div');
      branch.className = prefix + '-branch';
      const button = document.createElement('button');
      button.type = 'button';
      button.className = prefix + '-node-button';
      button.classList.toggle(prefix + '-on-path', pathIds.has(node.id));
      button.setAttribute('aria-pressed', 'false');
      button.dataset.node = node.id;
      const title = document.createElement('strong');
      title.textContent = hasChildren(node) ? question(node) + '?' : 'Leaf · ' + leafTitle(node);
      const total = document.createElement('small');
      total.textContent = count(node.n) + ' ' + sampleName + ' · ' + count(node.spam) + ' Spam';
      button.append(title, total);
      button.addEventListener('click', () => inspect(node.id));
      nodes.set(node.id, { node, button });
      branch.append(button);

      if (hasChildren(node)) {
        const children = document.createElement('div');
        children.className = prefix + '-children';
        for (const [child, answer] of [[node.left, 'Yes'], [node.right, 'No']]) {
          const item = buildBranch(child);
          const edge = document.createElement('span');
          edge.className = prefix + '-edge';
          edge.textContent = answer;
          edge.classList.toggle(prefix + '-on-path', pathIds.has(child.id));
          item.prepend(edge);
          children.append(item);
        }
        branch.append(children);
      }

      return branch;
    }
    return { branch: buildBranch(root), nodes };
  }

  function center(scroller, button) {
    const pane = scroller.getBoundingClientRect();
    const position = button.getBoundingClientRect();
    scroller.scrollLeft += position.left + position.width / 2 - pane.left - pane.width / 2;
  }

  window.FoundationTree = Object.freeze({ count, value, label, featureName, question, nodeName, hasChildren, trace, stepText, build, center });
})();

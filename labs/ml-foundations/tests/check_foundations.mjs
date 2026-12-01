import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const lab = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.resolve(lab, '../..');
const fixture = name => JSON.parse(fs.readFileSync(path.join(lab, 'data', name), 'utf8'));
const page = fs.readFileSync(path.join(root, 'docs/ml-foundations/index.html'), 'utf8');
const home = fs.readFileSync(path.join(root, 'docs/index.html'), 'utf8');
const baggingLab = fs.readFileSync(path.join(root, 'docs/bagging/index.html'), 'utf8');

function embedded(id) {
  const script = page.match(new RegExp(`<script[^>]*id="${id}"[^>]*>([\\s\\S]*?)<\\/script>`));
  assert.ok(script, `Missing data for ${id}`);
  return JSON.parse(script[1]);
}

const first = embedded('foundations-unit-1-data');
const exploration = embedded('foundations-unit-3-data');
const evaluation = embedded('foundations-unit-4-data');
const regression = embedded('foundations-unit-5-data');
const logistic = embedded('foundations-unit-6-data');
const tree = embedded('foundations-unit-8-data');
const ensemble = embedded('foundations-unit-9-data');
const boosting = embedded('foundations-unit-10-data');
const xgboost = embedded('foundations-unit-11-data');
const crossValidation = embedded('foundations-unit-12-data');
const clustering = embedded('foundations-unit-13-data');
const pca = embedded('foundations-unit-14-data');
const nlp = embedded('foundations-unit-15-data');
const bayes = embedded('foundations-unit-16-data');
const ngrams = embedded('foundations-unit-17-data');
const textComparison = embedded('foundations-unit-18-data');
const wordEmbeddings = embedded('foundations-unit-19-data');
const featureComparison = embedded('foundations-unit-20-data');
const contextualEmbeddings = embedded('foundations-unit-21-data');
const bike = embedded('foundation-bike-data');
assert.deepEqual(first, fixture('unit-1.json'));
assert.deepEqual(exploration, fixture('unit-3.json'));
assert.deepEqual(evaluation, fixture('unit-4.json'));
assert.deepEqual(regression, fixture('unit-5.json'));
assert.deepEqual(logistic, fixture('unit-6.json'));
assert.deepEqual(tree, fixture('unit-8.json'));
assert.deepEqual(ensemble, fixture('unit-9.json'));
assert.deepEqual(boosting, fixture('unit-10.json'));
assert.deepEqual(xgboost, fixture('unit-11.json'));
assert.deepEqual(crossValidation, fixture('unit-12.json'));
assert.deepEqual(clustering, fixture('unit-13.json'));
assert.deepEqual(pca, fixture('unit-14.json'));
assert.deepEqual(nlp, fixture('unit-15.json'));
assert.deepEqual(bayes, fixture('unit-16.json'));
assert.deepEqual(ngrams, fixture('unit-17.json'));
assert.deepEqual(textComparison, fixture('unit-18.json'));
assert.deepEqual(wordEmbeddings, fixture('unit-19.json'));
assert.deepEqual(featureComparison, fixture('unit-20.json'));
assert.deepEqual(contextualEmbeddings, fixture('unit-21.json'));
assert.deepEqual(bike, JSON.parse(fs.readFileSync(
  path.join(root, 'labs/classification-regression-metrics/data/bikeshare_metrics.json'), 'utf8'
)));

const forecast = bike.rows.find(row => row.hour === 8);
assert.equal(forecast.date, first.forecast.date);
assert.equal(forecast.actual, 680);
assert.equal(forecast.actual, first.forecast.rentals);
assert.ok(first.history.every(row => row.date < forecast.date));
assert.ok(first.history.some(row => row.workingday === 0));
const workdays = exploration.groups.workday.map(([, count]) => count);
assert.equal(workdays.length, forecast.train_group_count);
assert.equal(workdays.reduce((sum, count) => sum + count, 0), forecast.train_group_total);
assert.equal(Math.round(forecast.train_group_total / forecast.train_group_count), forecast.predicted);
assert.equal(forecast.actual - forecast.predicted, 210);

assert.equal(evaluation.train.n + evaluation.validation.n, bike.train.n);
assert.ok(evaluation.validation_results.calendar_model.mae < evaluation.validation_results.training_mean.mae);
for (const [type, test] of Object.entries(evaluation.test_results)) {
  assert.equal(test.absolute_error_total / bike.test.n, test.mae);
  assert.equal(test.mae, bike.metric_full_test[type].mae);
}

const sum = values => values.reduce((total, value) => total + value, 0);
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} differs from ${expected}`);
const { train, validation, test } = regression.rows;
const allPairs = [...train, ...validation, ...test];
assert.equal(regression.source_sha256, exploration.source_sha256);
assert.deepEqual([train.length, validation.length, test.length], [434, 19, 40]);
assert.equal(new Set(allPairs.map(row => row.date)).size, allPairs.length);
assert.ok(allPairs.every(row => Date.parse(row.date) - Date.parse(row.previousDate) === 86_400_000));
assert.ok(train.every(row => row.date < regression.validationStart));
assert.ok(validation.every(row => row.date >= regression.validationStart && row.date < regression.testStart));
assert.ok(test.every(row => row.date >= regression.testStart));

function refit(rows, cutoff, published) {
  const n = rows.length;
  const sumX = sum(rows.map(row => row.previousRentals));
  const sumY = sum(rows.map(row => row.rentals));
  const sumXX = sum(rows.map(row => row.previousRentals ** 2));
  const sumXY = sum(rows.map(row => row.previousRentals * row.rentals));
  const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX ** 2);
  const intercept = (sumY - slope * sumX) / n;
  const counts = exploration.groups.workday.filter(([day]) => day < cutoff).map(([, count]) => count);
  const calendar = Math.round(sum(counts) / counts.length);
  assert.equal(published.n, n);
  assert.equal(published.calendarCount, counts.length);
  assert.equal(published.calendarTotal, sum(counts));
  assert.equal(published.calendarPrediction, calendar);
  close(published.slope, slope);
  close(published.intercept, intercept);
  return { baseline: () => calendar, linear: row => intercept + slope * row.previousRentals };
}

const initial = refit(train, regression.validationStart, regression.fits.train);
const final = refit([...train, ...validation], regression.testStart, regression.fits.refit);
for (const [period, rows, models] of [['train', train, initial], ['validation', validation, initial], ['test', test, final]]) {
  for (const [name, predict] of Object.entries(models)) {
    const errors = rows.map(row => row.rentals - predict(row));
    const total = sum(errors.map(Math.abs));
    const score = regression.scores[period][name];
    close(score.absoluteErrorTotal, total);
    close(score.mae, total / rows.length);
    close(score.mse, sum(errors.map(error => error ** 2)) / rows.length);
  }
  assert.ok(regression.scores[period].linear.mae < regression.scores[period].baseline.mae);
}

const focal = test.find(row => row.date === regression.focalDate);
const previous = first.history.find(row => row.row_id === focal.previousRowId);
assert.equal(focal.date, forecast.date);
assert.equal(focal.rentals, forecast.actual);
assert.equal(focal.previousDate, previous.date);
assert.equal(focal.previousRentals, previous.rentals);
assert.equal(final.baseline(), 470);
assert.equal(final.baseline(), forecast.predicted);
assert.equal(final.linear(focal).toFixed(2), '582.57');
const sampleErrors = regression.sampleDates.map(day => {
  const row = train.find(pair => pair.date === day);
  return row.rentals - (regression.demoLine.intercept + regression.demoLine.slope * row.previousRentals);
});
assert.deepEqual(sampleErrors, [269, 111, -42]);
assert.equal(sum(sampleErrors.map(error => error ** 2)), 86_446);

const spamRows = Object.values(logistic.rows);
assert.deepEqual(spamRows.map(rows => rows.length), [2654, 1011, 936]);
assert.deepEqual(spamRows.map(rows => sum(rows.map(row => row.y))), [1075, 386, 352]);
const spamIds = new Set(spamRows.flat().map(row => row.id));
assert.equal(spamIds.size, 4601);
for (let row = 1; row <= spamIds.size; row += 1) assert.ok(spamIds.has(`E${row}`));
const sigmoid = z => 1 / (1 + Math.exp(-z));
const spamLogit = row => logistic.fit.intercept + logistic.fit.weight * row.x;
const spamProbability = row => sigmoid(spamLogit(row));
const trainingErrors = logistic.rows.train.map(row => spamProbability(row) - row.y);
close(sum(trainingErrors), 0);
close(sum(logistic.rows.train.map((row, index) => row.x * trainingErrors[index])), 0);
const spamLoss = sum(logistic.rows.train.map(row => {
  const z = spamLogit(row);
  return Math.max(z, 0) - row.y * z + Math.log1p(Math.exp(-Math.abs(z)));
})) / logistic.rows.train.length;
close(logistic.fit.lossBefore, Math.log(2));
close(logistic.fit.lossAfter, spamLoss);
assert.ok(spamLoss < logistic.fit.lossBefore);
const spamExample = logistic.rows.validation.find(row => row.id === logistic.examples.focal);
assert.deepEqual(spamExample, { id: 'E17', x: 0.428, y: 1 });
assert.equal(spamProbability(spamExample).toFixed(4), '0.4866');

function confusion(rows, threshold, probability = spamProbability) {
  const counts = { tp: 0, fp: 0, fn: 0, tn: 0 };
  for (const row of rows) {
    const predicted = probability(row) >= threshold;
    if (predicted) counts[row.y ? 'tp' : 'fp'] += 1;
    else counts[row.y ? 'fn' : 'tn'] += 1;
  }
  return counts;
}

assert.equal(logistic.thresholds.default, 0.5);
assert.deepEqual(logistic.thresholds.presets, [0.35, 0.5, 0.65]);
const [low, standard, high] = logistic.thresholds.presets.map(threshold => confusion(logistic.rows.validation, threshold));
assert.deepEqual(standard, { tp: 141, fp: 21, fn: 245, tn: 604 });
assert.ok(low.tp > standard.tp && standard.tp > high.tp);
assert.ok(low.fp > standard.fp && standard.fp > high.fp);

const practiceBudget = 25;
const candidates = logistic.thresholds.presets.map((threshold, index) => ({
  threshold,
  counts: [low, standard, high][index],
}));
const accepted = candidates.filter(({ counts }) => counts.fp <= practiceBudget);
assert.deepEqual(accepted.map(({ threshold }) => threshold), [0.5, 0.65]);
const winner = accepted.reduce((best, candidate) => candidate.counts.tp > best.counts.tp ? candidate : best);
assert.equal(winner.threshold, 0.5);
const heldOut = confusion(logistic.rows.test, winner.threshold);
assert.deepEqual(heldOut, { tp: 138, fp: 27, fn: 214, tn: 557 });
assert.ok(heldOut.fp > practiceBudget);
const inboxOnly = confusion(logistic.rows.test, Infinity);
assert.equal(inboxOnly.tp, 0);
assert.equal((inboxOnly.tn / logistic.rows.test.length).toFixed(4), '0.6239');

const { tp, fp, fn, tn } = winner.counts;
assert.deepEqual([
  ((tp + tn) / logistic.rows.validation.length).toFixed(4),
  (tp / (tp + fp)).toFixed(4),
  (tp / (tp + fn)).toFixed(4),
  (fp / (fp + tn)).toFixed(4),
  (2 * tp / (2 * tp + fp + fn)).toFixed(4),
], ['0.7369', '0.8704', '0.3653', '0.0336', '0.5146']);

const ranked = logistic.rows.validation.map(row => ({ ...row, score: spamProbability(row) }));
const actualSpam = ranked.filter(row => row.y === 1);
const actualLegitimate = ranked.filter(row => row.y === 0);
let wins = 0;
let ties = 0;
for (const spam of actualSpam) {
  for (const legitimate of actualLegitimate) {
    if (spam.score > legitimate.score) wins += 1;
    if (spam.score === legitimate.score) ties += 1;
  }
}
assert.deepEqual([wins, ties], [193_544, 28_093]);
close((wins + 0.5 * ties) / (actualSpam.length * actualLegitimate.length), 0.8604787565);
const tiedScore = ranked.find(row => row.id === 'E1405').score;
const tiedRows = ranked.filter(row => row.score === tiedScore);
assert.deepEqual(tiedRows.map(({ id, y }) => [id, y]), [['E1405', 1], ['E3487', 0]]);
const highEnough = confusion(logistic.rows.validation, tiedScore);
assert.equal(highEnough.tp, actualSpam.filter(row => row.score > tiedScore).length + 1);
assert.equal(highEnough.fp, actualLegitimate.filter(row => row.score > tiedScore).length + 1);

assert.equal(tree.source_sha256, logistic.source_sha256);
assert.deepEqual(tree.features.map(({ key, column }) => [key, column]), [['x', 51], ['uppercase', 55]]);
for (const [fold, rows] of Object.entries(tree.rows)) {
  assert.deepEqual(rows.map(({ id, x, y }) => ({ id, x, y })), logistic.rows[fold]);
  assert.ok(rows.every(row => Number.isInteger(row.uppercase) && row.uppercase >= 1));
}

function checkNodeSummary(summary, rows) {
  const spam = sum(rows.map(row => row.y));
  const legitimate = rows.length - spam;
  assert.deepEqual([summary.n, summary.spam, summary.legitimate], [rows.length, spam, legitimate]);
  close(summary.impurity, 1 - (spam / rows.length) ** 2 - (legitimate / rows.length) ** 2);
}

function checkSplit(split, rows, left, right) {
  const yes = rows.filter(row => row[split.feature] <= split.threshold);
  const no = rows.filter(row => row[split.feature] > split.threshold);
  checkNodeSummary(left, yes);
  checkNodeSummary(right, no);
  close(split.threshold, (Math.max(...yes.map(row => row[split.feature]))
    + Math.min(...no.map(row => row[split.feature]))) / 2);
  const weighted = (yes.length * left.impurity + no.length * right.impurity) / rows.length;
  close(split.weightedImpurity, weighted);
  return [yes, no];
}

function checkTree(node, rows, depth, visited) {
  visited.set(node.id, { node, rows });
  checkNodeSummary(node, rows);
  close(node.score, node.spam / rows.length);
  assert.equal(node.prediction, Number(node.score >= 0.5));
  if (!node.feature) return;
  assert.ok(depth > 0);
  assert.equal(node.left.id, node.id + 'L');
  assert.equal(node.right.id, node.id + 'R');
  const [yes, no] = checkSplit(node, rows, node.left, node.right);
  close(node.gain, node.impurity - node.weightedImpurity);
  assert.ok(node.gain > 0);
  checkTree(node.left, yes, depth - 1, visited);
  checkTree(node.right, no, depth - 1, visited);
}

function findLeaf(root, row) {
  let node = root;
  while (node.feature) node = row[node.feature] <= node.threshold ? node.left : node.right;
  return node;
}

const leafScore = (root, row) => findLeaf(root, row).score;

const matrixOf = ({ tp, fp, fn, tn }) => ({ tp, fp, fn, tn });
const treeDepths = Object.keys(tree.trees).map(Number);
assert.deepEqual(treeDepths, [1, 2, 3, 4]);
const deepestNodes = new Map();
for (const depth of treeDepths) {
  const { root } = tree.trees[depth];
  checkTree(root, tree.rows.train, depth, depth === 4 ? deepestNodes : new Map());
  for (const fold of ['train', 'validation']) {
    const reported = tree.trees[depth][fold];
    assert.deepEqual(matrixOf(reported), confusion(tree.rows[fold], 0.5, row => leafScore(root, row)));
    close(reported.accuracy, (reported.tp + reported.tn) / tree.rows[fold].length);
  }
}
assert.deepEqual(tree.splitExamples.map(({ nodeId, parent }) => [nodeId, parent.n]), [['root', 2654], ['rootL', 1502]]);
for (const { nodeId, parent, candidates: splits } of tree.splitExamples) {
  const { node, rows } = deepestNodes.get(nodeId);
  checkNodeSummary(parent, rows);
  assert.equal(splits.length, 2);
  assert.equal(splits[0].feature, node.feature);
  assert.equal(splits[0].threshold, node.threshold);
  assert.ok(splits[0].gain > splits[1].gain);
  for (const split of splits) {
    checkSplit(split, rows, split.left, split.right);
    close(split.gain, parent.impurity - split.weightedImpurity);
  }
}
const bestValidationAccuracy = Math.max(...treeDepths.map(depth => tree.trees[depth].validation.accuracy));
assert.equal(tree.selectedDepth, treeDepths.find(depth => tree.trees[depth].validation.accuracy === bestValidationAccuracy));
assert.equal(tree.selectedDepth, 3);
assert.equal(tree.trees[3].validation.accuracy, tree.trees[4].validation.accuracy);
assert.ok(tree.trees[4].train.accuracy > tree.trees[3].train.accuracy);
const selectedTree = tree.trees[tree.selectedDepth].root;
const logisticTwoFeatureProbability = row => sigmoid(tree.logistic.intercept
  + tree.logistic.weights.x * row.x + tree.logistic.weights.uppercase * row.uppercase);
const logisticTreeMatrix = confusion(tree.rows.test, 0.5, logisticTwoFeatureProbability);
assert.deepEqual(matrixOf(tree.logistic.validation), confusion(tree.rows.validation, 0.5, logisticTwoFeatureProbability));
assert.deepEqual(matrixOf(tree.test.logistic), logisticTreeMatrix);
assert.deepEqual(matrixOf(tree.test.tree), confusion(tree.rows.test, 0.5, row => leafScore(selectedTree, row)));
assert.deepEqual(matrixOf(tree.test.tree), { tp: 243, fp: 55, fn: 109, tn: 529 });
assert.deepEqual(logisticTreeMatrix, { tp: 172, fp: 37, fn: 180, tn: 547 });

assert.equal(ensemble.source_sha256, tree.source_sha256);
assert.deepEqual(ensemble.features, tree.features);
assert.deepEqual(ensemble.sizes, [1, 5, 25]);
assert.equal(ensemble.threshold, 0.5);
assert.equal(ensemble.depth, tree.selectedDepth);
assert.deepEqual(ensemble.sample, ensemble.samples[0]);
const trainingIds = new Set(tree.rows.train.map(row => row.id));
const firstDraws = ensemble.sample.draws;
assert.deepEqual(firstDraws, ['E1151', 'E2917', 'E2917', 'E4513', 'E1938', 'E3343',
  'E1485', 'E3305', 'E3673', 'E1273', 'E3547', 'E3782']);
assert.equal(firstDraws.length - new Set(firstDraws).size, 1);
assert.deepEqual([ensemble.sample.uniqueCount, ensemble.sample.oobCount], [1683, 971]);
close(ensemble.sample.oobCount / ensemble.sample.drawCount, 0.36586284853052);
assert.equal(((1 - 1 / trainingIds.size) ** trainingIds.size).toFixed(3), '0.368');
assert.equal(ensemble.samples.length, 5);
for (const sample of ensemble.samples) {
  assert.equal(sample.drawCount, trainingIds.size);
  assert.equal(sample.uniqueCount + sample.oobCount, trainingIds.size);
  assert.ok(sample.draws.every(id => trainingIds.has(id)));
  assert.ok(sample.oobExamples.every(id => trainingIds.has(id) && !sample.draws.includes(id)));
}
const { bagging: baggedRoots, forest: forestRoots } = ensemble.models;
assert.equal(baggedRoots.length, ensemble.samples.length);
assert.equal(forestRoots.length, ensemble.samples.length);
function checkEnsembleNode(node, depth, eligibleCount) {
  close(node.score, node.spam / node.n);
  assert.equal(node.n, node.spam + node.legitimate);
  assert.equal(node.prediction, Number(node.score >= ensemble.threshold));
  close(node.impurity, 1 - node.score ** 2 - (1 - node.score) ** 2);
  if (!node.feature) return;
  assert.ok(depth > 0);
  assert.equal(node.eligibleFeatures.length, eligibleCount);
  assert.ok(node.eligibleFeatures.includes(node.feature));
  assert.equal(node.n, node.left.n + node.right.n);
  assert.equal(node.spam, node.left.spam + node.right.spam);
  close(node.weightedImpurity, (node.left.n * node.left.impurity + node.right.n * node.right.impurity) / node.n);
  close(node.gain, node.impurity - node.weightedImpurity);
  assert.ok(node.gain > 0);
  checkEnsembleNode(node.left, depth - 1, eligibleCount);
  checkEnsembleNode(node.right, depth - 1, eligibleCount);
}
for (const [index, bagged] of baggedRoots.entries()) {
  const forest = forestRoots[index];
  assert.deepEqual([bagged.n, bagged.spam, bagged.legitimate], [forest.n, forest.spam, forest.legitimate]);
  assert.equal(bagged.n, ensemble.samples[index].drawCount);
  checkEnsembleNode(bagged, ensemble.depth, 2);
  checkEnsembleNode(forest, ensemble.depth, 1);
}
assert.deepEqual([baggedRoots[1].feature, baggedRoots[1].threshold, baggedRoots[1].eligibleFeatures],
  ['x', 0.0785, ['x', 'uppercase']]);
assert.deepEqual([forestRoots[1].feature, forestRoots[1].threshold, forestRoots[1].eligibleFeatures],
  ['uppercase', 18.5, ['uppercase']]);
const validationRowsById = new Map(tree.rows.validation.map(row => [row.id, row]));
assert.equal(new Set(ensemble.examples).size, ensemble.examples.length);
for (const id of ensemble.examples) {
  const row = validationRowsById.get(id);
  assert.ok(row);
  for (const [mode, roots] of Object.entries(ensemble.models)) {
    const counts = ensemble.leafCounts[mode][id];
    const probabilities = ensemble.probabilities[mode][id];
    assert.equal(counts.length, ensemble.sizes.at(-1));
    assert.equal(probabilities.length, counts.length);
    for (const [index, [spam, n]] of counts.entries()) {
      assert.ok(Number.isInteger(spam) && Number.isInteger(n) && 0 <= spam && spam <= n && n > 0);
      close(probabilities[index], spam / n);
      if (index >= roots.length) continue;
      const leaf = findLeaf(roots[index], row);
      assert.deepEqual([spam, n], [leaf.spam, leaf.n]);
    }
  }
}
assert.deepEqual(ensemble.votingCase, { id: 'E196', mode: 'bagging', count: 5 });
assert.deepEqual(validationRowsById.get('E196'), { id: 'E196', x: 0.294, uppercase: 11, y: 1 });
assert.deepEqual(ensemble.leafCounts.bagging.E196.slice(0, 5), [[93, 157], [84, 159], [117, 361], [58, 205], [77, 146]]);
const votingScores = ensemble.probabilities.bagging.E196.slice(0, ensemble.votingCase.count);
assert.equal(votingScores.filter(score => score >= ensemble.threshold).length, 3);
assert.equal((sum(votingScores) / votingScores.length).toFixed(4), '0.4510');
assert.deepEqual(ensemble.validation.single, tree.trees[ensemble.depth].validation);
for (const mode of Object.keys(ensemble.models)) {
  for (const size of ensemble.sizes) {
    const metrics = ensemble.validation[mode][size];
    assert.equal(metrics.tp + metrics.fn, 386);
    assert.equal(metrics.tn + metrics.fp, 625);
    close(metrics.accuracy, (metrics.tp + metrics.tn) / tree.rows.validation.length);
    if (size <= ensemble.models[mode].length) {
      const visibleRoots = ensemble.models[mode].slice(0, size);
      assert.deepEqual(matrixOf(metrics), confusion(tree.rows.validation, ensemble.threshold,
        row => sum(visibleRoots.map(root => leafScore(root, row))) / size));
    }
  }
}
const bestForestAccuracy = Math.max(...ensemble.sizes.map(size => ensemble.validation.forest[size].accuracy));
assert.equal(ensemble.selectedSize, ensemble.sizes.find(size => ensemble.validation.forest[size].accuracy === bestForestAccuracy));
assert.equal(ensemble.selectedSize, 25);
assert.deepEqual(ensemble.test.single, tree.test.tree);
assert.deepEqual(matrixOf(ensemble.test.bagging), { tp: 230, fp: 35, fn: 122, tn: 549 });
assert.deepEqual(matrixOf(ensemble.test.forest), { tp: 230, fp: 39, fn: 122, tn: 545 });
for (const model of Object.values(ensemble.test)) {
  close(model.accuracy, (model.tp + model.tn) / tree.rows.test.length);
}

assert.equal(boosting.source_sha256, tree.source_sha256);
assert.deepEqual(boosting.features, tree.features.map(feature => feature.key));
assert.equal(boosting.depth, 1);
assert.equal(boosting.threshold, ensemble.threshold);
assert.equal(boosting.exampleIds[0], ensemble.votingCase.id);
assert.deepEqual(new Set(boosting.exampleIds), new Set(ensemble.examples));
assert.deepEqual(boosting.comparison, { size: ensemble.selectedSize, ...ensemble.test });
assert.equal(boosting.baseline.n, tree.rows.train.length);
assert.equal(boosting.baseline.spam, sum(tree.rows.train.map(row => row.y)));
close(boosting.baseline.probability, boosting.baseline.spam / boosting.baseline.n);
close(boosting.baseline.score, Math.log(boosting.baseline.spam / (boosting.baseline.n - boosting.baseline.spam)));

const initialScores = rows => rows.map(() => boosting.baseline.score);
function boostLoss(rows, scores) {
  return sum(rows.map((row, index) => {
    const probability = sigmoid(scores[index]);
    return -Math.log(row.y ? probability : 1 - probability);
  })) / rows.length;
}
function moveScores(rows, scores, node, rate) {
  return rows.map((row, index) => scores[index] + rate * findLeaf(node, row).correction);
}
function checkResidualStats(node, points) {
  const n = points.length;
  const spam = sum(points.map(point => point.row.y));
  assert.deepEqual([node.n, node.spam, node.legitimate], [n, spam, n - spam]);
  const total = sum(points.map(point => point.residual));
  const curvature = sum(points.map(({ probability: p }) => p * (1 - p)));
  close(node.residualSum, total);
  close(node.curvature, curvature);
  close(node.sse, sum(points.map(point => (point.residual - total / n) ** 2)));
  if (node.feature) return;
  close(node.correction, total / curvature);
  assert.ok(node.sampleIds.every(id => points.some(point => point.row.id === id)));
}

const { train: boostTrain, validation: boostValidation, test: boostTest } = tree.rows;
assert.deepEqual(boosting.learningRates, [0.05, 0.15, 0.5]);
assert.deepEqual(boosting.checkpoints, [1, 3, 5, 10, 20, 40, 80]);
assert.equal(boosting.defaultRate, 0.5);
const boostTrainingIndices = new Map(boostTrain.map((row, i) => [row.id, i]));
const boostValidationIndices = new Map(boostValidation.map((row, i) => [row.id, i]));
close(boostLoss(boostTrain, initialScores(boostTrain)), boosting.baselineLoss.training);
close(boostLoss(boostValidation, initialScores(boostValidation)), boosting.baselineLoss.validation);
for (const rate of boosting.learningRates) {
  const run = boosting.runs[rate];
  assert.equal(run.rounds.length, boosting.checkpoints.at(-1));
  const bestCheckpoint = boosting.checkpoints.reduce((best, current) => (
    run.rounds[current - 1].validationLoss < run.rounds[best - 1].validationLoss ? current : best
  ));
  assert.equal(run.selectedRound, bestCheckpoint);
  let boostTrainingScores = initialScores(boostTrain);
  let boostValidationScores = initialScores(boostValidation);
  let boostTestScores = initialScores(boostTest);
  for (const [index, round] of run.rounds.entries()) {
    assert.equal(round.round, index + 1);
    const node = round.tree;
    const points = boostTrain.map((row, i) => {
      const probability = sigmoid(boostTrainingScores[i]);
      return { row, probability, residual: row.y - probability };
    });
    checkResidualStats(node, points);
    assert.deepEqual(node.candidates.map(candidate => candidate.feature), boosting.features);
    for (const candidate of node.candidates) {
      const left = points.filter(({ row }) => row[candidate.feature] <= candidate.threshold);
      const right = points.filter(({ row }) => row[candidate.feature] > candidate.threshold);
      assert.deepEqual([left.length, right.length], [candidate.leftN, candidate.rightN]);
      close(candidate.threshold, (Math.max(...left.map(({ row }) => row[candidate.feature]))
        + Math.min(...right.map(({ row }) => row[candidate.feature]))) / 2);
      const childSse = [left, right].reduce((sse, group) => {
        const mean = sum(group.map(point => point.residual)) / group.length;
        return sse + sum(group.map(point => (point.residual - mean) ** 2));
      }, 0);
      close(candidate.childSse, childSse);
      close(candidate.gain, node.sse - childSse);
    }
    const chosen = node.candidates.find(candidate => candidate.feature === node.feature);
    assert.equal(node.threshold, chosen.threshold);
    close(chosen.childSse, Math.min(...node.candidates.map(candidate => candidate.childSse)));
    checkResidualStats(node.left, points.filter(({ row }) => row[node.feature] <= node.threshold));
    checkResidualStats(node.right, points.filter(({ row }) => row[node.feature] > node.threshold));
    close(node.childSse, node.left.sse + node.right.sse);
    close(node.weightedChildMse, node.childSse / node.n);
    close(node.gain, node.sse - node.childSse);

    for (const id of boosting.trainingExampleIds) {
      const i = boostTrainingIndices.get(id);
      const worked = round.trainingExamples[id];
      close(worked.beforeScore, boostTrainingScores[i]);
      close(worked.beforeProbability, points[i].probability);
      close(worked.residual, points[i].residual);
      assert.equal(worked.leafId, findLeaf(node, boostTrain[i]).id);
    }
    for (const id of boosting.exampleIds) {
      const i = boostValidationIndices.get(id);
      const worked = round.examples[id];
      const leaf = findLeaf(node, boostValidation[i]);
      close(worked.beforeScore, boostValidationScores[i]);
      close(worked.beforeProbability, sigmoid(worked.beforeScore));
      assert.equal(worked.leafId, leaf.id);
      close(worked.correction, leaf.correction);
      close(worked.step, rate * leaf.correction);
      close(worked.afterScore, boostValidationScores[i] + worked.step);
      close(worked.afterProbability, sigmoid(worked.afterScore));
    }
    boostTrainingScores = moveScores(boostTrain, boostTrainingScores, node, rate);
    boostValidationScores = moveScores(boostValidation, boostValidationScores, node, rate);
    close(round.trainingLoss, boostLoss(boostTrain, boostTrainingScores));
    close(round.validationLoss, boostLoss(boostValidation, boostValidationScores));
    if (round.round <= run.selectedRound) boostTestScores = moveScores(boostTest, boostTestScores, node, rate);
  }
  const testScoresById = new Map(boostTest.map((row, index) => [row.id, boostTestScores[index]]));
  assert.deepEqual(matrixOf(run.test), confusion(boostTest, boosting.threshold, row => sigmoid(testScoresById.get(row.id))));
  close(run.test.accuracy, (run.test.tp + run.test.tn) / boostTest.length);
  close(run.test.logLoss, boostLoss(boostTest, boostTestScores));
}
const openingRun = boosting.runs[boosting.defaultRate];
const firstBoostTree = openingRun.rounds[0].tree;
assert.deepEqual([firstBoostTree.feature, firstBoostTree.threshold], ['x', 0.0785]);
assert.equal(firstBoostTree.right.correction.toFixed(6), '1.290942');
const openingProbabilities = openingRun.rounds.slice(0, 5).map(round => round.examples.E196.afterProbability);
assert.deepEqual(openingProbabilities.map(p => p.toFixed(4)), ['0.5649', '0.4644', '0.4188', '0.4614', '0.5070']);
assert.deepEqual(openingProbabilities.map(p => p >= boosting.threshold), [true, false, false, false, true]);
assert.equal(openingRun.selectedRound, 20);
assert.ok(openingRun.rounds[19].validationLoss < openingRun.rounds[39].validationLoss);
assert.ok(openingRun.rounds[39].validationLoss < openingRun.rounds[79].validationLoss);
assert.ok(openingRun.rounds[19].trainingLoss > openingRun.rounds[79].trainingLoss);
assert.deepEqual(matrixOf(openingRun.test), { tp: 244, fp: 51, fn: 108, tn: 533 });

assert.equal(xgboost.source_sha256, tree.source_sha256);
assert.deepEqual(xgboost.baseline, boosting.baseline);
assert.deepEqual(xgboost.features, boosting.features);
assert.equal(xgboost.depth, boosting.depth);
assert.equal(xgboost.rate, boosting.defaultRate);
assert.equal(xgboost.threshold, boosting.threshold);
assert.equal(xgboost.treeMethod, 'exact');
assert.deepEqual(xgboost.exampleIds, boosting.exampleIds);
assert.deepEqual(xgboost.checkpoints, boosting.checkpoints);
assert.equal(xgboost.comparison.selectedRound, openingRun.selectedRound);
assert.deepEqual(xgboost.comparison.test, openingRun.test);
assert.ok(xgboost.presets[xgboost.defaultPreset]);

function checkInitialSums(stats, rows) {
  const probability = xgboost.baseline.probability;
  const spam = sum(rows.map(row => row.y));
  assert.equal(stats.n, rows.length);
  assert.equal(stats.spam, spam);
  close(stats.G, rows.length * probability - spam);
  close(stats.H, rows.length * probability * (1 - probability));
}
const { workedSplit } = xgboost;
checkInitialSums(workedSplit.parent, boostTrain);
assert.deepEqual(workedSplit.candidates.map(({ feature, threshold }) => [feature, threshold]),
  firstBoostTree.candidates.map(({ feature, threshold }) => [feature, threshold]));
for (const [i, candidate] of workedSplit.candidates.entries()) {
  close(candidate.sseGain, firstBoostTree.candidates[i].gain);
  checkInitialSums(candidate.left, boostTrain.filter(row => row[candidate.feature] <= candidate.threshold));
  checkInitialSums(candidate.right, boostTrain.filter(row => row[candidate.feature] > candidate.threshold));
}
const exclamationCut = workedSplit.candidates[0];
const leafScoreAt = (node, penalty) => node.G ** 2 / (node.H + penalty);
const gainAt = (candidate, lambda, gamma) => 0.5 * (leafScoreAt(candidate.left, lambda) +
  leafScoreAt(candidate.right, lambda) - leafScoreAt(workedSplit.parent, lambda)) - gamma;
assert.equal(gainAt(exclamationCut, 0, 0).toFixed(2), '408.75');
assert.equal(gainAt(exclamationCut, 0, 420).toFixed(2), '-11.25');
assert.ok(gainAt(exclamationCut, 200, 0) < gainAt(exclamationCut, 0, 0));
assert.deepEqual([0, 200].map(lambda => {
  const correction = -exclamationCut.right.G / (exclamationCut.right.H + lambda);
  return sigmoid(xgboost.baseline.score + xgboost.rate * correction).toFixed(4);
}), ['0.5649', '0.4977']);

const asFloat = Math.fround;
const nativeClose = (actual, expected, precision = 5e-6) =>
  assert.ok(Math.abs(actual - expected) < precision, `${actual} differs from native XGBoost ${expected}`);
function nativeLeaf(node, row) {
  if (!node.feature) return node;
  return asFloat(row[node.feature]) < asFloat(node.threshold) ? node.left : node.right;
}
const nativeAdvance = (rows, scores, node) => rows.map((row, i) => asFloat(scores[i] + asFloat(nativeLeaf(node, row).step)));
let splitPenaltyStopped = false;
for (const id of xgboost.presetOrder) {
  const preset = xgboost.presets[id];
  assert.equal(preset.rounds.length, xgboost.checkpoints.at(-1));
  const bestCheckpoint = xgboost.checkpoints.reduce((best, current) => (
    preset.rounds[current - 1].validationLoss < preset.rounds[best - 1].validationLoss ? current : best
  ));
  assert.equal(preset.selectedRound, bestCheckpoint);
  let nativeTraining = boostTrain.map(() => asFloat(xgboost.baseline.score));
  let nativeValidation = boostValidation.map(() => asFloat(xgboost.baseline.score));
  let nativeTest = boostTest.map(() => asFloat(xgboost.baseline.score));
  for (const [i, round] of preset.rounds.entries()) {
    const node = round.tree;
    assert.equal(round.round, i + 1);
    assert.equal(node.n, boostTrain.length);
    assert.equal(node.spam, xgboost.baseline.spam);
    assert.equal(node.legitimate, node.n - node.spam);
    if (node.feature) {
      assert.ok(xgboost.features.includes(node.feature));
      assert.equal(node.operator, '<');
      assert.ok(node.left && node.right && !node.left.feature && !node.right.feature);
      const left = boostTrain.filter(row => nativeLeaf(node, row) === node.left);
      const leftSpam = sum(left.map(row => row.y));
      assert.deepEqual([node.left.n, node.left.spam, node.left.legitimate], [left.length, leftSpam, left.length - leftSpam]);
      assert.deepEqual([node.right.n, node.right.spam, node.right.legitimate],
        [node.n - left.length, node.spam - leftSpam, node.legitimate - (left.length - leftSpam)]);
    } else if (preset.gamma > 0) splitPenaltyStopped = true;
    for (const exampleId of xgboost.exampleIds) {
      const index = boostValidationIndices.get(exampleId);
      const trace = round.examples[exampleId];
      const leaf = nativeLeaf(node, boostValidation[index]);
      assert.equal(trace.leafId, leaf.id);
      nativeClose(trace.step, leaf.step);
      nativeClose(trace.beforeScore, nativeValidation[index]);
      nativeClose(trace.beforeProbability, sigmoid(nativeValidation[index]));
      nativeClose(trace.afterScore, asFloat(nativeValidation[index] + asFloat(leaf.step)));
      nativeClose(trace.afterProbability, sigmoid(trace.afterScore));
    }
    nativeTraining = nativeAdvance(boostTrain, nativeTraining, node);
    nativeValidation = nativeAdvance(boostValidation, nativeValidation, node);
    nativeClose(round.trainingLoss, boostLoss(boostTrain, nativeTraining));
    nativeClose(round.validationLoss, boostLoss(boostValidation, nativeValidation));
    if (round.round <= preset.selectedRound) nativeTest = nativeAdvance(boostTest, nativeTest, node);
  }
  const nativeTestById = new Map(boostTest.map((row, i) => [row.id, nativeTest[i]]));
  assert.deepEqual(matrixOf(preset.test), confusion(boostTest, xgboost.threshold, row => asFloat(sigmoid(nativeTestById.get(row.id)))));
  close(preset.test.accuracy, (preset.test.tp + preset.test.tn) / boostTest.length);
  nativeClose(preset.test.logLoss, boostLoss(boostTest, nativeTest));
}
assert.ok(splitPenaltyStopped);
nativeClose(xgboost.presets['no-penalty'].rounds[0].examples.E196.afterProbability, openingProbabilities[0]);
const xgboostWinner = xgboost.presetOrder.map(id => {
  const { rounds, selectedRound } = xgboost.presets[id];
  return { preset: id, round: selectedRound, loss: rounds[selectedRound - 1].validationLoss };
}).sort((a, b) => a.loss - b.loss || a.round - b.round)[0];
assert.deepEqual(xgboost.winner, { preset: xgboostWinner.preset, round: xgboostWinner.round });

assert.equal(crossValidation.source_sha256, tree.source_sha256);
assert.deepEqual(crossValidation.features, xgboost.features);
assert.equal(crossValidation.threshold, 0.5);
const developmentRows = [...tree.rows.train, ...tree.rows.validation];
const developmentById = new Map(developmentRows.map(row => [row.id, row]));
const benchmarkRows = tree.rows.test;
const benchmarkIds = new Set(benchmarkRows.map(row => row.id));
const benchmarkSpam = sum(benchmarkRows.map(row => row.y));
assert.equal(crossValidation.developmentCount, developmentRows.length);
assert.equal(crossValidation.benchmarkCount, benchmarkRows.length);
assert.equal(crossValidation.folds.length, 5);
assert.equal(crossValidation.scalers.length, crossValidation.folds.length);
const validationIds = crossValidation.folds.flatMap(fold => fold.validationIds);
assert.equal(validationIds.length, developmentRows.length);
assert.deepEqual(new Set(validationIds), new Set(developmentById.keys()));
assert.ok(validationIds.every(id => !benchmarkIds.has(id)));
assert.deepEqual(crossValidation.folds.map(fold => fold.validationSpam), [293, 292, 292, 292, 292]);

function checkFittedScaler(scaler, trainingRows) {
  crossValidation.features.forEach((feature, i) => {
    const values = trainingRows.map(row => row[feature]);
    const mean = sum(values) / values.length;
    const variance = sum(values.map(value => (value - mean) ** 2)) / values.length;
    close(scaler.mean[i], mean);
    close(scaler.scale[i], Math.sqrt(variance));
  });
}

checkFittedScaler(crossValidation.developmentScaler, developmentRows);
for (const [i, fold] of crossValidation.folds.entries()) {
  const validation = new Set(fold.validationIds);
  const training = developmentRows.filter(row => !validation.has(row.id));
  assert.equal(fold.id, i + 1);
  assert.equal(fold.validationCount, 733);
  assert.equal(fold.trainCount, 2932);
  assert.equal(validation.size, fold.validationCount);
  assert.equal(training.length, fold.trainCount);
  assert.equal(sum(fold.validationIds.map(id => developmentById.get(id).y)), fold.validationSpam);
  assert.equal(sum(training.map(row => row.y)), fold.trainSpam);
  assert.equal(new Set(fold.exampleIds).size, 3);
  assert.ok(fold.exampleIds.every(id => validation.has(id)));
  checkFittedScaler(crossValidation.scalers[i], training);
}
assert.equal(crossValidation.focalId, 'E196');
assert.equal(crossValidation.focalFold, 2);
assert.deepEqual(crossValidation.folds.filter(fold => fold.validationIds.includes('E196')).map(fold => fold.id), [2]);
assert.ok(crossValidation.folds[1].exampleIds.includes('E196'));
assert.deepEqual(crossValidation.families.map(family => family.id), ['logistic', 'tree', 'bagging', 'forest', 'boosting', 'xgboost']);

function checkConfusionTotals(score, n, spam) {
  assert.ok(Object.values(matrixOf(score)).every(cell => Number.isInteger(cell) && cell >= 0));
  assert.equal(score.tp + score.fn, spam);
  assert.equal(score.fp + score.tn, n - spam);
  close(score.accuracy, (score.tp + score.tn) / n);
  assert.ok(Number.isFinite(score.logLoss) && score.logLoss >= 0);
}

const bestCandidates = [];
for (const family of crossValidation.families) {
  assert.equal(new Set(family.candidates.map(candidate => candidate.id)).size, 3);
  for (const candidate of family.candidates) {
    assert.equal(candidate.folds.length, crossValidation.folds.length);
    const losses = candidate.folds.map(fold => fold.logLoss);
    const mean = sum(losses) / losses.length;
    close(candidate.meanLogLoss, mean);
    close(candidate.stdLogLoss, Math.sqrt(sum(losses.map(loss => (loss - mean) ** 2)) / losses.length));
    for (const [i, result] of candidate.folds.entries()) {
      const fold = crossValidation.folds[i];
      checkConfusionTotals(result, fold.validationCount, fold.validationSpam);
      assert.deepEqual(Object.keys(result.examples), fold.exampleIds);
      assert.ok(Object.values(result.examples).every(probability => probability >= 0 && probability <= 1));
    }
    assert.deepEqual(candidate.folds.flatMap((fold, i) => 'E196' in fold.examples ? [i + 1] : []), [2]);
  }
  const best = [...family.candidates].sort((a, b) => a.meanLogLoss - b.meanLogLoss)[0];
  assert.equal(family.bestId, best.id);
  checkConfusionTotals(family.benchmark, benchmarkRows.length, benchmarkSpam);
  bestCandidates.push({ familyId: family.id, candidate: best, benchmark: family.benchmark });
}
const cvWinner = bestCandidates.sort((a, b) => a.candidate.meanLogLoss - b.candidate.meanLogLoss)[0];
assert.deepEqual(crossValidation.winner, { familyId: cvWinner.familyId, candidateId: cvWinner.candidate.id });
assert.deepEqual(crossValidation.winner, { familyId: 'forest', candidateId: 'forest-depth-6' });
assert.equal(cvWinner.candidate.folds[1].examples.E196.toFixed(6), '0.380345');
assert.deepEqual(matrixOf(cvWinner.benchmark), { tp: 244, fp: 42, fn: 108, tn: 542 });
const depthCandidates = crossValidation.families.find(family => family.id === 'tree').candidates;
assert.deepEqual(depthCandidates.map(candidate => candidate.params.max_depth), [1, 3, 6]);
assert.equal(depthCandidates[1].folds[1].examples.E196.toFixed(6), '0.565421');
assert.ok(depthCandidates[1].meanLogLoss < depthCandidates[0].meanLogLoss);
assert.ok(depthCandidates[1].meanLogLoss < depthCandidates[2].meanLogLoss);

assert.equal(clustering.source_sha256, tree.source_sha256);
assert.deepEqual(clustering.features, crossValidation.features);
assert.deepEqual(clustering.fitRowIds, [...developmentById.keys()]);
assert.equal(clustering.fitRowIds.length, 3665);
assert.ok(clustering.fitRowIds.every(id => !benchmarkIds.has(id)));
assert.equal(clustering.focalId, 'E196');
assert.equal(clustering.outlierId, 'E1754');
assert.equal(developmentById.get(clustering.outlierId).uppercase, 9989);
assert.deepEqual(clustering.ks, [2, 3, 4, 5]);
assert.deepEqual(clustering.modes.map(mode => mode.id), ['raw', 'standardized', 'log-standardized']);

const pointFor = id => clustering.features.map(feature => developmentById.get(id)[feature]);
const pointAverage = points => [0, 1].map(axis => sum(points.map(point => point[axis])) / points.length);
const squaredDistance = (point, center) => (point[0] - center[0]) ** 2 + (point[1] - center[1]) ** 2;
const nearestCenter = distances => distances.indexOf(Math.min(...distances));
const { demo } = clustering;
assert.equal(demo.mode, 'raw');
assert.equal(demo.rowIds.length, 8);
assert.equal(new Set(demo.rowIds).size, demo.rowIds.length);
assert.ok(demo.rowIds.every(id => developmentById.has(id)));
assert.deepEqual(demo.initialCenters, demo.seedIds.map(pointFor));
const demoPoints = demo.rowIds.map(pointFor);
const demoFocalIndex = demo.rowIds.indexOf(clustering.focalId);
assert.ok(demoFocalIndex >= 0);
assert.deepEqual(demo.initialCenters.map(center => squaredDistance(demoPoints[demoFocalIndex], center).toFixed(6)),
  ['49.008836', '1.256036']);
assert.deepEqual(demo.frames.map(frame => frame.assignments[demoFocalIndex]), [1, 0, 0, 0]);
let previousCenters = demo.initialCenters;
let previousAssignments = Array(demoPoints.length).fill(-1);
let previousInertia = Infinity;
for (const [index, frame] of demo.frames.entries()) {
  assert.equal(frame.iteration, index + 1);
  assert.deepEqual(frame.centers, previousCenters);
  const distances = demoPoints.map(point => frame.centers.map(center => squaredDistance(point, center)));
  const assignments = distances.map(nearestCenter);
  const updated = frame.centers.map((_, group) => pointAverage(demoPoints.filter((_, i) => assignments[i] === group)));
  assert.deepEqual(frame.assignments, assignments);
  close(frame.inertia, sum(distances.map(distance => Math.min(...distance))));
  close(frame.updatedInertia, sum(demoPoints.map((point, i) => squaredDistance(point, updated[assignments[i]]))));
  frame.updatedCenters.forEach((center, group) => center.forEach((value, axis) => close(value, updated[group][axis])));
  assert.equal(frame.changed, assignments.filter((group, i) => group !== previousAssignments[i]).length);
  assert.ok(frame.inertia <= previousInertia + 1e-8 && frame.updatedInertia <= frame.inertia + 1e-8);
  assert.equal(frame.converged, index === demo.frames.length - 1);
  previousCenters = frame.updatedCenters;
  previousAssignments = frame.assignments;
  previousInertia = frame.updatedInertia;
}
assert.deepEqual(demo.frames.at(-1).updatedCenters, demo.frames.at(-1).centers);

const fitFocalIndex = clustering.fitRowIds.indexOf(clustering.focalId);
const fitOutlierIndex = clustering.fitRowIds.indexOf(clustering.outlierId);
const rawPoints = clustering.fitRowIds.map(pointFor);
for (const mode of clustering.modes) {
  const { log1p, mean, scale } = mode.transform;
  assert.equal(log1p, mode.id === 'log-standardized');
  const transformed = rawPoints.map(point => point.map(value => log1p ? Math.log1p(value) : value));
  if (mode.id === 'raw') {
    assert.deepEqual(mean, [0, 0]);
    assert.deepEqual(scale, [1, 1]);
  } else {
    pointAverage(transformed).forEach((value, axis) => close(mean[axis], value));
    scale.forEach((value, axis) => {
      const variance = sum(transformed.map(point => (point[axis] - mean[axis]) ** 2)) / transformed.length;
      close(value, Math.sqrt(variance));
    });
  }
  const points = transformed.map(point => point.map((value, axis) => (value - mean[axis]) / scale[axis]));
  clustering.features.forEach((feature, axis) => {
    const [lower, upper] = mode.bounds.overview[feature];
    assert.ok(points.every(point => lower <= point[axis] && point[axis] <= upper));
    const [zoomLower, zoomUpper] = mode.bounds.zoom[feature];
    assert.ok(zoomLower <= points[fitFocalIndex][axis] && points[fitFocalIndex][axis] <= zoomUpper);
  });
  assert.deepEqual(mode.fits.map(fit => fit.k), clustering.ks);
  let greaterInertia = Infinity;
  for (const { k, centers, assignments, groups, inertia, silhouette, focalSilhouette } of mode.fits) {
    assert.equal(centers.length, k);
    const distances = points.map(point => centers.map(center => squaredDistance(point, center)));
    assert.deepEqual(assignments, distances.map(nearestCenter));
    close(sum(distances.map(distance => Math.min(...distance))) / inertia, 1);
    assert.ok(inertia < greaterInertia);
    assert.ok(silhouette >= -1 && silhouette <= 1);
    greaterInertia = inertia;

    const groupMeans = centers.map((_, group) => {
      const members = assignments.flatMap((assignment, i) => assignment === group ? [i] : []);
      const spam = sum(members.map(i => developmentById.get(clustering.fitRowIds[i]).y));
      assert.deepEqual(groups[group], { id: group, size: members.length, spam, legitimate: members.length - spam });
      const peers = members.filter(i => i !== fitFocalIndex);
      return sum(peers.map(i => Math.sqrt(squaredDistance(points[i], points[fitFocalIndex])))) / peers.length;
    });
    const focalGroup = assignments[fitFocalIndex];
    const neighbor = nearestCenter(groupMeans.map((distance, group) => group === focalGroup ? Infinity : distance));
    assert.equal(focalSilhouette.neighborId, neighbor);
    close(focalSilhouette.a, groupMeans[focalGroup]);
    close(focalSilhouette.b, groupMeans[neighbor]);
    close(focalSilhouette.score, (focalSilhouette.b - focalSilhouette.a) / Math.max(focalSilhouette.a, focalSilhouette.b));
  }
}

const [rawClusters, standardizedClusters, logClusters] = clustering.modes.map(mode => mode.fits[0]);
for (const fit of [rawClusters, standardizedClusters]) {
  assert.equal(fit.groups[fit.assignments[fitOutlierIndex]].size, 1);
  assert.equal(fit.groups[fit.assignments[fitFocalIndex]].size, 3664);
  assert.ok(fit.silhouette > 0.98);
}
assert.deepEqual(logClusters.groups.map(({ size, spam, legitimate }) => [size, spam, legitimate]),
  [[2680, 601, 2079], [985, 860, 125]]);
assert.equal(logClusters.assignments[fitFocalIndex], 0);
assert.equal(logClusters.focalSilhouette.score.toFixed(5), '0.49590');

assert.equal(pca.source_sha256, tree.source_sha256);
assert.deepEqual(pca.features, clustering.features);
assert.deepEqual(pca.fitRowIds, clustering.fitRowIds);
assert.equal(pca.fitRowIds.length, 3665);
assert.ok(pca.fitRowIds.every(id => !benchmarkIds.has(id)));
assert.equal(pca.focalId, 'E196');
assert.equal(pca.outlierId, clustering.outlierId);
assert.deepEqual(pca.exampleIds.slice(0, 3), ['E196', 'E2008', 'E1754']);
assert.equal(new Set(pca.exampleIds).size, pca.exampleIds.length);
assert.deepEqual(pca.modes.map(mode => mode.id), clustering.modes.map(mode => mode.id));

const dot = ([x, y], [u, v]) => x * u + y * v;
for (const [index, mode] of pca.modes.entries()) {
  assert.deepEqual(mode.transform, clustering.modes[index].transform);
  assert.deepEqual(mode.bounds, clustering.modes[index].bounds);
  const { log1p, mean, scale } = mode.transform;
  const points = rawPoints.map(point => point.map((value, axis) =>
    ((log1p ? Math.log1p(value) : value) - mean[axis]) / scale[axis]));
  pointAverage(points).forEach((value, axis) => close(mode.mean[axis], value));
  const centered = points.map(point => point.map((value, axis) => value - mode.mean[axis]));
  const covariance = [0, 1].map(i => [0, 1].map(j =>
    sum(centered.map(point => point[i] * point[j])) / (points.length - 1)));
  const [[a, b], [, c]] = covariance;
  covariance.forEach((row, i) => row.forEach((value, j) => close(mode.covariance[i][j], value)));
  const largest = (a + c + Math.hypot(a - c, 2 * b)) / 2;
  const smallest = (a * c - b * b) / largest;
  [largest, smallest].forEach((value, i) => close(mode.variances[i], value));
  mode.variances.forEach((value, i) => close(mode.ratios[i], value / (a + c)));

  const [firstAxis, secondAxis] = mode.components;
  close(dot(firstAxis, secondAxis), 0);
  assert.ok(firstAxis[0] >= 0);
  close(secondAxis[0], firstAxis[1]);
  close(secondAxis[1], -firstAxis[0]);
  mode.components.forEach((axis, i) => {
    close(dot(axis, axis), 1);
    close(mode.angles[i], Math.atan2(axis[1], axis[0]) * 180 / Math.PI);
    covariance.forEach((row, j) => close(dot(row, axis), mode.variances[i] * axis[j]));
    close(sum(centered.map(point => dot(point, axis) ** 2)) / (points.length - 1), mode.variances[i]);
  });
  for (const angle of [-90, -45, 0, 30, 45, 60, 90]) {
    const radians = angle * Math.PI / 180;
    const axis = [Math.cos(radians), Math.sin(radians)];
    const projectedVariance = sum(centered.map(point => dot(point, axis) ** 2)) / (points.length - 1);
    close(projectedVariance, dot(axis, covariance.map(row => dot(row, axis))));
    assert.ok(projectedVariance <= largest + 1e-8);
  }

  assert.deepEqual(Object.keys(mode.examples), pca.exampleIds);
  for (const [id, example] of Object.entries(mode.examples)) {
    const rowIndex = pca.fitRowIds.indexOf(id);
    assert.ok(rowIndex >= 0);
    points[rowIndex].forEach((value, i) => close(example.coordinates[i], value));
    const z = centered[rowIndex];
    z.forEach((value, i) => close(example.centered[i], value));
    const scores = mode.components.map(axis => dot(z, axis));
    scores.forEach((value, i) => close(example.scores[i], value));
    const projection = mode.mean.map((value, i) => value + scores[0] * firstAxis[i]);
    projection.forEach((value, i) => close(example.projection[i], value));
    close(example.reconstructionErrorSquared, squaredDistance(points[rowIndex], projection));
    close(example.reconstructionErrorSquared, scores[1] ** 2);
  }
}
const [rawPca, standardizedPca, logPca] = pca.modes;
assert.equal((100 * rawPca.ratios[0]).toFixed(3), '99.998');
assert.equal((100 * standardizedPca.ratios[0]).toFixed(2), '53.49');
assert.equal((100 * logPca.ratios[0]).toFixed(2), '64.24');
const { E196: pcaFocal, E2008: nearbyOnPc1 } = logPca.examples;
assert.equal(pcaFocal.scores[0].toFixed(6), '-0.033493');
assert.equal(pcaFocal.reconstructionErrorSquared.toFixed(6), '0.166724');
assert.equal(Math.sqrt(squaredDistance(pcaFocal.coordinates, nearbyOnPc1.coordinates)).toFixed(6), '1.217328');
assert.equal(Math.abs(pcaFocal.scores[0] - nearbyOnPc1.scores[0]).toFixed(6), '0.003008');
assert.notEqual(developmentById.get('E196').y, developmentById.get('E2008').y);

const apacheCorpus = 'https://spamassassin.apache.org/old/publiccorpus/';
assert.equal(nlp.sourceNotesUrl, apacheCorpus + 'readme.html');
assert.deepEqual(nlp.sources, [
  { id: 'spam', url: apacheCorpus + '20030228_spam.tar.bz2',
    sha256: 'c08debc32413804949a866be45ef78195cec2cbafd1da744ed76cdb860589743' },
  { id: 'easy-ham', url: apacheCorpus + '20030228_easy_ham.tar.bz2',
    sha256: '2b7b65904bcfcc31d2b5f51946f2d261370b257402cbbd62930b46ab83367438' }
]);
assert.deepEqual(nlp.documents.map(doc => [doc.id, doc.role, doc.label]), [
  ['M01', 'train', 'Spam'], ['M02', 'train', 'Legitimate'], ['M03', 'train', 'Spam'],
  ['M04', 'train', 'Legitimate'], ['M05', 'heldout', 'Legitimate']
]);
assert.equal(new Set(nlp.documents.map(doc => doc.member)).size, nlp.documents.length);
const termsByDocument = new Map();
for (const doc of nlp.documents) {
  const folder = doc.label === 'Spam' ? 'spam' : 'easy_ham';
  assert.equal(doc.sourceId, folder.replace('_', '-'));
  assert.match(doc.member, new RegExp(`^${folder}/\\d{5}\\.[a-f0-9]{32}$`));
  assert.equal(doc.text.trim(), doc.text);
  assert.match(doc.text, /^[a-zA-Z !',.]+$/);
  assert.doesNotMatch(doc.text, /\b(?:[a-z]+\.)+(?:com|org|net|edu|gov|io)\b/i);
  assert.ok(doc.text.split(/\s+/).length <= 12);
  // All reviewed excerpts use ASCII so lowercase and source offsets stay aligned.
  const offsets = [...doc.text.matchAll(/\b\w\w+\b/g)].map(({ 0: word, index }) =>
    ({ value: word.toLowerCase(), start: index, end: index + word.length }));
  assert.deepEqual(doc.tokens, offsets);
  const counts = new Map();
  for (const token of offsets) counts.set(token.value, (counts.get(token.value) ?? 0) + 1);
  termsByDocument.set(doc.id, counts);
}
const trainTermCounts = nlp.documents.filter(doc => doc.role === 'train').map(doc => termsByDocument.get(doc.id));
assert.equal(nlp.trainingCount, trainTermCounts.length);
const vocabulary = [...new Set(trainTermCounts.flatMap(counts => [...counts.keys()]))].sort();
assert.equal(vocabulary.length, 27);
assert.deepEqual(nlp.vocabulary, vocabulary);
const frequency = vocabulary.map(term => trainTermCounts.filter(counts => counts.has(term)).length);
assert.deepEqual(nlp.df, frequency);
assert.equal(nlp.idf.length, frequency.length);
const weightsByTerm = frequency.map(df => Math.log((1 + trainTermCounts.length) / (1 + df)) + 1);
weightsByTerm.forEach((value, i) => close(nlp.idf[i], value));
for (const doc of nlp.documents) {
  const termCounts = termsByDocument.get(doc.id);
  const counts = vocabulary.map(term => termCounts.get(term) ?? 0);
  assert.deepEqual(doc.counts, counts);
  assert.deepEqual(doc.unknown, [...termCounts.keys()].filter(term => !vocabulary.includes(term)));
  const weights = counts.map((count, i) => count * weightsByTerm[i]);
  const norm = Math.hypot(...weights);
  close(doc.l2Norm, norm);
  assert.equal(doc.weights.length, weights.length);
  assert.equal(doc.normalized.length, weights.length);
  weights.forEach((value, i) => {
    close(doc.weights[i], value);
    close(doc.normalized[i], norm ? value / norm : 0);
  });
}
assert.deepEqual(nlp.focus, { documentId: 'M01', term: 'this', comparisonTerm: 'the', heldoutId: 'M05' });
const textFocus = nlp.documents.find(doc => doc.id === nlp.focus.documentId);
const focusTermIndex = vocabulary.indexOf(nlp.focus.term);
const comparisonTermIndex = vocabulary.indexOf(nlp.focus.comparisonTerm);
assert.ok(textFocus.text.endsWith('!'));
assert.equal(textFocus.counts[focusTermIndex], 2);
assert.equal(nlp.df[focusTermIndex], 2);
assert.equal(nlp.df[comparisonTermIndex], 4);
assert.equal(nlp.idf[comparisonTermIndex], 1);
assert.equal(textFocus.weights[focusTermIndex].toFixed(4), '3.0217');
assert.equal(textFocus.normalized[focusTermIndex].toFixed(4), '0.4894');
const unseenEmail = nlp.documents.find(doc => doc.id === nlp.focus.heldoutId);
assert.deepEqual(unseenEmail.unknown, ['what', 'deal', 'with', 'all', 'latency']);
assert.deepEqual(vocabulary.filter((_, i) => unseenEmail.counts[i] > 0), ['the', 'this']);
assert.equal(sum(unseenEmail.counts), 2);

assert.equal(bayes.sklearnVersion, '1.6.1');
assert.equal(bayes.alpha, 1);
assert.equal(bayes.threshold, 0.5);
assert.deepEqual(bayes.classOrder, ['Legitimate', 'Spam']);
const { teaching, benchmark } = bayes;
const teachingTrain = nlp.documents.filter(doc => doc.role === 'train');
assert.deepEqual(teaching.trainIds, teachingTrain.map(row => row.id));
assert.equal(teaching.focusId, unseenEmail.id);
assert.equal(teaching.actual, unseenEmail.label);
assert.deepEqual(teaching.vocabulary, vocabulary);
const teachingGroups = bayes.classOrder.map(label => teachingTrain.filter(doc => doc.label === label));
assert.deepEqual(teaching.classDocumentCounts, teachingGroups.map(group => group.length));
for (const [mode, key] of [['counts', 'counts'], ['tfidf', 'normalized']]) {
  const model = teaching.modes[mode];
  const features = unseenEmail[key];
  assert.equal(model.features.length, vocabulary.length);
  model.features.forEach((value, i) => close(value, features[i]));
  const masses = teachingGroups.map(group => vocabulary.map((_, i) => sum(group.map(doc => doc[key][i]))));
  const totals = masses.map(sum);
  const priors = teachingGroups.map(group => group.length / teachingTrain.length);
  const likelihoods = masses.map((row, c) => row.map(mass => (mass + 1) / (totals[c] + vocabulary.length)));
  const logScores = likelihoods.map((row, c) => Math.log(priors[c]) + sum(row.map((p, i) => features[i] * Math.log(p))));
  bayes.classOrder.forEach((_, c) => {
    close(model.priors[c], priors[c]);
    close(model.classMass[c], totals[c]);
    close(model.classLogScores[c], logScores[c]);
    assert.equal(model.featureMass[c].length, vocabulary.length);
    assert.equal(model.likelihoods[c].length, vocabulary.length);
    for (let i = 0; i < vocabulary.length; i++) {
      close(model.featureMass[c][i], masses[c][i]);
      close(model.likelihoods[c][i], likelihoods[c][i]);
    }
  });
  const used = vocabulary.filter((_, i) => features[i] !== 0);
  assert.deepEqual(model.contributions.map(term => term.term), used);
  for (const term of model.contributions) {
    const i = vocabulary.indexOf(term.term);
    close(term.feature, features[i]);
    close(term.logOdds, features[i] * Math.log(likelihoods[1][i] / likelihoods[0][i]));
    bayes.classOrder.forEach((_, c) => {
      close(term.likelihoods[c], likelihoods[c][i]);
      close(term.classLogTerms[c], features[i] * Math.log(likelihoods[c][i]));
    });
  }
  const odds = logScores[1] - logScores[0];
  close(model.logOdds, odds);
  close(model.logOdds, Math.log(priors[1] / priors[0]) + sum(model.contributions.map(term => term.logOdds)));
  close(model.spamScore, 1 / (1 + Math.exp(-odds)));
  assert.equal(model.prediction, 'Spam');
}
assert.deepEqual(teaching.modes.counts.classMass, [15, 21]);
assert.equal(teaching.modes.counts.spamScore.toFixed(4), '0.5345');
assert.equal(teaching.modes.tfidf.spamScore.toFixed(4), '0.5115');
assert.ok(teaching.modes.counts.contributions[0].logOdds < 0);
assert.ok(teaching.modes.counts.contributions[1].logOdds > 0);

// The embedded benchmark contains source identifiers, aggregate counts and metrics only.
assert.deepEqual(Object.keys(benchmark).sort(),
  ['cleaning', 'modes', 'sources', 'split', 'splitSeed', 'splitSha256', 'testFraction', 'vocabularySize'].sort());
assert.deepEqual(benchmark.sources, nlp.sources);
assert.equal(benchmark.splitSeed, 16);
assert.equal(benchmark.testFraction, 0.25);
assert.equal(benchmark.splitSha256, 'ecf1495391b61361f56e0af241f0900b5cdbb327151df16cc34462fa3f348929');
assert.equal(benchmark.vocabularySize, 33124);
assert.deepEqual(benchmark.cleaning, { archiveMessages: 3000, unusableBodies: 214, teachingMessages: 5,
  teachingCopies: 0, duplicates: 51, conflictingLabels: 0, eligibleMessages: 2730 });
assert.equal(benchmark.cleaning.archiveMessages, sum(Object.values(benchmark.cleaning)) - benchmark.cleaning.archiveMessages);
assert.deepEqual(benchmark.split, { train: [1851, 196], test: [618, 65] });
assert.equal(sum(benchmark.split.train) + sum(benchmark.split.test), benchmark.cleaning.eligibleMessages);
assert.equal(sum(benchmark.split.test), Math.ceil(benchmark.cleaning.eligibleMessages * benchmark.testFraction));
const expectedBenchmark = { counts: [57, 0, 8, 618], tfidf: [1, 0, 64, 618], baseline: [0, 0, 65, 618] };
assert.deepEqual(Object.keys(benchmark.modes).sort(), Object.keys(expectedBenchmark).sort());
for (const [mode, result] of Object.entries(benchmark.modes)) {
  assert.deepEqual(Object.keys(result).sort(), ['tp', 'fp', 'fn', 'tn', 'precision', 'recall', 'accuracy', 'f1'].sort());
  const { tp, fp, fn, tn } = result;
  assert.deepEqual([tp, fp, fn, tn], expectedBenchmark[mode]);
  assert.deepEqual([tn + fp, tp + fn], benchmark.split.test);
  close(result.precision, tp + fp ? tp / (tp + fp) : 0);
  close(result.recall, tp / (tp + fn));
  close(result.accuracy, (tp + tn) / (tp + fp + fn + tn));
  close(result.f1, 2 * tp / (2 * tp + fp + fn));
}

assert.equal(ngrams.sklearnVersion, bayes.sklearnVersion);
assert.equal(ngrams.alpha, bayes.alpha);
assert.equal(ngrams.threshold, bayes.threshold);
assert.deepEqual(ngrams.classOrder, bayes.classOrder);
assert.deepEqual(ngrams.trainIds, teaching.trainIds);
assert.deepEqual(ngrams.probes.map(({ id, text, actual }) => [id, text, actual]), [
  ['original', 'This is important.', null],
  ['reordered', 'Is this important?', null],
  [unseenEmail.id, unseenEmail.text, unseenEmail.label],
]);
for (const probe of ngrams.probes) {
  const offsets = [...probe.text.matchAll(/\b\w\w+\b/g)].map(({ 0: word, index }) =>
    ({ value: word.toLowerCase(), start: index, end: index + word.length }));
  assert.deepEqual(probe.tokens, offsets);
  assert.deepEqual(probe.adjacentPairs, offsets.slice(1).map((right, i) => ({
    term: offsets[i].value + ' ' + right.value, tokenIndices: [i, i + 1],
  })));
}

const { modes: priorBenchmarkModes, vocabularySize: priorBenchmarkVocabulary, ...sameBenchmark } = benchmark;
assert.deepEqual(ngrams.benchmark, sameBenchmark);
assert.deepEqual(ngrams.settings.map(({ id, ngramRange }) => [id, ngramRange]), [
  ['unigrams', [1, 1]], ['mixed', [1, 2]], ['bigrams', [2, 2]],
]);
const expectedNgramResults = {
  unigrams: { vocabulary: priorBenchmarkVocabulary, counts: [57, 0, 8, 618], tfidf: [1, 0, 64, 618] },
  mixed: { vocabulary: 230818, counts: [55, 0, 10, 618], tfidf: [1, 0, 64, 618] },
  bigrams: { vocabulary: 197694, counts: [60, 0, 5, 618], tfidf: [17, 0, 48, 618] },
};

function vocabularyWindows(words, [firstSize, lastSize]) {
  const windows = new Map();
  for (let size = firstSize; size <= lastSize; size++) {
    for (let i = 0; i + size <= words.length; i++) {
      const term = words.slice(i, i + size).map(word => word.value).join(' ');
      const indices = Array.from({ length: size }, (_, offset) => i + offset);
      windows.set(term, [...(windows.get(term) ?? []), indices]);
    }
  }
  return windows;
}

for (const { id, ngramRange, modes } of ngrams.settings) {
  const expected = expectedNgramResults[id];
  const windows = teachingTrain.map(row => vocabularyWindows(row.tokens, ngramRange));
  const terms = [...new Set(windows.flatMap(row => [...row.keys()]))];
  const df = terms.map(term => windows.filter(row => row.has(term)).length);
  const idf = df.map(frequency => 1 + Math.log((1 + windows.length) / (1 + frequency)));

  function rowFeatures(row, mode) {
    const counts = terms.map(term => row.get(term)?.length ?? 0);
    if (mode === 'counts') return counts;
    const weights = counts.map((count, i) => count * idf[i]);
    const norm = Math.hypot(...weights);
    return weights.map(weight => norm ? weight / norm : 0);
  }

  assert.deepEqual(Object.keys(modes).sort(), ['counts', 'tfidf']);
  for (const [mode, model] of Object.entries(modes)) {
    const { tp, fp, fn, tn } = model.metrics;
    assert.deepEqual(Object.keys(model.metrics).sort(), Object.keys(priorBenchmarkModes.counts).sort());
    assert.deepEqual([tp, fp, fn, tn], expected[mode]);
    assert.deepEqual([tn + fp, tp + fn], benchmark.split.test);
    close(model.metrics.precision, tp / (tp + fp));
    close(model.metrics.recall, tp / (tp + fn));
    close(model.metrics.accuracy, (tp + tn) / sum(benchmark.split.test));
    close(model.metrics.f1, 2 * tp / (2 * tp + fp + fn));
    assert.equal(model.benchmarkVocabularySize, expected.vocabulary);
    assert.equal(model.vocabularySize, terms.length);
    assert.deepEqual(model.classDocumentCounts, teaching.classDocumentCounts);
    assert.deepEqual(model.priors, [0.5, 0.5]);
    assert.deepEqual(Object.keys(model.probes), ngrams.probes.map(probe => probe.id));
    const trainingRows = windows.map(row => rowFeatures(row, mode));
    const byClass = ngrams.classOrder.map(label => trainingRows.filter((_, i) => teachingTrain[i].label === label));
    const classMass = byClass.map(rows => sum(rows.map(sum)));
    model.classMass.forEach((value, c) => close(value, classMass[c]));
    for (const probe of ngrams.probes) {
      const trace = model.probes[probe.id];
      const observed = vocabularyWindows(probe.tokens, ngramRange);
      const observedFeatures = rowFeatures(observed, mode);
      assert.deepEqual(trace.terms.map(term => term.term), [...observed.keys()]);
      for (const term of trace.terms) {
        const column = terms.indexOf(term.term);
        const occurrences = observed.get(term.term);
        assert.deepEqual(term.tokenIndices, occurrences);
        assert.equal(term.count, occurrences.length);
        assert.equal(term.inVocabulary, column >= 0);
        assert.deepEqual(term.trainingCounts, windows.map(row => row.get(term.term)?.length ?? 0));
        assert.equal(term.trainingFeatures.length, teachingTrain.length);
        term.trainingFeatures.forEach((value, i) => close(value, trainingRows[i][column] ?? 0));
        if (column < 0) {
          assert.deepEqual([term.documentFrequency, term.idf, term.featureMass, term.likelihoods], [null, null, null, null]);
          assert.deepEqual([term.feature, term.classLogTerms, term.logOdds], [0, [0, 0], 0]);
          continue;
        }
        assert.equal(term.documentFrequency, df[column]);
        close(term.idf, idf[column]);
        close(term.feature, observedFeatures[column]);
        for (let c = 0; c < ngrams.classOrder.length; c++) {
          const mass = sum(byClass[c].map(row => row[column]));
          const likelihood = (mass + ngrams.alpha) / (classMass[c] + ngrams.alpha * terms.length);
          close(term.featureMass[c], mass);
          close(term.likelihoods[c], likelihood);
          close(term.classLogTerms[c], term.feature * Math.log(likelihood));
        }
        close(term.logOdds, term.classLogTerms[1] - term.classLogTerms[0]);
      }
      trace.classLogScores.forEach((value, c) =>
        close(value, Math.log(model.priors[c]) + sum(trace.terms.map(term => term.classLogTerms[c]))));
      close(trace.logOdds, sum(trace.terms.map(term => term.logOdds)));
      close(trace.spamScore, 1 / (1 + Math.exp(-trace.logOdds)));
      assert.equal(trace.prediction, trace.spamScore >= ngrams.threshold ? 'Spam' : 'Legitimate');
    }
    if (id === 'unigrams') {
      assert.deepEqual(model.metrics, priorBenchmarkModes[mode]);
      close(model.probes.M05.spamScore, teaching.modes[mode].spamScore);
      close(model.probes.original.spamScore, model.probes.reordered.spamScore);
    }
    if (id === 'bigrams') {
      assert.ok(model.probes.M05.terms.every(term => !term.inVocabulary));
      assert.equal(model.probes.M05.spamScore, model.priors[1]);
    }
  }
}
const mixedCounts = ngrams.settings.find(setting => setting.id === 'mixed').modes.counts;
const phrase = mixedCounts.probes.original.terms.find(term => term.term === 'this is');
assert.deepEqual(phrase.trainingCounts, [0, 1, 0, 0]);
assert.deepEqual(phrase.featureMass, [1, 0]);
assert.deepEqual(mixedCounts.classMass.map(mass => mass + mixedCounts.vocabularySize), [86, 98]);
assert.ok(phrase.logOdds < 0);
assert.ok(mixedCounts.probes.original.spamScore < mixedCounts.probes.reordered.spamScore);

assert.equal(textComparison.sklearnVersion, ngrams.sklearnVersion);
assert.equal(textComparison.threshold, ngrams.threshold);
assert.deepEqual(textComparison.classOrder, ngrams.classOrder);
assert.deepEqual(textComparison.logistic, { C: 1, penalty: 'l2', solver: 'lbfgs', maxIter: 1000, tol: 1e-8 });
assert.deepEqual(textComparison.benchmark, { splitSha256: ngrams.benchmark.splitSha256 });
assert.deepEqual(textComparison.settings.map(setting => setting.id), ngrams.settings.map(setting => setting.id));
const logisticTextOutcomes = {
  unigrams: { counts: [62, [56, 6, 1, 2]], tfidf: [36, [0, 36, 1, 28]] },
  mixed: { counts: [61, [53, 8, 2, 2]], tfidf: [30, [0, 30, 1, 34]] },
  bigrams: { counts: [55, [53, 2, 7, 3]], tfidf: [13, [13, 0, 4, 48]] },
};
for (const { id, modes } of textComparison.settings) {
  const previous = ngrams.settings.find(setting => setting.id === id).modes;
  assert.deepEqual(Object.keys(modes), Object.keys(previous));
  for (const [mode, fit] of Object.entries(modes)) {
    assert.deepEqual(Object.keys(fit.benchmark).sort(), ['logistic', 'pairedSpam']);
    const { logistic: metrics, pairedSpam: paired } = fit.benchmark;
    assert.deepEqual(Object.keys(metrics).sort(), Object.keys(previous[mode].metrics).sort());
    assert.deepEqual(Object.keys(paired).sort(), ['both', 'logisticOnly', 'naiveBayesOnly', 'neither'].sort());
    const [expectedTP, expectedPairs] = logisticTextOutcomes[id][mode];
    const { tp, fp, fn, tn } = metrics;
    const [legitimate, spam] = ngrams.benchmark.split.test;
    assert.deepEqual([tp, fp, fn, tn], [expectedTP, 0, spam - expectedTP, legitimate]);
    assert.deepEqual([paired.both, paired.logisticOnly, paired.naiveBayesOnly, paired.neither], expectedPairs);
    assert.equal(sum(Object.values(paired)), spam);
    assert.equal(paired.both + paired.logisticOnly, tp);
    assert.equal(paired.both + paired.naiveBayesOnly, previous[mode].metrics.tp);
    assert.equal(paired.naiveBayesOnly + paired.neither, fn);
    close(metrics.precision, tp / (tp + fp));
    close(metrics.recall, tp / (tp + fn));
    close(metrics.accuracy, (tp + tn) / (legitimate + spam));
    close(metrics.f1, 2 * tp / (2 * tp + fp + fn));

    const { intercept, probes } = fit.logistic;
    assert.ok(Number.isFinite(intercept));
    assert.deepEqual(Object.keys(probes), ngrams.probes.map(probe => probe.id));
    const observedCoefficients = new Map();
    for (const [probe, trace] of Object.entries(probes)) {
      const original = previous[mode].probes[probe];
      assert.deepEqual(trace.terms.map(term => term.term), original.terms.map(term => term.term));
      const contributions = trace.terms.map(({ term, coefficient, logOdds }, i) => {
        const feature = original.terms[i];
        if (feature.inVocabulary) {
          assert.ok(Number.isFinite(coefficient));
          close(logOdds, coefficient * feature.feature);
          if (observedCoefficients.has(term)) close(coefficient, observedCoefficients.get(term));
          observedCoefficients.set(term, coefficient);
        } else {
          assert.equal(coefficient, null);
          assert.equal(logOdds, 0);
        }
        return logOdds;
      });
      close(trace.logOdds, intercept + sum(contributions));
      close(trace.spamScore, sigmoid(trace.logOdds));
      assert.equal(trace.prediction, trace.spamScore >= textComparison.threshold ? 'Spam' : 'Legitimate');
    }
    if (id === 'unigrams') close(probes.original.spamScore, probes.reordered.spamScore);
    if (id === 'bigrams') {
      close(probes.M05.logOdds, intercept);
      close(probes.M05.spamScore, sigmoid(intercept));
      assert.ok(probes.M05.terms.every(term => term.logOdds === 0));
    }
  }
}
const mixedLogistic = textComparison.settings.find(setting => setting.id === 'mixed').modes.counts.logistic;
const m05Text = mixedLogistic.probes.M05;
assert.equal(mixedLogistic.intercept.toFixed(4), '-0.5004');
assert.deepEqual(m05Text.terms.filter(term => term.coefficient !== null).map(term => [term.term, term.coefficient.toFixed(4)]),
  [['the', '0.0154'], ['this', '0.1243']]);
assert.equal(m05Text.spamScore.toFixed(4), '0.4108');
assert.equal(m05Text.prediction, 'Legitimate');
assert.equal(mixedCounts.probes.M05.prediction, 'Spam');
assert.equal(mixedLogistic.probes.original.terms.find(term => term.term === 'this is').coefficient.toFixed(4), '-0.1313');
assert.ok(mixedLogistic.probes.original.spamScore < mixedLogistic.probes.reordered.spamScore);

assert.equal(wordEmbeddings.sklearnVersion, ngrams.sklearnVersion);
assert.deepEqual(wordEmbeddings.benchmark, {
  splitSha256: ngrams.benchmark.splitSha256, train: ngrams.benchmark.split.train, sources: nlp.sources,
});
assert.deepEqual(wordEmbeddings.config, { minCount: 20, window: 4, components: 50, nIter: 10, randomState: 19 });
assert.deepEqual(wordEmbeddings.totals, {
  tokenCount: 482323, alphabeticTokenCount: 455906, vocabularyTokenCount: 379488,
  vocabularySize: 2657, cooccurrenceMass: 2458736, nonzeroCooccurrences: 510910, nonzeroPpmi: 415541,
});
const { pca: wordMap, terms: embeddingRows, pairs: embeddingPairs, m05: pooledEmail } = wordEmbeddings;
const mapWords = ['software', 'network', 'computer', 'system', 'internet', 'file', 'files', 'email', 'mail',
  'message', 'money', 'cash', 'credit', 'bank', 'payment', 'business'];
assert.equal(wordMap.scope, 'display-vocabulary');
assert.deepEqual(wordMap.words, mapWords);
assert.deepEqual(pooledEmail.knownWords, ['what', 'the', 'deal', 'with', 'all', 'this']);
assert.deepEqual(embeddingRows.map(row => row.word), [...mapWords, ...pooledEmail.knownWords]);
const embeddingByWord = new Map(embeddingRows.map(row => [row.word, row]));
const scalarProduct = (xs, ys) => sum(xs.map((x, i) => x * ys[i]));
const projectedCoordinates = vector => wordMap.components.map(axis =>
  scalarProduct(axis, vector.map((value, i) => value - wordMap.mean[i])));
const mapRows = mapWords.map(word => embeddingByWord.get(word));
const dimensions = wordEmbeddings.config.components;
assert.equal(wordMap.mean.length, dimensions);
assert.deepEqual(wordMap.components.map(axis => axis.length), [dimensions, dimensions]);
wordMap.components.forEach(axis => close(scalarProduct(axis, axis), 1));
close(scalarProduct(...wordMap.components), 0);
wordMap.mean.forEach((value, i) => close(value, sum(mapRows.map(row => row.vector[i])) / mapRows.length));
for (const row of embeddingRows) {
  assert.equal(row.vector.length, dimensions);
  close(scalarProduct(row.vector, row.vector), 1);
  assert.ok(row.tokenCount >= wordEmbeddings.config.minCount);
  assert.ok(row.contextTotal > 0 && row.contextTotal <= 2 * wordEmbeddings.config.window * row.tokenCount);
  if (mapWords.includes(row.word)) {
    assert.equal(row.map.length, 2);
    projectedCoordinates(row.vector).forEach((value, i) => close(row.map[i], value));
  } else {
    assert.equal(row.map, null);
  }
}
const totalMapSpread = sum(mapRows.map(row => sum(row.vector.map((x, i) => (x - wordMap.mean[i]) ** 2))));
for (let i = 0; i < 2; i++) {
  close(wordMap.explainedVarianceRatio[i], sum(mapRows.map(row => row.map[i] ** 2)) / totalMapSpread);
}
assert.equal(sum(wordMap.explainedVarianceRatio).toFixed(4), '0.3840');

assert.deepEqual(embeddingPairs.map(pair => [pair.left, pair.right]),
  mapWords.flatMap((left, i) => mapWords.slice(i + 1).map(right => [left, right])));
for (const { left, right, directCount, cosine, sharedContexts } of embeddingPairs) {
  const a = embeddingByWord.get(left);
  const b = embeddingByWord.get(right);
  close(cosine, scalarProduct(a.vector, b.vector));
  assert.ok(Number.isInteger(directCount) && directCount >= 0 && directCount <= Math.min(a.contextTotal, b.contextTotal));
  assert.ok(sharedContexts.length <= 3);
  for (const context of sharedContexts) {
    assert.ok(context.leftCount > 0 && context.rightCount > 0);
    const { cooccurrenceMass } = wordEmbeddings.totals;
    close(context.leftPpmi, Math.max(0, Math.log(context.leftCount * cooccurrenceMass / (a.contextTotal * context.contextTotal))));
    close(context.rightPpmi, Math.max(0, Math.log(context.rightCount * cooccurrenceMass / (b.contextTotal * context.contextTotal))));
    assert.ok(context.leftPpmi > 0 && context.rightPpmi > 0);
  }
}
const pairFor = (a, b) => embeddingPairs.find(pair =>
  (pair.left === a && pair.right === b) || (pair.left === b && pair.right === a));
const softwareNetwork = pairFor('software', 'network');
assert.equal(softwareNetwork.directCount, 0);
assert.equal(softwareNetwork.cosine.toFixed(4), '0.7253');
const webContext = softwareNetwork.sharedContexts.find(context => context.word === 'web');
assert.deepEqual([webContext.leftCount, webContext.rightCount, webContext.contextTotal], [6, 4, 1990]);
assert.deepEqual([webContext.leftPpmi.toFixed(4), webContext.rightPpmi.toFixed(4)], ['1.4194', '1.4213']);
assert.equal(pairFor('money', 'cash').cosine.toFixed(4), '0.7040');
assert.equal(pairFor('software', 'money').cosine.toFixed(4), '0.3642');
assert.equal(pairFor('software', 'cash').cosine.toFixed(4), '0.2273');
assert.equal(pairFor('email', 'mail').cosine.toFixed(4), '0.8327');
const money = embeddingByWord.get('money');
const moneyNeighbors = mapRows.filter(row => row !== money);
assert.equal(moneyNeighbors.reduce((a, b) =>
  pairFor('money', a.word).cosine > pairFor('money', b.word).cosine ? a : b).word, 'cash');
const mapDistance = row => Math.hypot(...row.map.map((x, i) => x - money.map[i]));
assert.equal(moneyNeighbors.reduce((a, b) => mapDistance(a) < mapDistance(b) ? a : b).word, 'bank');

assert.equal(pooledEmail.id, unseenEmail.id);
assert.deepEqual(pooledEmail.tokens.map(({ value, start, end }) => ({ value, start, end })), unseenEmail.tokens);
assert.deepEqual(pooledEmail.tokens.filter(token => token.hasVector).map(token => token.value), pooledEmail.knownWords);
assert.deepEqual(pooledEmail.tokens.filter(token => !token.hasVector).map(token => [token.value, token.tokenCount]), [['latency', 2]]);
assert.equal(pooledEmail.vector.length, dimensions);
pooledEmail.vector.forEach((value, i) => close(value,
  sum(pooledEmail.knownWords.map(word => embeddingByWord.get(word).vector[i])) / pooledEmail.knownWords.length));
assert.equal(pooledEmail.vector[0].toFixed(6), '0.764786');
projectedCoordinates(pooledEmail.vector).forEach((value, i) => close(pooledEmail.map[i], value));

assert.equal(featureComparison.sklearnVersion, textComparison.sklearnVersion);
assert.equal(featureComparison.threshold, textComparison.threshold);
assert.deepEqual(featureComparison.classOrder, textComparison.classOrder);
assert.deepEqual(featureComparison.logistic, textComparison.logistic);
const representationTest = featureComparison.benchmark;
assert.equal(representationTest.splitSha256, wordEmbeddings.benchmark.splitSha256);
assert.deepEqual(representationTest.train, wordEmbeddings.benchmark.train);
assert.deepEqual(representationTest.test, ngrams.benchmark.split.test);
assert.deepEqual(representationTest.sources, nlp.sources);
assert.deepEqual(representationTest.coverage, {
  train: { allOov: 0, knownTokens: wordEmbeddings.totals.vocabularyTokenCount, totalTokens: wordEmbeddings.totals.tokenCount },
  test: { allOov: 0, knownTokens: 115768, totalTokens: 148786 },
});
const previousTfidf = textComparison.settings.find(setting => setting.id === 'mixed').modes.tfidf.benchmark.logistic;
const { models: representationModels, probes: representationProbes, embeddingTerms } = featureComparison;
assert.deepEqual(representationModels.tfidf.metrics, previousTfidf);
assert.equal(representationModels.tfidf.vocabularySize, mixedCounts.benchmarkVocabularySize);
assert.deepEqual(representationModels.baseline.metrics, bayes.benchmark.modes.baseline);
assert.deepEqual(Object.keys(representationModels), ['embedding', 'tfidf', 'baseline']);
const expectedTruePositives = { embedding: 1, tfidf: 30, baseline: 0 };
const [representationLegitimate, representationSpam] = representationTest.test;
for (const [name, { metrics }] of Object.entries(representationModels)) {
  const { tp, fp, fn, tn } = metrics;
  assert.deepEqual([tp, fp, fn, tn], [expectedTruePositives[name], 0, representationSpam - expectedTruePositives[name],
    representationLegitimate]);
  close(metrics.precision, tp + fp ? tp / (tp + fp) : 0);
  close(metrics.recall, tp / (tp + fn));
  close(metrics.accuracy, (tp + tn) / sum(representationTest.test));
  close(metrics.f1, 2 * tp / (2 * tp + fp + fn));
}
assert.deepEqual(representationTest.pairedSpam, { both: 0, embeddingOnly: 1, tfidfOnly: 30, neither: 34 });
const representationPair = representationTest.pairedSpam;
assert.equal(sum(Object.values(representationPair)), representationSpam);
assert.equal(representationPair.both + representationPair.embeddingOnly, representationModels.embedding.metrics.tp);
assert.equal(representationPair.both + representationPair.tfidfOnly, representationModels.tfidf.metrics.tp);

const frozenProbeWords = [...new Set(ngrams.probes.flatMap(probe => probe.tokens.map(token => token.value)))];
assert.deepEqual(embeddingTerms.map(term => term.word), frozenProbeWords);
const probeEmbedding = new Map(embeddingTerms.map(term => [term.word, term]));
assert.equal(representationModels.embedding.coefficients.length, dimensions);
for (const term of embeddingTerms) {
  assert.equal(term.vector !== null, term.tokenCount >= wordEmbeddings.config.minCount);
  if (term.vector !== null) {
    assert.equal(term.vector.length, dimensions);
    close(scalarProduct(term.vector, term.vector), 1);
    const earlierWord = embeddingByWord.get(term.word);
    if (earlierWord) assert.deepEqual(term.vector, earlierWord.vector);
  }
}

assert.deepEqual(Object.keys(representationProbes), ngrams.probes.map(probe => probe.id));
for (const probe of ngrams.probes) {
  const { embedding: pooled, tfidf: sparse } = representationProbes[probe.id];
  assert.equal(pooled.vector.length, dimensions);
  assert.deepEqual(pooled.tokens.map(token => token.word), probe.tokens.map(token => token.value));
  const included = probe.tokens.map(token => probeEmbedding.get(token.value).vector).filter(Boolean);
  assert.equal(pooled.knownCount, included.length);
  pooled.vector.forEach((value, d) => close(value, included.length ? sum(included.map(row => row[d])) / included.length : 0));
  for (const [i, token] of pooled.tokens.entries()) {
    assert.equal(token.tokenIndex, i);
    const vector = probeEmbedding.get(token.word).vector;
    assert.equal(token.hasVector, vector !== null);
    if (vector) {
      close(token.dot, scalarProduct(vector, representationModels.embedding.coefficients));
      close(token.logOdds, token.dot / included.length);
    } else {
      assert.equal(token.dot, null);
      assert.equal(token.logOdds, 0);
    }
  }
  close(pooled.logOdds, representationModels.embedding.intercept + sum(pooled.tokens.map(token => token.logOdds)));
  close(pooled.logOdds, representationModels.embedding.intercept + scalarProduct(pooled.vector, representationModels.embedding.coefficients));
  const windows = vocabularyWindows(probe.tokens, [1, 2]);
  assert.deepEqual(sparse.terms.map(term => term.term), [...windows.keys()]);
  const active = sparse.terms.filter(term => term.feature > 0);
  const trainDocuments = sum(representationTest.train);
  close(sparse.l2Norm, Math.hypot(...active.map(term => term.count * term.idf)));
  for (const term of sparse.terms) {
    assert.deepEqual(term.tokenIndices, windows.get(term.term));
    assert.equal(term.count, term.tokenIndices.length);
    if (term.feature > 0) {
      assert.ok(term.documentFrequency > 0 && term.documentFrequency <= trainDocuments);
      close(term.idf, Math.log((1 + trainDocuments) / (1 + term.documentFrequency)) + 1);
      close(term.feature, term.count * term.idf / sparse.l2Norm);
      close(term.logOdds, term.feature * term.coefficient);
    } else {
      assert.deepEqual([term.documentFrequency, term.idf, term.coefficient, term.feature, term.logOdds], [null, null, null, 0, 0]);
    }
  }
  if (active.length) close(sum(active.map(term => term.feature ** 2)), 1);
  close(sparse.logOdds, representationModels.tfidf.intercept + sum(sparse.terms.map(term => term.logOdds)));
  for (const trace of [pooled, sparse]) {
    close(trace.spamScore, sigmoid(trace.logOdds));
    assert.equal(trace.prediction, trace.spamScore >= featureComparison.threshold ? 'Spam' : 'Legitimate');
  }
}
const sameOrderScores = ['original', 'reordered'].map(id => representationProbes[id].embedding.spamScore);
close(...sameOrderScores);
assert.deepEqual(['original', 'reordered'].map(id => representationProbes[id].tfidf.spamScore.toFixed(5)), ['0.08483', '0.07886']);
const m05Features = representationProbes.M05;
assert.deepEqual(m05Features.embedding.vector, pooledEmail.vector);
assert.deepEqual(m05Features.embedding.tokens.filter(token => !token.hasVector).map(token => token.word), ['latency']);
const sparseLatency = m05Features.tfidf.terms.find(term => term.term === 'latency');
assert.deepEqual([sparseLatency.count, sparseLatency.documentFrequency], [1, 2]);
assert.equal(sparseLatency.feature.toFixed(4), '0.4829');
assert.equal(m05Features.embedding.spamScore.toFixed(4), '0.1276');
assert.equal(m05Features.tfidf.spamScore.toFixed(4), '0.0734');

const { checkpoint, probes: contextProbes, comparison: contextComparison } = contextualEmbeddings;
assert.deepEqual(checkpoint, {
  id: 'google/bert_uncased_L-2_H-128_A-2',
  revision: '30b0a37ccaaa32f332884b96992754e246e48c5f',
  assets: {
    'config.json': '508e1f01aae55d73355cbdd82609be2f43ba5a0d3428837adbe56cf8391f8b39',
    'vocab.txt': '07eced375cec144d27c900241f3e339478dec958f92fddbc551f295c992038a3',
    'model.safetensors': '7fb69ad9f6866d8983183c930e33828f326470bf6ad8bbb2ad4ed957a92e9414',
  },
  hiddenSize: 128, headSize: 64, heads: 2, layers: 2,
});
assert.deepEqual(contextProbes.map(({ id, text }) => [id, text]), [
  ['original', 'this is important'], ['reordered', 'is this important'], [unseenEmail.id, unseenEmail.text],
]);
const wordPieceIds = [
  [101, 2023, 2003, 2590, 102], [101, 2003, 2023, 2590, 102],
  [101, 2054, 1005, 1055, 1996, 3066, 2007, 2035, 2023, 2397, 9407, 102],
];
const dimensionsOf = (rows, n, d) => {
  assert.equal(rows.length, n);
  for (const row of rows) {
    assert.equal(row.length, d);
    assert.ok(row.every(Number.isFinite));
  }
};
for (const [example, { text, tokens, inputHidden, layers, pooled }] of contextProbes.entries()) {
  const n = tokens.length;
  assert.deepEqual(tokens.map(token => token.id), wordPieceIds[example]);
  tokens.forEach(({ token, start, end, special, position }, i) => {
    assert.equal(position, i);
    assert.equal(special, i === 0 || i === n - 1);
    if (special) {
      assert.deepEqual([token, start, end], [i === 0 ? '[CLS]' : '[SEP]', null, null]);
    } else {
      assert.ok(start >= 0 && end > start && end <= text.length);
      assert.equal(text.slice(start, end).toLowerCase(), token.replace(/^##/, ''));
    }
  });
  dimensionsOf(inputHidden, n, checkpoint.hiddenSize);
  assert.equal(layers.length, checkpoint.layers);
  for (const { hidden, heads } of layers) {
    dimensionsOf(hidden, n, checkpoint.hiddenSize);
    assert.equal(heads.length, checkpoint.heads);
    for (const { dotProducts, weights, queryFirst, keyFirst, values } of heads) {
      dimensionsOf(dotProducts, n, n);
      dimensionsOf(weights, n, n);
      dimensionsOf(values, n, checkpoint.headSize);
      dimensionsOf([queryFirst, keyFirst], 2, n);
      for (let q = 0; q < n; q++) {
        const scaled = dotProducts[q].map(dot => dot / Math.sqrt(checkpoint.headSize));
        const exponents = scaled.map(logit => Math.exp(logit - Math.max(...scaled)));
        assert.ok(weights[q].every(weight => weight > 0 && weight < 1));
        close(sum(weights[q]), 1);
        weights[q].forEach((weight, k) => close(weight, exponents[k] / sum(exponents)));
      }
    }
  }
  assert.equal(pooled.length, checkpoint.hiddenSize);
  const content = layers.at(-1).hidden.filter((_, i) => !tokens[i].special);
  pooled.forEach((value, i) => close(value, sum(content.map(row => row[i])) / content.length));
}
const [contextOriginal, contextReordered, contextM05] = contextProbes;
assert.deepEqual(contextM05.tokens.filter(token => token.start >= 30 && !token.special).map(({ token, start, end }) =>
  [token, start, end]), [['late', 30, 34], ['##ncy', 34, 37]]);
assert.deepEqual(contextM05.tokens.slice(1, 4).map(token => token.token), ['what', "'", 's']);
assert.equal(contextComparison.anchor, 'important');
assert.deepEqual(contextComparison.tokenIndices, [3, 3]);
assert.deepEqual(contextComparison.stages.map(stage => stage.id), ['input', 'layer1', 'layer2']);
const compareHidden = (a, b, result) => {
  close(result.cosine, scalarProduct(a, b) / (Math.hypot(...a) * Math.hypot(...b)));
  close(result.l2, Math.hypot(...a.map((value, i) => value - b[i])));
};
const contextualStages = probe => [probe.inputHidden, ...probe.layers.map(layer => layer.hidden)];
const [leftPosition, rightPosition] = contextComparison.tokenIndices;
assert.equal(contextOriginal.tokens[leftPosition].token, contextComparison.anchor);
assert.equal(contextReordered.tokens[rightPosition].token, contextComparison.anchor);
contextComparison.stages.forEach((result, i) =>
  compareHidden(contextualStages(contextOriginal)[i][leftPosition], contextualStages(contextReordered)[i][rightPosition], result));
assert.deepEqual(contextComparison.stages.map(result => result.cosine.toFixed(6)), ['1.000000', '0.997672', '0.969527']);
assert.equal(contextComparison.stages[0].l2, 0);
compareHidden(contextOriginal.pooled, contextReordered.pooled, contextComparison.pooled);
assert.equal(contextComparison.pooled.cosine.toFixed(6), '0.988769');
representationProbes.original.embedding.vector.forEach((value, i) =>
  close(value, representationProbes.reordered.embedding.vector[i]));
const attentionExample = contextOriginal.layers[0].heads[0];
const workedWeights = attentionExample.weights[leftPosition];
close(attentionExample.dotProducts[leftPosition][1], 8.219000805298);
close(attentionExample.queryFirst[leftPosition], 0.719455244716);
close(attentionExample.keyFirst[1], -1.380550667407);
assert.deepEqual(workedWeights.map(weight => weight.toFixed(6)), ['0.143536', '0.070101', '0.013598', '0.762778', '0.009987']);
close(sum(workedWeights.map((weight, i) => weight * attentionExample.values[i][0])), 0.23042499179181894);

const downloads = embedded('foundation-downloads');
const notebookNames = fs.readdirSync(path.join(lab, 'notebooks')).filter(name => name.endsWith('.ipynb')).sort();
assert.equal(notebookNames.length, 21);
assert.ok(notebookNames.includes('09-random-forests.ipynb'));
assert.ok(notebookNames.includes('10-gradient-boosting.ipynb'));
assert.ok(notebookNames.includes('11-xgboost.ipynb'));
assert.ok(notebookNames.includes('12-cross-validation.ipynb'));
assert.ok(notebookNames.includes('13-k-means.ipynb'));
assert.ok(notebookNames.includes('14-pca.ipynb'));
assert.ok(notebookNames.includes('15-email-text-features.ipynb'));
assert.ok(notebookNames.includes('16-naive-bayes-spam.ipynb'));
assert.ok(notebookNames.includes('17-bigrams-naive-bayes.ipynb'));
assert.ok(notebookNames.includes('18-logistic-regression-vs-naive-bayes.ipynb'));
assert.ok(notebookNames.includes('19-word-embeddings.ipynb'));
assert.ok(notebookNames.includes('20-embeddings-vs-tfidf.ipynb'));
assert.ok(notebookNames.includes('21-contextual-embeddings.ipynb'));
for (const name of notebookNames) {
  assert.equal(page.includes('colab.research.google.com/github/sharanharsoor/ml-learning-lab/blob/main/labs/ml-foundations/notebooks/' + name), true);
  assert.deepEqual(Buffer.from(downloads[name].data, 'base64'), fs.readFileSync(path.join(lab, 'notebooks', name)));
}
const csv = Buffer.from(downloads['bike-share-starter-rows.csv'].data, 'base64').toString('utf8').trim().split('\n');
assert.equal(csv.length, first.history.length + 2);
assert.equal(csv.at(-1), '15928,2012-11-01,8,1,680,held_out_example');
assert.equal(page.match(/class="lab-quiz"/g).length, 72);
for (const label of ['Show options', 'What is the right answer?', 'Show explanation']) {
  assert.equal(page.split(`<summary>${label}</summary>`).length - 1, 72);
}
assert.ok(home.indexOf('href="./ml-foundations/" aria-label="Open ML Foundations"') <
  home.indexOf('href="./bagging/" aria-label='));
assert.ok(home.includes('./ml-foundations/#unit-1'));
assert.ok(page.includes('href="#unit-6"') && page.includes('value="unit-6"'));
assert.ok(page.includes('href="#unit-7"') && page.includes('value="unit-7"'));
assert.ok(page.includes('href="#unit-8"') && page.includes('value="unit-8"'));
assert.ok(page.includes('href="#unit-9"') && page.includes('value="unit-9"'));
assert.ok(page.includes('href="#unit-10"') && page.includes('value="unit-10"'));
assert.ok(page.includes('href="#unit-11"') && page.includes('value="unit-11"'));
assert.ok(page.includes('href="#unit-12"') && page.includes('value="unit-12"'));
assert.ok(page.includes('href="#unit-13"') && page.includes('value="unit-13"'));
assert.ok(page.includes('href="#unit-14"') && page.includes('value="unit-14"'));
assert.ok(page.includes('href="#unit-15"') && page.includes('value="unit-15"'));
assert.ok(page.includes('href="#unit-16"') && page.includes('value="unit-16"'));
assert.ok(page.includes('href="#unit-17"') && page.includes('value="unit-17"'));
assert.ok(page.includes('href="#unit-18"') && page.includes('value="unit-18"'));
assert.ok(page.includes('href="#unit-19"') && page.includes('value="unit-19"'));
assert.ok(page.includes('href="#unit-20"') && page.includes('value="unit-20"'));
assert.ok(page.includes('href="#unit-21"') && page.includes('value="unit-21"'));
const metricsLesson = page.slice(page.indexOf('<section class="course-page" id="unit-7"'), page.indexOf('<section class="course-page" id="unit-8"'));
assert.ok(metricsLesson.includes('href="https://sharanharsoor.github.io/ml-learning-lab/classification-regression-metrics/#classification"'));
const treeLesson = page.slice(page.indexOf('<section class="course-page" id="unit-8"'), page.indexOf('<section class="course-page" id="unit-9"'));
assert.ok(treeLesson.includes('href="https://sharanharsoor.github.io/ml-learning-lab/decision-trees/#split"'));
assert.ok(treeLesson.includes('href="https://sharanharsoor.github.io/ml-learning-lab/decision-trees/#tree"'));
const forestLesson = page.slice(page.indexOf('<section class="course-page" id="unit-9"'), page.indexOf('<section class="course-page" id="unit-10"'));
assert.equal(forestLesson.match(/class="lab-quiz"/g).length, 4);
assert.ok(forestLesson.includes('href="#unit-10"'));
for (const target of ['bootstrap', 'forest', 'variance', 'oob']) {
  assert.ok(forestLesson.includes(`href="https://sharanharsoor.github.io/ml-learning-lab/bagging/#${target}"`));
  assert.ok(baggingLab.includes(`id="${target}"`));
}
const boostingLesson = page.slice(page.indexOf('<section class="course-page" id="unit-10"'), page.indexOf('<section class="course-page" id="unit-11"'));
assert.equal(boostingLesson.match(/class="lab-quiz"/g).length, 4);
assert.ok(boostingLesson.includes('href="#unit-9"'));
assert.ok(boostingLesson.includes('href="#unit-11"'));
assert.ok(boostingLesson.includes('href="https://sharanharsoor.github.io/ml-learning-lab/bagging/#bootstrap"'));
const xgboostLesson = page.slice(page.indexOf('<section class="course-page" id="unit-11"'), page.indexOf('<section class="course-page" id="unit-12"'));
assert.equal(xgboostLesson.match(/class="lab-quiz"/g).length, 4);
assert.ok(xgboostLesson.includes('href="#unit-10"'));
assert.ok(xgboostLesson.includes('href="#unit-12"'));
assert.ok(xgboostLesson.includes('href="https://xgboost.readthedocs.io/en/stable/tutorials/model.html#learn-the-tree-structure"'));
const cvLesson = page.slice(page.indexOf('<section class="course-page" id="unit-12"'), page.indexOf('<section class="course-page" id="unit-13"'));
assert.equal(cvLesson.match(/class="lab-quiz"/g).length, 4);
assert.ok(cvLesson.includes('href="#unit-11"'));
assert.ok(cvLesson.includes('href="#unit-13"'));
assert.ok(cvLesson.includes('href="https://scikit-learn.org/stable/common_pitfalls.html#data-leakage"'));
assert.ok(cvLesson.includes('Earlier units already showed results on these 936 emails.'));
const clusteringLesson = page.slice(page.indexOf('<section class="course-page" id="unit-13"'), page.indexOf('<section class="course-page" id="unit-14"'));
assert.equal(clusteringLesson.match(/class="lab-quiz"/g).length, 4);
assert.ok(clusteringLesson.includes('href="#unit-12"'));
assert.ok(clusteringLesson.includes('href="#unit-14"'));
assert.ok(clusteringLesson.includes('href="https://scikit-learn.org/stable/modules/clustering.html#k-means"'));
const pcaLesson = page.slice(page.indexOf('<section class="course-page" id="unit-14"'), page.indexOf('<section class="course-page" id="unit-15"'));
assert.equal(pcaLesson.match(/class="lab-quiz"/g).length, 4);
assert.ok(pcaLesson.includes('href="#unit-13"'));
assert.ok(pcaLesson.includes('href="#unit-15"'));
assert.ok(pcaLesson.includes('href="https://scikit-learn.org/stable/modules/generated/sklearn.decomposition.PCA.html"'));
const textLesson = page.slice(page.indexOf('<section class="course-page" id="unit-15"'), page.indexOf('<section class="course-page" id="unit-16"'));
assert.equal(textLesson.match(/class="lab-quiz"/g).length, 4);
assert.ok(textLesson.includes('href="#unit-14"'));
assert.ok(textLesson.includes('href="#unit-16"'));
assert.ok(textLesson.includes(`href="${nlp.sourceNotesUrl}"`));
assert.ok(textLesson.includes('href="https://scikit-learn.org/stable/modules/generated/sklearn.feature_extraction.text.TfidfTransformer.html"'));
const bayesLesson = page.slice(page.indexOf('<section class="course-page" id="unit-16"'), page.indexOf('<section class="course-page" id="unit-17"'));
assert.equal(bayesLesson.match(/class="lab-quiz"/g).length, 4);
assert.ok(bayesLesson.includes('href="#unit-15"'));
assert.ok(bayesLesson.includes('href="#unit-17"'));
assert.ok(bayesLesson.includes('https://scikit-learn.org/stable/modules/naive_bayes.html#multinomial-naive-bayes'));
const ngramLesson = page.slice(page.indexOf('<section class="course-page" id="unit-17"'), page.indexOf('<section class="course-page" id="unit-18"'));
assert.equal(ngramLesson.match(/class="lab-quiz"/g).length, 4);
assert.ok(ngramLesson.includes('href="#unit-16"'));
assert.ok(ngramLesson.includes('href="#unit-18"'));
assert.ok(ngramLesson.includes('17-bigrams-naive-bayes.ipynb'));
const textComparisonLesson = page.slice(page.indexOf('<section class="course-page" id="unit-18"'), page.indexOf('<section class="course-page" id="unit-19"'));
assert.equal(textComparisonLesson.match(/class="lab-quiz"/g).length, 4);
assert.ok(textComparisonLesson.includes('href="#unit-17"'));
assert.ok(textComparisonLesson.includes('href="#unit-19"'));
assert.ok(textComparisonLesson.includes('18-logistic-regression-vs-naive-bayes.ipynb'));
const embeddingLesson = page.slice(page.indexOf('<section class="course-page" id="unit-19"'), page.indexOf('<section class="course-page" id="unit-20"'));
assert.equal(embeddingLesson.match(/class="lab-quiz"/g).length, 4);
assert.ok(embeddingLesson.includes('href="#unit-18"'));
assert.ok(embeddingLesson.includes('href="#unit-20"'));
assert.ok(embeddingLesson.includes('19-word-embeddings.ipynb'));
const representationLesson = page.slice(page.indexOf('<section class="course-page" id="unit-20"'), page.indexOf('<section class="course-page" id="unit-21"'));
assert.equal(representationLesson.match(/class="lab-quiz"/g).length, 4);
assert.ok(representationLesson.includes('href="#unit-19"'));
assert.ok(representationLesson.includes('href="#unit-21"'));
assert.ok(representationLesson.includes('20-embeddings-vs-tfidf.ipynb'));
const contextualLesson = page.slice(page.indexOf('<section class="course-page" id="unit-21"'), page.indexOf('<section class="course-page" id="course"'));
assert.equal(contextualLesson.match(/class="lab-quiz"/g).length, 4);
assert.ok(contextualLesson.includes('href="#unit-20"'));
assert.ok(contextualLesson.includes('21-contextual-embeddings.ipynb'));

const markup = page.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '');
const courseIds = notebookNames.map((_, i) => 'unit-' + (i + 1));
const pagePattern = /<section class="course-page" id="([^"]+)"[^>]*>/g;
const pages = [...markup.matchAll(pagePattern)];
assert.deepEqual(pages.map(match => match[1]), [...courseIds, 'course']);
const ids = [...markup.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
assert.equal(ids.length, new Set(ids).size, 'Duplicate HTML id');
const localTargets = new Set(ids);
for (const [, target] of markup.matchAll(/\shref="#([^"]+)"/g)) {
  assert.ok(localTargets.has(target), `Missing anchor #${target}`);
}

const ownerById = new Map();
const chapterBodies = pages.map((match, i) => {
  const body = markup.slice(match.index, pages[i + 1]?.index);
  for (const [, id] of body.matchAll(/\sid="([^"]+)"/g)) ownerById.set(id, match[1]);
  return body;
});
for (const [i, id] of courseIds.entries()) {
  const targetUnits = [...chapterBodies[i].matchAll(/\shref="#([^"]+)"/g)]
    .map(match => ownerById.get(match[1]));
  if (i) assert.ok(targetUnits.includes(courseIds[i - 1]), `${id} is missing its prerequisite link`);
  assert.ok(targetUnits.includes(courseIds[i + 1] ?? 'course'), `${id} is missing its handoff link`);

  const notebook = JSON.parse(fs.readFileSync(path.join(lab, 'notebooks', notebookNames[i]), 'utf8'));
  const handoff = notebook.cells.at(-1);
  const destinations = [...handoff.source.join('').matchAll(/ml-foundations\/#(unit-\d+|course)\)/g)]
    .map(match => match[1]);
  assert.equal(handoff.cell_type, 'markdown');
  assert.deepEqual(destinations, [...(i ? [courseIds[i - 1]] : []), id, courseIds[i + 1] ?? 'course']);
}
const outlineStages = [...chapterBodies.at(-1).matchAll(/<ol class="course-outline" start="(\d+)">([\s\S]*?)<\/ol>/g)];
assert.deepEqual(outlineStages.map(match => Number(match[1])), [1, 6, 13, 15]);
assert.deepEqual(outlineStages.flatMap(match =>
  [...match[2].matchAll(/href="#(unit-\d+)"/g)].map(link => link[1])), courseIds);
assert.doesNotMatch(page, /\{\{[A-Z0-9_]+\}\}/);
console.log('Verified Foundations model fits, held-out metrics, ROC ranking, tree splits, ensemble draws, boosting rounds, cross-validation, K-means, PCA, text features, Naive Bayes, n-grams, email classifier comparisons, word embeddings, text representation comparisons, contextual embeddings, notebooks, quizzes, and course links.');

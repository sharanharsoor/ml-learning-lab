"use strict";

const byId = (id) => document.getElementById(id);
const all = (selector) => Array.from(document.querySelectorAll(selector));
const data = JSON.parse(byId("housing-data").textContent);
const { anchor, models, points, split, fitMoments, selectedModel, domains, targetReference } = data;
const openingGuess = byId("guess");
const lineGuess = byId("line-guess");
const trainingPoints = points.filter((point) => point.split === "train");
const exampleSales = trainingPoints.slice(0, 3);
const modelEntries = [
  { key: "baseline", name: "Mean-price baseline", features: "Same estimate for every house" },
  { key: "size", name: "Living area", features: "One feature" },
  { key: "areaYear", name: "Area and year built", features: "Two features" },
  { key: "expanded", name: "Area, year built, and quality", features: "Three features" },
];
const wholeFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const decimalFormat = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const whole = (number) => wholeFormat.format(number);
const decimal = (number) => {
  const formatted = decimalFormat.format(number);
  return formatted === "-0.00" ? "0.00" : formatted.replace("-", "−");
};
const dollars = (number, precise = true) =>
  (number < 0 ? "−" : "") + "$" + (precise ? decimal : whole)(Math.abs(number));
const signedDollars = (number) => (number > 0 ? "+" : "") + dollars(number);
const color = {
  grid: "#dbe4da", text: "#435f56", point: "#534984", ink: "#17312d",
  green: "#075f55", rust: "#9e4228", regression: "#624789", observed: "#0a6b5c", houseTrace: "#245f8a",
};
const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");

function animatePlot(update, duration = 360) {
  if (motionPreference.matches) {
    update(1);
    return () => {};
  }
  const started = performance.now();
  let frame;
  const draw = (now) => {
    const progress = Math.min((now - started) / duration, 1);
    update(1 - (1 - progress) ** 2);
    if (progress < 1) frame = requestAnimationFrame(draw);
  };
  frame = requestAnimationFrame(draw);
  return () => cancelAnimationFrame(frame);
}

function predict(model, house) {
  return Object.entries(model.coefficients)
    .reduce((price, [feature, coefficient]) => price + coefficient * house[feature], model.intercept);
}

function setFields() {
  const estimate = predict(models[selectedModel], anchor);
  const saleResidual = anchor.price - estimate;
  const display = {
    id: whole(anchor.id).replaceAll(",", ""),
    area: whole(anchor.area),
    quality: anchor.quality,
    year: anchor.year,
    "production-estimate": dollars(estimate),
    "sale-price": dollars(anchor.price),
    "sale-residual": signedDollars(saleResidual),
    "sale-absolute-error": dollars(Math.abs(saleResidual)),
  };
  for (const [key, value] of Object.entries(display)) {
    all("[data-house-" + key + "]").forEach((element) => { element.textContent = value; });
  }
  all("[data-train-count]").forEach((element) => { element.textContent = whole(split.train); });
  all("[data-validation-count]").forEach((element) => { element.textContent = whole(split.validation); });
  all("[data-test-count]").forEach((element) => { element.textContent = whole(split.test); });
  all("[data-plotted-count]").forEach((element) => { element.textContent = whole(trainingPoints.length); });
  all("[data-baseline-price]").forEach((element) => { element.textContent = dollars(models.baseline.intercept); });
  byId("ols-best-slope").textContent = dollars(models.size.coefficients.area);
  byId("intro-sale-rows").innerHTML = exampleSales.map((row) =>
    '<tr><th scope="row">' + row.id + '</th><td>' + whole(row.area) + ' ft²</td><td>' + dollars(row.price, false) + '</td></tr>'
  ).join("");
  byId("source-rows").innerHTML = exampleSales.map((row) =>
    '<tr><th scope="row">' + row.id + '</th><td>' + whole(row.area) + ' ft²</td><td>'
      + dollars(row.price, false) + '</td></tr>'
  ).join("");
  const byArea = [...exampleSales].sort((a, b) => a.area - b.area);
  const smaller = byArea.findLast((house) => house.area < anchor.area);
  const larger = byArea.find((house) => house.area > anchor.area);
  byId("guess-example").hidden = !smaller || !larger;
  if (smaller && larger) {
    const average = (smaller.price + larger.price) / 2;
    byId("guess-example-calculation").textContent = "House " + anchor.id + " sits between House " + smaller.id
      + " and House " + larger.id + " in size. Give both prices equal weight for a rough starting guess ("
      + dollars(smaller.price, false) + " + " + dollars(larger.price, false) + ") ÷ 2 = " + dollars(average, false) + ".";
  }
}

const chapters = all(".chapter");
const includedChapter = new URLSearchParams(window.location.search).get("include");
const sections = chapters.filter((chapter) => !chapter.dataset.optionalChapter
  || chapter.dataset.optionalChapter === includedChapter);
const sectionIds = new Set(sections.map((section) => section.id));
const quizAnchors = new Map();
const navigate = {
  previous: byId("previous"),
  next: byId("next"),
  chapter: byId("chapter"),
};
let activeSection = 0;
let visitedLine = false;

function showChapter(focus = false) {
  const fragment = window.location.hash.slice(1);
  const target = byId(fragment) ?? quizAnchors.get(fragment);
  const targetChapter = target?.closest(".chapter");
  let index = sections.indexOf(targetChapter);
  if (targetChapter && index === -1) {
    index = sections.findIndex((section) => targetChapter.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING);
    if (index === -1) index = sections.length - 1;
    window.history.replaceState(null, "", "#" + sections[index].id);
  } else if (target && target.id !== fragment) {
    window.history.replaceState(null, "", "#" + target.id);
  }
  activeSection = Math.max(0, index);
  const current = sections[activeSection];
  chapters.forEach((chapter) => { chapter.hidden = chapter !== current; });
  if (current.id !== "optimize") stopGradientRun();
  all("#outline a").forEach((link) => {
    if (link.hash === "#" + current.id) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  });
  navigate.chapter.value = current.id;
  navigate.previous.disabled = activeSection === 0;
  navigate.next.disabled = activeSection === sections.length - 1;
  if (current.id === "line") {
    visitedLine = true;
    lineGuess.value = openingGuess.value;
  }
  if (current.id === "train") {
    renderGuess();
    renderLineHandoff();
  }
  if (targetChapter === current && target !== current) {
    requestAnimationFrame(() => {
      target.scrollIntoView();
      if (focus) {
        target.tabIndex = -1;
        target.focus({ preventScroll: true });
      }
    });
  } else if (focus) {
    window.scrollTo(0, 0);
    const heading = current.querySelector("h1");
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
  redrawVisibleChart();
}

function goTo(index) {
  if (index >= 0 && index < sections.length) window.location.hash = sections[index].id;
}

function setQuizNumbers() {
  let number = 0;
  for (const quiz of all(".lab-quiz")) {
    const title = quiz.querySelector("h2");
    if (sectionIds.has(quiz.closest(".chapter").id)) {
      quizAnchors.set(quiz.id, quiz);
      quizAnchors.set(title.id, title);
      quiz.id = "quiz-" + ++number;
      quiz.querySelector(".quiz-number").textContent = number;
    } else {
      quiz.id += "-optional";
    }
    title.id = quiz.id + "-title";
    quiz.setAttribute("aria-labelledby", title.id);
  }
}

function setNavigation() {
  setQuizNumbers();
  all("#outline a").forEach((link) => { link.hidden = !sectionIds.has(link.hash.slice(1)); });
  Array.from(navigate.chapter.options).forEach((option) => { option.hidden = !sectionIds.has(option.value); });
  all("[data-requires-chapter]").forEach((element) => { element.hidden = !sectionIds.has(element.dataset.requiresChapter); });
  all("[data-unless-chapter]").forEach((element) => { element.hidden = sectionIds.has(element.dataset.unlessChapter); });
  document.querySelector(".skip").addEventListener("click", (event) => {
    event.preventDefault();
    byId("lesson").focus();
  });
  window.addEventListener("hashchange", () => showChapter(true));
  navigate.previous.addEventListener("click", () => goTo(activeSection - 1));
  navigate.next.addEventListener("click", () => goTo(activeSection + 1));
  navigate.chapter.addEventListener("change", () => { window.location.hash = navigate.chapter.value; });
  byId("teaching-view").addEventListener("click", (event) => {
    const enabled = document.body.classList.toggle("teaching");
    event.currentTarget.setAttribute("aria-pressed", String(enabled));
    event.currentTarget.textContent = enabled ? "Exit teaching view" : "Teaching view";
  });
  document.addEventListener("keydown", (event) => {
    if (!event.altKey || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    if (event.target.closest("input, button, select, textarea, a, summary, [contenteditable]")) return;
    event.preventDefault();
    goTo(activeSection + (event.key === "ArrowRight" ? 1 : -1));
  });
}

function drawAxes(canvas, config) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const ratio = Math.min(window.devicePixelRatio || 1, 3);
  canvas.width = Math.round(rect.width * ratio);
  canvas.height = Math.round(rect.height * ratio);
  const ctx = canvas.getContext("2d");
  ctx.scale(ratio, ratio);
  const narrow = rect.width < 460;
  const box = { left: narrow ? 53 : 70, right: rect.width - 17, top: 19, bottom: rect.height - 48 };
  if (config.compact) Object.assign(box, { left: 45, top: 12, bottom: rect.height - 37 });
  const x = (v) => box.left + (box.right - box.left) * (v - config.xMin) / (config.xMax - config.xMin);
  const y = (v) => box.bottom - (box.bottom - box.top) * (v - config.yMin) / (config.yMax - config.yMin);
  ctx.font = (narrow ? "11px" : "13px") + " system-ui";
  ctx.strokeStyle = color.grid;
  ctx.fillStyle = color.text;
  ctx.lineWidth = 1;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const tick of config.yTicks) {
    ctx.beginPath();
    ctx.moveTo(box.left, y(tick));
    ctx.lineTo(box.right, y(tick));
    ctx.stroke();
    ctx.fillText(config.yFormat(tick), box.left - 7, y(tick));
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  for (const tick of config.xTicks) {
    ctx.beginPath();
    ctx.moveTo(x(tick), box.top);
    ctx.lineTo(x(tick), box.bottom);
    ctx.stroke();
    ctx.fillText(config.xFormat(tick), x(tick), box.bottom + 6);
  }
  ctx.fillStyle = color.ink;
  ctx.fillText(config.xLabel, (box.left + box.right) / 2, rect.height - (config.compact ? 15 : 21));
  ctx.strokeStyle = color.text;
  ctx.beginPath();
  ctx.moveTo(box.left, box.top);
  ctx.lineTo(box.left, box.bottom);
  ctx.lineTo(box.right, box.bottom);
  ctx.stroke();

  // Prices near the edge can extend beyond the plot when a slider moves the line.
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.left, box.top, box.right - box.left, box.bottom - box.top);
  ctx.clip();
  return { ctx, x, y, box };
}

function strokeCurve(chart, values, ink, dashes = []) {
  const { ctx, x, y } = chart;
  ctx.beginPath();
  values.forEach(([feature, target], index) => {
    if (index === 0) ctx.moveTo(x(feature), y(target));
    else ctx.lineTo(x(feature), y(target));
  });
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.6;
  ctx.setLineDash(dashes);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawPoint(chart, x, y, ink, radius, outline = false) {
  const { ctx } = chart;
  ctx.beginPath();
  ctx.arc(chart.x(x), chart.y(y), radius, 0, 2 * Math.PI);
  ctx.fillStyle = outline ? "#f8faf6" : ink;
  ctx.fill();
  if (outline) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

const lineCanvas = byId("line-chart");
const sliders = { intercept: byId("intercept"), slope: byId("slope") };
const selector = byId("training-house");
const startLine = { intercept: 30000, slope: 75 };
const line = { ...startLine };
const slopeStartArea = 1000;
const slopeRun = 1000;
const slopeGuide = byId("show-slope-guide");
const residualGuide = byId("show-training-residual");
const maxArea = Math.ceil(Math.max(...trainingPoints.map((point) => point.area)) / 1000) * 1000;
const maxPrice = Math.ceil(1.1 * Math.max(...trainingPoints.map((point) => point.price)) / 100000) * 100000;
const lineHandles = [
  { element: byId("shift-handle"), field: "intercept", area: maxArea * 0.11 },
  { element: byId("tilt-handle"), field: "slope", area: maxArea * 0.72 },
];
let lineChart = null;

function plotIntro() {
  const chart = drawAxes(byId("intro-chart"), {
    xMin: 0, xMax: maxArea, yMin: 0, yMax: maxPrice,
    xTicks: [1000, 2000, 3000], yTicks: [100000, 200000, 300000],
    xFormat: whole, yFormat: (price) => "$" + whole(price / 1000) + "k",
    xLabel: "Living area (ft²)", compact: true,
  });
  if (!chart) return;
  const fitted = models.size;
  strokeCurve(chart, [[0, fitted.intercept], [maxArea, predict(fitted, { area: maxArea })]], color.regression);
  trainingPoints.forEach((point) => drawPoint(chart, point.area, point.price, color.observed, 2.2));
  const example = exampleSales[0];
  drawPoint(chart, example.area, example.price, color.observed, 5, true);
  chart.ctx.restore();
}

function plotHouseTrace(chart, estimate, guess) {
  const { ctx, x, y, box } = chart;
  drawPoint(chart, anchor.area, estimate, color.houseTrace, 6);
  if (guess !== null) {
    const markerX = x(anchor.area);
    const markerY = y(guess);
    const radius = 8;
    ctx.beginPath();
    ctx.moveTo(markerX, markerY - radius);
    ctx.lineTo(markerX + radius, markerY);
    ctx.lineTo(markerX, markerY + radius);
    ctx.lineTo(markerX - radius, markerY);
    ctx.closePath();
    ctx.strokeStyle = color.houseTrace;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  if (estimate < 0 || estimate > maxPrice) return;
  const label = "House " + anchor.id + " estimate";
  ctx.font = "600 11px system-ui";
  const labelWidth = ctx.measureText(label).width;
  const labelFitsLeft = x(anchor.area) - box.left > labelWidth + 13;
  ctx.textAlign = labelFitsLeft ? "right" : "left";
  ctx.textBaseline = "bottom";
  const labelX = labelFitsLeft ? x(anchor.area) - 9 : Math.min(x(anchor.area) + 9, box.right - labelWidth - 4);
  const labelY = Math.max(box.top + 15, y(estimate) - 8);
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#f8faf6";
  ctx.lineWidth = 3;
  ctx.strokeText(label, labelX, labelY);
  ctx.fillStyle = color.houseTrace;
  ctx.fillText(label, labelX, labelY);
}

function plotSlopeGuide(chart) {
  if (!slopeGuide.checked) return;
  const { ctx, x, y, box } = chart;
  const fromArea = slopeStartArea;
  const toArea = fromArea + slopeRun;
  const base = line.intercept + line.slope * fromArea;
  const rise = line.slope * slopeRun;
  const ink = "#795a98";
  strokeCurve(chart, [[fromArea, base], [toArea, base], [toArea, base + rise]], ink, [3, 4]);
  drawPoint(chart, fromArea, base, color.regression, 4.5, true);
  drawPoint(chart, toArea, base + rise, color.regression, 4.5, true);
  if (box.right - box.left < 400) return;
  ctx.fillStyle = ink;
  ctx.font = "600 11px system-ui";
  ctx.textBaseline = "bottom";
  ctx.textAlign = "left";
  ctx.fillText(rise ? "rise" : "zero rise", x(toArea) + 5, y(base + rise / 2) - 3);
  if (y(base) >= box.top && y(base) <= box.bottom) {
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    const runLabelY = y(base) + 15 <= box.bottom ? y(base) + 3 : y(base) - 30;
    ctx.fillText("1,000 ft² run", x(fromArea + slopeRun / 2), runLabelY);
  }
}

function plotLine() {
  const anchorEstimate = line.intercept + line.slope * anchor.area;
  const guess = readGuess();
  const guessOutside = guess !== null && guess > maxPrice;
  const plottedGuess = guessOutside ? null : guess;
  byId("line-house-estimate").textContent = dollars(anchorEstimate);
  byId("line-house-calculation").textContent = priceEquation(trialSlopeTerm(), whole(anchor.area), line.intercept);
  byId("line-house-range").hidden = anchorEstimate >= 0 && anchorEstimate <= maxPrice;
  byId("line-guess-range").hidden = !guessOutside;
  byId("line-guess-key").hidden = plottedGuess === null;
  byId("line-residual-key").hidden = !residualGuide.checked;
  const xMax = maxArea + 160;
  lineChart = drawAxes(lineCanvas, {
    xMin: 0, xMax, yMin: 0, yMax: maxPrice,
    xTicks: Array.from({ length: maxArea / 1000 + 1 }, (_, index) => index * 1000),
    yTicks: Array.from({ length: maxPrice / 100000 + 1 }, (_, index) => index * 100000),
    xFormat: whole, yFormat: (price) => "$" + whole(price / 1000) + "k",
    xLabel: "Living area (ft²)",
  });
  if (!lineChart) return;
  const traceTop = Math.max(0, anchorEstimate, plottedGuess ?? 0);
  strokeCurve(lineChart, [[anchor.area, 0], [anchor.area, traceTop]], "#88a9bf", [4, 5]);
  strokeCurve(lineChart, [[0, line.intercept], [xMax, line.intercept + line.slope * xMax]], color.regression);
  trainingPoints.forEach((point) => drawPoint(lineChart, point.area, point.price, color.observed, 4.2));
  plotSlopeGuide(lineChart);
  if (residualGuide.checked) {
    const selected = trainingPoints[selector.selectedIndex];
    const predicted = line.intercept + line.slope * selected.area;
    strokeCurve(lineChart, [[selected.area, selected.price], [selected.area, predicted]], color.rust, [5, 4]);
    drawPoint(lineChart, selected.area, selected.price, color.rust, 6.5);
    drawPoint(lineChart, selected.area, predicted, color.rust, 5.5, true);
  }
  plotHouseTrace(lineChart, anchorEstimate, plottedGuess);
  lineChart.ctx.restore();
  for (const { element, area } of lineHandles) {
    const { box, x, y } = lineChart;
    element.style.left = x(area) + "px";
    element.style.top = Math.max(box.top + 9, Math.min(box.bottom - 9, y(line.intercept + line.slope * area))) + "px";
  }
}

function mseForLine(intercept, slope) {
  const { meanArea, meanPrice, meanAreaSquared, meanAreaTimesPrice, meanPriceSquared } = fitMoments;
  return meanPriceSquared + intercept ** 2 + slope ** 2 * meanAreaSquared
    - 2 * intercept * meanPrice - 2 * slope * meanAreaTimesPrice + 2 * intercept * slope * meanArea;
}

function workedList(rows) {
  return rows.map(([label, value, formula]) =>
    "<div><dt>" + label + (formula ? '<span class="worked-formula">' + formula + "</span>" : "")
    + "</dt><dd>" + value + "</dd></div>"
  ).join("");
}

function priceEquation(slope, input, intercept, format = dollars) {
  const sign = intercept < 0 ? " − " : " + ";
  const slopeTerm = typeof slope === "number" ? format(slope) : slope;
  return slopeTerm + " × " + input + sign + format(Math.abs(intercept));
}

function trialSlopeTerm() {
  const cents = line.slope * 100;
  if (Math.abs(cents - Math.round(cents)) < 1e-6) return dollars(line.slope);
  return "(" + dollars(line.slope * slopeRun) + " ÷ " + whole(slopeRun) + ")";
}

function renderLineCoefficients() {
  const rise = line.slope * slopeRun;
  const firstPrice = line.slope * slopeStartArea + line.intercept;
  const secondPrice = firstPrice + rise;
  const start = firstPrice < 0 ? "(" + dollars(firstPrice) + ")" : dollars(firstPrice);
  byId("line-slope-work").innerHTML = workedList([
    ["Slope m · rise ÷ run", "(" + dollars(secondPrice) + " − " + start + ") ÷ (" + whole(slopeStartArea + slopeRun)
      + " − " + whole(slopeStartArea) + ") ≈ <strong>" + dollars(line.slope) + " per ft²</strong>", "m = (ŷ₂ − ŷ₁) ÷ (x₂ − x₁)"],
    ["Intercept b", dollars(firstPrice) + " − " + trialSlopeTerm() + " × " + whole(slopeStartArea)
      + " ≈ <strong>" + dollars(line.intercept) + "</strong>", "b = ŷ₁ − m × x₁"],
  ]);
}

function renderExampleErrors(intercept, slope, mse) {
  let total = 0;
  byId("worked-training-rows").innerHTML = exampleSales.map((house) => {
    const estimate = intercept + slope * house.area;
    const residual = house.price - estimate;
    const squared = residual ** 2;
    total += squared;
    const cells = [whole(house.area) + " ft²", dollars(house.price), dollars(estimate),
      signedDollars(residual), decimal(squared) + " dollars²"];
    return '<tr><th scope="row">' + house.id + "</th><td>" + cells.join("</td><td>") + "</td></tr>";
  }).join("");
  byId("example-mse").textContent = decimal(total) + " ÷ " + exampleSales.length + " ≈ "
    + decimal(total / exampleSales.length) + " dollars²";
  byId("all-training-mse").textContent = decimal(mse * split.train) + " ÷ " + split.train
    + " ≈ " + decimal(mse) + " dollars²";
}

function setThreeSaleFit() {
  const count = exampleSales.length;
  const meanArea = exampleSales.reduce((sum, house) => sum + house.area, 0) / count;
  const meanPrice = exampleSales.reduce((sum, house) => sum + house.price, 0) / count;
  const centeredSales = exampleSales.map((house) => {
    const areaDifference = house.area - meanArea;
    const priceDifference = house.price - meanPrice;
    return {
      house,
      areaDifference,
      priceDifference,
      product: areaDifference * priceDifference,
      areaSquared: areaDifference ** 2,
    };
  });
  const crossProducts = centeredSales.reduce((sum, sale) => sum + sale.product, 0);
  const areaSquares = centeredSales.reduce((sum, sale) => sum + sale.areaSquared, 0);
  const slope = crossProducts / areaSquares;
  const slopeTimesMeanArea = slope * meanArea;
  const intercept = meanPrice - slopeTimesMeanArea;

  byId("ols-toy-means").innerHTML = workedList([
    ["Mean area x̄", "(" + exampleSales.map(({ area }) => whole(area)).join(" + ") + ") ÷ "
      + count + " ≈ <strong>" + decimal(meanArea) + " ft²</strong>"],
    ["Mean price ȳ", "(" + exampleSales.map(({ price }) => dollars(price, false)).join(" + ") + ") ÷ "
      + count + " = <strong>" + dollars(meanPrice) + "</strong>"],
  ]);
  byId("ols-toy-rows").innerHTML = centeredSales.map(({ house, areaDifference, priceDifference, product, areaSquared }) => {
    const cells = [
      whole(house.area) + " − " + decimal(meanArea) + "<br>≈ <strong>" + decimal(areaDifference) + "</strong>",
      dollars(house.price, false) + " − " + dollars(meanPrice) + "<br>= <strong>" + dollars(priceDifference) + "</strong>",
      "(" + decimal(areaDifference) + ") × (" + decimal(priceDifference) + ")<br>≈ <strong>" + decimal(product) + "</strong>",
      "(" + decimal(areaDifference) + ")²<br>≈ <strong>" + decimal(areaSquared) + "</strong>",
    ];
    return '<tr><th scope="row">' + house.id + "</th><td>" + cells.join("</td><td>") + "</td></tr>";
  }).join("");
  byId("ols-toy-product-total").textContent = decimal(crossProducts);
  byId("ols-toy-square-total").textContent = decimal(areaSquares);
  byId("ols-toy-coefficients").innerHTML = workedList([
    ["Slope for three sales", decimal(crossProducts) + " ÷ " + decimal(areaSquares) + " ≈ <strong>"
      + dollars(slope) + " per ft²</strong>", "m = Σ(Δxᵢ × Δyᵢ) ÷ Σ(Δxᵢ)²"],
    ["Intercept for three sales", "m × x̄ ≈ " + dollars(slopeTimesMeanArea) + "<br>" + dollars(meanPrice)
      + " − " + dollars(slopeTimesMeanArea) + " ≈ <strong>" + dollars(intercept) + "</strong>", "b = ȳ − m × x̄"],
  ]);
}

function setFitArithmetic() {
  setThreeSaleFit();
  const { meanArea, meanPrice, meanAreaSquared, meanAreaTimesPrice } = fitMoments;
  const house = exampleSales[0];
  const areaDeviation = house.area - meanArea;
  const priceDeviation = house.price - meanPrice;
  const crossProducts = (meanAreaTimesPrice - meanArea * meanPrice) * split.train;
  const areaSquares = (meanAreaSquared - meanArea ** 2) * split.train;
  const fitted = models.size;
  const slope = fitted.coefficients.area;
  byId("fitted-equation").textContent = "ŷ ≈ " + priceEquation(slope, "area in ft²", fitted.intercept);
  byId("ols-arithmetic").innerHTML = workedList([
    ["Training means", "x̄ ≈ " + decimal(meanArea) + " ft² · ȳ ≈ " + dollars(meanPrice)],
    ["House " + house.id + " deviations", whole(house.area) + " − " + decimal(meanArea) + " ≈ "
      + decimal(areaDeviation) + " ft² · " + dollars(house.price) + " − " + dollars(meanPrice)
      + " ≈ " + dollars(priceDeviation)],
    ["Its two contributions", "Δx × Δy ≈ " + decimal(areaDeviation * priceDeviation)
      + " · (Δx)² ≈ " + decimal(areaDeviation ** 2)],
    ["Slope over " + split.train + " sales", decimal(crossProducts) + " ÷ " + decimal(areaSquares)
      + " ≈ <strong>" + dollars(slope) + " per ft²</strong>", "m = Σ(Δxᵢ × Δyᵢ) ÷ Σ(Δxᵢ)²"],
    ["Intercept", "m × x̄ ≈ " + dollars(slope * meanArea) + "<br>" + dollars(meanPrice) + " − " + dollars(slope * meanArea)
      + " ≈ <strong>" + dollars(fitted.intercept) + "</strong>", "b = ȳ − m × x̄"],
  ]);
}

function renderLine() {
  const selected = trainingPoints[selector.selectedIndex];
  const { intercept, slope } = line;
  const estimate = intercept + slope * selected.area;
  const residual = selected.price - estimate;
  const mse = mseForLine(intercept, slope);
  const squared = residual ** 2;
  sliders.intercept.value = intercept;
  sliders.slope.value = slope;
  byId("intercept-value").textContent = dollars(intercept);
  byId("slope-value").textContent = dollars(slope) + " / ft²";
  byId("live-equation").textContent = "ŷ ≈ " + priceEquation(slope, "area in ft²", intercept);
  renderLineCoefficients();
  byId("residual-direction").textContent = residual > 0
    ? "The actual dot is above the line. The residual is positive and the estimate was too low."
    : residual < 0
      ? "The actual dot is below the line. The residual is negative and the estimate was too high."
      : "The dot is on the line. The residual is zero.";
  byId("line-calculation").innerHTML = workedList([
    ["House " + selected.id, whole(selected.area) + " ft² · Actual " + dollars(selected.price)],
    ["Prediction", priceEquation(slope, whole(selected.area), intercept) + " ≈ <strong>" + dollars(estimate) + "</strong>", "ŷᵢ = m × xᵢ + b"],
    ["Residual", dollars(selected.price) + " − (" + dollars(estimate) + ") ≈ <strong>" + signedDollars(residual) + "</strong>", "eᵢ = yᵢ − ŷᵢ"],
    ["Squared residual", "(" + dollars(residual) + ")² ≈ " + decimal(squared) + " dollars²", "eᵢ² = (yᵢ − ŷᵢ)²"],
    ["Training mean squared error (MSE)", decimal(mse * split.train) + " total squared dollars ÷ " + whole(split.train)
      + " ≈ <strong>" + decimal(mse) + "</strong> dollars²", "MSE = Σ eᵢ² ÷ n"],
    ["Training root mean squared error (RMSE)", "√(" + decimal(mse) + " dollars²) ≈ <strong>"
      + dollars(Math.sqrt(mse)) + "</strong>", "RMSE = √MSE"],
  ]);
  renderExampleErrors(intercept, slope, mse);
  plotLine();
}

function setLine(intercept, slope, message) {
  byId("line-fit-message").textContent = message;
  Object.assign(line, { intercept, slope });
  renderLine();
}

function setLineControls() {
  slopeGuide.addEventListener("change", plotLine);
  residualGuide.addEventListener("change", plotLine);
  lineGuess.addEventListener("input", () => {
    openingGuess.value = lineGuess.value;
    plotLine();
  });
  selector.innerHTML = trainingPoints.map((house) =>
    '<option value="' + house.id + '">House ' + house.id + ' · ' + whole(house.area) + ' ft²</option>'
  ).join("");
  function selectTrainingHouse() {
    residualGuide.checked = true;
    renderLine();
  }
  selector.addEventListener("change", selectTrainingHouse);
  const coefficientFeedback = {
    slope: "The line tilted around its intercept.",
    intercept: "The line shifted by the same amount at every area.",
  };
  for (const name of Object.keys(sliders)) {
    sliders[name].addEventListener("input", () => {
      line[name] = Number(sliders[name].value);
      byId("line-fit-message").textContent = coefficientFeedback[name];
      renderLine();
    });
  }
  for (const { element, field, area } of lineHandles) {
    let drag = null;
    element.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || !lineChart) return;
      const { top, bottom } = lineChart.box;
      drag = { pointer: event.pointerId, y: event.clientY, value: line[field], pricePerPixel: maxPrice / (bottom - top) };
      element.setPointerCapture(event.pointerId);
    });
    element.addEventListener("pointermove", (event) => {
      if (drag?.pointer !== event.pointerId) return;
      const delta = (drag.y - event.clientY) * drag.pricePerPixel;
      const value = drag.value + (field === "slope" ? delta / area : delta);
      const slider = sliders[field];
      const clipped = Math.max(Number(slider.min), Math.min(Number(slider.max), value));
      setLine(
        field === "intercept" ? clipped : line.intercept,
        field === "slope" ? clipped : line.slope,
        coefficientFeedback[field],
      );
    });
    element.addEventListener("lostpointercapture", () => { drag = null; });
  }
  byId("reset-line").addEventListener("click", () => setLine(
    startLine.intercept, startLine.slope, "The trial line is back to $75 per ft² with a $30,000 intercept.",
  ));
  lineCanvas.addEventListener("click", (event) => {
    if (!lineChart) return;
    const rect = lineCanvas.getBoundingClientRect();
    const hit = trainingPoints
      .map((point) => ({
        point,
        distance: Math.hypot(event.clientX - rect.left - lineChart.x(point.area),
          event.clientY - rect.top - lineChart.y(point.price)),
      }))
      .reduce((nearest, candidate) => candidate.distance < nearest.distance ? candidate : nearest);
    if (hit.distance < 13) {
      selector.value = hit.point.id;
      selectTrainingHouse();
    }
  });
  renderLine();
  setFitArithmetic();
}

function readGuess() {
  return openingGuess.value === "" || !openingGuess.validity.valid ? null : Number(openingGuess.value);
}

function renderGuess() {
  const guess = readGuess();
  const output = byId("guess-result");
  const error = byId("guess-error");
  output.hidden = guess === null;
  error.hidden = guess === null;
  if (!output.hidden) output.textContent = "Your guess was " + dollars(guess) + ".";
  if (!error.hidden) error.textContent = "Your guess differed from the recorded price by "
    + dollars(Math.abs(anchor.price - guess)) + ".";
}

function renderLineHandoff() {
  const fitted = models.size;
  const lastLineWasFitted = line.intercept === fitted.intercept && line.slope === fitted.coefficients.area;
  const notice = byId("line-handoff");
  notice.hidden = !visitedLine || lastLineWasFitted;
  if (!notice.hidden) {
    notice.textContent = "Your last line estimated " + dollars(line.intercept + line.slope * anchor.area)
      + " for House " + anchor.id + ". The prediction card uses the fitted coefficients from all "
      + whole(split.train) + " training houses.";
  }
}

const priceUnit = 1000;
const trialIntercept = startLine.intercept / priceUnit;
const trialSlope = startLine.slope;
const initialCost = scaledCost(trialIntercept, trialSlope);
const leastSquaresCost = models.size.metrics.train.mse / priceUnit ** 2;
const minimumFixedSlope = (fitMoments.meanAreaTimesPrice - startLine.intercept * fitMoments.meanArea)
  / fitMoments.meanAreaSquared;
const costSlope = byId("cost-slope");
let displayedSlope = trialSlope;
let cancelCostTransition = () => {};

function scaledCost(intercept, slope) {
  // Scaling the input and target by the same 1,000 keeps the slope's numeric value.
  return mseForLine(intercept * priceUnit, slope) / priceUnit ** 2;
}

function costGradient(intercept, slope) {
  const meanX = fitMoments.meanArea / priceUnit;
  const meanY = fitMoments.meanPrice / priceUnit;
  const meanXX = fitMoments.meanAreaSquared / priceUnit ** 2;
  const meanXY = fitMoments.meanAreaTimesPrice / priceUnit ** 2;
  return {
    b: 2 * (intercept + slope * meanX - meanY),
    m: 2 * (intercept * meanX + slope * meanXX - meanXY),
  };
}

function drawTrainingLine(canvas, intercept, slope) {
  const chart = drawAxes(canvas, {
    xMin: 0, xMax: maxArea, yMin: 0, yMax: maxPrice,
    xTicks: [0, 1000, 2000, 3000], yTicks: [0, 100000, 200000, 300000, 400000],
    xFormat: (area) => whole(area / priceUnit), yFormat: (price) => "$" + whole(price / priceUnit) + "k",
    xLabel: "Living area (1,000 ft²)",
  });
  if (!chart) return;
  const house = exampleSales[0];
  const interceptDollars = intercept * priceUnit;
  const estimate = interceptDollars + slope * house.area;
  strokeCurve(chart, [[0, interceptDollars], [maxArea, interceptDollars + slope * maxArea]], color.regression);
  trainingPoints.forEach((sale) => drawPoint(chart, sale.area, sale.price, color.observed, 3.4));
  strokeCurve(chart, [[house.area, house.price], [house.area, estimate]], color.rust, [4, 4]);
  drawPoint(chart, house.area, house.price, color.rust, 5);
  drawPoint(chart, house.area, estimate, color.rust, 4.5, true);
  chart.ctx.restore();
}

function plotCostCurve() {
  drawTrainingLine(byId("cost-line-chart"), trialIntercept, displayedSlope);
  const min = Number(costSlope.min);
  const max = Number(costSlope.max);
  const chart = drawAxes(byId("cost-chart"), {
    xMin: min, xMax: max, yMin: 0, yMax: 16000,
    xTicks: [40, 75, 100, 125, 150], yTicks: [0, 4000, 8000, 12000, 16000],
    xFormat: whole, yFormat: whole, xLabel: "Slope m ($1k per 1,000 ft²)",
  });
  if (!chart) return;
  const candidates = Array.from({ length: 81 }, (_, i) => {
    const slope = min + (max - min) * i / 80;
    return [slope, scaledCost(trialIntercept, slope)];
  });
  strokeCurve(chart, candidates, color.regression);
  drawPoint(chart, displayedSlope, scaledCost(trialIntercept, displayedSlope), color.rust, 6);
  chart.ctx.restore();
}

function plotOlsCostCurve() {
  const bestSlope = models.size.coefficients.area;
  const sseAt = (slope) => {
    const intercept = fitMoments.meanPrice - slope * fitMoments.meanArea;
    return mseForLine(intercept, slope) * split.train;
  };
  const xMin = bestSlope - 45;
  const xMax = bestSlope + 45;
  const bestSse = sseAt(bestSlope);
  const edgeSse = sseAt(xMax);
  const range = edgeSse - bestSse;
  const chart = drawAxes(byId("ols-cost-chart"), {
    xMin, xMax, yMin: bestSse - range * .2, yMax: edgeSse + range * .12,
    xTicks: [bestSlope], yTicks: [], xFormat: dollars, xLabel: "House-price slope, m ($/ft²)", compact: true,
  });
  if (!chart) return;
  const curve = Array.from({ length: 81 }, (_, index) => {
    const slope = xMin + (xMax - xMin) * index / 80;
    return [slope, sseAt(slope)];
  });
  strokeCurve(chart, curve, color.regression);
  strokeCurve(chart, [[bestSlope - 12, bestSse], [bestSlope + 12, bestSse]], color.green, [3, 4]);
  const { ctx, x, y } = chart;
  ctx.font = "650 11px system-ui";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  [bestSlope - 29, bestSlope, bestSlope + 29].forEach((slope, index) => {
    const sse = sseAt(slope);
    drawPoint(chart, slope, sse, color.green, 10);
    ctx.fillStyle = "#fff";
    ctx.fillText(String(index + 1), x(slope), y(sse));
  });
  ctx.restore();
}

function equationFraction(numerator, denominator) {
  return "<math><mfrac><mtext>" + numerator + "</mtext><mtext>" + denominator + "</mtext></mfrac></math>";
}

function renderCostValues(slope) {
  const house = exampleSales[0];
  const x = house.area / priceUnit;
  const input = "(" + equationFraction(whole(house.area), whole(priceUnit)) + ")";
  const prediction = trialIntercept + slope * x;
  const residual = house.price / priceUnit - prediction;
  const loss = scaledCost(trialIntercept, slope);
  const derivative = costGradient(trialIntercept, slope).m;
  byId("cost-slope-value").textContent = decimal(slope) + " ($1k per 1,000 ft²)";
  byId("cost-work").innerHTML = workedList([
    ["House " + house.id + " estimate ($1k)", priceEquation(slope, input, trialIntercept, decimal)
      + " ≈ <strong>" + decimal(prediction) + "</strong>", "ŷ = m × x + b"],
    ["One squared loss", "(" + decimal(house.price / priceUnit) + " − " + decimal(prediction)
      + ")² ≈ " + decimal(residual ** 2) + " ($1k)²", "(y − ŷ)²"],
    ["Cost for all " + whole(split.train) + " training sales",
      equationFraction(decimal(loss * split.train), whole(split.train))
      + " ≈ <strong>" + decimal(loss) + " ($1k)²</strong>", "J = " + equationFraction("SSE", "n")],
  ]);
  byId("cost-direction").textContent = Math.abs(derivative) < 1e-6
    ? "The cost curve is flat here. This is the best slope while the intercept is fixed at $30,000."
    : "At this point the cost gradient is " + decimal(derivative)
      + ". A small move " + (derivative < 0 ? "right, increasing m," : "left, decreasing m,") + " lowers cost.";
}

function selectCostSlope(slope, animate = false) {
  cancelCostTransition();
  costSlope.value = slope;
  renderCostValues(slope);
  const origin = displayedSlope;
  if (animate) {
    cancelCostTransition = animatePlot((part) => {
      displayedSlope = origin + part * (slope - origin);
      plotCostCurve();
    });
  } else {
    displayedSlope = slope;
    plotCostCurve();
  }
}

const learningRate = byId("learning-rate");
const gradientStep = byId("gradient-step");
const gradientPlay = byId("gradient-play");
const gradientFinish = byId("gradient-finish");
const maximumSteps = 1000;
const lossLimit = initialCost * 15;
let gradientHistory = [{ b: trialIntercept, m: trialSlope, loss: initialCost }];
let gradientTimer = null;
let lastUpdate = null;

function gradientIsDone() {
  return gradientHistory.length > maximumSteps || gradientHistory.at(-1).loss >= lossLimit;
}

function renderGradientControls() {
  const done = gradientIsDone();
  const running = gradientTimer !== null;
  gradientPlay.textContent = running ? "Pause" : "Run 30 steps";
  gradientPlay.disabled = done;
  gradientStep.disabled = done || running;
  gradientFinish.disabled = done || running;
}

function stopGradientRun() {
  if (gradientTimer !== null) clearTimeout(gradientTimer);
  gradientTimer = null;
  renderGradientControls();
}

function nextGradientUpdate() {
  const current = gradientHistory.at(-1);
  const rate = Number(learningRate.value);
  const grad = costGradient(current.b, current.m);
  const b = current.b - rate * grad.b;
  const m = current.m - rate * grad.m;
  return { current, grad, rate, next: { b, m, loss: scaledCost(b, m) } };
}

function advanceGradient(count) {
  for (let i = 0; i < count && !gradientIsDone(); i++) {
    lastUpdate = nextGradientUpdate();
    gradientHistory.push(lastUpdate.next);
  }
  renderGradient();
}

function plotGradient() {
  const current = gradientHistory.at(-1);
  drawTrainingLine(byId("gradient-line-chart"), current.b, current.m);
  const endStep = gradientHistory.length - 1;
  const largestCost = Math.max(...gradientHistory.map(({ loss }) => loss));
  const xMax = endStep <= 30 ? 30 : Math.ceil(endStep / 100) * 100;
  const yStep = 1000 * Math.ceil((largestCost - 2000) / 4000);
  const chart = drawAxes(byId("gradient-loss-chart"), {
    xMin: 0, xMax, yMin: 2000, yMax: 2000 + 4 * yStep,
    xTicks: [0, xMax / 2, xMax], yTicks: Array.from({ length: 5 }, (_, i) => 2000 + i * yStep),
    xFormat: whole, yFormat: whole, xLabel: "Update step · MSE in ($1k)²",
  });
  if (!chart) return;
  strokeCurve(chart, [[0, leastSquaresCost], [xMax, leastSquaresCost]], color.text, [5, 4]);
  strokeCurve(chart, gradientHistory.map(({ loss }, i) => [i, loss]), color.regression);
  drawPoint(chart, endStep, current.loss, color.regression, 5);
  chart.ctx.restore();
}

function gradientDirection(gradient, current, next) {
  const before = decimal(current);
  const after = decimal(next);
  if (before === after) return "This step leaves the displayed value at " + before + ".";
  const sign = gradient < 0 ? "Negative" : "Positive";
  const direction = gradient < 0 ? "Increase" : "Decrease";
  return sign + " gradient (" + decimal(gradient) + "). " + direction + " from " + before + " to " + after + ".";
}

function renderGradient() {
  const step = gradientHistory.length - 1;
  const { current, grad, rate, next } = lastUpdate ?? nextGradientUpdate();
  const report = byId("gradient-status");
  const latestCost = gradientHistory.at(-1).loss;
  let observation = step === 0 ? " First update preview." : "";
  if (latestCost >= lossLimit) observation = " The large step size made the cost grow. The run paused. Choose a smaller rate to retry.";
  else if (decimal(latestCost) === decimal(leastSquaresCost)) observation = " The training cost rounds to the same value as the direct least-squares minimum.";
  report.textContent = "Step " + whole(step) + " · Training MSE " + decimal(latestCost) + " ($1k)²." + observation;
  byId("gradient-slope-direction").textContent = gradientDirection(grad.m, current.m, next.m);
  byId("gradient-intercept-direction").textContent = gradientDirection(grad.b, current.b, next.b);
  const house = exampleSales[0];
  const area = house.area / priceUnit;
  const areaInput = "(" + equationFraction(whole(house.area), whole(priceUnit)) + ")";
  const actualPrice = house.price / priceUnit;
  const estimate = current.m * area + current.b;
  const residual = actualPrice - estimate;
  byId("gradient-house-work").innerHTML = workedList([
    ["Estimate ŷᵢ ($1k)", priceEquation(current.m, areaInput, current.b, decimal)
      + " ≈ <strong>" + decimal(estimate) + "</strong>", "ŷᵢ = m × xᵢ + b"],
    ["Residual eᵢ ($1k)", decimal(actualPrice) + " − (" + decimal(estimate) + ") ≈ <strong>"
      + decimal(residual) + "</strong>", "eᵢ = actual − estimate"],
    ["Area × residual", areaInput + " × (" + decimal(residual) + ") ≈ <strong>"
      + decimal(area * residual) + "</strong>", "xᵢ × eᵢ"],
  ]);
  const showGradient = (gradient, contribution) => {
    const mean = -gradient / 2;
    const total = mean * split.train;
    return "Mean of " + contribution + " ≈ " + equationFraction(decimal(total), whole(split.train))
      + " ≈ <strong>" + decimal(mean) + "</strong><br>−2 × (" + decimal(mean) + ") ≈ " + decimal(gradient);
  };
  const calculate = (parameter, gradientSymbol) => {
    const product = decimal(rate * grad[parameter]);
    return "α × " + gradientSymbol + " ≈ " + decimal(rate) + " × (" + decimal(grad[parameter]) + ") ≈ " + product
      + "<br>" + decimal(current[parameter]) + " − (" + product + ") ≈ <strong>" + decimal(next[parameter]) + "</strong>";
  };
  const slopeGradient = equationFraction("∂J", "∂m");
  const interceptGradient = equationFraction("∂J", "∂b");
  byId("gradient-work").innerHTML = workedList([
    ["Slope gradient", showGradient(grad.m, "area × residual products"), slopeGradient + " = −2 × mean(xᵢ × eᵢ)"],
    ["Intercept gradient", showGradient(grad.b, "residuals"), interceptGradient + " = −2 × mean(eᵢ)"],
    ["Update slope m", calculate("m", slopeGradient), "m next = m − α × " + slopeGradient],
    ["Update intercept b", calculate("b", interceptGradient), "b next = b − α × " + interceptGradient],
    ["Training mean squared error (MSE)", decimal(current.loss) + " → <strong>" + decimal(next.loss) + "</strong> ($1k)²"],
  ]);
  if (gradientIsDone() && gradientTimer !== null) stopGradientRun();
  else renderGradientControls();
  renderFitCrossCheck();
  plotGradient();
}

function renderFitCrossCheck() {
  const current = gradientHistory.at(-1);
  const step = gradientHistory.length - 1;
  const fitted = models.size;
  const gradientMse = decimal(current.loss);
  const directMse = decimal(leastSquaresCost);
  const mseGap = Math.max(0, current.loss - leastSquaresCost);
  byId("fit-iteration").textContent = "Step " + whole(step);
  byId("fit-cross-check").innerHTML = [
    ["Slope per ft²", dollars(current.m), dollars(fitted.coefficients.area)],
    ["Intercept", dollars(current.b * priceUnit), dollars(fitted.intercept)],
    ["Training MSE<br>($1k)²", gradientMse, directMse],
  ].map(([measure, gradient, direct]) => '<tr><th scope="row">' + measure + "</th><td>"
    + gradient + "</td><td>" + direct + "</td></tr>").join("");
  const gapText = mseGap < 0.01
    ? "The training MSE gap is less than 0.01 ($1k)²."
    : "Training MSE gap ≈ " + gradientMse + " − " + directMse + " ≈ " + decimal(mseGap) + " ($1k)².";
  byId("fit-comparison-note").textContent = gradientMse === directMse
    ? gapText + " Both scores round to the same value."
    : gapText + " The gap uses unrounded scores.";
}

function setOptimization() {
  costSlope.addEventListener("input", () => selectCostSlope(Number(costSlope.value)));
  for (const button of all("[data-cost-slope]")) {
    button.addEventListener("click", () => selectCostSlope(Number(button.dataset.costSlope), true));
  }
  byId("cost-minimum").addEventListener("click", () => selectCostSlope(minimumFixedSlope, true));
  selectCostSlope(trialSlope);

  const reset = () => {
    stopGradientRun();
    gradientHistory = [{ b: trialIntercept, m: trialSlope, loss: initialCost }];
    lastUpdate = null;
    renderGradient();
  };
  byId("gradient-reset").addEventListener("click", reset);
  learningRate.addEventListener("change", reset);
  gradientStep.addEventListener("click", () => advanceGradient(1));
  gradientFinish.addEventListener("click", () => advanceGradient(maximumSteps));
  gradientPlay.addEventListener("click", () => {
    if (gradientTimer !== null) {
      stopGradientRun();
      return;
    }
    if (motionPreference.matches) {
      advanceGradient(30);
      return;
    }
    const end = gradientHistory.length + 30;
    const tick = () => {
      advanceGradient(1);
      if (gradientIsDone() || gradientHistory.length >= end) stopGradientRun();
      else gradientTimer = setTimeout(tick, 55);
    };
    gradientTimer = setTimeout(tick, 0);
    renderGradientControls();
  });
  const fitButton = byId("fit-line");
  const fitResult = byId("fitted-result");
  reveal(fitButton, fitResult, "Show least-squares fit", "Hide least-squares fit");
  fitButton.addEventListener("click", () => {
    if (fitResult.hidden) return;
    setLine(models.size.intercept, models.size.coefficients.area,
      "This line has the lowest training MSE among straight lines with an intercept.");
  });
  renderGradient();
}

function reveal(button, target, openLabel, closeLabel) {
  button.addEventListener("click", () => {
    target.hidden = !target.hidden;
    button.setAttribute("aria-expanded", String(!target.hidden));
    button.textContent = target.hidden ? openLabel : closeLabel;
  });
}

function setTraining() {
  const groups = [
    ["Train", split.train, "Learn the intercept and slopes. The baseline also comes from these rows."],
    ["Validation", split.validation, "Compare models and choose one. House " + anchor.id + " is one of these sales."],
    ["Final test", split.test, "Check the chosen model once on a new group of houses."],
  ];
  byId("split-flow").innerHTML = groups.map(([label, count, detail]) =>
    "<div><h2>" + label + " · " + whole(count) + "</h2><p>" + detail + "</p></div>"
  ).join("");
  const estimate = predict(models.size, anchor);
  const residual = anchor.price - estimate;
  byId("trained-prediction").textContent = dollars(estimate);
  byId("trained-formula").textContent = priceEquation(models.size.coefficients.area, whole(anchor.area), models.size.intercept)
    + " ≈ " + dollars(estimate);
  byId("sale-price-calculation").innerHTML = '<dl class="worked">' + workedList([
    ["Actual sale price", "<strong>" + dollars(anchor.price) + "</strong>"],
    ["Residual", dollars(anchor.price) + " − " + dollars(estimate) + " = <strong>" + signedDollars(residual) + "</strong>", "e = y − ŷ"],
    ["Absolute error", "|" + signedDollars(residual) + "| = " + dollars(Math.abs(residual)), "|e|"],
    ["Squared residual", "(" + dollars(residual) + ")² ≈ " + decimal(residual ** 2) + " dollars²", "e² = (y − ŷ)²"],
  ]) + "</dl><p>The model underestimated this sale. Results use full-precision coefficients and dollars are rounded for display.</p>";
  reveal(byId("reveal-price"), byId("price-result"), "Reveal actual sale price", "Hide actual sale price");
}

function validationWorkedExample(metric, model) {
  const demoError = anchor.price - predict(model, anchor);
  const { mae, mse, rmse, r2 } = model.metrics.validation;
  const n = split.validation;
  const sse = mse * n;
  if (metric === "r2") {
    const { mean, sst } = targetReference.validation;
    return {
      name: "Coefficient of determination (R²)",
      formula: "R² = 1 − SSE ÷ SST",
      rows: [
        ["House " + anchor.id + " squared residual", "(" + dollars(demoError) + ")² ≈ " + decimal(demoError ** 2) + " dollars²", "eᵢ²"],
        ["Validation mean price", dollars(mean * n, false) + " ÷ " + whole(n) + " ≈ " + dollars(mean), "ȳ = Σ yᵢ ÷ n"],
        ["Sum of squared errors (SSE)", decimal(sse) + " dollars² across " + whole(n) + " houses", "SSE = Σ(yᵢ − ŷᵢ)²"],
        ["Total sum of squares (SST)", decimal(sst) + " dollars² across the same houses", "SST = Σ(yᵢ − ȳ)²"],
        ["R² · relative score", "1 − " + decimal(sse) + " ÷ " + decimal(sst) + " ≈ <strong>" + decimal(r2) + "</strong>"],
      ],
      meaning: "This model has about " + decimal(100 * Math.abs(r2)) + (r2 < 0 ? "% more" : "% less")
        + " squared error than predicting the validation mean for every house. "
        + "R² = 1 means every estimate matches its actual price. R² = 0 means the model and the mean-price reference have the same total squared error. A negative value means larger squared error than that reference.",
      detail: "<p>For R² the reference is the mean actual price of the group you score. The mean-price model in the chart uses the training mean, "
        + dollars(models.baseline.intercept) + ", which we can compute before predicting validation houses.</p>"
        + '<p>R² has no units. When every actual price is the same, SST is zero and this formula is undefined. '
        + '<a href="https://scikit-learn.org/stable/modules/generated/sklearn.metrics.r2_score.html">scikit-learn R² reference</a></p>',
    };
  }
  if (metric === "mae") {
    return {
      name: "Mean absolute error (MAE)",
      formula: "MAE = Σ |eᵢ| ÷ n",
      rows: [
        ["House " + anchor.id + " absolute error", "|" + signedDollars(demoError) + "| = " + dollars(Math.abs(demoError)), "|eᵢ|"],
        ["Sum of absolute errors", dollars(mae * n) + " across all " + whole(n) + " validation houses", "Σ |eᵢ|"],
        ["Average miss", dollars(mae * n) + " ÷ " + whole(n) + " ≈ <strong>" + dollars(mae) + "</strong>", "MAE = Σ |eᵢ| ÷ n"],
      ],
      meaning: "On validation, the predictions missed by " + dollars(mae) + " on average in either direction.",
    };
  }
  return {
    name: "Root mean squared error (RMSE)",
    formula: "RMSE = √(SSE ÷ n) = √MSE",
    rows: [
      ["House " + anchor.id + " squared residual", "(" + dollars(demoError) + ")² ≈ " + decimal(demoError ** 2) + " dollars²", "eᵢ²"],
      ["Sum of squared errors (SSE)", decimal(sse) + " dollars² across all " + whole(n) + " validation houses", "SSE = Σ eᵢ²"],
      ["Mean squared error (MSE)", decimal(sse) + " ÷ " + whole(n) + " ≈ " + decimal(mse) + " dollars²", "MSE = SSE ÷ n"],
      ["Square root", "√" + decimal(mse) + " ≈ <strong>" + dollars(rmse) + "</strong>", "RMSE = √MSE"],
    ],
    meaning: "Squaring gives larger misses more weight. Taking the square root returns the score to dollars.",
  };
}

function renderComparison() {
  const metric = byId("metric").value;
  const isR2 = metric === "r2";
  const scores = modelEntries.map(({ key }) => models[key].metrics.validation[metric]);
  const minimum = isR2 ? Math.min(-0.05, ...scores) : 0;
  const maximum = isR2 ? 1 : Math.max(...scores);
  const position = (value) => 100 * (value - minimum) / (maximum - minimum);
  const zero = position(0);
  byId("metric-direction").textContent = isR2
    ? "Higher is better. The vertical mark is zero, and the right edge is 1."
    : "Lower error is better. Each bar represents the model’s error in dollars.";
  byId("comparison").innerHTML = modelEntries.map(({ key, name, features }, index) => {
    const value = scores[index];
    const end = position(value);
    const meterClass = "meter" + (isR2 ? " has-zero" : "") + (value < 0 ? " is-negative" : "");
    return '<div class="comparison-row' + (key === selectedModel ? ' is-selected' : '') + '"><div><span class="model-name">'
      + name + '</span><small>' + features + '</small></div><div class="' + meterClass
      + '" aria-hidden="true" style="--meter-zero:' + zero + '%"><span style="left:' + Math.min(zero, end)
      + '%;width:' + Math.abs(end - zero) + '%"></span></div><strong>' + (isR2 ? decimal(value) : dollars(value)) + '</strong></div>';
  }).join("");

  const exampleModel = modelEntries.find(({ key }) => key === byId("validation-model").value);
  const example = validationWorkedExample(metric, models[exampleModel.key]);
  byId("metric-explanation").innerHTML = "<h3>" + example.name + '</h3><p class="formula">'
    + example.formula + '</p><p class="quiet">Model in this example <strong>' + exampleModel.name + '</strong>. Each i is one validation house. Here n = ' + whole(split.validation)
    + ' and eᵢ = actual − predicted.</p><dl class="worked">' + workedList(example.rows)
    + "</dl><p>" + example.meaning + "</p>" + (example.detail || "")
    + "<p><strong>Selection rule.</strong> The three-feature model had the lowest validation RMSE, "
    + dollars(models[selectedModel].metrics.validation.rmse) + ", so we chose it for final testing.</p>";
}

// The diagnostic uses two small illustrative datasets. Each coefficient array
// represents least squares in the scaled coordinate z = (x - 4) / 4.
const samples = [
  [[0, 90], [0.9, 86], [2.12, 148], [3.5, 170], [4.35, 232], [5.4, 256], [6.6, 349], [7.5, 392]],
  [[0, 70], [0.82, 109], [1.8, 116], [2.93, 181], [4.25, 203], [5.18, 271], [6.35, 313], [7.5, 405]],
];
const validationSample = [[0.35, 84], [1.5, 119], [2.7, 150], [3.2, 176], [3.95, 198], [4.85, 250], [5.95, 298], [7.05, 373]];
const diagnosticFits = [
  [
    [215.375],
    [202.78940567, 173.21882233, 54.2782939],
    [208.0773316, 303.69702643, -218.47714688, -1601.35646426, 1250.66855886, 4298.90597557, -1251.29264449, -3102.27043866],
  ],
  [
    [208.5],
    [207.0353395, 175.57919526, 47.03039161],
    [195.52074294, 85.81620206, 480.11634402, 1115.1522388, -1887.93039762, -3433.01027651, 1799.50249567, 2749.25102066],
  ],
];
const diagnosticMessages = [
  "One flat price misses the relationship between size and price. It performs poorly on both groups. Let the estimate change with size or try relevant pre-sale features.",
  "This curve captures the broad pattern. Its validation error is lower than the other two fits. Refitting it on a second sample helps show how stable the estimate is.",
  "The curve gets every training point right in this small example. Its validation error rises because the extra bends follow noise. Try using a simpler fit on the same split.",
];
let complexity = 1;

function predictSample(coefficients, x) {
  return coefficients.reduceRight((accumulator, coefficient) =>
    accumulator * (x - 4) / 4 + coefficient, 0);
}

function diagnosticError(sample, coefficients) {
  const squared = sample.reduce((sum, [x, price]) => sum + (price - predictSample(coefficients, x)) ** 2, 0);
  return Math.sqrt(squared / sample.length) * 1000;
}

function renderDiagnostic() {
  const first = diagnosticFits[0][complexity];
  const second = diagnosticFits[1][complexity];
  const showSecond = byId("second-sample").checked;
  byId("legend-sample-b").hidden = !showSecond;
  byId("diagnostic-train").textContent = dollars(diagnosticError(samples[0], first), false);
  byId("diagnostic-validation").textContent = dollars(diagnosticError(validationSample, first), false);
  const probe = 5.9;
  const estimateA = predictSample(first, probe);
  const estimateB = predictSample(second, probe);
  const compare = showSecond
    ? " At 1,980 ft², fit A estimates " + dollars(estimateA * 1000, false)
      + " and fit B estimates " + dollars(estimateB * 1000, false)
      + ". The gap between these estimates is about " + dollars(Math.abs(estimateA - estimateB) * 1000, false) + "."
    : "";
  byId("diagnostic-meaning").textContent = diagnosticMessages[complexity] + compare;
  const chart = drawAxes(byId("diagnostic-chart"), {
    xMin: 0, xMax: 7.5, yMin: 0, yMax: 500,
    xTicks: [0, 1.5, 3, 4.5, 6, 7.5], yTicks: [0, 100, 200, 300, 400, 500],
    xFormat: (x) => whole(800 + 200 * x), yFormat: (y) => "$" + whole(y) + "k",
    xLabel: "Living area (ft²)",
  });
  if (!chart) return;
  const curve = (coefficients) => Array.from({ length: 101 }, (_, index) => {
    const x = index * .075;
    return [x, predictSample(coefficients, x)];
  });
  strokeCurve(chart, curve(first), color.green);
  if (showSecond) {
    strokeCurve(chart, curve(second), color.rust, [6, 5]);
    const { ctx } = chart;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.strokeStyle = color.text;
    ctx.lineWidth = 1;
    ctx.moveTo(chart.x(probe), chart.y(0));
    ctx.lineTo(chart.x(probe), chart.y(500));
    ctx.stroke();
    ctx.setLineDash([]);
    drawPoint(chart, probe, estimateA, color.green, 5, true);
    drawPoint(chart, probe, estimateB, color.rust, 5, true);
    ctx.fillStyle = color.rust;
    samples[1].forEach(([x, price]) => {
      ctx.save();
      ctx.translate(chart.x(x), chart.y(price));
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-3, -3, 6, 6);
      ctx.restore();
    });
  }
  samples[0].forEach(([x, price]) => drawPoint(chart, x, price, color.point, 4));
  validationSample.forEach(([x, price]) => {
    const { ctx } = chart;
    ctx.strokeStyle = color.point;
    ctx.lineWidth = 1.7;
    ctx.strokeRect(chart.x(x) - 3.5, chart.y(price) - 3.5, 7, 7);
  });
  chart.ctx.restore();
}

function setEvaluation() {
  const { mse } = models.size.metrics.train;
  byId("fit-mse-thousands").textContent = decimal(mse / 1000 ** 2);
  byId("training-rmse-work").innerHTML = workedList([
    ["1. Average the squared gaps", decimal(mse * split.train) + " dollars² ÷ " + whole(split.train)
      + " training houses ≈ <strong>" + decimal(mse) + " dollars²</strong>", "MSE = SSE ÷ n"],
    ["2. Take the square root", "√(" + decimal(mse) + " dollars²) ≈ <strong>" + dollars(Math.sqrt(mse))
      + "</strong>", "RMSE = √MSE"],
  ]);
  const sameSizeSales = [538, 278].map((id) => trainingPoints.find((house) => house.id === id));
  byId("same-size-rows").innerHTML = sameSizeSales.map((house) => {
    const estimate = predict(models.size, house);
    const cells = [whole(house.area) + " ft²", house.quality, house.year, dollars(estimate),
      dollars(house.price), signedDollars(house.price - estimate)];
    return '<tr><th scope="row">' + house.id + "</th><td>" + cells.join("</td><td>") + "</td></tr>";
  }).join("");
  const modelControl = byId("validation-model");
  modelControl.innerHTML = modelEntries.map(({ key, name }) => '<option value="' + key + '">' + name + "</option>").join("");
  modelControl.value = "size";
  modelControl.addEventListener("change", renderComparison);
  byId("metric").addEventListener("change", renderComparison);
  renderComparison();

  byId("house-model-comparison").innerHTML = modelEntries.slice(1).map(({ key, name }) => {
    const price = predict(models[key], anchor);
    return '<tr><th scope="row">' + name + "</th><td>" + dollars(price)
      + "</td><td>" + signedDollars(anchor.price - price) + "</td></tr>";
  }).join("");
  const validationButton = byId("reveal-validation");
  const validation = byId("validation-result");
  const testButton = byId("reveal-test");
  const test = byId("test-result");
  reveal(validationButton, validation, "Reveal validation comparison", "Hide validation comparison");
  validationButton.addEventListener("click", () => {
    if (validation.hidden && !test.hidden) testButton.click();
    testButton.disabled = validation.hidden;
  });
  const scores = models[selectedModel].metrics;
  test.innerHTML = "<strong>Ames v1 · " + whole(split.test) + " final test houses</strong><p>The same three-feature model scored "
    + dollars(scores.validation.rmse) + " RMSE when we chose it on validation and "
    + dollars(scores.test.rmse) + " RMSE on the separate test houses. Its test MAE was " + dollars(scores.test.mae)
    + " and its test R² was " + decimal(scores.test.r2) + ". The coefficients stayed fixed, and the homes being scored changed. "
    + "The test score checks the choice we already made. Use this model in the scoring demo next.</p>";
  reveal(testButton, test, "Reveal final test result", "Hide final test result");
  const complexityButtons = all("[data-complexity]");
  for (const button of complexityButtons) {
    button.addEventListener("click", () => {
      complexity = Number(button.dataset.complexity);
      complexityButtons.forEach((other) => other.setAttribute("aria-pressed", String(other === button)));
      renderDiagnostic();
    });
  }
  byId("second-sample").addEventListener("change", renderDiagnostic);
  renderDiagnostic();
}

function setProduction() {
  const inputKeys = ["area", "quality", "year"];
  const inputs = Object.fromEntries(inputKeys.map((key) => [key, byId("listing-" + key)]));
  inputs.year.max = String(new Date().getFullYear());
  byId("listing-max-training-area").textContent = whole(domains.area[1]);
  const score = byId("score-result");
  const observeForm = byId("observe-form");
  const observeResult = byId("observe-result");
  const actualInput = byId("listing-actual");
  const recordedSale = byId("use-recorded-sale");
  const listingLabel = byId("listing-example-label");
  let usingOpeningHouse = true;
  let price = null;
  const setStep = (step) => {
    all("[data-process]").forEach((item) => {
      item.classList.toggle("active", Number(item.dataset.process) === step);
      if (Number(item.dataset.process) === step) item.setAttribute("aria-current", "step");
      else item.removeAttribute("aria-current");
    });
  };
  const reset = (openingHouse) => {
    usingOpeningHouse = openingHouse;
    listingLabel.textContent = openingHouse ? "Showing House " + anchor.id + " from our lesson." : "Showing a custom example listing.";
    price = null;
    score.hidden = true;
    observeForm.hidden = true;
    actualInput.value = "";
    observeResult.hidden = true;
    setStep(1);
  };
  const loadOpeningHouse = () => {
    inputKeys.forEach((key) => { inputs[key].value = anchor[key]; });
    reset(true);
  };
  byId("use-opening-house").addEventListener("click", loadOpeningHouse);
  byId("score-form").addEventListener("input", () => reset(false));
  const reviewSale = () => {
    observeResult.hidden = true;
    setStep(3);
  };
  actualInput.addEventListener("input", reviewSale);
  recordedSale.addEventListener("click", () => {
    actualInput.value = anchor.price;
    reviewSale();
  });
  byId("score-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const house = Object.fromEntries(inputKeys.map((key) => [key, Number(inputs[key].value)]));
    const outside = inputKeys.filter((key) => house[key] < domains[key][0] || house[key] > domains[key][1]);
    score.hidden = false;
    score.dataset.review = String(outside.length > 0);
    if (outside.length > 0) {
      const labels = { area: "living area", quality: "overall quality", year: "year built" };
      score.textContent = "Send to analyst review. Outside the training range for "
        + outside.map((key) => labels[key] + " (" + whole(domains[key][0]) + " to " + whole(domains[key][1]) + ")").join(", ")
        + ". The example workflow holds the estimate until someone checks the listing.";
      setStep(2);
      return;
    }
    const estimate = predict(models[selectedModel], house);
    if (estimate <= 0) {
      score.dataset.review = "true";
      score.textContent = "Send to analyst review. The model returned a nonpositive price for these inputs.";
      setStep(2);
      return;
    }
    price = estimate;
    score.innerHTML = "<strong>Estimate " + dollars(price) + "</strong><p>Model Ames v1 received area "
      + whole(house.area) + " ft², quality " + house.quality + ", and year built " + house.year
      + ". Send the estimate to the analyst with the model version. Here it’s a starting point for reviewing comparable sales.</p>";
    observeForm.hidden = false;
    recordedSale.hidden = !usingOpeningHouse;
    setStep(3);
  });
  observeForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (price === null) return;
    const actual = Number(actualInput.value);
    const residual = actual - price;
    observeResult.hidden = false;
    const listing = usingOpeningHouse && actual === anchor.price ? "House " + anchor.id : "illustrative sale";
    const meaning = residual === 0 ? " The estimate matches the sale price."
      : residual > 0 ? " The positive residual means the estimate was too low."
        : " The negative residual means the estimate was too high.";
    observeResult.textContent = "Ames v1 · " + listing
      + ". Actual " + dollars(actual) + " − predicted "
      + dollars(price) + " = " + signedDollars(residual) + ". The absolute error recorded for this sale is "
      + dollars(Math.abs(residual)) + "." + meaning;
    setStep(4);
  });
  loadOpeningHouse();
}

function setSales() {
  const spend = byId("sales-spend");
  const update = () => {
    const amount = Number(spend.value);
    const forecast = 4000 + 3 * amount;
    byId("sales-spend-value").textContent = dollars(amount, false);
    byId("sales-forecast").textContent = dollars(forecast, false);
    byId("sales-math").textContent = "3 × " + dollars(amount, false) + " + $4,000 = " + dollars(forecast, false);
  };
  spend.addEventListener("input", update);
  update();
}

function redrawVisibleChart() {
  if (!byId("intro").hidden) plotIntro();
  if (!byId("line").hidden) plotLine();
  if (!byId("optimize").hidden) {
    plotCostCurve();
    plotGradient();
    plotOlsCostCurve();
  }
  if (!byId("more-features").hidden) plotFeatureModel();
  if (!byId("improve").hidden) {
    plotRSquared();
    plotMeanShift();
    renderDiagnostic();
  }
}

let r2Progress = 0;
let stopR2Animation;

function plotRSquared() {
  const chart = drawAxes(byId("r2-chart"), {
    xMin: 0, xMax: maxArea, yMin: 0, yMax: maxPrice,
    xTicks: r2Progress > 0.6 ? [0, 1000, 2000, 3000] : [],
    yTicks: Array.from({ length: maxPrice / 100000 + 1 }, (_, index) => index * 100000),
    xFormat: whole, yFormat: (price) => "$" + whole(price / 1000) + "k",
    xLabel: r2Progress > 0.6 ? "Living area (ft²)" : "Area unused in the mean-price estimate",
  });
  if (!chart) return;
  const { ctx, x, y, box } = chart;
  const reference = targetReference.train.mean;
  const estimateAt = (area) => reference + r2Progress * (predict(models.size, { area }) - reference);
  strokeCurve(chart, [[0, estimateAt(0)], [maxArea * r2Progress, estimateAt(maxArea)]], color.regression);
  if (r2Progress < 1) {
    ctx.save();
    ctx.globalAlpha = 1 - r2Progress;
    strokeCurve(chart, [[0, reference], [maxArea, reference]], color.regression, [6, 4]);
    ctx.restore();
  }
  const focus = exampleSales[0];
  ctx.strokeStyle = "rgba(158, 66, 40, .36)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const house of trainingPoints) {
    const pixel = x(house.area * r2Progress);
    ctx.moveTo(pixel, y(house.price));
    ctx.lineTo(pixel, y(estimateAt(house.area)));
  }
  ctx.stroke();
  strokeCurve(chart, [[focus.area * r2Progress, focus.price],
    [focus.area * r2Progress, estimateAt(focus.area)]], color.rust);
  ctx.restore();
  trainingPoints.forEach((house) => drawPoint(chart, house.area * r2Progress, house.price, color.observed, 3));
  drawPoint(chart, focus.area * r2Progress, focus.price, color.houseTrace, 5);
  drawPoint(chart, focus.area * r2Progress, estimateAt(focus.area), color.rust, 4, true);
  ctx.fillStyle = color.houseTrace;
  ctx.font = "600 12px system-ui";
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  ctx.fillText("House " + focus.id, Math.min(box.right - 76, x(focus.area * r2Progress) + 8), y(focus.price) - 7);
  if (r2Progress < 0.05) {
    ctx.fillStyle = color.regression;
    ctx.fillText("Mean price " + dollars(reference), box.left + 11, y(reference) - 7);
  }
}

function setRSquared() {
  const { mean, sst } = targetReference.train;
  const n = split.train;
  const fittedSse = models.size.metrics.train.mse * n;
  const focus = exampleSales[0];
  const controls = all("[data-r2-view]");
  function showRule(mode) {
    const fit = mode === "fit";
    const prediction = fit ? predict(models.size, focus) : mean;
    const residual = focus.price - prediction;
    // The constant mean has identical gaps in the numerator and the reference.
    const sse = fit ? fittedSse : sst;
    const remaining = sse / sst;
    const score = 1 - remaining;
    const remainingPercent = decimal(100 * remaining);
    const reducedPercent = decimal(100 * score);
    controls.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.r2View === mode)));
    byId("r2-rule").textContent = whole(trainingPoints.length) + " of " + whole(n) + " training sales shown. "
      + (fit ? "Their horizontal positions show living area. Each gap ends at the fitted estimate."
        : "The dots share one horizontal position because the estimate ignores area. Every gap ends at the mean.");
    byId("r2-house-example").innerHTML = workedList([
      ["House " + focus.id, whole(focus.area) + " ft² · Sold for " + dollars(focus.price)],
      [fit ? "Fitted-line estimate" : "Mean-price estimate",
        (fit ? priceEquation(models.size.coefficients.area, whole(focus.area), models.size.intercept) + " ≈ " : "")
          + "<strong>" + dollars(prediction) + "</strong>",
        fit ? "ŷᵢ = slope × living area + intercept" : "ŷᵢ = ȳ for every house"],
      ["Residual", dollars(focus.price) + " − " + dollars(prediction) + " ≈ <strong>" + signedDollars(residual) + "</strong>",
        "eᵢ = yᵢ − ŷᵢ"],
      ["Squared error", "(" + dollars(residual) + ")² ≈ " + decimal(residual ** 2) + " dollars²", "eᵢ²"],
    ]);
    byId("r2-scoring-rule").textContent = fit
      ? "Each of the " + whole(n) + " houses gets a prediction based on its own living area."
      : "All " + whole(n) + " houses get the same prediction, the training mean.";
    byId("r2-calculation").innerHTML = workedList([
      ["Training mean", dollars(mean * n) + " ÷ " + whole(n) + " ≈ " + dollars(mean), "ȳ = Σ yᵢ ÷ n"],
      ["Total sum of squares (SST)", decimal(sst) + " dollars² from the mean price", "SST = Σ(yᵢ − ȳ)²"],
      ["Sum of squared errors (SSE)", decimal(sse) + " dollars² from the " + (fit ? "fitted line" : "mean-price prediction"),
        "SSE = Σ(yᵢ − ŷᵢ)²"],
      ["Share of squared error remaining", decimal(sse) + " ÷ " + decimal(sst) + " ≈ " + remainingPercent + "%",
        "SSE ÷ SST"],
      ["R² · share removed", "1 − " + decimal(remaining) + " ≈ <strong>" + decimal(score) + "</strong>", "R² = 1 − SSE ÷ SST"],
    ]);
    byId("r2-explained-bar").style.width = (100 * score) + "%";
    byId("r2-bar-label").textContent = reducedPercent + "% removed · " + remainingPercent + "% remains";
    byId("r2-score-meaning").textContent = fit
      ? "For every 100 units of squared error from the mean-price rule, the fitted line leaves about " + remainingPercent + ". "
        + "The line accounts for about " + reducedPercent + "% of the observed variation in these training prices. "
        + "Next we’ll see how the models perform on held-out houses."
      : "The mean-price rule is being compared with itself. Every gap used for SSE is also used for SST. "
        + "The ratio is 1, so R² = 1 − 1 = 0. Switch to Fitted line to see how much squared error area helps remove.";
  }
  controls.forEach((button) => button.addEventListener("click", () => {
    const start = r2Progress;
    const end = Number(button.dataset.r2View === "fit");
    stopR2Animation?.();
    showRule(button.dataset.r2View);
    stopR2Animation = animatePlot((step) => {
      r2Progress = start + (end - start) * step;
      plotRSquared();
    });
  }));
  showRule("mean");
}

let displayedMeanOffset = 0;

function plotMeanShift() {
  if (!byId("mean-shift").open) return;
  const chart = drawAxes(byId("mean-shift-chart"), {
    xMin: 0, xMax: 2800, yMin: 100000, yMax: 255000,
    xTicks: [0, 1000, 2000], yTicks: [100000, 150000, 200000, 250000],
    xFormat: whole, yFormat: (price) => "$" + whole(price / 1000) + "k",
    xLabel: "Living area (ft²)",
  });
  if (!chart) return;
  const { ctx, x, y, box } = chart;
  const { mean } = targetReference.train;
  const price = mean + displayedMeanOffset;
  const [focus, ...otherSales] = exampleSales;
  strokeCurve(chart, [[0, mean], [2800, mean]], color.text, [5, 5]);
  strokeCurve(chart, [[0, price], [2800, price]], color.regression);
  ctx.save();
  ctx.globalAlpha = 0.36;
  for (const house of otherSales) {
    strokeCurve(chart, [[house.area, house.price], [house.area, price]], color.rust);
  }
  ctx.restore();
  strokeCurve(chart, [[focus.area, focus.price], [focus.area, price]], color.rust);
  ctx.restore();
  for (const house of otherSales) drawPoint(chart, house.area, house.price, color.observed, 4);
  drawPoint(chart, focus.area, focus.price, color.houseTrace, 5);
  drawPoint(chart, focus.area, price, color.rust, 4, true);
  ctx.font = "600 12px system-ui";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = color.houseTrace;
  ctx.fillText("House " + focus.id, x(focus.area) + 7, y(focus.price) + 4);
  ctx.textAlign = "right";
  const labelBelow = displayedMeanOffset < 0;
  ctx.textBaseline = labelBelow ? "top" : "bottom";
  ctx.fillStyle = color.regression;
  ctx.fillText("Constant estimate", box.right - 5, y(price) + (labelBelow ? 6 : -6));
}

function setMeanShift() {
  const demo = byId("mean-shift");
  const controls = all("[data-mean-offset]");
  const { mean, sst } = targetReference.train;
  const n = split.train;
  const focus = exampleSales[0];
  let stopAnimation;
  function showShift(offset) {
    const price = mean + offset;
    const extraSse = n * offset ** 2;
    controls.forEach((button) => button.setAttribute("aria-pressed", String(Number(button.dataset.meanOffset) === offset)));
    byId("mean-shift-price").textContent = "Every house gets " + dollars(price) + ". "
      + (offset ? "The dashed line marks the training mean." : "The estimate sits at the training mean.");
    byId("mean-shift-work").innerHTML = workedList([
      ["House " + focus.id + "’s vertical gap", dollars(focus.price) + " − " + dollars(price)
        + " ≈ <strong>" + signedDollars(focus.price - price) + "</strong>", "actual price − estimate"],
      ["Fixed SST", decimal(sst) + " dollars²", "sum of squared gaps to the mean"],
      ["Extra squared error", whole(n) + " × (" + signedDollars(offset) + ")² = <strong>"
        + whole(extraSse) + " dollars²</strong>", "number of houses × price shift²"],
      ["SSE at this estimate", "≈ " + decimal(sst + extraSse) + " dollars²", "SST + extra squared error"],
    ]);
    byId("mean-shift-meaning").textContent = offset < 0
      ? "House " + focus.id + "’s estimate moves closer to its actual price. Across all the sales, the sum of squared errors still grows. Try shifting the estimate up by the same amount."
      : offset > 0
        ? "The higher estimate adds exactly as much squared error as the lower estimate. The $10,000 shift has the same square in either direction."
        : "Some actual prices are above the mean and some are below. Across all " + whole(n)
          + " sales, the signed gaps add to zero here. The mean is where the total squared error is smallest.";
  }
  controls.forEach((button) => button.addEventListener("click", () => {
    const target = Number(button.dataset.meanOffset);
    const start = displayedMeanOffset;
    stopAnimation?.();
    showShift(target);
    stopAnimation = animatePlot((progress) => {
      displayedMeanOffset = start + (target - start) * progress;
      plotMeanShift();
    });
  }));
  demo.addEventListener("toggle", plotMeanShift);
  showShift(0);
}

const featureTerms = [
  { key: "area", label: "Living area", symbol: "x₁", weight: "b₁", step: 100, stepLabel: "100 ft²" },
  { key: "year", label: "Year built", symbol: "x₂", weight: "b₂", step: 5, stepLabel: "5 years" },
  { key: "quality", label: "Overall quality", symbol: "x₃", weight: "b₃", step: 1, stepLabel: "1 quality point" },
];
let featureKey = "size";
let featureChange = "none";
let featureDisplayed;
let stopFeatureAnimation;

function featureScenario() {
  const house = { ...anchor };
  const change = featureTerms.find(({ key }) => key === featureChange);
  if (change) house[change.key] += change.step;
  return house;
}

function featureWork(model, house) {
  const terms = featureTerms.filter(({ key }) => key in model.coefficients);
  return [
    ...terms.map(({ key, label, weight, symbol }) => [label,
      dollars(model.coefficients[key]) + " × " + (key === "year" ? house.year : whole(house[key]))
        + " ≈ " + dollars(model.coefficients[key] * house[key]), weight + " × " + symbol]),
    ["Intercept", dollars(model.intercept), "b₀"],
    ["Estimated sale price", "<strong>" + dollars(predict(model, house)) + "</strong>", "Add the feature terms and the intercept"],
  ];
}

function featureSlice() {
  const house = featureScenario();
  const model = models[featureKey];
  return {
    base: predict(model, { ...house, area: 0 }),
    rate: model.coefficients.area,
    area: house.area,
    year: house.year,
  };
}

function drawFeaturePlane(canvas, slice) {
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 3);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const ctx = canvas.getContext("2d");
  ctx.scale(ratio, ratio);
  const areaMin = 700;
  const areaMax = 3500;
  const yearMin = 1900;
  const yearMax = 2015;
  const plotWidth = width - 95;
  const plotHeight = height - 75;
  const project = (area, year, price) => {
    const u = (area - areaMin) / (areaMax - areaMin);
    const v = (year - yearMin) / (yearMax - yearMin);
    return [48 + plotWidth * (0.81 * u + 0.19 * v), height - 43 - plotHeight * (0.22 * v + 0.78 * price / 440000)];
  };
  const priceAt = (area, year) => predict(models.areaYear, { area, year });
  const surface = (area, year) => project(area, year, priceAt(area, year));
  const path = (vertices) => {
    ctx.beginPath();
    ctx.moveTo(...vertices[0]);
    vertices.slice(1).forEach((point) => ctx.lineTo(...point));
  };
  const drawLine = (start, end, ink, weight = 1) => {
    path([start, end]);
    ctx.strokeStyle = ink;
    ctx.lineWidth = weight;
    ctx.stroke();
  };
  const origin = project(areaMin, yearMin, 0);
  drawLine(origin, project(areaMax, yearMin, 0), color.text);
  drawLine(origin, project(areaMin, yearMax, 0), color.text);
  drawLine(origin, project(areaMin, yearMin, 440000), color.text);
  path([surface(areaMin, yearMin), surface(areaMax, yearMin), surface(areaMax, yearMax), surface(areaMin, yearMax)]);
  ctx.closePath();
  ctx.fillStyle = "rgba(98, 71, 137, .17)";
  ctx.fill();
  ctx.strokeStyle = color.regression;
  ctx.stroke();
  for (const area of [1200, 1700, 2200, 2700, 3200]) drawLine(surface(area, yearMin), surface(area, yearMax), "rgba(98, 71, 137, .30)");
  for (const year of [1920, 1940, 1960, 1980, 2000]) drawLine(surface(areaMin, year), surface(areaMax, year), "rgba(98, 71, 137, .30)");
  drawLine(surface(areaMin, slice.year), surface(areaMax, slice.year), color.houseTrace, 3);
  const mark = surface(slice.area, slice.year);
  drawLine(project(slice.area, slice.year, 0), mark, color.rust, 1.5);
  ctx.beginPath();
  ctx.arc(...mark, 5, 0, 2 * Math.PI);
  ctx.fillStyle = color.rust;
  ctx.fill();
  ctx.font = "600 12px system-ui";
  ctx.fillStyle = color.ink;
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  ctx.fillText("Predicted price", 11, 10);
  ctx.fillText("Year built", origin[0] + 18, origin[1] + 10);
  ctx.textAlign = "right";
  ctx.fillText("Living area (ft²)", width - 13, height - 22);
  ctx.fillStyle = color.houseTrace;
  ctx.fillText("Slice at " + whole(slice.year).replaceAll(",", ""), width - 13, 10);
}

function plotFeatureModel() {
  const canvas = byId("feature-chart");
  const slice = featureDisplayed ?? featureSlice();
  if (featureKey === "areaYear" && byId("feature-plane").checked) {
    drawFeaturePlane(canvas, slice);
    return;
  }
  const chart = drawAxes(canvas, {
    xMin: 0, xMax: maxArea, yMin: 0, yMax: maxPrice,
    xTicks: [0, 1000, 2000, 3000], yTicks: Array.from({ length: maxPrice / 100000 + 1 }, (_, index) => index * 100000),
    xFormat: whole, yFormat: (price) => "$" + whole(price / 1000) + "k",
    xLabel: "Living area (ft²)",
  });
  if (!chart) return;
  const estimate = slice.base + slice.rate * slice.area;
  strokeCurve(chart, [[0, slice.base], [maxArea, slice.base + slice.rate * maxArea]], color.regression);
  strokeCurve(chart, [[slice.area, 0], [slice.area, estimate], [0, estimate]], color.houseTrace, [4, 5]);
  drawPoint(chart, slice.area, estimate, color.houseTrace, 5);
  chart.ctx.restore();
  chart.ctx.fillStyle = color.houseTrace;
  chart.ctx.font = "600 12px system-ui";
  chart.ctx.textBaseline = "bottom";
  chart.ctx.fillText("House " + anchor.id, Math.min(chart.box.right - 76, chart.x(slice.area) + 7), chart.y(estimate) - 7);
}

function renderFeatureRefit() {
  const detail = byId("feature-refit-detail");
  const note = byId("feature-refit-note");
  detail.hidden = featureKey === "size";
  if (detail.hidden) {
    note.textContent = "The area-only model starts at " + dollars(predict(models.size, anchor))
      + " for House " + anchor.id + ". It uses the same slope and intercept as the fitted line in Colab.";
    return;
  }
  const index = modelEntries.findIndex(({ key }) => key === featureKey);
  const beforeEntry = modelEntries[index - 1];
  const afterEntry = modelEntries[index];
  const before = models[beforeEntry.key];
  const after = models[afterEntry.key];
  const oldEstimate = predict(before, anchor);
  const newEstimate = predict(after, anchor);
  const featureName = featureKey === "areaYear" ? "year built" : "overall quality";
  note.textContent = "Adding " + featureName + " and refitting changes the original House " + anchor.id
    + " estimate from " + dollars(oldEstimate) + " to " + dollars(newEstimate) + " ("
    + signedDollars(newEstimate - oldEstimate) + "). The fitted area coefficient changes from "
    + dollars(before.coefficients.area) + " to " + dollars(after.coefficients.area) + " per ft².";
  byId("feature-refit-caption").textContent = beforeEntry.name + " → " + afterEntry.name;
  const terms = featureTerms.filter(({ key }) => key in after.coefficients).map(({ key, label }) => [
    label, key in before.coefficients ? before.coefficients[key] * anchor[key] : null, after.coefficients[key] * anchor[key],
  ]);
  const rows = [...terms, ["Intercept", before.intercept, after.intercept], ["Total estimate", oldEstimate, newEstimate]];
  byId("feature-refit-rows").innerHTML = rows.map(([label, oldTerm, newTerm]) => (
    '<tr><th scope="row">' + label + "</th><td>" + (oldTerm === null ? "Unused" : dollars(oldTerm))
    + "</td><td>" + dollars(newTerm) + "</td><td>" + signedDollars(newTerm - (oldTerm ?? 0)) + "</td></tr>"
  )).join("");
}

function setFeatureModels() {
  const modelButtons = all("[data-feature-model]");
  const scenarioButtons = all("[data-house-change]");
  const planeToggle = byId("feature-plane");
  function updateFeatureView() {
    const model = models[featureKey];
    const house = featureScenario();
    const change = featureTerms.find(({ key }) => key === featureChange);
    const includesYear = "year" in model.coefficients;
    const includesQuality = "quality" in model.coefficients;
    const showPlane = featureKey === "areaYear" && planeToggle.checked;
    modelButtons.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.featureModel === featureKey)));
    scenarioButtons.forEach((button) => {
      const key = button.dataset.houseChange;
      button.disabled = key !== "none" && !(key in model.coefficients);
      button.setAttribute("aria-pressed", String(key === featureChange));
    });
    byId("plane-option").hidden = featureKey !== "areaYear";
    byId("feature-chart-label").textContent = showPlane ? "Predicted price across area and year built" : "Area versus estimated price";
    byId("feature-equation").textContent = "ŷ = " + featureTerms.filter(({ key }) => key in model.coefficients)
      .map(({ label, weight }) => weight + " × " + label.toLowerCase()).join(" + ") + " + b₀";
    byId("feature-substitution").innerHTML = workedList(featureWork(model, house));
    const effect = byId("feature-effect");
    if (change) {
      const format = change.key === "year" ? String : whole;
      effect.textContent = change.label + " " + format(anchor[change.key]) + " → " + format(house[change.key])
        + ". Change in estimate = " + dollars(model.coefficients[change.key]) + " × " + change.stepLabel
        + " ≈ " + signedDollars(predict(model, house) - predict(model, anchor)) + ". The other inputs stay fixed.";
    } else {
      effect.textContent = "The original house gets an estimate of " + dollars(predict(model, anchor))
        + ". Use the controls above to try one input change.";
    }
    const assumption = includesYear ? "At year " + house.year + (includesQuality ? " and quality " + house.quality : "") + ". " : "";
    const note = includesYear
      ? "Holding these inputs fixed gives a straight line as area changes. "
        + (showPlane ? "On the plane, use living area and year built to locate the house. Read its predicted price from the height. The blue slice is the line for that year." : "")
      : "The slope tells you the change in estimate per additional square foot.";
    byId("feature-slice-note").textContent = assumption + note;
  }
  function moveFeature() {
    stopFeatureAnimation?.();
    const target = featureSlice();
    const start = featureDisplayed ?? target;
    updateFeatureView();
    stopFeatureAnimation = animatePlot((progress) => {
      featureDisplayed = Object.fromEntries(Object.keys(target).map((key) => [
        key, start[key] + (target[key] - start[key]) * progress,
      ]));
      plotFeatureModel();
    });
  }
  modelButtons.forEach((button) => button.addEventListener("click", () => {
    featureKey = button.dataset.featureModel;
    featureChange = "none";
    renderFeatureRefit();
    moveFeature();
  }));
  scenarioButtons.forEach((button) => button.addEventListener("click", () => {
    featureChange = button.dataset.houseChange;
    moveFeature();
  }));
  planeToggle.addEventListener("change", () => {
    updateFeatureView();
    plotFeatureModel();
  });
  byId("expanded-formula").innerHTML = workedList(featureWork(models.expanded, anchor));
  renderFeatureRefit();
  updateFeatureView();
}

setFields();
setNavigation();
setLineControls();
setOptimization();
setTraining();
setEvaluation();
setRSquared();
setMeanShift();
setFeatureModels();
setProduction();
setSales();
showChapter();
const resize = new ResizeObserver(redrawVisibleChart);
all(".chapter canvas").forEach((canvas) => resize.observe(canvas.parentElement));

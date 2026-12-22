"use strict";

let benchmarkArchive;
let benchmarkRequest;

function loadBenchmarks() {
  if (benchmarkArchive) return Promise.resolve(benchmarkArchive);
  benchmarkRequest ||= json("./static/benchmarks.json")
    .then(data => (benchmarkArchive = data))
    .finally(() => { benchmarkRequest = undefined; });
  return benchmarkRequest;
}

const BENCHMARK_VIEWS = { results: "benchmark", leaderboard: "ranking" };
const RANKING_DIRECTIONS = {
  mae: 1, rmse: 1, mape: 1, masked_mae: 1, masked_rmse: 1, masked_mape: 1,
  acc_1: -1, acc_5: -1, acc_10: -1, acc_20: -1, mrr_20: -1, ndcg_20: -1,
  rmf: 1, an: -1, al: -1
};

function benchmarkChoice(name, items, preferred, prefix = "benchmark") {
  const select = byId(prefix + "-" + name);
  const value = items.some(([id]) => id === preferred) ? preferred : items[0]?.[0];
  options(select, items, value);
  select.disabled = !items.length;
  return select.value;
}

function benchmarkSteps(steps) {
  const columns = [...new Set(steps.flatMap(([, metrics]) => Object.keys(metrics)))];
  const table = el("table", "benchmark-table");
  table.createCaption().textContent = t("各预测步指标");
  const header = table.createTHead().insertRow();
  for (const label of [t("预测步长"), ...columns.map(key => t(METRIC_LABELS[key] || key))]) {
    const cell = el("th", "", label);
    cell.scope = "col";
    header.append(cell);
  }
  const body = table.createTBody();
  for (const [step, metrics] of steps) {
    const row = body.insertRow();
    const label = el("th", "", t("第 {step} 步", { step: formatNumber.format(step) }));
    label.scope = "row";
    row.append(label);
    for (const key of columns) {
      row.insertCell().textContent = Number.isFinite(metrics[key]) ? formatNumber.format(metrics[key]) : "—";
    }
  }
  return table;
}

function renderBenchmarkResult(content, state, rows) {
  const sorted = [...rows].sort((a, b) => a.model.localeCompare(b.model, "en"));
  const model = benchmarkChoice("model", sorted.map(row => [row.model, row.model]), state.model);
  const report = rows.find(row => row.model === model)?.data;
  if (!report || !Object.keys(report).length) {
    content.replaceChildren(el("p", "muted", t("没有可显示的指标。请选择其他任务或数据集。")));
    return { model };
  }

  const result = el("div", "benchmark-report");
  const modelTitle = el("h2", "", model);
  modelTitle.translate = false;
  const summary = metricGrid(Object.entries(report.average || report));
  summary.classList.add("benchmark-summary");
  result.append(modelTitle);
  if (report.average) result.append(el("h3", "benchmark-aggregate", t("榜单汇总指标")));
  result.append(summary);
  const steps = Object.entries(report)
    .filter(([key]) => /^step_\d+$/.test(key))
    .map(([key, metrics]) => [Number(key.slice(5)), metrics])
    .sort(([left], [right]) => left - right);
  if (steps.length) result.append(benchmarkSteps(steps));
  content.replaceChildren(result);
  return { model, announcement: t("已显示 {model} 的评测指标。", { model }) };
}

function rankedTable(state, rows, columns, metric) {
  const direction = RANKING_DIRECTIONS[metric];
  const ordered = [...rows].sort((a, b) => {
    const left = a.data[metric], right = b.data[metric];
    const hasLeft = Number.isFinite(left), hasRight = Number.isFinite(right);
    if (hasLeft && hasRight && left !== right) return direction * (left - right);
    return Number(hasRight) - Number(hasLeft) || a.model.localeCompare(b.model, "en");
  });
  const table = el("table", "benchmark-table ranking-table");
  table.createCaption().textContent = t("评测榜单");
  table.caption.className = "sr-only";
  const header = table.createTHead().insertRow();
  for (const title of ["名次", "模型"]) {
    const cell = el("th", "", t(title));
    cell.scope = "col";
    header.append(cell);
  }
  for (const key of columns) {
    const cell = el("th");
    cell.scope = "col";
    if (key === metric) cell.setAttribute("aria-sort", direction === 1 ? "ascending" : "descending");
    const label = t(METRIC_LABELS[key]);
    const button = el("button", "ranking-sort ui-press", label);
    button.type = "button";
    button.dataset.metric = key;
    button.setAttribute("aria-label", t("按 {metric} 排序", { metric: label }));
    if (key === metric) {
      const arrow = icon("arrow-down");
      arrow.className = direction === 1 ? "ranking-ascending" : "";
      button.append(arrow);
    }
    cell.append(button);
    header.append(cell);
  }
  const body = table.createTBody();
  let rank = 0, previous;
  for (const [index, row] of ordered.entries()) {
    const tableRow = body.insertRow();
    const value = row.data[metric];
    const available = Number.isFinite(value);
    if (available && value !== previous) rank = index + 1;
    previous = value;
    tableRow.insertCell().textContent = available ? formatNumber.format(rank) : "—";
    const name = el("th");
    name.scope = "row";
    const details = link(row.model, url({ ...state, page: "results", model: row.model }), "ranking-model");
    details.dataset.page = "results";
    details.translate = false;
    name.append(details);
    tableRow.append(name);
    for (const key of columns) {
      const number = row.data[key];
      tableRow.insertCell().textContent = Number.isFinite(number) ? formatNumber.format(number) : "—";
    }
  }
  return table;
}

function renderRanking(content, state, published) {
  const steps = [...new Set(published.flatMap(row => Object.keys(row.data).filter(key => /^step_\d+$/.test(key))))]
    .sort((a, b) => Number(a.slice(5)) - Number(b.slice(5)));
  const horizons = steps.map(key => [key, t("第 {step} 步", { step: formatNumber.format(Number(key.slice(5))) })]);
  if (published.some(row => row.data.average)) horizons.unshift(["average", t("榜单汇总指标")]);
  const horizon = benchmarkChoice("horizon", horizons, state.horizon, "ranking");
  byId("ranking-horizons").hidden = !horizons.length;

  const rows = published.map(row => ({ model: row.model, data: horizon ? row.data[horizon] || {} : row.data }));
  const columns = Object.keys(RANKING_DIRECTIONS).filter(key => rows.some(row => Number.isFinite(row.data[key])));
  const defaultMetric = { traffic_state_pred: "mae", eta: "masked_mae", traj_loc_pred: "acc_1", map_matching: "rmf" }[state.task];
  const metric = benchmarkChoice("metric", columns.map(key => [key, t(METRIC_LABELS[key])]), state.metric || defaultMetric, "ranking");
  if (!metric) {
    content.replaceChildren(el("p", "muted", t("没有可显示的指标。请选择其他任务或数据集。")));
    return { horizon, metric };
  }
  const label = t(METRIC_LABELS[metric]);
  const summary = t(RANKING_DIRECTIONS[metric] === 1 ? "{count} 个模型，按 {metric} 排序（越小越好）" : "{count} 个模型，按 {metric} 排序（越大越好）", {
    count: formatNumber.format(rows.length), metric: label
  });
  const scroller = el("div", "ranking-scroll");
  scroller.tabIndex = 0;
  scroller.setAttribute("role", "region");
  scroller.setAttribute("aria-label", t("评测榜单"));
  scroller.append(rankedTable(state, rows, [metric, ...columns.filter(key => key !== metric)], metric));
  const report = el("div", "benchmark-report ranking-report");
  report.append(el("p", "muted ranking-summary", summary), scroller);
  content.replaceChildren(report);
  return { horizon, metric, announcement: t("已按 {metric} 从优到劣排序。", { metric: label }) };
}

function renderBenchmark(state, historyMethod = "replaceState") {
  const prefix = BENCHMARK_VIEWS[state.page];
  const groups = benchmarkArchive.tasks;
  const tasks = catalog.tasks.filter(task => groups[task.id] && Object.keys(groups[task.id]).length);
  const task = benchmarkChoice("task", tasks.map(item => [item.id, item.label]), state.task, prefix);
  const datasets = groups[task] || {};
  const dataset = benchmarkChoice("dataset", Object.keys(datasets).map(id => [id, id.replaceAll("_", "-")]), state.dataset, prefix);
  const rows = datasets[dataset] || [];
  byId(prefix + "-date").textContent = t("AgentCity 榜单快照：{date}", {
    date: formatSnapshotDate.format(new Date(benchmarkArchive.captured))
  });
  const content = byId(prefix + "-content");
  content.setAttribute("aria-busy", "false");
  const viewState = { ...state, task, dataset };
  const result = state.page === "leaderboard"
    ? renderRanking(content, viewState, rows) : renderBenchmarkResult(content, viewState, rows);
  const address = url({ ...viewState, ...result });
  if (address !== location.pathname + location.search + location.hash) history[historyMethod](null, "", address);
  if (historyMethod === "pushState") announce(result.announcement || "");
  return result.announcement;
}

async function showBenchmark(retryEvent) {
  const state = route();
  if (benchmarkArchive) {
    renderBenchmark(state);
    return;
  }
  const prefix = BENCHMARK_VIEWS[state.page];
  const content = byId(prefix + "-content");
  if (content.getAttribute("aria-busy") === "true") return;
  const restoreFocus = document.activeElement === retryEvent?.currentTarget;
  const loading = el("div", "benchmark-loading");
  const message = "正在读取评测数据…";
  const status = el("p", "muted", t(message));
  status.dataset.copy = message;
  const shapes = el("div", "benchmark-loading-shapes");
  shapes.setAttribute("aria-hidden", "true");
  for (let index = 0; index < 3; index++) shapes.append(el("div", "skeleton skeleton-row"));
  loading.append(status, shapes);
  content.setAttribute("aria-busy", "true");
  content.replaceChildren(loading);
  announce(t(message));
  try {
    await loadBenchmarks();
    if (route().page === state.page) {
      announce(renderBenchmark(route()) || "");
      if (restoreFocus && !byId(prefix + "-task").disabled) byId(prefix + "-task").focus();
    }
  } catch {
    benchmarkArchive = undefined;
    const error = t("无法读取榜单快照。请确认本地服务已启动，然后重试。");
    content.replaceChildren(failure(error, showBenchmark));
    if (route().page === state.page) {
      announce(error);
      if (restoreFocus) content.querySelector("button").focus();
    }
  } finally {
    content.setAttribute("aria-busy", "false");
  }
}

function bindBenchmarks() {
  const dependent = { task: ["dataset", "model", "horizon", "metric"], dataset: ["model", "horizon"], model: [], horizon: [], metric: [] };
  for (const prefix of Object.values(BENCHMARK_VIEWS)) {
    byId(prefix + "-filters").addEventListener("change", ({ target }) => {
      const state = { ...route(), [target.name]: target.value };
      for (const field of dependent[target.name]) state[field] = null;
      renderBenchmark(state, "pushState");
    });
  }
  byId("ranking-content").addEventListener("click", event => {
    const button = event.target.closest("button[data-metric]");
    if (!button || button.dataset.metric === route().metric) return;
    const metric = button.dataset.metric;
    renderBenchmark({ ...route(), metric }, "pushState");
    byId("ranking-content").querySelector('button[data-metric="' + metric + '"]').focus({ preventScroll: true });
  });
}

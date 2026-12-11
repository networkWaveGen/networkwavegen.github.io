"use strict";

const publishedStages = {
  literature: "论文检索",
  integration: "模型与数据整合",
  evaluation: "标准化评估",
};
const screeningLabels = {
  method_relevance: "方法相关性",
  dataset_relevance: "数据相关性",
  reproducibility: "可复现性",
  impact_novelty: "影响与创新",
};
const implementationLabels = {
  registered_libcity: "LibCity 已注册模型",
  reviewed_candidate: "复用已审核的实现",
  agentcity_candidate: "AgentCity 候选适配",
};
let publishedBatches;
let historyRequest;
let publishedTitleObserver;

function historyLink(batch, phase) {
  return "?" + new URLSearchParams({view: "pipeline", batch, phase});
}

function historyCount(batch) {
  return t("已评估 {done} / {total} 篇", {done: batch.papers.length, total: batch.papers.length});
}

function historyButton(label, handle) {
  const button = el("button", "button secondary ui-press", t(label));
  button.type = "button";
  button.addEventListener("click", handle);
  return button;
}

function openHistoryDialog(title, content) {
  const dialog = byId("published-history-dialog");
  const heading = byId("published-history-title");
  const body = byId("published-history-body");
  heading.textContent = title;
  body.replaceChildren(content);
  if (!dialog.open) dialog.showModal();
  body.scrollTop = 0;
  heading.focus();
}

function listCompletedBatches() {
  const rows = el("div", "batch-detail");
  for (const batch of publishedBatches) {
    const row = link("", historyLink(batch.id, "evaluation"), "batch-record");
    row.dataset.page = "pipeline";
    row.addEventListener("click", () => byId("published-history-dialog").close());
    const title = el("div", "batch-record-title");
    title.append(el("strong", "", batch.title), el("small", "muted",
      formatDate.format(new Date(batch.created_at)) + " · " + historyCount(batch)));
    row.append(title, el("span", "batch-state complete", t("已完成")));
    rows.append(row);
  }
  openHistoryDialog(t("历史批次"), rows);
}

function historyFacts(fields) {
  const list = el("dl", "batch-kv");
  for (const [key, value] of fields) {
    if (value === null || value === undefined || value === "") continue;
    list.append(el("dt", "", t(key)), el("dd", "", String(value)));
  }
  return list;
}

function historyDisclosure(label, content, open = false) {
  const details = el("details");
  details.open = open;
  details.append(el("summary", "ui-press", label), content);
  return details;
}

function historyTable(label, headers, rows) {
  const area = el("div", "batch-table-area");
  const table = el("table", "batch-table");
  table.createCaption().className = "sr-only";
  table.caption.textContent = t(label);
  const header = table.createTHead().insertRow();
  for (const name of headers) {
    const cell = el("th", "", t(name));
    cell.scope = "col";
    header.append(cell);
  }
  const body = table.createTBody();
  for (const values of rows) {
    const row = body.insertRow();
    for (const value of values) row.insertCell().textContent = value ?? "—";
  }
  area.append(table);
  return area;
}

function historyCsv(rows) {
  return "\uFEFF" + rows.map(row => row.map(value => {
    const text = String(value ?? "");
    return /[",\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
  }).join(",")).join("\r\n") + "\r\n";
}

function historyDownload(label, name, content, type) {
  return historyButton(label, () => {
    const url = URL.createObjectURL(new Blob([content], {type}));
    const file = document.createElement("a");
    file.href = url;
    file.download = name;
    file.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  });
}

function historyBenchmarkPanel(paper) {
  const evaluation = paper.evaluation;
  const panel = el("div", "batch-detail");
  const split = [evaluation.train, evaluation.validation, 1 - evaluation.train - evaluation.validation]
    .map(ratio => new Intl.NumberFormat(document.documentElement.lang, {style: "percent"}).format(ratio));
  const windows = evaluation.windows;
  const hasWindows = [windows.train, windows.val, windows.test].every(Number.isInteger);
  const precision = new Intl.NumberFormat(document.documentElement.lang, {maximumFractionDigits: 10});
  const precise = value => value == null ? null : precision.format(value);
  const tested = Object.entries(evaluation.metrics);
  const parameters = evaluation.parameters;
  const rateKey = "training.optimizer.lr";
  const decayKey = "training.optimizer.weight_decay";
  const names = {[rateKey]: "学习率", [decayKey]: "权重衰减"};
  const resultRows = evaluation.validation_trials.map(row => [
    row.trial, row.parameters[rateKey], row.parameters[decayKey], precise(row.validation),
    precise(row.duration_seconds), row.selected ? t("最优") : "—",
  ]);
  const sensitivityRows = evaluation.parameter_sensitivity.map(row => [
    t(names[row.parameter]), row.value, row.trials, precise(row.mean_validation),
  ]);
  const tuning = el("div", "batch-detail");
  tuning.append(historyFacts([
    ["选参指标", evaluation.selection_metric],
    ["验证集最优分数", precise(evaluation.validation_score)],
    ["最优学习率", parameters[rateKey]], ["最优权重衰减", parameters[decayKey]],
  ]), historyTable("逐轮验证试验", ["试验", "学习率", "权重衰减", "验证分数", "耗时（秒）", "选择结果"], resultRows));

  const files = el("div", "batch-actions");
  const basename = paper.model + "-" + paper.id.slice(0, 8);
  const trialCsv = historyCsv([
    ["trial", "learning_rate", "weight_decay", "validation_score", "duration_seconds", "selected"],
    ...evaluation.validation_trials.map(row => [
      row.trial, row.parameters[rateKey], row.parameters[decayKey], row.validation, row.duration_seconds, row.selected,
    ]),
  ]);
  const metricCsv = historyCsv([["model", "dataset", "metric", "value"],
    ...tested.map(([metric, value]) => [paper.model, evaluation.dataset, metric, value]),
  ]);
  files.append(
    historyDownload("下载详细报告 JSON", basename + "-report.json", JSON.stringify(paper, null, 2) + "\n", "application/json"),
    historyDownload("下载试验记录 CSV", basename + "-trials.csv", trialCsv, "text/csv;charset=utf-8"),
    historyDownload("下载测试指标 CSV", basename + "-metrics.csv", metricCsv, "text/csv;charset=utf-8"),
  );

  panel.append(
    historyDisclosure(t("测试集指标"), metricGrid(tested), true),
    historyDisclosure(t("调参记录"), tuning, true),
    historyDisclosure(t("参数影响"), historyTable("参数影响", ["参数", "取值", "试验次数", "平均验证分数"], sensitivityRows)),
    historyDisclosure(t("评测设置"), historyFacts([
      ["评测数据集", evaluation.dataset], ["数据版本", evaluation.data_version], ["随机种子", evaluation.seed],
      ["输入步长", evaluation.input_steps], ["预测步长", evaluation.forecast_steps],
      ["训练 / 验证 / 测试", split.join(" / ")],
      ["训练 / 验证 / 测试窗口数", hasWindows ? [windows.train, windows.val, windows.test].join(" / ") : null],
      ["本轮实验训练轮数", evaluation.training.epochs], ["训练批大小", evaluation.training.batch_size],
      ["评测批大小", evaluation.evaluation.batch_size], ["优化器", evaluation.optimizer], ["归一化方法", evaluation.scaler],
      ["指标忽略的目标值", evaluation.mask_value], ["计算设备", evaluation.device],
      ["测试集评估次数", evaluation.test_evaluations], ["总耗时（秒）", precise(evaluation.elapsed_seconds)],
      ["LibCity 版本", evaluation.libcity_commit],
    ])),
    historyDisclosure(t("模型参数"), historyFacts(Object.entries(evaluation.model_parameters))),
    el("p", "muted", t("论文使用的评测口径未经确认，不计算复现差距。")),
    files
  );
  return panel;
}

function paperHistoryPanel(paper, stage) {
  const panel = el("div", "batch-detail");
  const done = " · " + t("已完成");
  if (stage === "literature") {
    const references = el("div", "batch-actions");
    if (paper.doi) references.append(link("DOI: " + paper.doi, "https://doi.org/" + paper.doi, "text-link", "external"));
    if (paper.arxiv_id) references.append(link("arXiv:" + paper.arxiv_id, "https://arxiv.org/abs/" + paper.arxiv_id, "text-link", "external"));
    const score = paper.screening;
    panel.append(historyDisclosure(t("论文资料"), references, true),
      historyDisclosure(t("筛选评分") + " · " + score.score + "/10", historyFacts([
        ...Object.entries(score.dimensions).map(([key, points]) => [screeningLabels[key], points]),
        ["通过门槛", score.threshold + "/10"],
      ])),
      historyDisclosure(t("论文分析") + done, historyFacts([["模型", paper.model], ["评测数据集", paper.evaluation.dataset]])));
    return panel;
  }
  if (stage === "integration") {
    panel.append(historyDisclosure(t("模型与数据整合") + done, historyFacts([
      ["模型", paper.model],
      ["实现来源", t(implementationLabels[paper.integration.implementation] || "AgentCity 候选适配")],
      ["评测数据集", paper.evaluation.dataset],
      ["迁移验证", t("已通过")],
    ]), true));
    return panel;
  }
  return historyBenchmarkPanel(paper);
}

function openPublishedPaper(paper, initialStage) {
  const page = el("div");
  const controls = el("div", "batch-actions paper-detail-nav");
  const content = el("div");
  function select(stage) {
    for (const button of controls.children) button.setAttribute("aria-pressed", String(button.dataset.stage === stage));
    content.replaceChildren(paperHistoryPanel(paper, stage));
  }
  for (const [stage, label] of Object.entries(publishedStages)) {
    const button = historyButton(label, () => select(stage));
    button.dataset.stage = stage;
    controls.append(button);
  }
  page.append(controls, content);
  select(initialStage);
  openHistoryDialog(paper.title, page);
}

function syncPublishedTitle(title) {
  const toggle = title.nextElementSibling;
  const expanded = title.classList.contains("expanded");
  toggle.hidden = !expanded && title.scrollWidth <= title.parentElement.clientWidth;
  toggle.textContent = t(expanded ? "收起" : "展开");
  toggle.setAttribute("aria-label", t(expanded ? "收起标题" : "展开标题"));
  toggle.setAttribute("aria-expanded", String(expanded));
}

function renderPublishedBatch(batch, phase) {
  publishedTitleObserver?.disconnect();
  publishedTitleObserver = new ResizeObserver(entries => {
    for (const {target} of entries) syncPublishedTitle(target);
  });
  const overview = el("section", "sheet batch-overview");
  const header = el("header", "batch-overview-heading");
  const title = el("div", "batch-record-title");
  title.append(el("h2", "", batch.title), el("p", "muted",
    formatDate.format(new Date(batch.created_at)) + " · " + historyCount(batch)));
  const actions = el("div", "batch-actions");
  actions.append(el("span", "batch-state complete", t("已完成")),
    historyDownload("下载本批次详细报告 JSON", "libcity-" + batch.id.slice(0, 8) + "-report.json",
      JSON.stringify(batch, null, 2) + "\n", "application/json"));
  header.append(title, actions);

  const stages = el("ol", "batch-progress-stages");
  for (const [stage, label] of Object.entries(publishedStages)) {
    const item = el("li");
    const control = link(t(label), historyLink(batch.id, stage), "batch-stage-link ui-press--surface");
    control.dataset.page = "pipeline";
    if (stage === phase) control.setAttribute("aria-current", "step");
    control.append(el("small", "", t("已完成")));
    item.append(control);
    stages.append(item);
  }

  const rows = el("ul", "batch-paper-summary batch-paper-summary--read-only");
  for (const paper of batch.papers) {
    const row = el("li", "batch-record");
    const info = el("div", "batch-record-title");
    const line = el("div", "batch-paper-title-line");
    const paperTitle = el("strong", "batch-paper-title", paper.title);
    paperTitle.id = "published-paper-" + paper.id;
    const toggle = el("button", "text-link ui-press batch-title-toggle");
    toggle.type = "button";
    toggle.hidden = true;
    toggle.setAttribute("aria-controls", paperTitle.id);
    toggle.addEventListener("click", () => {
      paperTitle.classList.toggle("expanded");
      syncPublishedTitle(paperTitle);
    });
    line.append(paperTitle, toggle);
    info.append(line, el("small", "muted batch-paper-meta",
      [paper.model, paper.evaluation.dataset, t("筛选评分") + " " + paper.screening.score + "/10"].join(" · ")));
    const detail = historyButton("查看详情", () => openPublishedPaper(paper, phase));
    detail.setAttribute("aria-label", t("查看详情") + "：" + paper.title);
    row.append(info, el("span", "batch-state complete", t("已完成")), detail);
    rows.append(row);
    publishedTitleObserver.observe(paperTitle);
  }
  overview.append(header, stages, rows);
  return overview;
}

async function showPublishedHistory() {
  const region = byId("published-history");
  const dialog = byId("published-history-dialog");
  const button = byId("published-history-button");
  dialog.close();
  if (!publishedBatches) {
    region.replaceChildren(skeleton(t("正在读取历史批次…")));
    try {
      historyRequest ||= json("./static/completed-batches.json?v=details").finally(() => { historyRequest = undefined; });
      publishedBatches = await historyRequest;
    } catch {
      region.replaceChildren(failure(t("无法读取历史批次，请重试。"), showPublishedHistory));
      return;
    }
  }
  if (route().page !== "pipeline") return;
  button.onclick = listCompletedBatches;
  button.disabled = false;
  const parameters = new URLSearchParams(location.search);
  const batch = publishedBatches.find(item => item.id === parameters.get("batch")) || publishedBatches[0];
  const requested = parameters.get("phase");
  const phase = Object.hasOwn(publishedStages, requested) ? requested : "evaluation";
  region.replaceChildren(renderPublishedBatch(batch, phase));
}

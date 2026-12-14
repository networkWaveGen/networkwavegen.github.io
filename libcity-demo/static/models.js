"use strict";

let modelDirectory;
let modelDimension = "architectures";
const modelSelections = new Map();
const narrowModels = matchMedia("(max-width: 650px)");
let modelExpanded = false;

function indexModels(models) {
  return models.filter(item => item.paper?.title).map(item => {
    const { name, paper } = item;
    const taskLabels = item.tasks.flatMap(id => {
      const task = originalCatalog.tasks.find(entry => entry.id === id);
      return task ? [task.label, task.en.label] : ["轨迹表示学习"];
    });
    const labels = [...item.architectures, ...item.keywords, ...taskLabels];
    const search = [name, paper.title, paper.author, paper.venue, paper.year, item.note,
      ...labels, ...labels.map(key => EN[key])].join(" ").toLowerCase();
    const facets = {
      architectures: item.architectures, keywords: item.keywords,
      venue: [paper.venue], year: [String(paper.year)]
    };
    return { ...item, search, facets };
  });
}

function modelRow(item, tasks) {
  const row = el("li", "model-row");
  const identity = el("div");
  const name = el("h2", "", item.name);
  name.translate = false;
  identity.append(name, el("p", "muted", item.tasks.map(id => tasks.get(id)).join(" / ")));
  const methods = el("div", "model-methods");
  methods.append(el("strong", "", item.architectures.map(key => t(key)).join(" + ")));
  const tags = el("div", "model-tags");
  for (const keyword of item.keywords) {
    const tag = el("span", "", t(keyword));
    if (modelSelections.get("keywords") === keyword) tag.classList.add("matched");
    tags.append(tag);
  }
  methods.append(tags);
  const citation = el("div", "model-paper");
  const { title, author, venue, year } = item.paper;
  const paper = link(title, item.paper.url, "ui-press--surface");
  paper.target = "_blank";
  paper.rel = "noopener";
  paper.append(icon("external"));
  paper.translate = false;
  const ref = el("div", "model-reference");
  ref.translate = false;
  ref.append(el("strong", "", venue), el("time", "", year), el("span", "muted", author));
  citation.append(ref, paper);
  if (item.note) citation.append(el("p", "muted", t(item.note)));
  row.append(identity, methods, citation);
  return row;
}

function modelButton(label, className) {
  const button = el("button", className + " ui-press", label);
  button.type = "button";
  return button;
}

function findModelGroup() {
  const query = byId("model-group-query").value.toLowerCase().trim();
  const chart = byId("model-groups");
  let found = false;
  for (const button of chart.querySelectorAll(".model-bin")) {
    const key = button.dataset.value;
    button.hidden = ![key, EN[key]].join(" ").toLowerCase().includes(query);
    if (!button.hidden) found = true;
  }
  chart.querySelector("p").hidden = found;
  chart.scrollTop = 0;
}

// Count distinct models, ignoring this dimension's own choice so alternatives remain reachable.
function drawModelGroups(rows) {
  const counts = new Map();
  for (const item of rows) {
    for (const key of item.facets[modelDimension]) counts.set(key, (counts.get(key) || 0) + 1);
  }
  const timeline = modelDimension === "year";
  const groups = [...counts].sort(([a, x], [b, y]) => {
    return timeline ? Number(a) - Number(b) : y - x || a.localeCompare(b, "zh-CN");
  });
  const active = modelSelections.get(modelDimension);
  const toggle = byId("model-expand");
  const modelPreviewSize = narrowModels.matches ? 4 : 8;
  toggle.hidden = timeline || groups.length <= modelPreviewSize;
  if (toggle.hidden) modelExpanded = false;
  const groupSearch = byId("model-group-search");
  groupSearch.hidden = !modelExpanded;
  byId("model-group-query").placeholder = t("查找分类");
  if (!modelExpanded) byId("model-group-query").value = "";
  toggle.setAttribute("aria-expanded", String(modelExpanded));
  toggle.textContent = t(modelExpanded ? "收起" : "展开全部（{count}）", { count: groups.length });
  for (const button of byId("model-dimensions").children) {
    const selected = button.dataset.dimension === modelDimension;
    button.setAttribute("aria-pressed", String(selected));
    button.classList.toggle("has-filter", modelSelections.has(button.dataset.dimension));
    if (selected) byId("model-groups").setAttribute("aria-label", button.textContent);
  }
  const chart = byId("model-groups");
  chart.className = timeline ? "model-years" : "model-bars";
  const max = Math.max(1, ...counts.values());
  const visible = toggle.hidden || modelExpanded ? groups : groups.slice(0, modelPreviewSize);
  if (active && counts.has(active) && !visible.some(([key]) => key === active)) {
    visible[visible.length - 1] = [active, counts.get(active)];
  }
  const buttons = visible.map(([key, count]) => {
    const button = modelButton("", "model-bin");
    button.dataset.value = key;
    button.setAttribute("aria-pressed", String(active === key));
    button.setAttribute("aria-label", t("{value}，{count} 个模型", { value: t(key), count }));
    const bar = el("span", "model-bar");
    bar.style.setProperty("--fraction", count / max);
    button.append(el("span", "bin-name", t(key)), bar, el("span", "bin-count", count));
    return button;
  });
  const empty = el("p", "muted", t("没有匹配的分类"));
  empty.hidden = buttons.length > 0;
  chart.replaceChildren(...buttons, empty);
  if (modelExpanded) findModelGroup();
}

function drawModelSelection(count, filtered) {
  const selection = byId("model-selection");
  selection.hidden = !filtered;
  selection.replaceChildren();
  if (!filtered) return;
  for (const [key, value] of modelSelections) {
    const dimension = byId("model-dimensions").querySelector('[data-dimension="' + key + '"]');
    const label = dimension.textContent + ": " + t(value);
    const remove = modelButton(label + " ×", "model-remove");
    remove.setAttribute("aria-label", t("移除筛选：{value}", { value: label }));
    remove.addEventListener("click", () => {
      modelSelections.delete(key);
      renderModels();
      dimension.focus({ preventScroll: true });
    });
    selection.append(remove);
  }
  selection.append(el("span", "muted", t("符合条件的模型：{count}", { count })));
  const reset = modelButton(t("清除筛选"), "text-link");
  reset.addEventListener("click", () => {
    modelSelections.clear();
    modelExpanded = false;
    for (const id of ["model-search", "model-task", "model-source"]) byId(id).value = "";
    renderModels();
    byId("model-search").focus();
  });
  selection.append(reset);
}

function renderModels() {
  const tasks = new Map(catalog.tasks.map(task => [task.id, task.label]));
  tasks.set("trajectory_embedding", t("轨迹表示学习"));
  const select = byId("model-task");
  options(select, [["", t("全部任务")], ...tasks], select.value);
  const task = select.value;
  const input = byId("model-search");
  input.placeholder = t("搜索模型、论文或关键词");
  const terms = input.value.toLowerCase().split(/\s+/).filter(Boolean);
  const source = byId("model-source").value;
  const rows = [];
  for (const item of modelDirectory) {
    if (source && item.paper.type !== source) continue;
    if ((task && !item.tasks.includes(task)) || !terms.every(term => item.search.includes(term))) continue;
    const matches = [...modelSelections].every(([key, value]) =>
      key === modelDimension || item.facets[key].includes(value));
    if (matches) rows.push(item);
  }
  drawModelGroups(rows);
  const choice = modelSelections.get(modelDimension);
  const matches = choice ? rows.filter(item => item.facets[modelDimension].includes(choice)) : rows;
  const sort = byId("model-sort").value;
  if (sort !== "name") {
    matches.sort((a, b) => (a.paper.year - b.paper.year) * (sort === "old" ? 1 : -1));
  }
  const count = matches.length;
  const total = modelDirectory.length;
  const filtered = modelSelections.size || terms.length || task || source;
  drawModelSelection(count, filtered);
  byId("model-count").textContent = filtered
    ? t("显示 {count} / {total} 个模型", { count, total })
    : t("共 {total} 个模型", { total });
  const content = byId("model-content");
  if (!count) {
    const empty = el("div", "blank");
    empty.append(el("p", "", t("没有符合条件的模型。")));
    content.replaceChildren(empty);
    return;
  }
  const header = el("div", "model-row model-labels");
  for (const label of ["模型", "架构与特点", "论文"]) header.append(el("span", "", t(label)));
  const list = el("ul", "model-list");
  for (const item of matches) list.append(modelRow(item, tasks));
  content.replaceChildren(header, list);
}

function bindModelFilters() {
  narrowModels.addEventListener("change", () => {
    if (currentPage === "models") renderModels();
  });
  byId("model-filters").disabled = false;
  byId("model-filters").addEventListener("input", renderModels);
  byId("model-overview").hidden = false;
  byId("model-group-query").addEventListener("input", findModelGroup);
  byId("model-dimensions").addEventListener("click", event => {
    const button = event.target.closest("[data-dimension]");
    if (!button || modelDimension === button.dataset.dimension) return;
    modelDimension = button.dataset.dimension;
    modelExpanded = false;
    renderModels();
    byId("model-groups").scrollTop = 0;
  });
  byId("model-expand").addEventListener("click", () => {
    modelExpanded = !modelExpanded;
    renderModels();
    byId("model-groups").scrollTop = 0;
    if (modelExpanded) byId("model-group-query").focus({ preventScroll: true });
  });
  byId("model-groups").addEventListener("click", event => {
    const button = event.target.closest(".model-bin");
    if (!button) return;
    const value = button.dataset.value;
    if (modelSelections.get(modelDimension) === value) modelSelections.delete(modelDimension);
    else modelSelections.set(modelDimension, value);
    modelExpanded = false;
    renderModels();
    const replacement = [...byId("model-groups").children].find(el => el.dataset.value === value);
    replacement?.focus({ preventScroll: true });
  });
}

async function showModels(event) {
  if (modelDirectory) return renderModels();
  const content = byId("model-content");
  if (content.getAttribute("aria-busy") === "true") return;
  const restoreFocus = document.activeElement === event?.currentTarget;
  content.setAttribute("aria-busy", "true");
  content.replaceChildren(skeleton(t("正在读取模型目录…")));
  try {
    modelDirectory = indexModels(await json("./static/models.json?v=atlas1214"));
    bindModelFilters();
    if (currentPage === "models") {
      renderModels();
      if (restoreFocus) byId("model-search").focus();
    }
  } catch {
    const error = t("无法读取模型目录，请重试。");
    content.replaceChildren(failure(error, showModels));
    if (currentPage === "models") {
      announce(error);
      if (restoreFocus) content.querySelector("button").focus();
    }
  } finally {
    content.setAttribute("aria-busy", "false");
  }
}

"use strict";

const ICONS = {
  activity: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  route: '<circle cx="6" cy="6" r="2"/><circle cx="18" cy="18" r="2"/><path d="M8 6h8a3 3 0 0 1 0 6H8a3 3 0 0 0 0 6h8"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v5l3 2"/>',
  map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6zm6-3v15m6-12v15"/>',
  network: '<rect x="9" y="3" width="6" height="6" rx="1"/><rect x="3" y="15" width="6" height="6" rx="1"/><rect x="15" y="15" width="6" height="6" rx="1"/><path d="M12 9v3M6 15v-3h12v3"/>',
  github: '<path d="M9 19c-4 1.2-4-2-6-2.5M15 21v-3.2c0-1 .1-1.4-.5-2 2.8-.3 5.7-1.4 5.7-6a4.5 4.5 0 0 0-1.2-3 4.1 4.1 0 0 0-.1-3.2s-1-.3-3.4 1.2a12 12 0 0 0-6 0C7.1 3.3 6 3.6 6 3.6a4.1 4.1 0 0 0 0 3.2 4.5 4.5 0 0 0-1.3 3c0 4.6 2.9 5.7 5.7 6-.4.4-.6 1-.5 1.6V21"/>',
  external: '<path d="M13 5h6v6m0-6-8 8m6 0v5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h5"/>',
  "arrow-down": '<path d="M12 5v14m-6-6 6 6 6-6"/>',
  "arrow-right": '<path d="M5 12h14m-6-6 6 6-6 6"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  database: '<ellipse cx="12" cy="5" rx="7" ry="3"/><path d="M5 5v7c0 1.7 3 3 7 3s7-1.3 7-3V5M5 12v6c0 1.7 3 3 7 3s7-1.3 7-3v-6"/>',
  sliders: '<path d="M4 7h3m4 0h9m-4 5h4M4 12h8M4 17h3m4 0h9M8 5v4m5 1v4m-5 1v4"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  play: '<path d="M8 5v14l11-7L8 5Z"/>',
  plus: '<path d="M12 5v14m-7-7h14"/>',
  search: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4 4"/>',
  code: '<path d="m8 7-5 5 5 5m8-10 5 5-5 5m-3-13-2 16"/>',
  moon: '<path d="M19.5 14.5a8 8 0 0 1-10-10 8 8 0 1 0 10 10Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  download: '<path d="M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5m0 3.5h.01"/>'
};

const METRIC_LABELS = {
  mae: "MAE", rmse: "RMSE", mape: "MAPE", masked_mae: "MAE（掩码）",
  masked_rmse: "RMSE（掩码）", masked_mape: "MAPE（掩码）",
  acc_1: "Acc@1", acc_5: "Acc@5", acc_10: "Acc@10", acc_20: "Acc@20",
  ndcg_20: "NDCG@20", mrr_20: "MRR@20", al: "AL", an: "AN", rmf: "RMF",
  loss: "损失"
};

const byId = id => document.getElementById(id);
let formatNumber, formatDate, formatSnapshotDate;
const PAGES = ["home", "results", "leaderboard", "models", "datasets", "pipeline"];
let originalCatalog, catalog, taskMap, datasetMap, currentPage;

function icon(name) {
  const span = document.createElement("span");
  span.innerHTML = '<svg class="icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + ICONS[name] + "</svg>";
  span.dataset.icon = name;
  return span;
}

function el(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function link(text, href, className, glyph) {
  const anchor = el("a", className + " ui-press");
  anchor.href = href;
  if (glyph) anchor.append(icon(glyph));
  anchor.append(text);
  return anchor;
}

function announce(message) {
  byId("announcer").textContent = message;
}

function options(select, items, selected) {
  const unchanged = select.options.length === items.length && items.every(([value, label], position) => {
    const option = select.options[position];
    return option.value === value && option.textContent === label;
  });
  if (!unchanged) select.replaceChildren(...items.map(([value, label]) => new Option(label, value)));
  if (items.some(([value]) => value === selected)) select.value = selected;
  else if (items.length && !unchanged) select.selectedIndex = 0;
}

async function json(url, init) {
  const response = await fetch(url, init);
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.message || t("无法读取数据，请重试。")), { detail: data });
  return data;
}

function route() {
  const query = new URLSearchParams(location.search);
  const view = query.get("view");
  const legacy = view === "lab" || (view === "leaderboard" && query.has("model")) ||
    (!view && (query.has("task") || location.hash === "#workbench"));
  return {
    page: legacy ? "results" : view === "research" ? "pipeline" : PAGES.includes(view) ? view : "home",
    task: query.get("task"), dataset: query.get("dataset"), model: query.get("model"),
    horizon: query.get("horizon"), metric: query.get("metric")
  };
}

function url(overrides) {
  const state = { ...route(), ...overrides };
  const query = new URLSearchParams();
  if (state.page !== "home") query.set("view", state.page);
  if (state.page === "leaderboard" || state.page === "results") {
    const fields = state.page === "leaderboard" ? ["task", "dataset", "horizon", "metric"] : ["task", "dataset", "model"];
    for (const name of fields) if (state[name]) query.set(name, state[name]);
  }
  return location.pathname + (query.size ? "?" + query : "");
}

function show(focus = false) {
  const state = route();
  if (!catalog && state.page !== "home") return;
  const oldPage = currentPage;
  currentPage = state.page;
  const onHome = currentPage === "home";
  byId("home-wordmark").hidden = !onHome;
  byId("libcity-wordmark").hidden = onHome;
  for (const name of PAGES) byId(name).hidden = name !== currentPage;
  byId("boot").hidden = true;
  for (const anchor of document.querySelectorAll(".nav [data-page]")) {
    if (anchor.dataset.page === currentPage) anchor.setAttribute("aria-current", "page");
    else anchor.removeAttribute("aria-current");
  }
  if (currentPage === "leaderboard" || currentPage === "results") showBenchmark();
  if (currentPage === "models") showModels();
  if (currentPage === "datasets") { renderDatasets(); renderSampleDownloads(); }
  if (currentPage === "pipeline") showPublishedHistory();
  else byId("published-history-dialog").close();
  if (focus) {
    byId(currentPage + "-title").focus({ preventScroll: true });
    if (currentPage !== oldPage) window.scrollTo(0, 0);
  }
}

function skeleton(message) {
  const box = el("div", "blank");
  box.setAttribute("role", "status");
  box.append(el("p", "", message));
  const line = el("div", "skeleton skeleton-row");
  line.setAttribute("aria-hidden", "true");
  line.style.width = "100%";
  box.append(line);
  return box;
}

function failure(message, retry) {
  const box = el("div", "blank message");
  box.append(el("p", "", message));
  if (retry) {
    const button = el("button", "button secondary ui-press", t("重试"));
    button.type = "button";
    button.addEventListener("click", retry);
    box.append(button);
  }
  return box;
}

function metricGrid(entries) {
  const grid = el("dl", "metric-grid");
  for (const [key, value] of entries) {
    if (!Number.isFinite(value)) continue;
    const metric = el("div", "metric");
    metric.append(el("dt", "", t(METRIC_LABELS[key] || key)), el("dd", "", formatNumber.format(value)));
    grid.append(metric);
  }
  return grid;
}

async function downloadFile(response, defaultName) {
  const blobUrl = URL.createObjectURL(await response.blob());
  const file = el("a");
  file.href = blobUrl;
  file.download = response.headers.get("Content-Disposition")?.match(/filename="?([^";]+)/)?.[1] || defaultName;
  file.click();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);
}

function renderSampleDownloads() {
  const rows = catalog.datasets.map(dataset => {
    const task = taskMap.get(dataset.task);
    const row = el("article", "sheet dataset-row");
    const left = el("div");
    const title = el("h2");
    const tag = el("span", "dataset-tag " + (dataset.models ? "observed" : ""), dataset.kind);
    title.append(dataset.label, tag);
    const meta = el("div", "dataset-meta");
    meta.append(el("span", "", task.label), el("span", "", dataset.files));
    left.append(title, el("p", "", dataset.description), meta);
    if (dataset.id === "metr-la-week") {
      left.append(link(t("完整数据来源"), "https://github.com/LibCity/Bigscity-LibCity-Datasets#traffic-state-datasets-point-based-flow-or-speed-or-occupancy", "text-link", "external"));
    }
    const action = el("div", "dataset-action");
    const download = link(t("下载 ZIP"), "./static/downloads/", "button secondary", "download");
    download.setAttribute("aria-label", t("下载 ZIP：{dataset}", { dataset: dataset.label }));
    function selectArchive(model) {
      const file = dataset.id === "metr-la-week" ? "METR-LA-one-week.zip" : dataset.id + "-" + model + ".zip";
      download.href = "./static/downloads/" + encodeURIComponent(file);
      download.download = file;
    }
    selectArchive(task.models[0]);
    if (!dataset.models && task.models.length > 1) {
      const field = el("div", "field");
      const label = el("label", "sr-only", t("{dataset}的模型", { dataset: dataset.label }));
      const select = el("select", "ui-dim");
      select.id = "model-" + dataset.id;
      select.translate = false;
      label.htmlFor = select.id;
      options(select, task.models.map(model => [model, model]), task.models[0]);
      select.addEventListener("change", () => selectArchive(select.value));
      field.append(label, select);
      action.append(field);
    }
    action.append(download);
    row.append(left, action);
    return row;
  });
  byId("dataset-list").replaceChildren(...rows);
}

async function boot() {
  if (route().page === "home") show();
  try {
    originalCatalog = await json("./static/catalog.json");
  } catch (error) {
    byId("boot").hidden = false;
    byId("boot").replaceChildren(failure(t("无法加载公开数据目录，请重试。"), boot));
    return;
  }
  byId("boot").hidden = true;
  updateLanguage();
}

function updateThemeControl() {
  const dark = document.documentElement.dataset.theme === "dark";
  const button = byId("theme-toggle");
  button.setAttribute("aria-label", t(dark ? "切换到白天界面" : "切换到夜间界面"));
  button.title = button.getAttribute("aria-label");
  button.replaceChildren(icon(dark ? "sun" : "moon"));
}

function updateLanguage() {
  localizePage();
  const locale = document.documentElement.lang;
  const english = locale === "en";
  const button = byId("language-toggle");
  button.textContent = english ? "中文" : "EN";
  button.lang = english ? "zh-CN" : "en";
  button.setAttribute("aria-label", english ? "切换到中文" : "Switch to English");
  button.title = button.getAttribute("aria-label");
  updateThemeControl();
  formatNumber = new Intl.NumberFormat(locale, { maximumFractionDigits: 4 });
  formatDate = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  formatSnapshotDate = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" });
  if (!originalCatalog) return;
  catalog = { tasks: originalCatalog.tasks.map(localItem), datasets: originalCatalog.datasets.map(localItem) };
  taskMap = new Map(catalog.tasks.map(task => [task.id, task]));
  datasetMap = new Map(catalog.datasets.map(dataset => [dataset.id, dataset]));
  show();
}

for (const placeholder of document.querySelectorAll("[data-icon]")) {
  const pictogram = icon(placeholder.dataset.icon);
  pictogram.className = placeholder.className;
  placeholder.replaceWith(pictogram);
}
BetterUI.init(document);
bindBenchmarks();
updateLanguage();
byId("theme-toggle").addEventListener("click", () => {
  Preferences.theme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
  updateThemeControl();
});
document.addEventListener("themepreference", updateThemeControl);
byId("language-toggle").addEventListener("click", () => {
  Preferences.language(document.documentElement.lang === "en" ? "zh-CN" : "en");
  updateLanguage();
});
document.addEventListener("click", event => {
  const anchor = event.target.closest("a[data-page]");
  if (!anchor || !catalog || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (anchor.href === location.href) return;
  history.pushState(null, "", anchor.href);
  show(true);
});
window.addEventListener("popstate", () => show());
boot();

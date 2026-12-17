"use strict";

// The catalog is independent of the small training fixtures in catalog.json.
const renderDatasets = (() => {
  const labels = {
    "交通状态预测": "Traffic state prediction", "轨迹位置预测": "Location prediction",
    "地图匹配": "Map matching", "到达时间估计": "Arrival time estimation",
    "轨迹表示学习": "Trajectory representation", "路网表示学习": "Road network representation",
    "道路交通": "Road traffic", "地铁客流": "Metro ridership", "出租车与网约车": "Taxis & ride-hailing",
    "共享单车": "Bike sharing", "事故风险": "Crash risk", "待分类": "Unclassified",
    "签到与位置": "Check-ins & locations", "出租车轨迹": "Taxi trajectories", "GPS 与路网": "GPS & road network",
    "静态路网": "Static road network", "个人与车辆轨迹": "Personal & vehicle tracks",
    "点位": "Point", "网格": "Grid", "区域": "Zone", "区域 OD": "Zone OD", "网格 OD": "Grid OD",
    "路段": "Road segment", "风险": "Risk", "POI 签到": "POI check-ins", "GPS 轨迹": "GPS trajectories",
    "路段轨迹": "Road segment tracks", "合成轨迹": "Synthetic tracks", "路网": "Road network",
    "数据预览": "Data preview", "上一个数据集": "Previous dataset", "下一个数据集": "Next dataset",
    "分时签到总量": "Check-ins by hour", "签到": "Check-ins", "按出发时间统计": "Departures by hour",
    "全分区 OD 流量": "Total OD flow", "全分区流量 · 次": "All zones · trips", "需求": "Demand",
    "上车": "Pickups", "下车": "Drop-offs", "出发": "Departures", "到达": "Arrivals",
    "监测点流量总和": "Total sensor flow", "流量": "Flow", "区域需求总量": "Total zone demand",
    "原始网格流量 · 次": "Raw grid counts", "每日网格流量": "Daily grid flow",
    "监测点平均强度": "Mean intensity across sites", "强度": "Intensity", "风险值总和": "Total risk",
    "每日出发轨迹数": "Daily departures", "轨迹数": "Tracks", "文件数": "Files",
    "流入 = 流出": "Inflow = outflow", "按文件名统计 · 月度轨迹文件": "Monthly tracks by file date",
    "各轨迹采样点数": "Samples per track", "GPS 点": "GPS points", "匹配路段": "Matched roads",
    "轨迹与匹配路段": "Map matching", "北京城区路网局部": "Beijing street network · excerpt",
    "出发网格总流量": "Total trips by origin cell", "各网格流入总量": "Inflow by cell",
    "合计": "Total", "方向键查看网格": "Explore cells with arrow keys",
    "查看数据集": "View dataset", "进站": "Entries", "出站": "Exits", "流入": "Inflow", "流出": "Outflow",
    "全站客流 · 人次": "Total station traffic · passengers", "全网格流量 · 次": "All grid cells · trips",
    "平均车速（仅正值）": "Mean speed (positive readings)", "车速": "Speed",
    "按任务筛选": "Filter by task", "搜索名称、城市或备注": "Search name, city or notes",
    "全部场景": "All scenarios", "全部数据形态": "All data types", "全部地区": "All locations",
    "全部年份": "All years", "全部采样密度": "All intervals", "其他": "Other",
    "清除筛选": "Clear filters", "数据集名称": "Dataset name", "地区与指标": "Location & metric",
    "时间与采样": "Dates & sampling", "规模": "Scale", "资源": "Resources", "获取数据": "Get data",
    "查看出处": "Reference", "备注": "Notes", "本地文件": "Local files", "资料来源": "Reference",
    "配套资源": "Related resource", "没有匹配的数据集": "No matching datasets",
    "读取数据集…": "Loading datasets…", "无法加载数据集。": "Could not load the dataset catalog.",
    "LibCity 标准版": "LibCity package", "LibCity 总包": "LibCity bundle",
    "LibCity · 30 分钟": "LibCity · 30 min", "LibCity · 60 分钟": "LibCity · 60 min",
    "LibCity · 边图": "LibCity · edges", "LibCity · 点图": "LibCity · nodes",
    "斯坦福 GloVe": "Stanford GloVe", "处理版网盘": "Processed data", "网盘": "Cloud drive",
    "START 北京版": "START Beijing", "边图": "Edge graph", "点图": "Node graph",
    "ST-TSNet 原始数据": "ST-TSNet raw data", "30 分钟修正版": "30 min, corrected", "60 分钟版": "60 min",
    "30 分钟原包（配置前缀不符）": "30 min, original (config prefix mismatch)",
    "SERM 实验包": "SERM experiment files", "原始总包": "Original bundle", "微软原版": "Microsoft original",
    "START 预处理版": "START preprocessed", "START 北京版（仅限科研）": "START Beijing (research only)",
    "UCI 原始 GPS": "UCI raw GPS"
  };
  const english = () => document.documentElement.lang === "en";
  const tr = key => english() ? labels[key] || key : key;
  const taskIcons = { "交通状态预测": "activity", "轨迹位置预测": "route", "到达时间估计": "clock",
    "地图匹配": "map", "路网表示学习": "network", "轨迹表示学习": "database" };
  const filters = { query: "", task: "", topic: "", shape: "", area: "", year: "", interval: "" };
  let catalog, slide = 0;
  const expanded = new Set();
  const openCharts = new Set();

  function button(text, className, onClick) {
    const b = el("button", className + " ui-press", text);
    b.type = "button";
    b.onclick = onClick;
    return b;
  }

  function svgElement(tag, attributes) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    return node;
  }

  function routeChart({ label, gps, roads, matched }) {
    const box = el("figure", "ds-chart ds-map");
    const header = el("figcaption");
    header.append(el("strong", "", tr(label)));
    const keys = el("span", "ds-keys");
    if (gps.length) keys.append(el("span", "", tr("匹配路段")), el("span", "", tr("GPS 点")));
    else keys.append(el("span", "", tr("路段")));
    header.append(keys);
    const svg = svgElement("svg", { viewBox: "0 0 600 210", role: "img", "aria-label": tr(label) });
    function lines(paths, cls) {
      const d = paths.map(points => "M" + points.join("L")).join("");
      svg.append(svgElement("path", { d, class: cls }));
    }
    lines(roads, gps.length ? "ds-streets" : "ds-roadmap");
    if (gps.length) {
      lines(matched, "ds-matched");
      // Short round-capped strokes let us draw all observed points in a single path.
      svg.append(svgElement("path", { d: gps.map(p => "M" + p + "h.01").join(""), class: "ds-gps" }));
    }
    box.append(header, svg);
    return box;
  }

  function gridChart({ label, date, values, transpose }) {
    const box = el("figure", "ds-chart ds-matrix");
    const header = el("figcaption");
    if (date) header.append(el("strong", "", date));
    header.append(el("span", "", tr(label)));
    const cells = values.flat();
    const peak = Math.max(...cells);
    const height = values.length, width = values[0].length;
    const body = el("div", "ds-matrix-body");
    const frame = el("div", "ds-matrix-frame");
    const grid = svgElement("svg", { viewBox: "0 0 " + width + " " + height, tabindex: "0",
      role: "group", "aria-label": tr(label) + " · " + tr("方向键查看网格") });
    const details = el("div", "ds-matrix-stats");
    const position = el("span");
    const reading = el("strong");
    const scale = el("div", "ds-color-scale");
    scale.append(el("span", "", "0"), el("i"), el("span", "", formatNumber.format(peak)));
    const total = formatNumber.format(cells.reduce((a,b) => a + b, 0));
    details.append(position, reading, scale, el("span", "", tr("合计") + " · " + total));
    const marker = svgElement("rect", { width: 1, height: 1, class: "ds-cell-marker" });
    let selected;
    function inspect(index) {
      selected = index;
      const x = index % width, y = Math.floor(index / width);
      marker.setAttribute("x", x);
      marker.setAttribute("y", y);
      position.textContent = tr("网格") + " (" + (transpose ? [x, y] : [y, x]).join(", ") + ")";
      reading.textContent = formatNumber.format(cells[index]);
    }
    cells.forEach((v, i) => {
      const tile = svgElement("rect", { x: i % width, y: Math.floor(i / width), width: 1, height: 1,
        class: "ds-cell", "fill-opacity": .04 + .96 * Math.sqrt(v / peak) });
      tile.onpointerenter = () => inspect(i);
      tile.onclick = () => inspect(i);
      grid.append(tile);
    });
    grid.append(marker);
    grid.onkeydown = event => {
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -width, ArrowDown: width }[event.key];
      if (!step) return;
      event.preventDefault();
      inspect(Math.min(cells.length - 1, Math.max(0, selected + step)));
    };
    inspect(cells.indexOf(peak));
    frame.append(grid);
    body.append(frame, details);
    box.append(header, body);
    return box;
  }

  function previewChart(preview) {
    if (preview.kind === "map") return routeChart(preview);
    if (preview.kind === "grid") return gridChart(preview);
    return seriesChart(preview);
  }

  function seriesChart({ date, ticks, values, label, names, kind }) {
    const bars = kind === "bars";
    if (names.length === 2 && values.every(([a,b]) => a === b)) names = ["流入 = 流出"];
    const box = el("figure", "ds-chart");
    const legend = el("figcaption");
    if (date) legend.append(el("strong", "", date));
    legend.append(el("span", "", tr(label)));
    const keys = el("span", "ds-keys");
    names.forEach(name => keys.append(el("span", "", tr(name))));
    legend.append(keys);
    const plot = el("div", "ds-plot");
    const max = Math.max(...values.flat());
    const magnitude = 10 ** Math.floor(Math.log10(max));
    const high = Math.ceil(max / magnitude) * magnitude;
    const last = values.length - 1;
    const x = i => bars ? (i + .5) / values.length : i / last;
    const axis = el("div", "ds-times");
    if (ticks[0].length > 5) axis.classList.add("ds-long-axis");
    for (let i = 0; i <= 4; i++) {
      const line = el("div", "ds-gridline");
      line.style.bottom = i * 25 + "%";
      const y = high * i / 4;
      line.append(el("span", "", y >= 1000 ? (y / 1000) + "k" : y));
      plot.append(line);
      const index = Math.min(last, Math.round(i * values.length / 4));
      const tick = el("span", "", ticks[index]);
      tick.style.left = x(index) * 100 + "%";
      axis.append(tick);
    }
    const svg = svgElement("svg", { viewBox: "0 0 600 160", preserveAspectRatio: "none", "aria-hidden": "true" });
    names.forEach((_, j) => {
      if (bars) {
        const width = 600 / values.length;
        const d = values.map(([v], i) => "M" + (i + .1) * width + " 160v-" + v / high * 160 + "h" + width * .8 + "V160Z").join("");
        svg.append(svgElement("path", { d, fill: "var(--ds-blue)" }));
        return;
      }
      const path = values.map((v, i) => (i ? "L" : "M") + (600 * i / last).toFixed(2) + " " + (160 - v[j] / high * 160).toFixed(2)).join(" ");
      for (const fill of [true, false]) {
        svg.append(svgElement("path", { d: path + (fill ? "L600 160H0Z" : ""),
          class: "ds-series-" + j + (fill ? " ds-fill" : " ds-line") }));
      }
    });
    const cursor = el("div", "ds-cursor");
    const tip = el("div", "ds-tip");
    const input = el("input", "ds-probe");
    input.type = "range";
    input.min = 0;
    input.max = last;
    input.setAttribute("aria-label", date + " " + tr(label));
    function inspect(i) {
      const summary = names.map((name, j) => tr(name) + " " + formatNumber.format(values[i][j]));
      input.value = i;
      input.setAttribute("aria-valuetext", [ticks[i], ...summary].join(", "));
      tip.replaceChildren(el("strong", "", ticks[i]), ...summary.map(s => el("span", "", s)));
      cursor.style.left = x(i) * 100 + "%";
      cursor.classList.toggle("flip", i > last / 2);
      cursor.replaceChildren(tip, ...values[i].slice(0, names.length).map(value => {
        const dot = el("i");
        dot.style.bottom = value / high * 100 + "%";
        return dot;
      }));
    }
    input.oninput = () => inspect(+input.value);
    input.onpointermove = event => {
      if (event.pointerType === "mouse") {
        const ratio = Math.max(0, Math.min(1, event.offsetX / input.clientWidth));
        inspect(bars ? Math.min(last, Math.floor(ratio * values.length)) : Math.round(ratio * last));
      }
    };
    inspect(Math.floor(last / 2));
    plot.append(svg, input, cursor);
    box.append(legend, plot, axis);
    return box;
  }

  function spotlight() {
    const featured = catalog.items.filter(d => d.preview);
    const panel = el("section", "ds-preview");
    const chart = el("div", "ds-graph");
    const copy = el("div", "ds-description");
    const controls = el("div", "ds-controls");
    const count = el("span");
    const info = el("div", "ds-summary");
    info.setAttribute("aria-live", "polite");
    function update(step) {
      slide = (slide + step + featured.length) % featured.length;
      const row = localItem(featured[slide]);
      const id = row.id;
      chart.replaceChildren(previewChart(row.preview));
      count.textContent = (slide + 1) + " / " + featured.length;
      const action = button(tr("查看数据集"), "text-link", () => {
        if (!byId("ds-" + id)) clearFilters();
        const target = byId("ds-" + id);
        const toggle = target.querySelector(".ds-toggle");
        if (!expanded.has(id)) toggle.click();
        toggle.focus({ preventScroll: true });
        target.scrollIntoView({ block: "center" });
      });
      action.append(icon("arrow-right"));
      info.replaceChildren(el("h2", row.name.length > 14 ? "ds-long-name" : "", row.name), el("p", "", row.area + " · " + row.kind),
        el("p", "muted", row.scale + "  /  " + row.sample), action);
    }
    controls.append(el("strong", "", tr("数据预览")), count);
    controls.onkeydown = event => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      update(event.key === "ArrowLeft" ? -1 : 1);
    };
    for (const step of [-1, 1]) {
      const control = button("", "ds-arrow", () => update(step));
      control.setAttribute("aria-label", tr(step < 0 ? "上一个数据集" : "下一个数据集"));
      control.append(icon("arrow-right"));
      controls.append(control);
    }
    update(0);
    copy.append(controls, info);
    panel.append(chart, copy);
    return panel;
  }

  function tasks() {
    const list = el("div", "ds-tasks");
    list.setAttribute("role", "group");
    list.setAttribute("aria-label", tr("按任务筛选"));
    for (const [name, glyph] of Object.entries(taskIcons)) {
      const n = catalog.items.filter(row => row.task === name).length;
      const buttonEl = button("", "ds-task", () => {
        filters.task = filters.task === name ? "" : name;
        refresh();
      });
      const bar = el("span", "ds-bar");
      bar.style.setProperty("--part", 100 * n / catalog.items.length + "%");
      buttonEl.dataset.task = name;
      buttonEl.append(icon(glyph), el("strong", "", tr(name)), bar, el("span", "ds-num", n));
      list.append(buttonEl);
    }
    return list;
  }

  // Keep the original location text on each record; only group the filter choices.
  function locations(area) {
    switch (area) {
      case "美国·加州第 3 区":
      case "美国·加州第 7 区": return ["美国·加州"];
      case "美国·旧金山湾区（第 4 区）":
      case "美国·旧金山湾区": return ["美国·加州", "美国·旧金山湾区"];
      case "美国·洛杉矶": return ["美国·加州", area];
      case "美国·圣贝纳迪诺一带（第 8 区）": return ["美国·加州", "美国·圣贝纳迪诺"];
      case "美国·大西雅图地区": return ["美国·西雅图"];
      case "多地，以北京为主": return ["中国·北京"];
      default: return [area];
    }
  }

  function yearsCovered(period) {
    const years = new Set();
    // Separate ranges (e.g. TAXIBJ) should not fill gaps between records.
    for (const line of period.split("\n")) {
      const [first, last = first] = (line.match(/\b(?:19|20)\d{2}\b/g) || []).map(Number);
      for (let year = first; year <= last; year++) years.add(String(year));
    }
    return years.size ? [...years] : ["其他"];
  }

  function samplingIntervals(sample) {
    const fraction = sample.match(/^([\d.]+)% 为 1 秒$/);
    if (sample === "固定 1 秒" || (fraction && Number(fraction[1]) > 50)) return ["1s"];
    if (sample.endsWith(" 分钟")) return sample.match(/\d+/g).map(n => n + " 分钟");
    return ["其他"];
  }

  function toolbar() {
    const box = el("div", "ds-filters");
    const search = el("div", "field ds-search");
    const input = el("input");
    input.type = "search";
    input.placeholder = tr("搜索名称、城市或备注");
    input.setAttribute("aria-label", input.placeholder);
    input.value = filters.query;
    input.oninput = () => { filters.query = input.value; refresh(); };
    search.append(icon("search"), input);
    box.append(search);
    function select(field, all, data) {
      const wrapper = el("div", "field");
      const control = el("select");
      control.setAttribute("aria-label", tr(all));
      const choices = new Map(data);
      for (const key of ["无真实城市", "待分类"]) {
        if (choices.delete(key)) choices.set(key, tr("其他"));
      }
      options(control, [["", tr(all)], ...choices], filters[field]);
      control.onchange = () => { filters[field] = control.value; refresh(); };
      wrapper.append(control);
      box.append(wrapper);
    }
    const { items } = catalog;
    select("topic", "全部场景", items.map(d => [d.topic, tr(d.topic)]));
    select("shape", "全部数据形态", items.flatMap(d => d.shapes.map(s => [s, tr(s)])));
    const areaNames = new Map(items.map(d => [d.area, localItem(d).area]));
    areaNames.set("美国·圣贝纳迪诺", english() ? "San Bernardino, US" : "美国·圣贝纳迪诺");
    const areas = [...new Set(items.flatMap(d => d.locations))];
    select("area", "全部地区", areas.map(a => [a, areaNames.get(a) || a])
      .sort((a, b) => a[1].localeCompare(b[1], document.documentElement.lang)));
    const years = [...new Set(items.flatMap(d => d.years))];
    years.sort((a, b) => (Number(b) || 0) - (Number(a) || 0));
    select("year", "全部年份", years.map(y => [y, tr(y)]));
    const intervals = [...new Set(items.flatMap(d => d.intervals))];
    intervals.sort((a, b) => (parseInt(a, 10) || Infinity) - (parseInt(b, 10) || Infinity));
    select("interval", "全部采样密度", intervals.map(i => [i, english() ? tr(i).replace(" 分钟", " min") : i]));
    return box;
  }

  function clearFilters() {
    Object.keys(filters).forEach(key => filters[key] = "");
    document.querySelector("#datasets .ds-filters").replaceWith(toolbar());
    refresh();
  }

  function splitDownload(file) {
    const panel = el("div", "ds-split");
    const translate = (zh, en) => english() ? en : zh;
    const script = link(translate("下载自动合并脚本", "Download helper script"), file.url, "ds-download text-link", "download");
    script.download = "download-q-traffic.py";
    const guide = el("p", "", translate(
      "在目标文件夹运行以下命令，自动下载、校验并合并全部分片。中断后重新运行即可续传。",
      "Run in the destination folder to download, verify and join the parts. Run again to resume."));
    panel.append(script, guide, el("code", "", "python download-q-traffic.py"));
    const manual = el("details");
    manual.append(el("summary", "", translate("手动下载并合并（" + file.parts.length + " 个分片）", "Manual download and merge (" + file.parts.length + " parts)")));
    const links = el("div", "ds-parts");
    for (const part of file.parts) {
      const a = link(part.url.split(".").pop(), part.url, "text-link", "download");
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      links.append(a);
    }
    const input = el("input");
    input.type = "file";
    input.multiple = true;
    input.hidden = true;
    const status = el("p", "muted");
    status.setAttribute("role", "status");
    const join = button(translate("选择已下载的分片并合并", "Select downloaded parts and merge"), "button secondary", () => input.click());
    input.onchange = async () => {
      const selected = new Map(Array.from(input.files, f => [f.name, f]));
      input.value = "";
      join.disabled = true;
      try {
        const ordered = [];
        for (const part of file.parts) {
          const name = part.url.split("/").pop();
          const chunk = selected.get(name);
          if (chunk?.size !== part.size) throw new Error(translate("缺少分片或大小不符：", "Missing or wrong size: ") + name);
          status.textContent = translate("正在校验 ", "Verifying ") + name;
          const hash = await crypto.subtle.digest("SHA-256", await chunk.arrayBuffer());
          const hex = Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join("");
          if (hex !== part.sha256) throw new Error(translate("校验失败：", "Checksum mismatch: ") + name);
          ordered.push(chunk);
        }
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob(ordered, { type: "application/zip" }));
        a.download = file.path;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 120000);
        status.textContent = translate("全部分片校验通过，已请求保存 ZIP。", "All parts verified. ZIP save requested.");
      } catch (error) {
        status.textContent = error.message;
      } finally {
        join.disabled = false;
      }
    };
    manual.append(links, input, join, status);
    panel.append(manual);
    return panel;
  }

  function downloadLink(file) {
    const cloud = file.url.startsWith("https://pan.baidu.com/");
    const label = cloud ? (english() ? "Baidu Drive" : "百度网盘") : t("下载 ZIP");
    const a = link(label, file.url, "ds-download text-link", cloud ? "external" : "download");
    const filename = file.path.split("/").pop();
    a.title = filename;
    a.setAttribute("aria-label", label + " · " + filename + " · " + tr(file.label));
    if (file.url.startsWith("./")) a.download = filename;
    else {
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    }
    return a;
  }

  function resources(item) {
    const panel = el("div", "ds-resources");
    for (const file of item.files) {
      const row = el("div", "ds-file");
      const label = tr(file.label) + (file.bytes ? " · " + formatNumber.format(Math.ceil(file.bytes / 100000) / 10) + " MB" : "");
      if (file.parts) {
        row.append(el("strong", "", "Q-TRAFFIC.zip · 3.32 GB"), splitDownload(file));
      } else row.append(downloadLink(file), el("strong", "", label), el("code", "", file.path.split("/").pop()));
      if (file.url.startsWith("https://pan.baidu.com/")) {
        row.append(el("code", "", (english() ? "Access code: " : "提取码：") + new URL(file.url).searchParams.get("pwd")));
      }
      panel.append(row);
    }
    if (item.reference) panel.append(el("code", "", item.reference));
    const sources = el("div", "ds-sources");
    for (const [label, href] of item.sources) {
      const anchor = link(tr(label), href, "text-link", "external");
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
      if (label === "资料来源") sources.prepend(anchor);
      else sources.append(anchor);
    }
    if (item.id && item.note) {
      const note = el("div", "ds-note");
      note.append(el("strong", "", tr("备注")), el("span", "", item.note));
      if (sources.firstChild) sources.firstChild.after(note);
      else sources.append(note);
    }
    if (sources.childElementCount) panel.append(sources);
    return panel;
  }

  function record(data) {
    const d = localItem(data);
    const article = el("article", "ds-record");
    article.id = "ds-" + d.id;
    const layout = el("div", "ds-columns");
    const name = el("div", "ds-name");
    const title = el("h3", "", d.name);
    name.append(el("span", "ds-number", d.id), title,
      el("span", "muted", [tr(d.task), ...d.shapes.map(tr)].join(" · ")));
    const area = el("div");
    area.append(el("strong", "", d.area), el("p", "muted", d.kind));
    const period = el("div");
    period.append(el("p", "", d.period), el("p", "muted", d.sample));
    const scale = el("div", "ds-scale", d.scale);
    const toggle = button(tr(d.files.length ? "获取数据" : "查看出处"), "ds-toggle", () => {
      if (expanded.has(d.id)) expanded.delete(d.id);
      else expanded.add(d.id);
      sync();
    });
    toggle.append(icon("chevron"));
    toggle.setAttribute("aria-controls", "ds-files-" + d.id);
    toggle.setAttribute("aria-label", toggle.textContent + " · " + d.name);
    function sync() {
      const open = expanded.has(d.id);
      toggle.setAttribute("aria-expanded", String(open));
      const old = byId("ds-files-" + d.id);
      if (!open) old?.remove();
      else {
        const detail = resources(d);
        detail.id = "ds-files-" + d.id;
        article.append(detail);
      }
    }
    layout.append(name, area, period, scale, toggle);
    article.append(layout);
    if (d.preview) {
      const chart = el("div", "ds-inline-chart");
      chart.id = "ds-chart-" + d.id;
      const trigger = button(d.name, "ds-chart-trigger", () => {
        if (openCharts.has(d.id)) openCharts.delete(d.id);
        else openCharts.add(d.id);
        showChart();
      });
      trigger.setAttribute("aria-controls", chart.id);
      trigger.title = tr("数据预览");
      title.replaceChildren(trigger);
      article.append(chart);
      function showChart() {
        chart.hidden = !openCharts.has(d.id);
        trigger.setAttribute("aria-expanded", String(!chart.hidden));
        if (!chart.hidden && !chart.firstChild) chart.append(previewChart(d.preview));
      }
      showChart();
    }
    sync();
    return article;
  }

  function refresh() {
    const query = filters.query.trim().toLowerCase().split(/\s+/);
    const matches = catalog.items.filter(d => {
      if (filters.task && d.task !== filters.task || filters.topic && d.topic !== filters.topic ||
          filters.shape && !d.shapes.includes(filters.shape) || filters.area && !d.locations.includes(filters.area) ||
          filters.year && !d.years.includes(filters.year) || filters.interval && !d.intervals.includes(filters.interval)) return false;
      const text = [d.id, d.name, d.kind, d.area, d.period, d.sample, d.scale, d.note, ...Object.values(d.en),
        ...[d.task, d.topic, ...d.shapes].flatMap(k => [k, labels[k]]), ...d.files.map(f => f.path)].join(" ").toLowerCase();
      return query.every(word => text.includes(word));
    });
    const total = catalog.items.length;
    byId("dataset-count").textContent = english() ? total + " datasets" : "共 " + total + " 个数据集";
    for (const b of document.querySelectorAll(".ds-task")) b.setAttribute("aria-pressed", String(filters.task === b.dataset.task));
    const status = byId("ds-status");
    status.hidden = !Object.values(filters).some(Boolean);
    status.firstChild.textContent = (filters.task ? tr(filters.task) + " · " : "") +
      (english() ? "Showing " + matches.length + " of " + total : "显示 " + matches.length + " / " + total + " 个数据集");
    const list = byId("ds-records");
    list.replaceChildren(...matches.map(record));
    if (!matches.length) list.append(el("p", "ds-empty muted", tr("没有匹配的数据集")));
    const locationTask = "轨迹位置预测";
    const aux = document.querySelector("#datasets .ds-aux");
    aux.hidden = !matches.length || matches.some(d => d.task !== locationTask) ||
      matches.length !== catalog.items.filter(d => d.task === locationTask).length;
    if (aux.hidden) aux.open = false;
  }

  function draw() {
    const catalogEl = byId("dataset-catalog");
    const sheet = el("div", "sheet ds-sheet");
    const status = el("div", "ds-status");
    status.id = "ds-status";
    const count = el("span");
    count.setAttribute("role", "status");
    status.append(count, button(tr("清除筛选"), "text-link", () => {
      clearFilters();
      document.querySelector(".ds-search input").focus();
    }));
    const head = el("div", "ds-columns ds-header");
    for (const key of ["数据集名称", "地区与指标", "时间与采样", "规模", "资源"]) head.append(el("span", "", tr(key)));
    const list = el("div");
    list.id = "ds-records";
    sheet.append(toolbar(), status, head, list);
    const supplement = localItem(catalog.supplement);
    const aux = el("details", "sheet ds-aux");
    const summary = el("summary");
    summary.append(el("strong", "", tr("配套资源") + " · " + supplement.name), el("span", "muted", supplement.task));
    aux.append(summary, el("p", "", supplement.note), resources(supplement));
    catalogEl.replaceChildren(tasks(), sheet, aux);
    if (catalog.items.some(d => d.preview)) catalogEl.prepend(spotlight());
    refresh();
  }

  return async function render() {
    const root = byId("dataset-catalog");
    if (catalog) return draw();
    root.replaceChildren(skeleton(tr("读取数据集…")));
    try {
      let previews;
      [catalog, previews] = await Promise.all([
        json("./static/datasets.json?v=release1217"),
        json("./static/dataset-previews.json?v=catalog1217")
      ]);
      for (const d of catalog.items) {
        d.preview = previews[d.id];
        d.locations = locations(d.area);
        d.years = yearsCovered(d.period);
        d.intervals = samplingIntervals(d.sample);
      }
    } catch {
      root.replaceChildren(failure(tr("无法加载数据集。"), render));
      return;
    }
    draw();
  };
})();

"use strict";

// The catalog is independent of the small training fixtures in catalog.json.
const renderVisualization = (() => {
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
    "备注": "Notes",
    "配套资源": "Related resource", "没有匹配的数据集": "No matching datasets",
    "读取数据集…": "Loading datasets…", "无法加载数据集。": "Could not load the dataset catalog.",
    "LibCity · 30 分钟": "LibCity · 30 min", "LibCity · 60 分钟": "LibCity · 60 min",
    "斯坦福 GloVe": "Stanford GloVe",
    "START 北京版": "START Beijing", "边图": "Edge graph", "点图": "Node graph",
    "ST-TSNet 原始数据": "ST-TSNet raw data", "30 分钟修正版": "30 min, corrected", "60 分钟版": "60 min",
    "SERM 实验包": "SERM experiment files", "微软原版": "Microsoft original",
    "START 预处理版": "START preprocessed", "START 北京版（仅限科研）": "START Beijing (research only)"
  };
  const english = () => document.documentElement.lang === "en";
  const tr = key => english() ? labels[key] || key : key;
  function svgElement(tag, attributes) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    return node;
  }

  const say = (zh, en) => english() ? en : zh;
  // Assign each topic once. Unknown topics stay visible in the pending group.
  const scenes = [
    ["traffic", "道路交通", "Road traffic", "车速、流量与占有率", "Speed, flow and occupancy", ["道路交通"], "01"],
    ["metro", "地铁客流", "Metro ridership", "各站进出站客流", "Station entries and exits", ["地铁客流"], "15"],
    ["taxi", "出租车与网约车", "Taxis & ride-hailing", "上下车需求与起讫点流量", "Pickups, drop-offs and OD flows", ["出租车与网约车"], "20"],
    ["bike", "共享单车", "Bike sharing", "骑行需求与网格流量", "Ride demand and grid flows", ["共享单车"], "34"],
    ["risk", "交通事故风险", "Crash risk", "纽约与芝加哥的事故风险", "Risk in New York and Chicago", ["事故风险"], "40"],
    ["places", "签到与位置", "Check-ins & locations", "兴趣点签到与下一站预测", "POI visits and next locations", ["签到与位置"], "45"],
    ["tracks", "出行轨迹", "Travel trajectories", "到达时间估计与轨迹表示", "Arrival times and trajectory learning", ["出租车轨迹", "个人与车辆轨迹"], "52"],
    ["roads", "路网与地图匹配", "Networks & matching", "GPS 匹配与路网结构", "GPS matching and road topology", ["GPS 与路网", "静态路网"], "55"]
  ].map(([id, zh, en, summary, description, topics, sample]) =>
    ({ id, title: () => say(zh, en), summary: () => say(summary, description), topics, sample }));
  const pending = { id: "pending", title: () => say("待分类", "Unclassified") };
  const groups = [...scenes, pending];
  let catalog, loading;

  function routeLink(text, params = {}, cls = "text-link") {
    const a = link(text, "?" + new URLSearchParams({ view: "visualization", ...params }), cls);
    a.dataset.page = "visualization";
    return a;
  }

  function thumbnail(d) {
    if (conversions[d.id]?.tracks) return conversions[d.id].tracks.player.thumbnail(conversions[d.id].tracks);
    if (conversions[d.id]?.world) return gowallaAtlas.thumbnail(conversions[d.id].world);
    if (conversions[d.id]?.checkins) return placesAtlas.thumbnail(conversions[d.id].checkins);
    if (conversions[d.id]?.risk) return riskAtlas.thumbnail(conversions[d.id].risk);
    if (conversions[d.id]?.demand) return demandAtlas.thumbnail();
    if (conversions[d.id]?.taxi) return taxiAtlas.thumbnail(conversions[d.id].taxi);
    const metro = conversions[d.id]?.metro;
    if (metro) return metroAtlas.thumbnail(metro);
    return metrMap(d.mapSource, true);
  }

  // The plates illustrate one example in each scene. Only the plots use observations.
  const stories = {
    traffic: ["洛杉矶高速公路车速", "Los Angeles freeway speeds",
      "207 个传感器每 5 分钟记录一次车速。在地图上切换早高峰、午间和晚高峰，查看哪些路段车速变化最大。",
      "Follow speed readings from 207 sensors at five-minute intervals to compare the morning and evening rush."],
    metro: ["北京地铁进出站客流", "Beijing metro ridership",
      "276 座车站，25 个工作日。对照每 10 分钟的进出站人数，观察通勤高峰的时间差。",
      "Compare entries and exits at 276 stations in ten-minute intervals across 25 working days."],
    taxi: ["北京出租车网格流量", "Beijing taxi flows",
      "把北京划分为 32 × 32 个网格，查看每半小时的出租车流量如何在城市中分布。",
      "Explore half-hourly taxi flows across Beijing on a 32 × 32 grid."],
    bike: ["纽约共享单车出行", "New York bike sharing",
      "在纽约的 16 × 8 个网格中回放每小时的借还潮汐，对比工作日与周末的骑行节奏。",
      "Explore hourly bike rentals and returns across 128 New York cells and compare weekdays with weekends."],
    risk: ["纽约交通事故风险", "New York crash risk",
      "按小时汇总 2013 年的交通事故风险，观察纽约 243 个图节点上的风险变化。",
      "Examine hourly crash risk across 243 graph nodes in New York during 2013."],
    places: ["东京兴趣点签到", "Tokyo check-ins",
      "从 573,703 条签到记录中，观察一天内不同时段的到访活动。",
      "Explore patterns of activity throughout the day using 573,703 check-ins in Tokyo."],
    tracks: ["成都出租车出行轨迹", "Chengdu taxi trips",
      "19,400 条出租车轨迹记录了车辆在成都的出行过程，可用于估计抵达目的地所需的时间。",
      "Explore 19,400 taxi trajectories in Chengdu for travel time estimation."],
    roads: ["西雅图 GPS 地图匹配", "Seattle map matching",
      "将 7,531 个 GPS 采样点与道路网络对照，查看定位轨迹如何匹配到实际路段。",
      "Compare 7,531 GPS observations with the street network and inspect the matched route."]
  };

  function plate(group, small = false, asset = group.id) {
    const img = el("img", "viz-art");
    img.alt = "";
    img.width = 879;
    img.height = 435;
    img.src = "./static/assets/dataset-atlas/" + asset + (small ? "-small" : "") + ".webp";
    return img;
  }

  function control(text, action, cls = "text-link") {
    const button = el("button", cls + " ui-press", text);
    button.type = "button";
    button.onclick = action;
    return button;
  }

  function featured() {
    const items = scenes.filter(g => g.items.some(d => d.id === g.sample));
    const box = el("section", "viz-feature");
    box.setAttribute("aria-label", say("精选场景", "Featured scenarios"));
    if (!items.length) { box.hidden = true; return box; }
    const frame = routeLink("", {}, "viz-frame");
    frame.tabIndex = -1;
    const panel = el("div", "viz-panel");
    const copy = el("div", "viz-copy");
    copy.setAttribute("aria-live", "polite");
    copy.setAttribute("aria-atomic", "true");
    const actions = el("div", "viz-actions");
    const counter = el("span", "viz-index");
    const nav = el("div", "viz-switch");
    let index = Math.max(0, items.findIndex(g => g.id === history.state?.featured));
    function step(delta) {
      index = (index + delta + items.length) % items.length;
      history.replaceState({ ...history.state, featured: items[index].id }, "");
      update();
    }
    function arrow(direction) {
      const label = direction < 0 ? say("上一个场景", "Previous scenario") : say("下一个场景", "Next scenario");
      const b = control("", () => step(direction), "viz-arrow");
      b.setAttribute("aria-label", label);
      b.append(icon("chevron"));
      return b;
    }
    nav.append(arrow(-1), counter, arrow(1));
    nav.onkeydown = event => {
      if (["ArrowLeft", "ArrowRight"].includes(event.key)) {
        event.preventDefault();
        step(event.key === "ArrowRight" ? 1 : -1);
      }
    };
    const open = routeLink(tr("查看数据集"), {}, "button primary");
    open.append(icon("arrow-right"));
    actions.append(open, nav);
    panel.append(copy, actions);
    box.append(frame, panel);
    function update() {
      const group = items[index];
      const data = group.items.find(d => d.id === group.sample);
      const story = stories[group.id];
      const about = el("div", "viz-about");
      about.append(el("strong", "", group.title()), el("span", "", data.name));
      const img = plate(group);
      img.alt = say(story[0] + "场景插画", story[1] + " illustration");
      frame.replaceChildren(img);
      copy.replaceChildren(about, el("h2", "", say(story[0], story[1])), el("p", "", say(story[2], story[3])));
      open.href = "?view=visualization&dataset=" + data.id;
      frame.href = open.href;
      frame.setAttribute("aria-label", tr("查看数据集") + " · " + data.name);
      counter.textContent = (index + 1) + " / " + items.length;
    }
    update();
    return box;
  }

  function sceneCard(group) {
    const card = routeLink("", { scene: group.id }, "viz-scene");
    const text = el("div");
    text.append(el("h3", "", group.title()), el("p", "muted", group.summary()));
    const count = el("span", "viz-count", say(group.items.length + " 个数据集", group.items.length + " datasets"));
    card.append(plate(group, true), text, count, icon("chevron"));
    return card;
  }

  function datasetCard(item) {
    const d = atlasItem(item);
    const card = routeLink("", { dataset: d.id }, "viz-card");
    const foot = el("div", "viz-foot");
    foot.append(el("span", "", d.scale), icon("arrow-right"));
    card.append(el("h3", "", d.name), el("p", "muted", d.kind), thumbnail(d),
      el("p", "viz-location", d.area + (d.id === "62" || d.sample === "—" ? "" : " · " + d.sample)), foot);
    return card;
  }

  function overview(root, group, params) {
    const pool = group ? group.items : catalog.items;
    const controls = el("div", "field viz-filters");
    const label = el("label");
    const search = el("input");
    search.type = "search";
    search.placeholder = say("搜索名称或城市", "Name or city");
    search.setAttribute("aria-label", say("搜索数据集、城市或指标", "Search datasets, cities or metrics"));
    search.value = params.get("q") || "";
    label.append(icon("search"), search);
    const filter = el("select");
    const byArea = group && new Set(pool.map(d => d.task)).size === 1;
    const field = byArea ? "area" : "task";
    const choices = new Map(pool.map(d => [d[field], byArea ? localItem(d).area : tr(d.task)]));
    const all = byArea ? tr("全部地区") : say("全部任务", "All tasks");
    filter.setAttribute("aria-label", byArea ? say("按地区筛选", "Filter by location") : tr("按任务筛选"));
    options(filter, [["", all], ...choices], params.get(field));
    controls.append(label, filter);
    byId("visualization-title").closest("header").append(controls);
    const results = el("div", "viz-results");
    const row = el("div", "viz-row");
    const status = el("h2");
    status.setAttribute("aria-live", "polite");
    const grid = el("div", "viz-grid");
    const extra = el("div");
    row.append(status, extra);
    results.append(row, grid);
    const feature = group ? null : featured();
    if (feature) root.append(feature);
    if (group && stories[group.id]) {
      const strip = el("div", "viz-strip");
      const intro = el("div");
      const story = stories[group.id];
      intro.append(el("h2", "", say(story[0], story[1])), el("p", "", say(story[2], story[3])));
      if (pool.some(d => d.id === group.sample)) {
        const a = routeLink(say("查看示例", "View example"), { dataset: group.sample });
        a.append(icon("arrow-right"));
        intro.append(a);
      }
      strip.append(plate(group), intro);
      root.append(strip);
    }
    root.append(results);
    function refresh(event) {
      const q = search.value.trim().toLowerCase();
      if (event) {
        for (const [key, val] of [["q", search.value.trim()], [field, filter.value]]) {
          if (val) params.set(key, val);
          else params.delete(key);
        }
        history.replaceState(history.state, "", "?" + params);
      }
      const home = !group && !q && !filter.value;
      const strip = root.querySelector(".viz-strip");
      if (strip) strip.hidden = Boolean(q || filter.value);
      if (feature) feature.hidden = !home || !feature.childElementCount;
      grid.classList.toggle("viz-directory", home);
      extra.replaceChildren();
      if (home) {
        status.textContent = say("按场景浏览", "Browse by scenario");
        grid.replaceChildren(...scenes.filter(g => g.items.length).map(sceneCard));
        if (pending.items.length) {
          extra.append(routeLink(pending.title() + " (" + pending.items.length + ")", { scene: pending.id }));
        }
        return;
      }
      const matches = pool.filter(d => (!filter.value || d[field] === filter.value) &&
        [d.name, d.area, d.kind, d.topic, d.task, tr(d.task), tr(d.topic), d.en.area, d.en.kind, ...d.shapes.map(tr)]
          .join(" ").toLowerCase().includes(q));
      status.textContent = matches.length ? say(matches.length + " 个数据集", matches.length + " datasets") : tr("没有匹配的数据集");
      grid.replaceChildren(...matches.map(datasetCard));
      if (q || filter.value) extra.append(routeLink(tr("清除筛选"), group ? { scene: group.id } : {}));
    }
    search.oninput = filter.onchange = refresh;
    refresh();
  }

  const speedMetric = {
    key: "mph", name: ["车速", "Speed"],
    level: v => v == null ? 3 : v < 30 ? 0 : v < 50 ? 1 : 2,
    format: v => v.toFixed(1) + " mph",
    summary: (total, n) => say("平均车速 ", "Mean ") + (n ? (total/n).toFixed(1) + " mph" : "—"),
    labels: [["拥堵","Slow"],["缓行","Moderate"],["畅通","Free flow"],["缺测","Missing"]],
    bands: [
      ["拥堵 · 低于 30 mph","Slow · below 30 mph"],
      ["缓行 · 30 至不足 50 mph","Moderate · 30 to <50 mph"],
      ["畅通 · 50 mph 及以上","Free flow · 50 mph or more"],
      ["缺测 · 原始值为 0，不计入均速","Missing · zero readings excluded"]
    ],
    hint: ["按车速分级示意，非实时路况。点击地图上的传感器查看读数。","Illustrative speed bands, not live traffic. Select a sensor for its reading."]
  };
  const flowMetric = {
    key: "flow", name: ["流量", "Flow"],
    level: count => count >= 400 ? 0 : count >= 250 ? 1 : count >= 100 ? 2 : 3,
    format: v => v + say(" 辆 / 5 分钟", " veh / 5 min"),
    summary: total => say("站点流量合计 ", "Total flow ") + total.toLocaleString("en-US") + say(" 辆次", " veh / 5 min"),
    labels: [["高流量","High"], ["较高","Elevated"], ["中等","Moderate"], ["低流量","Low"]],
    bands: [
      ["高流量 · 400 辆及以上", "High · 400 or more vehicles"],
      ["较高 · 250 至 399 辆", "Elevated · 250–399 vehicles"],
      ["中等 · 100 至 249 辆", "Moderate · 100–249 vehicles"],
      ["低流量 · 0 至 99 辆", "Low · 0–99 vehicles"]
    ],
    hint: ["颜色表示单个传感器每 5 分钟的车流量，不代表拥堵程度。","Colors show vehicles per sensor per 5 minutes, not congestion."]
  };
  const occupancyMetric = {
    key: "occupancyPct", name: ["占有率", "Occupancy"],
    level: v => v >= 20 ? 0 : v >= 10 ? 1 : v >= 5 ? 2 : 3,
    format: v => v.toFixed(2) + "%",
    summary: (total, n) => say("平均占有率 ", "Mean occupancy ") + (n ? (total/n).toFixed(2) + "%" : "—"),
    labels: [["高","High"], ["较高","Elevated"], ["中等","Moderate"], ["低","Low"]],
    bands: [
      ["高 · 20% 及以上", "High · 20% or more"],
      ["较高 · 10% 至不足 20%", "Elevated · 10% to <20%"],
      ["中等 · 5% 至不足 10%", "Moderate · 5% to <10%"],
      ["低 · 不足 5%", "Low · below 5%"]
    ],
    hint: ["占有率指 5 分钟内检测器被车辆占用的时间比例。","Occupancy is the percentage of the five-minute interval that vehicles covered the detector."]
  };

  const losAngeles = {
    metrics: [speedMetric],
    basemap: "los-angeles.webp", crop: [349.32, 816.44, 2.64],
    radius: 5.8, miniRadius: 7.3,
    title: ["洛杉矶高速路况", "Los Angeles freeway traffic"],
    art: "traffic", alt: ["洛杉矶高速公路场景插画", "Illustration of Los Angeles freeways"]
  };
  const bayArea = {
    metrics: [speedMetric],
    basemap: "south-bay.webp", crop: [328.73, 793.81, 2.96],
    radius: 4.9, miniRadius: 6.6,
    title: ["旧金山湾区高速路况", "Bay Area freeway traffic"],
    art: "bay-area", alt: ["金门大桥与旧金山天际线插画", "Golden Gate Bridge and the San Francisco skyline"]
  };

  const sacramento = {
    // The z10 raster spans 3.84 tiles; express the crop in the shared z11 units.
    basemap: "sacramento-roads.webp", crop: [329.56, 783.36, 7.68],
    locator: "california.svg", radius: 5, miniRadius: 6.7,
    title: ["加州第 3 区高速流量", "California District 3 flow"],
    art: "sacramento", alt: ["萨克拉门托塔桥与加州首府天际线插画", "Tower Bridge and the Sacramento skyline"],
    metrics: [flowMetric], sharedSites: true
  };
  const district4 = {
    // Zoom 9 crop (78.79, 195.73), 6.99 tiles wide, expressed here at z11.
    basemap: "district4.webp?v=2", crop: [315.16, 782.92, 27.96],
    radius: 4.75, miniRadius: 6,
    title: ["旧金山湾区高速路况", "Bay Area freeway traffic"],
    art: "bay-bridge", alt: ["旧金山–奥克兰海湾大桥与旧金山天际线插画", "San Francisco–Oakland Bay Bridge and skyline"],
    // OpenMapTiles city anchors in the map viewBox; offsets clear the freeway markers.
    // Entries: name, x, y, label dx/dy, size, optional minimum zoom.
    places: [
      ["San Francisco",446,307,-121,4,22], ["Oakland",474,303,112,-4,16],
      ["San Jose",551,423,85,10,22], ["San Mateo",463,365,-78,7,15],
      ["Fremont",531,369,73,5,15], ["Santa Cruz",523,515,-56,-3,17],
      ["Gilroy",618,507,52,9,16], ["Stockton",673,263,13,-8,18],
      ["Modesto",733,345,2,8,18], ["Sacramento",632,102,20,-10,20],
      ["Napa",471,175,-7,-9,16], ["Santa Rosa",384,138,-76,10,18],
      ["Petaluma",400,192,-74,13,15], ["San Rafael",421,259,-71,4,15],
      ["Fairfield",521,188,31,19,15], ["Antioch",568,250,51,-25,15],
      ["Pacific Ocean",216,421,0,0,18], ["Sierra Nevada",771,140,0,0,16],
      ["Diablo Range",721,453,0,0,15], ["Berkeley",474,286,-56,-14,15,4],
      ["Palo Alto",497,395,-55,21,16,3], ["Livermore",576,334,42,25,17,3],
      ["San Ramon",538,313,63,-12,14,4], ["Daly City",433,332,-54,12,15,3],
      ["Walnut Creek",517,277,59,-21,15,3], ["Vallejo",477,225,-49,-16,15,3],
      ["Richmond",458,269,-53,-16,15,3], ["Novato",414,225,-42,0,15,3],
      ["Vacaville",532,160,55,-12,15,3], ["Cupertino",523,426,-55,22,15,4],
      ["Cloverdale",322,43,-64,-7,16,2], ["Healdsburg",352,94,69,-12,15,2]
    ],
    metrics: [flowMetric, speedMetric, occupancyMetric]
  };

  const district7 = {
    // The z10 crop covers the Los Angeles and Ventura County stations.
    metrics: [flowMetric],
    basemap: "district7.webp", crop: [344.22, 813.75, 11.5],
    locator: "california-la.svg", radius: 3.75, miniRadius: 4.7,
    focus: [613, 354],
    title: ["加州第 7 区高速流量", "California District 7 flow"],
    art: "traffic", alt: ["洛杉矶高速公路与城市天际线插画", "Los Angeles freeways and skyline"],
    places: [
      // Keep the city label clear of the dense central interchange at each zoom.
      ["Los Angeles",618,347,104,-109,23,1,1], ["Los Angeles",618,347,148,-43,23,2,2],
      ["Los Angeles",618,347,132,-55,23,4,4], ["Los Angeles",618,347,108,-43,23,8],
      ["Ventura",99,213,-28,-25,18], ["Oxnard",154,261,-2,15,17],
      ["Santa Paula",214,168,0,-7,15], ["Fillmore",287,141,6,-4,15],
      ["Simi Valley",365,219,0,-40,16], ["Santa Clarita",464,132,84,-10,18],
      ["Thousand Oaks",324,277,-26,44,16], ["Malibu",397,358,-12,19,16],
      ["Santa Monica",495,368,-51,38,16], ["Long Beach",644,517,56,13,17],
      ["Torrance",569,476,-65,0,15], ["Pasadena",667,291,46,-14,16],
      ["Pomona",861,346,48,38,16], ["Anaheim",782,478,12,6,18],
      ["Palmdale",680,32,8,9,16], ["Pacific Ocean",255,439,0,0,19],
      ["Ojai",124,111,70,-12,15,2], ["Camarillo",225,249,10,-24,16,2],
      ["Moorpark",302,209,-38,-22,16,2], ["San Fernando",522,209,58,-13,16,2],
      ["Burbank",586,271,-18,-26,16,3], ["Glendale",616,291,45,-26,15,3],
      ["Hollywood",556,324,-25,-11,15,3], ["Inglewood",564,405,-49,-19,16,3],
      ["Downey",674,415,54,11,16,3], ["West Covina",769,338,24,26,16,3],
      ["El Monte",720,334,12,-27,15,3], ["Calabasas",420,293,-14,34,15,2],
      ["Redondo Beach",548,475,-57,-12,15,4], ["Compton",626,442,15,23,15,3],
      ["San Pedro",618,526,-47,11,16,2], ["Lakewood",680,468,42,19,16,3]
    ]
  };

  // The 2012 weekday network is concentrated south of downtown Los Angeles.
  const district7M = {
    metrics: [speedMetric], sharedSites: true,
    basemap: "district7-south.webp", crop: [349.32, 817.46, 4.13],
    locator: district7.locator, radius: 5.7, miniRadius: 7.2,
    title: ["加州第 7 区高速车速", "California District 7 freeway speeds"],
    art: district7.art, alt: district7.alt,
    places: [
      ["Los Angeles",487,69,0,-14,25], ["Beverly Hills",275,42,0,5,17],
      ["Santa Monica",144,125,20,57,17], ["Culver City",275,123,30,21,16],
      ["Inglewood",335,231,26,-6,17], ["El Segundo",249,296,-24,9,16],
      ["Torrance",351,428,-9,11,18], ["Long Beach",557,541,5,-8,19],
      ["Compton",509,332,3,6,16], ["Downey",643,257,-6,9,17],
      ["Whittier",774,199,18,4,18], ["Fullerton",918,372,-8,-5,17],
      ["Anaheim",943,432,-21,30,18], ["El Monte",770,33,0,13,16],
      ["Huntington Park",511,190,0,0,16], ["Lakewood",660,406,-32,16,16],
      ["Pacific Ocean",135,362,0,0,20],
      ["Carson",474,436,14,18,16,2], ["Gardena",417,354,-27,-15,16,2],
      ["Bellflower",660,353,-23,-10,16,2], ["La Habra",896,271,0,0,16,2],
      ["Westwood",215,47,-12,-8,16,2], ["Koreatown",400,55,-15,0,16,2],
      ["Montebello",667,131,-4,16,16,2], ["Buena Park",826,373,12,-12,16,2],
      ["Vernon",511,146,0,0,15,2], ["Manhattan Beach",256,345,-40,9,15,2]
    ]
  };

  const district8 = {
    metrics: [flowMetric, speedMetric, occupancyMetric],
    basemap: "district8.webp", crop: [350.38, 815.27, 12.8],
    radius: 5.4, miniRadius: 6.8,
    focus: [465, 220],
    title: ["圣贝纳迪诺一带高速路况", "San Bernardino area freeway traffic"],
    art: "san-bernardino", alt: ["圣贝纳迪诺山脉、城市与高速公路插画", "San Bernardino Mountains, city and freeway"],
    places: [
      ["San Bernardino",492,157,130,-36,22],
      ["Riverside",461,236,64,-6,17,1,1], ["Riverside",461,236,-70,0,19,2,2],
      ["Riverside",461,236,-47,0,19,4,4], ["Riverside",461,236,0,0,19,8],
      ["Los Angeles",74,193,7,11,20], ["Pasadena",118,143,5,-8,16], ["Big Bear Lake",666,91,26,-18,16],
      ["Rancho Cucamonga",373,157,-95,-41,16], ["Pomona",292,192,-39,3,16],
      ["Corona",375,289,-34,31,17], ["Redlands",545,192,57,-9,16],
      ["Moreno Valley",524,255,74,34,16], ["Banning",673,263,13,-28,17],
      ["Perris",524,339,43,-8,16], ["Hemet",639,357,21,3,16],
      ["Lake Elsinore",481,400,-66,24,16], ["Temecula",561,492,66,10,18],
      ["Palm Springs",831,316,26,22,19], ["Yucca Valley",887,156,-39,-8,16],
      ["Anaheim",221,310,-8,-6,17], ["Irvine",259,390,13,13,16],
      ["Long Beach",97,346,0,10,16], ["Pacific Ocean",140,430,0,0,19],
      ["Ontario",355,205,-37,24,16,2], ["Fontana",432,173,2,-11,16,2],
      ["Rialto",460,165,-5,11,15,3], ["Highland",546,162,24,-9,15,3],
      ["Yucaipa",607,204,14,16,16,2], ["Beaumont",637,259,28,-21,16,2],
      ["Menifee",548,390,27,5,16,2], ["Murrieta",546,451,-53,15,16,2],
      ["San Jacinto",645,339,8,-14,16,2], ["Palm Desert",901,367,11,15,16,2]
    ]
  };

  const seattle = {
    metrics: [{
      ...speedMetric,
      hint: ["按车速分级，非实时路况。双向站点错开显示，点击可查看路线、方向和里程桩。",
        "Historical speed bands. Opposing directions are offset for clarity. Select a site for its route, direction and milepost."]
    }],
    basemap: "seattle-roads.webp", crop: [324.87, 712.91, 7.48],
    radius: 3.6, miniRadius: 4.45, focus: [486, 293],
    title: ["大西雅图高速路况", "Greater Seattle freeway traffic"],
    art: "seattle", alt: ["西雅图太空针塔、雷尼尔山与滨水高速公路插画", "Seattle’s Space Needle, Mount Rainier and waterfront freeway"],
    places: [
      ["Seattle",429,315,-78,2,26], ["Bellevue",534,304,87,9,21],
      ["Kirkland",522,233,96,-15,18,1,2], ["Kirkland",522,233,-5,-4,18,4], ["Redmond",586,241,47,16,18],
      ["Renton",525,455,62,9,19], ["Bothell",524,136,66,-8,18],
      ["Shoreline",418,143,-53,5,17], ["Lynnwood",448,62,-52,-12,17],
      ["Mill Creek",512,28,44,11,16], ["Edmonds",393,82,-31,16,16],
      ["Burien",415,466,-30,-17,16], ["SeaTac",465,494,-59,13,17],
      ["Issaquah",647,393,16,5,17], ["Sammamish",648,318,64,15,16],
      ["Puget Sound",317,222,0,0,20], ["Bremerton",205,359,-12,8,18],
      ["Poulsbo",194,163,-3,-6,16], ["Kingston",300,95,-24,-18,16],
      ["Duvall",691,159,18,5,16], ["Carnation",746,266,8,5,15],
      ["Snoqualmie",811,400,-2,7,16], ["Vashon",330,491,-21,9,16],
      ["Mercer Island",507,346,-36,25,15,2], ["Kenmore",490,139,0,10,16,2],
      ["Tukwila",485,474,6,31,16,2], ["Woodinville",559,145,43,10,16,2],
      ["Mountlake Terrace",447,104,-72,-4,15,2], ["Lake Washington",489,212,-2,4,14,3]
    ]
  };

  const taxiSpeed = {
    level: v => v === 0 ? 3 : v < 15 ? 0 : v < 30 ? 1 : 2,
    format: v => (v > 0 && v < .05 ? "<0.1" : v.toFixed(1)) + " km/h",
    summary: (total,n) => say("平均车速 ", "Mean ") + (n ? (total/n).toFixed(1) + " km/h" : "—"),
    labels: [["低速","Low"],["中速","Medium"],["较快","High"],["零值","Zero"]],
    bands: [
      ["低速 · 大于 0 且低于 15 km/h", "Low · above 0 and below 15 km/h"],
      ["中速 · 15 至不足 30 km/h", "Medium · 15 to <30 km/h"],
      ["较快 · 30 km/h 及以上", "High · 30 km/h or more"],
      ["零值 · 不计入均速", "Zero · excluded from the mean"]
    ],
    hint: ["地图标出罗湖区范围。原始数据未提供路段坐标，拓扑图仅表示路段之间的连接关系。",
      "The map shows Luohu District. Without road coordinates, the diagram shows connectivity only."]
  };
  const luohu = {
    metrics: [
      { ...taxiSpeed, key: "original", name: ["原版","Original"] },
      { ...taxiSpeed, key: "revised", name: ["新版","Revised"] }
    ],
    basemap: "luohu-roads.webp", radius: 7.1, miniRadius: 8.25,
    evening: "17:30", focus: [284, 282],
    title: ["罗湖区出租车推算路速", "Luohu taxi-derived speeds"],
    art: "luohu", alt: ["深圳罗湖天际线、天桥与红色出租车插画", "Luohu skyline, footbridge and red taxis in Shenzhen"],
    places: [
      [["罗湖区","Luohu District"],270,328,0,4,28],
      [["深圳水库","Shenzhen Reservoir"],335,241,0,4,16],
      [["东门","Dongmen"],222,358,-10,16,17],
      [["罗湖口岸","Luohu Port"],223,422,0,19,17],
      [["莲塘","Liantang"],387,316,21,1,17],
      [["梧桐山","Wutong Mountain"],447,223,-5,-13,17],
      [["清水河","Qingshuihe"],197,260,-23,-5,16],
      [["布吉","Buji"],220,172,0,0,18],
      [["福田区","Futian"],70,392,15,6,19],
      [["黄贝岭","Huangbeiling"],282,366,31,11,15],
      [["沙湾","Shawan"],361,167,0,-12,16],
      [["翠竹","Cuizhu"],257,292,0,-6,15,2],
      [["国贸","Guomao"],224,387,13,9,15,2],
      [["华强北","Huaqiangbei"],127,383,-6,-10,15,2],
      [["笋岗","Sungang"],203,311,-22,-2,15,2],
      [["新秀","Xinxiu"],301,367,39,-5,15,3]
    ]
  };

  const rotterdam = {
    metrics: [{
      ...speedMetric, key: "kmh",
      level: v => v == null ? 3 : v < 40 ? 0 : v < 70 ? 1 : 2,
      format: v => v.toFixed(1) + " km/h",
      summary: (total, n) => say("平均车速 ", "Mean ") + (n ? (total/n).toFixed(1) + " km/h" : "—"),
      bands: [
        ["拥堵 · 低于 40 km/h", "Slow · below 40 km/h"],
        ["缓行 · 40 至不足 70 km/h", "Moderate · 40 to <70 km/h"],
        ["畅通 · 70 km/h 及以上", "Free flow · 70 km/h or more"],
        ["缺测 · 不计入均速", "Missing · excluded from the mean"]
      ],
      hint: ["地图标出鹿特丹环线。原数据未提供路段坐标，右侧色环按编号排列，不代表地理位置。点击色块查看车速。",
        "The map outlines the Rotterdam ring road. Segment coordinates are unavailable. The diagram is ordered by ID, not location. Select a segment for its speed."]
    }],
    basemap: "rotterdam-roads.webp", ring: true, focus: [767, 302],
    evening: "18:18", ruler: ["14:00", "15:30", "17:00", "18:30", "19:46"],
    shortcuts: [[["午后","Afternoon"],"14:00"], [["晚高峰","Evening peak"],"18:18"], [["晚间","Evening"],"19:30"]],
    title: ["鹿特丹环线路速", "Rotterdam ring road speeds"],
    art: "rotterdam", alt: ["鹿特丹伊拉斯谟桥、新马斯河与河岸天际线插画", "Erasmus Bridge and Rotterdam skyline on the Nieuwe Maas"],
    places: [
      ["Rotterdam",292,240,0,4,30], ["Schiedam",144,248,0,5,18],
      ["Delfshaven",235,277,-13,9,15], ["Feijenoord",350,280,-6,30,16],
      ["Overschie",199,180,-6,-14,16], ["Hillegersberg",323,128,-9,0,16],
      ["Barendrecht",409,440,3,25,17], ["Ridderkerk",533,393,-26,-48,15],
      ["Hoogvliet",70,413,2,11,16], ["Charlois",293,355,-12,4,17],
      ["Kralingen",352,221,8,-19,15,2], ["Crooswijk",326,200,-5,-7,15,2],
      ["IJsselmonde",419,345,-29,10,15,2], ["Schiebroek",277,110,0,0,16,2]
    ]
  };

  const madrid = {
    metrics: [{
      key: "flow", name: ["交通强度", "Traffic intensity"],
      level: v => v >= 1500 ? 0 : v >= 750 ? 1 : v >= 250 ? 2 : 3,
      format: v => v.toLocaleString("en-US", {maximumFractionDigits:2}) + say(" 辆/小时", " veh/h"),
      summary: (sum,n) => say("平均强度 ", "Mean ") + (sum/n).toFixed(1) + say(" 辆/小时", " veh/h"),
      labels: [["高强度","High"],["较高","Elevated"],["中等","Moderate"],["低强度","Low"]],
      bands: [
        ["高强度 · 1,500 辆/小时及以上", "High · 1,500 veh/h or more"],
        ["较高 · 750 至不足 1,500 辆/小时", "Elevated · 750 to <1,500 veh/h"],
        ["中等 · 250 至不足 750 辆/小时", "Moderate · 250 to <750 veh/h"],
        ["低强度 · 低于 250 辆/小时", "Low · below 250 veh/h"]
      ],
      hint: ["颜色表示每个监测点的交通强度，不代表拥堵程度。点击监测点查看读数和市政编号。",
        "Color indicates traffic intensity, not congestion. Select a point for its reading and municipal ID."]
    }],
    basemap: "madrid-roads.webp", crop: [1002.9088125, 772.3778875, 0.1375],
    radius: 10, miniRadius: 12, evening: "19:00", frameMs: 900,
    ruler: ["00:00","06:00","12:00","18:00","23:00"],
    title: ["马德里道路交通强度", "Madrid traffic intensity"],
    art: "madrid", alt: ["马德里格兰大道、大都会大厦与街道车流插画", "Traffic on Madrid’s Gran Vía by the Metrópolis building"],
    places: [
      ["Legazpi",512,281,9,-44,27], ["Chopera",329,70,-14,7,22],
      ["Matadero Madrid",391,237,-13,5,18], ["Moscardó",92,394,27,0,22],
      ["Madrid Río",220,248,-22,-14,18], ["Manzanares",300,318,-18,-9,16,2],
      ["Glorieta de Cádiz",330,451,-35,21,17], ["Plaza Río 2",248,302,-14,2,16],
      ["Delicias",682,60,12,8,21], ["Arganzuela-Planetario",777,175,8,2,17],
      ["Barrio de los Metales",722,268,16,0,17], ["Planetario de Madrid",916,203,-22,13,16,2],
      ["Av. del Planetario",810,420,38,15,16], ["Paseo del Molino",591,364,-23,24,15,2],
      ["Puente de Andalucía",378,398,10,23,15,2], ["C. de Embajadores",641,361,46,-21,15,3]
    ]
  };

  const beijing = {
    network: true, basemap: "beijing-roads.webp", crop: [1683.22,774.195,5.6],
    title: ["北京道路车速", "Beijing road speeds"], art: "beijing",
    alt: ["北京城楼、国贸天际线与城市高架桥插画", "Beijing city gate, Guomao skyline and elevated roads"],
    focus: [522,306], frameMs: 500,
    metrics: [{
      ...speedMetric, key: "kmh",
      level: v => v == null ? 3 : v < 20 ? 0 : v < 35 ? 1 : 2,
      format: v => v.toFixed(1) + " km/h",
      summary: (total,n) => say("平均车速 ", "Mean ") + (total/n).toFixed(1) + " km/h",
      bands: [
        ["拥堵 · 低于 20 km/h", "Slow · below 20 km/h"],
        ["缓行 · 20 至不足 35 km/h", "Moderate · 20 to <35 km/h"],
        ["畅通 · 35 km/h 及以上", "Free flow · 35 km/h or more"],
        ["缺测 · 不计入均速", "Missing · excluded from the mean"]
      ],
      hint: ["按车速分级示意。短线连接路段两端，缺少起点时仅标终点。点击路段查看车速，或输入路段 ID 定位。",
        "Speed bands are illustrative. Lines join known endpoints; a dot marks a segment with no start coordinate. Select a segment or enter its ID."]
    }],
    places: [
      [["北京","Beijing"],521,328,0,-5,27,1,1],
      [["门头沟","Mentougou"],220,284,-13,-6,19],
      [["石景山","Shijingshan"],344,329,-18,14,19],
      [["海淀","Haidian"],420,258,0,4,19],
      [["朝阳","Chaoyang"],567,308,26,0,19],
      [["丰台","Fengtai"],408,392,-6,8,19],
      [["通州","Tongzhou"],785,326,14,9,21],
      [["亦庄","Yizhuang"],607,469,10,3,18],
      [["回龙观","Huilongguan"],447,119,-5,-5,17],
      [["天通苑","Tiantongyuan"],541,109,9,-3,17],
      [["首都机场","Capital Airport"],718,140,19,-9,17],
      [["望京","Wangjing"],613,213,12,-6,17],
      [["大兴","Daxing"],463,537,0,-10,18],
      [["房山","Fangshan"],263,538,4,-12,17],
      [["温泉镇","Wenquan"],300,139,-4,-11,16],
      [["东城","Dongcheng"],540,300,0,0,18,2],
      [["西城","Xicheng"],489,321,-2,0,18,2],
      [["中关村","Zhongguancun"],441,234,3,-8,16,2],
      [["奥运村","Olympic Village"],537,169,0,6,16,2],
      [["南苑","Nanyuan"],501,457,6,1,16,2],
      [["卢沟桥","Lugou Bridge"],378,372,-12,-6,16,2],
      [["三里屯","Sanlitun"],571,287,0,0,16,3],
      [["双井","Shuangjing"],591,341,0,0,16,3],
      [["东直门","Dongzhimen"],566,296,0,3,15,8]
    ]
  };

  // Only published conversion files are served. Never expose the parent Dataset directory.
  function beijingSubway(minutes, note, englishNote) {
    return {
      original: "https://github.com/JinleiZhangBJTU/ResNet-LSTM-GCN/tree/78b257bb362d1d0b48bce6fda6250ed67b2e8381",
      script: "beijing_subway.py",
      processed: null,
      metro: { minutes, url: "./static/beijing-subway-" + minutes + "min.json", art: "beijing-subway",
        title: ["北京地铁客流", "Beijing metro"],
        alt: ["北京地铁列车、城楼和国贸天际线插画", "Beijing metro train, city gate and Guomao skyline"] },
      metadata: { note, en: { note: englishNote } }
    };
  }

  const conversions = {
    "64": {
      metadata: {
        kind: "路网轨迹", area: "葡萄牙·波尔图", period: "2013-07-01 至 2014-06-30",
        sample: "按路段记时", scale: "695,085 条轨迹", note: "",
        en: {kind:"Road trajectories", area:"Porto, Portugal", period:"Jul 1, 2013 – Jun 30, 2014",
          sample:"Per road segment", scale:"695,085 trips", note:""}
      },
      original: "https://archive.ics.uci.edu/dataset/339/taxi%2B",
      processed: null, script: "porto.py", scriptFile: "porto-tracks.py",
      tracks: {player: portoTrackAtlas, art:"porto-taxi",
        alt:["波尔图出租车、杜罗河与路易一世大桥","Porto taxi, the Douro and the Luís I Bridge"]}
    },
    "65": {
      metadata: {
        kind: "出租车路网轨迹", area: "中国·北京", period: "2015-11-01 至 11-30",
        sample: "按路段记时，非固定时间间隔", scale: "1,018,312 条轨迹", note: "",
        en: {kind:"Taxi road trajectories", area:"Beijing, China", period:"Nov 1–30, 2015",
          sample:"Per road segment, irregular intervals", scale:"1,018,312 trips", note:""}
      },
      original: "https://huggingface.co/",
      processed: null, script: "bj_taxi.py",
      tracks: {player: bjTaxiAtlas, art:"beijing-taxi",
        alt:["北京城楼、国贸天际线与黄绿出租车","Beijing city gate, Guomao skyline and a green and yellow taxi"]}
    },
    "63": {
      metadata: {
        kind: "个人 GPS 轨迹", area: "多地，以北京为主", period: "2007-04 至 2012-08",
        sample: "多为 1–5 秒或 5–10 米", scale: "18,670 条轨迹", note: "",
        en: {kind: "Personal GPS tracks", area: "Multiple regions, mainly Beijing",
          period: "Apr 2007 – Aug 2012", sample: "Typically 1–5 s or 5–10 m", scale: "18,670 tracks", note: ""}
      },
      original: "https://www.microsoft.com/en-us/download/details.aspx?id=52367",
      script: "geo_life.py", processed: null,
      tracks: {player: geoLifeAtlas, art: "geolife",
        alt: ["北京护城河畔的骑行者、公交车与故宫角楼", "Cyclist, bus and Forbidden City corner tower beside the moat in Beijing"]}
    },
    "62": {
      metadata: {
        period: "暂未知",
        note: "bj_roadmap_edge.zip：边图，以路段为节点，包含 95,660 条连接关系。\nbj_roadmap_node.zip：点图，以路口为节点，包含 38,027 条有向路段。",
        en: { period: "Unknown",
          note: "bj_roadmap_edge.zip: Road segments are nodes, with 95,660 connections.\nbj_roadmap_node.zip: Junctions are nodes, with 38,027 directed road segments." }
      },
      original: "https://huggingface.co/", processed: null,
      script: "bj_roadmap_edge.py",
      scripts: ["bj_roadmap_edge.py","bj_roadmap_node.py"],
      tracks: { player: beijingRoadAtlas, art: beijing.art, alt: beijing.alt,
        basemap: beijing.basemap, crop: beijing.crop, places: beijing.places }
    },
    "54": {
      metadata: {
        kind: "GPS 轨迹与路网", period: "多个时段", note: "",
        en: { kind: "GPS tracks & road network", period: "Multiple periods", note: "" }
      },
      original: "https://zenodo.org/records/57731", script: "global.py", processed: null,
      tracks: {
        player: globalTrackAtlas, art: "global",
        alt: ["复古地球、导航卫星与全球定位轨迹插画","Vintage globe, navigation satellite and GPS tracks"]
      }
    },
    "61": {
      metadata: {
        kind: "GPS 轨迹与路网", area: "巴西·南里奥格兰德州（Portão 等 9 个市镇）",
        period: "2012-11-17\n15:04:23–17:04:17", note: "Global子集",
        en: { kind: "GPS tracks & road network", area: "Rio Grande do Sul, Brazil (9 municipalities including Portão)",
          period: "2012-11-17\n15:04:23–17:04:17", note: "Global subset" }
      },
      original: "https://zenodo.org/record/57731#.YSJRbGczZPZ",
      script: "global.py", processed: null,
      tracks: {
        player: mapMatchAtlas, art: "novohamburgo", folder: "novohamburgo-match", subset: "00000098",
        title: ["南里奥格兰德州地图匹配","Rio Grande do Sul map matching"],
        alt: ["巴西南部的丘陵、彩色街屋、蓝花楹与公路插画","Hills, colourful façades, jacaranda and a winding road in southern Brazil"],
        utc: false, referenceCount: 1003, unitsPerMetre: 1, chartGapSeconds: 5,
        basemap: "novohamburgo-roads.webp", crop: [727.91125,1198.09375,7.04],
        viewport: [0,0,42400], bounds: [-59500,-33300,59500,33300],
        focus: [190,148,100], maxZoom: 512,
        places: [
          ["Portão",17750,18800],["Novo Hamburgo",29300,16900,false,false,580],
          ["Estância Velha",27100,10350,false,false,580],
          ["São Sebastião do Caí",-2110,5020,false,false,620],
          ["Bom Princípio",14100,-5700,false,false,620],
          ["Feliz",13900,-10500],["Barão",-6480,-18450,false,false,570],
          ["Salvador do Sul",-8130,-11040,false,false,520],
          ["Poço das Antas",-29400,-11250,false,false,580],
          ["Paverama",-29100,860,false,false,350],["Brochier",-15550,1540],
          ["Montenegro",-4150,15600],["Ivoti",25970,5400],
          ["Tupandi",-340,-6890],["Picada Café",27100,-10800,false,false,640],
          ["Tabaí",-28084,15500,false,false,520]
        ]
      }
    },
    "60": {
      metadata: {
        kind: "GPS 轨迹与路网", area: "德国·图特林根县（Rietheim-Weilheim、Seitingen-Oberflacht 等）",
        period: "2012-08-05\n14:26:09–14:34:46", note: "Global子集",
        en: { kind: "GPS tracks & road network", area: "Tuttlingen District, Germany (Rietheim-Weilheim, Seitingen-Oberflacht and nearby villages)",
          period: "2012-08-05\n14:26:09–14:34:46", note: "Global subset" }
      },
      original: "https://zenodo.org/record/57731#.YSJRbGczZPZ",
      script: "global.py", processed: null,
      tracks: {
        player: mapMatchAtlas, art: "spaichingen", folder: "spaichingen-match", subset: "00000050",
        title: ["图特林根县地图匹配","Tuttlingen map matching"],
        alt: ["图特林根县的村庄、钟楼、麦田和丘陵公路插画","Village church, wheat fields and winding road in Tuttlingen District"],
        utc: false, referenceCount: 94, unitsPerMetre: 1,
        basemap: "spaichingen-roads.webp", crop: [1073.4990625,711.54015625,0.6],
        viewport: [0,0,2780], bounds: [-3860,-2160,3860,2160],
        focus: [24,25,20], maxZoom: 128,
        places: [
          ["Weilheim",1900,150],["Seitingen",-1860,540],
          ["Lupbühl",1450,-1060],["Steinbühl",175,-1040],
          ["Weilheimer Berg",-1030,-790,false,false,520],
          ["Mittlerer Berg",-760,420,false,false,520],
          ["Am Galgen",-1200,1060,false,false,620],
          ["Elta",-2080,-180,true,false,620],
          ["Faulenbach",1990,-420,true,false,680]
        ]
      }
    },
    "59": {
      metadata: {
        kind: "GPS 轨迹与路网", area: "西班牙·坎塔布里亚自治区（El Astillero、Medio Cudeyo 等）",
        period: "2012-07-11\n09:11:38–09:22:44", note: "Global子集",
        en: { kind: "GPS tracks & road network", area: "Cantabria, Spain (El Astillero, Medio Cudeyo and nearby towns)",
          period: "2012-07-11\n09:11:38–09:22:44", note: "Global subset" }
      },
      original: "https://zenodo.org/record/57731#.YSJRbGczZPZ",
      script: "global.py", processed: null,
      tracks: {
        player: mapMatchAtlas, art: "santander", folder: "santander-match", subset: "00000030",
        title: ["坎塔布里亚地图匹配","Cantabria map matching"],
        alt: ["坎塔布里亚的河湾、红瓦小镇与沿岸公路插画","Tidal inlet, tiled roofs and a coastal road in Cantabria"],
        utc: false, referenceCount: 337, unitsPerMetre: 1,
        basemap: "santander-roads.webp", crop: [1001.95,749.1434375,1.12],
        viewport: [0,0,5480], bounds: [-7650,-4300,7650,4300],
        focus: [32,32,24], maxZoom: 128,
        places: [
          ["El Astillero",-3740,-340],["Solares",3170,1710],
          ["Pontejos",-1820,-1410],["Heras",910,-20],
          ["Orejo",3300,-760],["Gajano",980,-1740],
          ["Medio Cudeyo",660,1570,false,false,520],
          ["San Salvador",-2360,510,false,false,520],
          ["Santiago de Cudeyo",-930,840,false,false,680],
          ["Isla de Pedrosa",-2237,-2220,false,false,620],
          ["Sobremazas",2200,2370,false,false,620]
        ]
      }
    },
    "58": {
      metadata: {
        kind: "GPS 轨迹与路网", area: "白俄罗斯·Pruzhany 区",
        period: "2011-10-05\n16:16:05–16:55:17", note: "Global子集",
        en: { kind: "GPS tracks & road network", area: "Pruzhany District, Belarus",
          period: "2011-10-05\n16:16:05–16:55:17", note: "Global subset" }
      },
      original: "https://zenodo.org/record/57731#.YSJRbGczZPZ",
      script: "global.py", processed: null,
      tracks: {
        player: mapMatchAtlas, art: "ruzhany", folder: "ruzhany-match", subset: "00000020",
        title: ["Pruzhany 区地图匹配","Pruzhany map matching"],
        alt: ["秋日的普鲁扎内庄园、池塘与林荫公路插画","Autumn at Pruzhany manor, pond and tree-lined road"],
        utc: false, referenceCount: 142, unitsPerMetre: 1,
        basemap: "ruzhany-roads.webp", crop: [1160.05,668.5,6.4],
        viewport: [0,0,28000], bounds: [-35000,-19500,35000,19500],
        focus: [100,54,56], maxZoom: 256,
        places: [
          ["Pruzhany",-1230,11610,false,true],["Kliepačy",-8850,-5060],
          ["Smalianica",10980,-4650],["Rudniki",2580,-510],
          ["Charava",7300,2890],["Murava",-17110,2000],
          ["Zaliessie",-12290,-7680,false,false,520],
          ["Byarosawka",14300,-8580,false,false,520],
          ["Narutavičy",19830,11350,false,false,620],
          ["Kabylaŭka",12900,-1450,false,false,620],
          ["Staravolia",-10740,9800,false,false,520]
        ]
      }
    },
    "57": {
      metadata: {
        kind: "GPS 轨迹与路网", area: "乌克兰·哈尔科夫州 Verbivka 附近",
        period: "2011-09-01\n03:11:35–03:28:59", note: "Global子集",
        en: { kind: "GPS tracks & road network", area: "Near Verbivka, Kharkiv Oblast, Ukraine",
          period: "2011-09-01\n03:11:35–03:28:59", note: "Global subset" }
      },
      original: "https://zenodo.org/record/57731#.YSJRbGczZPZ",
      script: "global.py", processed: null,
      tracks: {
        player: mapMatchAtlas, art: "valky", folder: "valky-match", subset: "00000005",
        title: ["Verbivka 地图匹配","Verbivka map matching"],
        alt: ["哈尔科夫州 Verbivka 附近的田野、村庄和乡间公路插画","Fields, village and country road near Verbivka, Kharkiv Oblast"],
        utc: false, referenceCount: 105, unitsPerMetre: 1,
        basemap: "valky-roads.webp", crop: [1222.5,697.1,7.04],
        viewport: [0,0,34300], bounds: [-41000,-23300,41000,23300],
        focus: [208,160,72], maxZoom: 256,
        // Verbivka locality: https://mapcarta.com/13725696
        places: [
          ["Verbivka",1326,7658,false,true],["Berestyn",-7550,12700],
          ["Karlivka",-26900,3500],["Bilukhivka",-16500,-11070],
          ["Palatky",14510,-11490],["Berestovenka",7150,105],
          ["Martynivka",-15990,-3260],["Berezivka",15175,5228,false,false,520],
          ["Khrestyshche",4700,-6671],["Chalivka",-15000,10948],
          ["Slobozhanske",24300,13070]
        ]
      }
    },
    "56": {
      original: "https://zenodo.org/record/57731#.YSJRbGczZPZ",
      script: "global.py", processed: null,
      tracks: {
        player: mapMatchAtlas, art: "neftekamsk", folder: "neftekamsk-match", subset: "00000000",
        title: ["Neftekamsk 地图匹配","Neftekamsk map matching"],
        alt: ["Neftekamsk 秋日林荫大道与城市公交车插画","Autumn boulevard and city bus in Neftekamsk"],
        utc: false, referenceCount: 179, unitsPerMetre: 1,
        basemap: "neftekamsk-roads.webp", crop: [1331.25,634.125,6.72],
        viewport: [0,0,32000], bounds: [-32800,-19800,32800,19800],
        focus: [112,112,72],
        places: [
          ["Neftekamsk",-20500,12200],["Yanaul",18800,-12300],
          ["Energetik",-3100,-9300],["Kalegino",-3300,9300],
          ["Muzyak",-14000,-930],["Bayguzino",12700,600],
          ["Starokudashevo",6220,5340],["Zaytsevo",21200,9500]
        ]
      }
    },
    "55": {
      original: "https://www.microsoft.com/en-us/research/publication/hidden-markov-map-matching-noise-sparseness/",
      script: "seattle.py", processed: null,
      tracks: {
        player: mapMatchAtlas, art: seattle.art, alt: seattle.alt,
        folder: "seattle-match", title: ["西雅图地图匹配","Seattle map matching"],
        utc: false, displayOffsetSeconds: -8 * 3600, referenceCount: 1456, unitsPerMetre: 2,
        viewport: [-160,300,14600], bounds: [-15600,-12000,14700,11000],
        focus: [64,42,36], places: [
          ["Seattle",-9890,2100],["Bellevue",2300,1180],["Redmond",5260,-5400],
          ["Lake Washington",-3210,480,true],["Mercer Island",-130,5530],
          ["Kirkland",1300,-5640]],
        basemap: seattle.basemap, crop: seattle.crop
      }
    },
    "53": {
      original: "https://github.com/YibinShen/TTPNet",
      script: "beijing_taxi_sample.py",
      processed: null,
      tracks: {
        player: beijingTrackAtlas, art: "beijing-taxi",
        alt: ["北京城楼、国贸天际线与黄绿出租车", "Beijing city gate, Guomao skyline and a green and yellow taxi"]
      }
    },
    "52": {
      original: "https://github.com/UrbComp/DeepTTE/tree/master/data",
      script: "chengdu_taxi_sample1.py",
      processed: null,
      tracks: {
        player: trackAtlas, art: "chengdu-taxi",
        alt: ["成都锦江、安顺廊桥与绿白出租车", "A green and silver taxi by Chengdu’s Anshun Bridge and Jin River"]
      }
    },
    "49": {
      original: "https://snap.stanford.edu/data/loc-brightkite.html",
      script: "brightkite.py", processed: null,
      world: {
        key: "brightkite", name: "Brightkite", first: "2008-03",
        users: "51,406", venues: "772,966", pairs: 197167, relations: "394,334",
        art: "brightkite",
        alt: ["旅行者在金门大桥和世界地标前放飞红风筝", "A red kite above the Golden Gate Bridge and landmarks around the world"]
      }
    },
    "47": {
      original: "https://snap.stanford.edu/data/loc-gowalla.html",
      script: "gowalla.py", processed: null,
      world: {
        key: "gowalla", name: "Gowalla", first: "2009-02",
        users: "107,092", venues: "1,280,969", pairs: 456830,
        art: "gowalla",
        alt: ["地球仪、旅行者与夕阳下的世界地标", "A traveller and globe overlooking world landmarks at sunset"]
      }
    },
    "50": {
      original: "https://dmis.korea.ac.kr/cape",
      script: "instagram.py",
      processed: null,
      checkins: {
        key: "instagram", users: "78,233", venues: "13,187", art: "nyc-poi",
        alt: ["纽约帝国大厦、街角咖啡馆与地铁口的行人", "The Empire State Building, a corner café and pedestrians at a New York subway entrance"]
      }
    },
    "48": {
      original: "https://github.com/yaodi833/serm/tree/f47639872474402b963dcd62f101f3db4d698aa0",
      script: "foursquare_serm.py",
      processed: null,
      checkins: {
        key: "serm", users: "15,557", venues: "39,268", types: 9, matched: "284,455", art: "nyc-poi",
        alt: ["纽约帝国大厦、街角咖啡馆与地铁口的行人", "The Empire State Building, a corner café and pedestrians at a New York subway entrance"]
      }
    },
    "46": {
      original: "https://sites.google.com/site/yangdingqi/home/foursquare-dataset",
      script: "foursquare.py",
      scriptFile: "foursquare_nyc.py",
      processed: null,
      checkins: {
        key: "nyc", users: "1,083", venues: "38,333", types: 250, art: "nyc-poi",
        alt: ["纽约帝国大厦、街角咖啡馆与地铁口的行人", "The Empire State Building, a corner café and pedestrians at a New York subway entrance"]
      }
    },
    "45": {
      original: "https://sites.google.com/site/yangdingqi/home/foursquare-dataset",
      script: "foursquare.py",
      processed: null,
      checkins: {
        key: "tokyo", users: "2,293", venues: "61,858", types: 247, art: "tokyo-poi",
        alt: ["东京塔、沿街电车与傍晚过街的人群", "Tokyo Tower, a commuter train and pedestrians at sunset"]
      }
    },
    "41": {
      original: "https://github.com/Echohhhhhh/GSNet/blob/1fcb22cc2fb7b7c722317f2185fb89603e097d0a/data.zip",
      script: "CHICAGO_RISK.py",
      processed: null,
      risk: {
        key: "chicago-risk", city: ["芝加哥", "Chicago"], count: 197,
        start: "2016-02-01", end: "2016-09-30", sample: "2016-06-15",
        art: "chicago-risk",
        alt: ["芝加哥河、威利斯大厦与桥头的红绿灯", "Chicago River, Willis Tower and a traffic light at the bridge"]
      }
    },
    "40": {
      original: "https://github.com/Echohhhhhh/GSNet/blob/1fcb22cc2fb7b7c722317f2185fb89603e097d0a/data.zip",
      script: "NYC_RISK.py",
      processed: null,
      risk: {
        key: "nyc-risk", city: ["纽约", "NYC"], count: 243,
        start: "2013-01-01", end: "2013-12-31", sample: "2013-07-17",
        art: "risk",
        alt: ["纽约街景、红绿灯与黄色出租车", "New York street, traffic signal and yellow taxis"]
      }
    },
    "01": {
      original: "https://github.com/liyaguang/DCRNN",
      script: "metr_la.py",
      processed: null,
      mapSource: { url: "./static/metr-la.json", region: losAngeles }
    },
    "02": {
      original: "https://github.com/lehaifeng/T-GCN/tree/master/data",
      script: "los_loop.py",
      processed: null,
      mapSource: { url: "./static/los-loop.json", region: losAngeles },
      // Corrections are local to the atlas; the original registry stays unchanged.
      metadata: {
        kind: "高速车速",
        note: "与 METR_LA 使用完全相同的原始车速观测数据，但采用 T-GCN 提供的预计算邻接权重，不包含实际地理坐标。",
        en: {
          kind: "Freeway speed",
          note: "Uses the same raw speed observations as METR_LA, but with precomputed adjacency weights from T-GCN. LOS_LOOP contains no geographic coordinates."
        }
      }
    },
    "03": {
      original: "https://github.com/lehaifeng/T-GCN/tree/master/data",
      script: "los_loop_small.py",
      processed: null,
      mapSource: { url: "./static/los-loop-small.json", region: losAngeles },
      metadata: {
        kind: "小样本高速车速",
        period: "2012-03-01 至 03-07",
        note: "是 LOS_LOOP 的一周样本。",
        en: {
          kind: "Freeway speed · small sample",
          period: "2012-03-01 to 03-07",
          note: "A one-week sample of LOS_LOOP."
        }
      }
    },
    "04": {
      original: "https://github.com/liyaguang/DCRNN",
      script: "pems_bay.py",
      processed: null,
      mapSource: { url: "./static/pems-bay.json", region: bayArea }
    },
    "05": {
      original: "https://github.com/Davidham3/STSGCN",
      script: "pemsd3.py",
      processed: null,
      mapSource: { url: "./static/pemsd3.json", region: sacramento }
    },
    "06": {
      original: "https://github.com/Davidham3/ASTGCN/tree/master/data/PEMS04",
      script: "pemsd4.py",
      processed: null,
      mapSource: { url: "./static/pemsd4.json", region: district4 }
    },
    "07": {
      original: "https://github.com/Davidham3/STSGCN",
      script: "pemsd7.py",
      processed: null,
      mapSource: { url: "./static/pemsd7.json", region: district7 },
      metadata: {
        period: "2017-05-01 至 08-06",
        note: "原始数据是 5 月 1 日到 8 月 31 日，没有加时间戳。我们通过转换脚本从 5 月 1 日起，每 5 分钟加一个时间戳，加到了 8 月 6 日。",
        en: {
          period: "2017-05-01 to 08-06",
          note: "The original data covers May 1 to August 31 and has no timestamps. Our conversion script adds a timestamp every 5 minutes from May 1 through August 6."
        }
      }
    },
    "08": {
      original: "https://github.com/Davidham3/STGCN/tree/master/datasets",
      script: "pemsd7(m).py",
      processed: null,
      mapSource: { url: "./static/pemsd7m.json", region: district7M },
      metadata: {
        note: "只含工作日车速。与 PEMSD7 的年份、传感器和指标均不同，不是 PEMSD7 的子集。",
        en: {
          note: "Weekday speeds only. The year, sensors and metric differ from PEMSD7. This is not a subset of PEMSD7."
        }
      }
    },
    "09": {
      original: "https://github.com/Davidham3/ASTGCN/tree/master/data/PEMS08",
      script: "pemsd8.py",
      processed: null,
      mapSource: { url: "./static/pemsd8.json", region: district8 }
    },
    "10": {
      original: "https://github.com/zhiyongc/Seattle-Loop-Data",
      script: "loop_seattle.py",
      processed: null,
      mapSource: { url: "./static/loop-seattle.json", region: seattle }
    },
    "11": {
      original: "https://github.com/JingqingZ/BaiduTraffic",
      script: "q_traffic.py",
      processed: null,
      mapSource: { url: "./static/q-traffic.json", region: beijing }
    },
    "12": {
      original: "https://github.com/lehaifeng/T-GCN/tree/master/data",
      script: "sz_taxi.py",
      processed: null,
      mapSource: { url: "./static/sz-taxi.json", region: luohu },
      metadata: {
        area: "中国·深圳罗湖区",
        note: "有两个版本：SZ_TAXI.dyna 和 SZ_TAXI_new.dyna，后者是将原版中的 114,949 条零车速记录全部替换成了正数。",
        en: { area: "Luohu, Shenzhen, China" }
      }
    },
    "13": {
      original: "https://github.com/RomainLITUD/Multistep-Traffic-Forecasting-by-Dynamic-Graph-Convolution",
      script: "rotterdam.py",
      processed: null,
      mapSource: { url: "./static/rotterdam.json", region: rotterdam },
      metadata: {
        note: "原始数据来自 2018 年选取的 27 个星期。我们的转换脚本跳过了周末及 2 个数据量不符合预期的日期，实际保留 133 天，每天 14:00–19:46。",
        en: { note: "The original data covers 27 selected weeks in 2018. Our conversion script excludes weekends and two days with unexpected record counts, retaining 133 days from 14:00 to 19:46 each day." }
      }
    },
    "14": {
      original: "https://github.com/rdemedrano/crann_traffic/blob/master/data/dense_data.csv",
      script: "m_dense.py",
      processed: null,
      mapSource: { url: "./static/m-dense.json", region: madrid }
    },
    "15": beijingSubway(10, "共 25 个工作日，每日 05:00–23:00。",
      "25 weekdays, from 05:00 to 23:00 each day."),
    "16": beijingSubway(15, "共 25 个工作日，每日 05:00–23:00。回放使用原始客流。BEIJING_SUBWAY_15MIN_new.dyna 是对原始数据中的零值进行处理和替换后的版本。",
      "25 weekdays, 05:00–23:00. Replay uses the original counts. BEIJING_SUBWAY_15MIN_new.dyna is the version with zero values replaced."),
    "17": beijingSubway(30, "共 25 个工作日，每日 05:00–23:00。回放使用修正后的 30 分钟数据，已与 15 分钟数据逐站核对。",
      "25 weekdays, 05:00–23:00. Replay uses corrected 30-minute counts verified against 15-minute data for each station."),
    "18": {
      original: "https://github.com/ivechan/PVCGN",
      script: "hzmetro.py",
      processed: null,
      metro: {
        minutes: 15, bubbleScale: 1.2, url: "./static/hzmetro.json?v=hz19", art: "hangzhou-metro",
        title: ["杭州地铁客流", "Hangzhou metro"],
        alt: ["杭州地铁列车、西湖和雷峰塔插画", "Hangzhou metro train, West Lake and Leifeng Pagoda"]
      },
      metadata: {
        note: "",
        en: { note: "" }
      }
    },
    "19": {
      original: "https://github.com/ivechan/PVCGN",
      script: "shmetro.py",
      processed: null,
      metro: {
        minutes: 15, bubbleScale: .66, url: "./static/shmetro.json", art: "shanghai-metro",
        title: ["上海地铁客流", "Shanghai metro"],
        alt: ["上海地铁列车、黄浦江与陆家嘴天际线插画", "Shanghai metro, Huangpu River and the Lujiazui skyline"]
      }
    },
    "20": {
      original: "https://gitee.com/arislee/taxi-bj/tree/0aa1958e89f0adfeaf7243eb9e24c2631e2b3cef",
      script: "taxibj.py",
      processed: null,
      taxi: {
        folder: "taxibj", sample: "2013-07-03",
        days: ["2013-07-03","2014-03-05","2015-03-04","2015-11-04"],
        art: "beijing-taxi",
        alt: ["北京出租车、城楼与国贸天际线", "Beijing taxi, gate tower and the Guomao skyline"]
      },
      metadata: {
        note: "仅保留每天 48 个时段齐全的日期，四段数据均有缺日。气象数据已按时间戳去除 29 条重复记录。",
        en: { note: "Only days with all 48 intervals are retained. All four periods have gaps. Duplicate timestamps were removed from the weather data (29 records)." }
      }
    },
    "21": {
      original: "https://github.com/panzheyi/ST-MetaNet/tree/master/flow-prediction",
      script: "t_drive20150206.py",
      processed: null,
      taxi: {
        folder: "tdrive20150206", sample: "2015-03-12", crop: beijing.crop,
        days: ["2015-02-25","2015-03-12","2015-04-09","2015-05-14","2015-06-11"],
        bins: [[1,50,200,500,900,1500,2400],[1,25,100,250,450,750,1200],
               [1,25,100,250,450,750,1200],[-Infinity,-19,-6,0,1,7,20]],
        art: "beijing-taxi",
        alt: ["北京出租车、城楼与国贸天际线", "Beijing taxi, gate tower and the Guomao skyline"]
      }
    },
    "22": {
      original: "https://www.microsoft.com/en-us/research/publication/t-drive-trajectory-data-sample/",
      script: "t_drive_small.py",
      processed: null,
      taxi: {
        folder: "tdrivesmall", sample: "2008-02-06", crop: beijing.crop,
        days: ["2008-02-02","2008-02-03","2008-02-04","2008-02-05","2008-02-06","2008-02-07","2008-02-08"],
        bins: [[1,8,20,40,80,160,320],[1,4,10,20,40,80,160],
               [1,4,10,20,40,80,160],[-Infinity,-7,-2,0,1,3,8]],
        coverage: [
          "2 月 2 日 00:00–12:00 和 2 月 8 日 18:00–23:00 的全部网格均为零，回放保留原值。",
          "All cells are zero on Feb 2 at 00:00–12:00 and Feb 8 at 18:00–23:00. Original values are shown."
        ],
        art: "beijing-taxi",
        alt: ["北京出租车、城楼与国贸天际线", "Beijing taxi, gate tower and the Guomao skyline"]
      }
    },
    "23": {
      original: "https://github.com/liulingbo918/ATFM/tree/master/data/TaxiNYC",
      script: "nyctaxi20140112.py",
      processed: null,
      taxi: {
        folder: "nyctaxi20140112", sample: "2014-01-08", nyc: true,
        bins: [[1,50,150,300,500,800,1200],[1,25,75,150,250,400,600],
               [1,25,75,150,250,400,600],[-Infinity,-99,-29,0,1,30,100]],
        art: "nyc-taxi",
        alt: ["纽约黄色出租车、布鲁克林大桥与曼哈顿天际线", "Yellow cab, Brooklyn Bridge and the Manhattan skyline"]
      }
    },
    "24": {
      original: "https://github.com/tangxianfeng/STDN",
      script: "nyctaxi20150103.py",
      processed: null,
      taxi: {
        folder: "nyctaxi20150103", sample: "2015-01-07", nyc: true, od: "stdn",
        start: "2015-01-01", end: "2015-03-01",
        bins: [[1,10,40,100,250,500,900],[1,5,20,50,125,250,450],
               [1,5,20,50,125,250,450],[-Infinity,-59,-14,0,1,15,60]],
        art: "nyc-taxi",
        alt: ["纽约黄色出租车、布鲁克林大桥与曼哈顿天际线", "Yellow cab, Brooklyn Bridge and the Manhattan skyline"]
      }
    },
    "25": {
      original: "https://github.com/haoxingl/DSAN",
      script: "nyctaxi20160102.py",
      processed: null,
      taxi: {
        folder: "nyctaxi20160102", sample: "2016-01-06", nyc: true, od: "dsan",
        start: "2016-01-01", end: "2016-02-29",
        bins: [[1,10,40,100,250,500,900],[1,5,20,50,125,250,450],
               [1,5,20,50,125,250,450],[-Infinity,-59,-14,0,1,15,60]],
        art: "nyc-taxi",
        alt: ["纽约黄色出租车、布鲁克林大桥与曼哈顿天际线", "Yellow cab, Brooklyn Bridge and the Manhattan skyline"]
      }
    },
    "26": {
      original: "https://github.com/pengzhangzhi/spatial-temporal-transformer/tree/b17760e01eb08b9b4340e9dd6cbc7cd3caac2b97/data/TaxiNYC",
      script: "nyctaxi20140112_flow_local.py",
      processed: null,
      taxi: {
        folder: "nyctaxi20140112_flow", sample: "2014-01-08", nyc: true, flowGrid: true, slots: 24,
        bins: [[1,10,50,200,800,3000,9000],[1,5,25,100,400,1500,4500],
               [1,5,25,100,400,1500,4500],[-Infinity,-499,-39,0,1,40,500]],
        art: "nyc-taxi",
        alt: ["纽约黄色出租车、布鲁克林大桥与曼哈顿天际线", "Yellow cab, Brooklyn Bridge and the Manhattan skyline"]
      }
    },
    "27": {
      original: "https://www.nyc.gov/site/tlc/about/tlc-trip-record-data.page",
      script: "nyctaxi_grid.py",
      processed: null,
      taxi: {
        folder: "nyctaxi_grid", sample: "2014-01-08", nyc: true, od: "tlc", slots: 24,
        start: "2014-01-01", end: "2014-03-31",
        bins: [[1,8,20,40,75,115,170],[1,3,8,15,30,50,80],
               [1,3,8,15,30,50,80],[-Infinity,-29,-9,0,1,10,30]],
        art: "nyc-taxi",
        alt: ["纽约黄色出租车、布鲁克林大桥与曼哈顿天际线", "Yellow cab, Brooklyn Bridge and the Manhattan skyline"]
      }
    },
    "28": {
      original: "https://www1.nyc.gov/site/tlc/about/tlc-trip-record-data.page",
      script: "nyctaxi_dyna.py",
      processed: null,
      taxi: {
        folder: "nyctaxi_dyna", sample: "2020-01-08", nyc: true, od: "zones", slots: 24,
        start: "2020-01-01", end: "2020-03-31",
        bins: [[1,4,12,40,100,300,700],[1,2,6,20,50,150,350],
               [1,2,6,20,50,150,350],[-Infinity,-39,-7,0,1,8,40]],
        art: "nyc-taxi",
        alt: ["纽约黄色出租车、布鲁克林大桥与曼哈顿天际线", "Yellow cab, Brooklyn Bridge and the Manhattan skyline"]
      }
    },
    "29": {
      original: "https://www1.nyc.gov/site/tlc/about/tlc-trip-record-data.page",
      script: "nyctaxi_od.py",
      processed: null,
      taxi: {
        folder: "nyctaxi_od", sample: "2020-04-08", nyc: true, od: "zones", odPrimary: true,
        slots: 24, start: "2020-04-01", end: "2020-06-30", lastDaySlots: 23,
        bins: [[1,2,4,8,16,32,64],[1,2,3,5,9,15,25],
               [1,2,3,5,9,15,25],[-Infinity,-9,-2,0,1,3,10]],
        art: "nyc-taxi",
        alt: ["纽约黄色出租车、布鲁克林大桥与曼哈顿天际线", "Yellow cab, Brooklyn Bridge and the Manhattan skyline"]
      }
    },
    "30": {
      original: "https://archive.ics.uci.edu/dataset/339/taxi%2B",
      script: "porto.py",
      processed: null,
      taxi: {
        folder: "porto", sample: "2013-07-01", regrid: "porto", slots: 24,
        start: "2013-07-01", end: "2013-09-30",
        bins: [[1,5,15,35,70,120,200],[1,3,8,18,35,60,100],
               [1,3,8,18,35,60,100],[-Infinity,-9,-2,0,1,3,10]],
        originalBins: [[1,2,3,4,5,6,8],[1,2,3,4,5,6,7],
                       [1,2,3,4,5,6,7],[-Infinity,-2,-1,0,1,2,3]],
        art: "porto-taxi",
        alt: ["杜罗河畔的波尔图出租车、里贝拉街区与路易一世大桥", "Porto taxi, Ribeira and Dom Luís I Bridge on the Douro"]
      }
    },
    "31": {
      original: "https://data.mendeley.com/datasets/wp5gkjbvb9/1",
      script: "austinride.py",
      processed: null,
      taxi: {
        folder: "austinride", sample: "2016-09-30", sampleTime: "18:00", regrid: "austin",
        slots: 24, start: "2016-07-01", end: "2016-09-30",
        bins: [[1,3,6,12,25,50,100],[1,2,3,6,12,25,50],
               [1,2,3,6,12,25,50],[-Infinity,-5,-1,0,1,2,6]],
        originalBins: [[1,2,3,4,5,6,7],[1,2,3,4,5,6,7],
                       [1,2,3,4,5,6,7],[-Infinity,-2,-1,0,1,2,3]],
        art: "austin-ride",
        alt: ["奥斯汀网约车、伯德夫人湖与国会大道桥", "Austin rideshare car, Lady Bird Lake and Congress Avenue Bridge"]
      }
    },
    "32": {
      original: "https://github.com/SkrLamei/2019-ZJU_SummerResearch/tree/master/OriginalData",
      script: "Multi_Graph_Demand.py",
      processed: null,
      demand: {
        art: "central-valley",
        alt: ["加州中央谷地的公路、果园与远山", "Highway, orchards and mountains in California’s Central Valley"]
      }
    },
    "33": {
      original: "https://github.com/liulingbo918/CSTN",
      script: "nyc_tod.py",
      processed: null,
      taxi: {
        folder: "nyc_tod", sample: "2014-01-08", nyc: true, od: "tod", odPrimary: true,
        slots: 48, start: "2014-01-01", end: "2014-12-31",
        bins: [[1,20,80,200,400,700,1000],[1,10,40,100,200,350,500],
               [1,10,40,100,200,350,500],[-Infinity,-99,-24,0,1,25,100]],
        art: "nyc-taxi",
        alt: ["纽约黄色出租车、布鲁克林大桥与曼哈顿天际线", "Yellow cab, Brooklyn Bridge and the Manhattan skyline"]
      }
    },
    "34": {
      original: "https://github.com/aptx1231/NYC-Dataset",
      script: "nycbike20140409.py",
      processed: null,
      taxi: {
        folder: "nycbike20140409", sample: "2014-04-09", nyc: true, bike: true,
        slots: 24, start: "2014-04-01", end: "2014-09-30",
        art: "nyc-bike",
        alt: ["纽约东河畔的蓝色共享单车、布鲁克林大桥与曼哈顿天际线", "Blue bike by the East River, Brooklyn Bridge and the Manhattan skyline"]
      }
    },
    "35": {
      original: "https://github.com/tangxianfeng/STDN/blob/d4e7beaf6d8a093e21e2573201ab5d7944a36ee8/data.zip",
      script: "nycbike20160708.py",
      processed: null,
      taxi: {
        folder: "nycbike20160708", sample: "2016-07-06", nyc: true, bike: true, od: "stdn",
        slots: 48, start: "2016-07-01", end: "2016-08-29",
        art: "nyc-bike",
        alt: ["纽约东河畔的蓝色共享单车、布鲁克林大桥与曼哈顿天际线", "Blue bike by the East River, Brooklyn Bridge and the Manhattan skyline"]
      }
    },
    "36": {
      original: "https://github.com/haoxingl/DSAN/blob/1c3ee6fe7ed8d4693751820736d2c4f620a171c4/data.zip",
      script: "nycbike20160809.py",
      processed: null,
      taxi: {
        folder: "nycbike20160809", sample: "2016-08-03", nyc: true, bike: true, od: "bike36",
        slots: 48, start: "2016-08-01", end: "2016-09-29",
        art: "nyc-bike",
        alt: ["纽约东河畔的蓝色共享单车、布鲁克林大桥与曼哈顿天际线", "Blue bike by the East River, Brooklyn Bridge and the Manhattan skyline"]
      }
    },
    "37": {
      original: "https://citibikenyc.com/system-data",
      script: "nycbike.py",
      processed: null,
      taxi: {
        folder: "nycbike", sample: "2020-09-23", nyc: true, bike: true, od: "bike37",
        slots: 24, start: "2020-07-01", end: "2020-09-30",
        art: "nyc-bike",
        alt: ["纽约东河畔的蓝色共享单车、布鲁克林大桥与曼哈顿天际线", "Blue bike by the East River, Brooklyn Bridge and the Manhattan skyline"]
      }
    },
    "38": {
      original: "https://capitalbikeshare.com/system-data",
      script: "bikedc.py",
      processed: null,
      taxi: {
        folder: "bikedc", sample: "2020-09-23", bike: true, od: "bike38",
        slots: 24, start: "2020-07-01", end: "2020-09-30",
        art: "dc-bike",
        alt: ["华盛顿特区潮汐湖畔的红色共享单车、杰斐逊纪念堂和华盛顿纪念碑", "Red shared bike by the Tidal Basin, Jefferson Memorial and Washington Monument"]
      }
    },
    "39": {
      original: "https://divvybikes.com/system-data",
      script: "bikechi.py",
      processed: null,
      taxi: {
        folder: "bikechi/30", sample: "2020-09-23", bike: true, od: "bike39",
        slots: 48, start: "2020-07-01", end: "2020-09-30",
        art: "chi-bike",
        alt: ["密歇根湖畔的蓝色共享单车、帆船与芝加哥天际线", "Blue bike by Lake Michigan, a sailboat and the Chicago skyline"]
      }
    }
  };

  function sourceIcon(kind) {
    if (kind === "zenodo" || kind === "foursquare" || kind === "snap" || kind === "cape") {
      const globe=svgElement("svg",{viewBox:"0 0 32 32",fill:"none",stroke:"#326c79","stroke-width":1.9,"aria-hidden":"true"});
      globe.append(svgElement("circle",{cx:16,cy:16,r:13}),svgElement("ellipse",{cx:16,cy:16,rx:6,ry:13}),
        svgElement("path",{d:"M4 11H28M4 21H28M16 3V29"}));
      return globe;
    }
    if (kind === "citibike" || kind === "capital" || kind === "divvy") {
      const mark=svgElement("svg",{viewBox:"0 0 36 36",fill:"none",stroke:kind==="capital"?"#b53725":"#126399","stroke-width":2.2,"stroke-linejoin":"round","stroke-linecap":"round","aria-hidden":"true"});
      for (const cx of [8,28]) mark.append(svgElement("circle",{cx,cy:23,r:6}));
      mark.append(svgElement("path",{d:"M8 23l7-10h9l-7 10H8m9 0L13 10m-3 0h6m12 13L23 7h5"}));
      return mark;
    }
    if (kind === "microsoft") {
      const mark=svgElement("svg",{viewBox:"0 0 21 21","aria-hidden":"true"});
      ["#f25022","#7fba00","#00a4ef","#ffb900"].forEach((fill,i)=>{
        mark.append(svgElement("rect",{x:11*(i%2),y:11*Math.floor(i/2),width:10,height:10,fill}));
      });
      return mark;
    }
    if (kind === "mendeley") {
      const mark=svgElement("svg",{viewBox:"0 0 36 36","aria-hidden":"true"});
      mark.append(svgElement("path",{d:"M6 26L12 12H24L30 26M12 12L18 23L24 12",fill:"none",stroke:"#ae2031","stroke-width":3}));
      for(const [cx,cy] of [[6,26],[12,12],[24,12],[30,26],[18,23]])
        mark.append(svgElement("circle",{cx,cy,r:5,fill:"#ae2031"}));
      return mark;
    }
    if (kind === "uci") return el("span","porto-uci","UCI");
    if (kind === "tlc") {
      const mark=el("span","taxi-tlc","NYC");
      mark.setAttribute("aria-hidden","true");
      return mark;
    }
    if (kind === "github") return icon("github");
    if (kind === "gitee") return el("span","taxi-gitee","G");
    const image = el("img");
    image.src = "./static/assets/dataset-atlas/" + kind + ".svg";
    image.alt = "";
    image.width = image.height = 32;
    return image;
  }

  function sourceLabel(kind, title, subtitle) {
    const label = el("span", "source-label");
    label.append(el("strong", "", title), el("span", "muted", subtitle));
    const mark = el("span", "source-logo");
    mark.append(sourceIcon(kind));
    return [mark, label];
  }

  function sourceLink(kind, title, subtitle, url) {
    const a = link("",url,"source-entry");
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.append(...sourceLabel(kind, title, subtitle), icon("external"));
    return a;
  }

  // Render Python as text only. Keep the original whitespace for selection and copying.
  function pythonPreview(source) {
    const pre = el("pre","source-code");
    pre.tabIndex = 0;
    pre.translate = false;
    pre.setAttribute("aria-label", say("Python 源码","Python source"));
    const token = /(#.*)|('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")|(\b(?:for|if|not|in|import|as|continue|True|False|None|and|or|else|from|def|return)\b)|(\b\d+(?:\.\d+)?\b)|(\b\w+(?=\())/g;
    const classes = ["comment","string","keyword","number","function"];
    const lines = source.split("\n");
    if (lines.at(-1) === "") lines.pop();
    // Keep the embedded Porto archive as one text node, preserving the source verbatim.
    const embedded = lines.indexOf('RESOURCES=b"""');
    const end = embedded<0 ? -1 : lines.indexOf('"""',embedded+1);
    lines.forEach((line,i) => {
      if (i>embedded && i<end) {
        if (i===embedded+1) {
          const block=el("details","ptt-resource"), caption=el("summary");
          caption.setAttribute("aria-label",say("内嵌路网及 FMM 源码 · Base64","Embedded map and FMM sources · Base64"));
          block.append(caption,el("span","",lines.slice(i,end).join("\n")));
          pre.append(block,"\n");
        }
        return;
      }
      const row = el("span","source-line");
      row.dataset.line = i + 1;
      let offset = 0;
      for (const match of line.matchAll(token)) {
        row.append(line.slice(offset,match.index));
        const type = classes[match.slice(1).findIndex(v => v !== undefined)];
        row.append(el("span","py-" + type,match[0]));
        offset = match.index + match[0].length;
      }
      row.append(line.slice(offset));
      pre.append(row);
      if (i < lines.length-1 || source.endsWith("\n")) pre.append("\n");
    });
    return pre;
  }

  function conversionPanel(files,config,item) {
    // The repository uses the catalog's exact case and zero-padded dataset IDs.
    const folder = item.id + "-" + item.name;
    const folderUrl = "https://huggingface.co/datasets/mhyyyyyyy/AgentCity-datasets/tree/main/" + encodeURIComponent(folder);
    const hfLabel = "Hugging Face · " + folder;
    const original = config.original === "https://huggingface.co/" ? folderUrl : config.original;
    files.classList.add("source-sheet");
    const header = el("div","source-head");
    header.append(el("h2","",say("下载数据集","Download dataset")));

    const row = el("div","source-steps");
    if(config.taxi?.flowGrid || config.demand)row.classList.add("flow-sources");
    const url = new URL(original);
    const host = url.hostname==="huggingface.co" ? "HuggingFace" : url.hostname==="zenodo.org" ? "Zenodo" : url.hostname==="dmis.korea.ac.kr" ? "CAPE" : config.world ? "SNAP" : config.checkins && url.hostname!=="github.com" ? "Foursquare" : url.hostname === "divvybikes.com" ? "Divvy" : url.hostname === "capitalbikeshare.com" ? "Capital" : url.hostname === "citibikenyc.com" ? "CitiBike" : url.hostname === "data.mendeley.com" ? "Mendeley" : url.hostname === "archive.ics.uci.edu" ? "UCI" : ["www.nyc.gov","www1.nyc.gov"].includes(url.hostname) ? "TLC" : url.hostname === "gitee.com" ? "Gitee" : url.hostname === "www.microsoft.com" ? "Microsoft" : "GitHub";
    const subtitle = host==="HuggingFace" ? hfLabel : host==="Zenodo" ? "Zenodo · Global"+(config.tracks.subset?" / "+config.tracks.subset:"") : host==="CAPE" ? "CAPE · dmis.korea.ac.kr" : config.world ? "Stanford SNAP · " + config.world.name : host==="Foursquare" ? "Foursquare · Dingqi Yang" : host === "Divvy" ? "Divvy · System Data" : host === "Capital" ? "Capital Bikeshare" : host === "CitiBike" ? "Citi Bike · System Data" : host === "Mendeley" ? "Mendeley Data · RideAustin" : host === "UCI" ? "UCI · Taxi Service Trajectory" : host === "TLC" ? "NYC TLC · Trip Record Data" : host === "Microsoft" ? (config.script==="geo_life.py" ? "Microsoft Research · GeoLife" : config.script==="seattle.py" ? "Microsoft Research · Seattle" : "Microsoft Research · T-Drive") :
      host + " · " + url.pathname.split("/").slice(1,3).join("/");
    const start = sourceLink(host.toLowerCase(),say("原始数据集","Original dataset"),subtitle,original);
    const target = sourceLink("huggingface",say("标准化数据集","Converted dataset"),
      hfLabel, config.processed || folderUrl);
    const center = el("div","source-middle");
    const toggle = control("", toggleInline, "source-entry");
    toggle.append(...sourceLabel("python",say("数据转换脚本","Python script"),config.scripts ? say("边图 · 点图","Edge · Node") : config.script),icon("chevron"));
    toggle.setAttribute("aria-expanded","false");
    toggle.setAttribute("aria-controls","conversion-inline");
    const enlarge = control(say("放大","Enlarge"),openViewer,"source-action source-expand");
    const corners = svgElement("svg",{viewBox:"0 0 24 24",class:"icon",fill:"none",stroke:"currentColor",
      "stroke-width":1.65,"stroke-linecap":"round","stroke-linejoin":"round","aria-hidden":true});
    corners.append(svgElement("path",{d:"M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"}));
    enlarge.prepend(corners);
    enlarge.setAttribute("aria-haspopup","dialog");
    enlarge.setAttribute("aria-label",say("放大查看转换脚本","Enlarge conversion script"));
    center.append(toggle,enlarge);
    row.append(start,icon("arrow-right"),center,icon("arrow-right"),target);

    const inline = el("div","source-inline");
    inline.id = "conversion-inline";
    inline.hidden = true;
    const viewer = el("div","source-viewer");
    const toolbar = el("div","source-bar");
    const name = el("strong","",config.script);
    name.translate = false;
    let path = "./static/conversions/" + encodeURIComponent(config.scriptFile || config.script);
    const download = link(say("下载 .py","Download .py"),path,"source-action","download");
    download.download = config.script;
    const copy = control(say("复制代码","Copy code"),copySource,"source-action");
    const status = el("span","source-status");
    status.setAttribute("role","status");
    const close = control(say("关闭","Close"), () => dialog.close(), "source-action source-close");
    toolbar.append(name,status,copy,download,close);
    const body = el("div","source-body");
    viewer.append(toolbar,body);
    if(config.checkins?.key==="instagram"){
      inline.append(el("p","muted",say("原脚本含 10 行调试截取，仅供参考。图表使用现有标准包的完整签到记录。",
        "The original script contains a 10-row debug limit. Charts use the complete packaged records.")));
    }
    if (config.scriptFile==="porto-tracks.py") {
      inline.append(el("p","muted",say("地图使用 START 发布包中的轨迹。下方为本地转换脚本，不生成绕行增强样本。",
        "The map uses tracks from the START archive. This local conversion script does not generate augmented detours.")));
    }
    inline.append(viewer);
    const dialog = el("dialog","source-dialog");
    dialog.setAttribute("aria-label",config.script);
    files.append(header,row,inline,dialog);

    let text, notice, generation = 0, loading = false;
    if (config.scripts) {
      const choices = el("select","metr-select");
      choices.setAttribute("aria-label",say("选择脚本","Select script"));
      config.scripts.forEach(file=>choices.add(new Option(file,file)));
      name.replaceWith(choices);
      choices.onchange = ()=>{
        const file=choices.value;
        download.download=file;
        download.href=path="./static/conversions/"+encodeURIComponent(file);
        dialog.setAttribute("aria-label",file);
        status.textContent="";
        text=undefined;
        loading=false;
        load();
      };
    }
    async function load() {
      if (loading || text !== undefined) return;
      const token=++generation;
      loading = true;
      copy.disabled = true;
      body.replaceChildren(skeleton(say("正在读取脚本…","Loading script…")));
      try {
        const response = await fetch(path);
        if (!response.ok || response.headers.get("content-type")?.includes("text/html")) throw Error();
        const source = await response.text();
        if (token!==generation) return;
        body.replaceChildren(pythonPreview(source));
        text = source;
        copy.disabled = false;
      } catch {
        if (token===generation) body.replaceChildren(failure(say("无法读取脚本。","Could not load script."),load));
      } finally { if (token===generation) loading = false; }
    }
    function toggleInline() {
      inline.hidden = !inline.hidden;
      toggle.setAttribute("aria-expanded",String(!inline.hidden));
      if (!inline.hidden) {
        load();
        // The toolbar sits near the page end; reveal the code without moving the whole page to the top.
        requestAnimationFrame(() => {
          if (inline.hidden || !inline.isConnected) return;
          if (inline.getBoundingClientRect().bottom > innerHeight) {
            row.scrollIntoView({block:"start"});
          }
        });
      }
    }
    function openViewer() {
      const scroll = body.querySelector("pre")?.scrollTop || 0;
      dialog.append(viewer);
      dialog.showModal();
      close.focus({preventScroll:true});
      if (body.firstChild) body.firstChild.scrollTop = scroll;
      window.addEventListener("popstate",dismiss);
      load();
    }
    function dismiss() { dialog.close(); }
    dialog.onclose = () => {
      window.removeEventListener("popstate",dismiss);
      const scroll = body.querySelector("pre")?.scrollTop || 0;
      inline.append(viewer);
      if (body.firstChild) body.firstChild.scrollTop = scroll;
      if (enlarge.isConnected) enlarge.focus({preventScroll:true});
    };
    async function copySource() {
      if (text === undefined) return;
      clearTimeout(notice);
      try {
        await navigator.clipboard.writeText(text);
        status.textContent = say("已复制","Copied");
      } catch {
        const range = document.createRange();
        range.selectNodeContents(body.querySelector("pre"));
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        status.textContent = say("已选中，请手动复制","Selected. Copy manually.");
      }
      notice = setTimeout(() => { status.textContent = ""; },3000);
    }
  }



  function atlasItem(item) {
    const d = localItem(item);
    if (d.id==="55") return {...d,period:"2009-01-17\n12:27:37–14:34:28"};
    if (d.id==="56") return {...d,period:"2012-11-02\n05:59:12–06:40:55",note:say("Global子集","Global subset")};
    if (d.id==="50") return {...d,task:say("下一位置预测","Next location prediction"),
      kind:say("含用户文本的兴趣点（POI）签到","POI check-ins with user text"),
      scale:say("2,205,794 条签到","2,205,794 check-ins")};
    if (d.id==="49") return {...d,scale:say("4,747,281 条签到","4,747,281 check-ins")};
    if (d.id==="48") return {...d,task:say("下一位置预测","Next location prediction"),kind:say("兴趣点签到","POI check-ins"),note:""};
    if (conversions[d.id]?.checkins) return {...d,task:say("下一位置预测","Next location prediction")};
    const risk=conversions[d.id]?.risk;
    if (risk) return {...d, task:say("交通事故风险预测","Crash risk prediction"),
      shapes:[say("网格 · 图","Grid · Graph")], scale:say("20 × 20 网格 · "+risk.count+" 个图节点","20 × 20 grid · "+risk.count+" nodes")};
    // The legacy catalog predates the local unique-timestamp conversion.
    if (conversions[d.id]?.taxi?.od==="bike39") return {...d,scale:say("15 × 18 网格，270 格","15 × 18 grid, 270 cells"),
      sample:say("30 或 60 分钟","30 or 60 min"),period:say("2020-07-01 至 09-30","Jul 1 – Sep 30, 2020")};
    if (conversions[d.id]?.taxi?.od==="bike38") return {...d,scale:say("16 × 8 网格，128 格","16 × 8 grid, 128 cells")};
    if (conversions[d.id]?.taxi?.od==="bike36") return {...d, scale:say("14 × 8 网格，112 格","14 × 8 grid, 112 cells")};
    if (conversions[d.id]?.taxi?.bike && conversions[d.id].taxi.od) return {...d, scale:say("10 × 20 网格，200 格","10 × 20 grid, 200 cells")};
    if (conversions[d.id]?.taxi?.bike) return {...d, scale:say("16 × 8 网格，128 格","16 × 8 grid, 128 cells")};
    if (conversions[d.id]?.taxi?.od==="tod") return {...d, note:""};
    if (conversions[d.id]?.demand) return {...d, task:say("网约车需求预测","Ride-hailing demand prediction"),
      period:say("2017-01-01 至 02-10（缺 01-31）","Jan 1 – Feb 10, 2017 (Jan 31 missing)"),
      scale:say("30 个区域，345,600 条流量记录","30 areas, 345,600 flow observations"),
      note:say("复现项目使用加州 30 个点位的交通流量测试网约车需求预测模型。图中数值为每 5 分钟的流量，不是订单数。",
        "These 5-minute traffic flow observations from 30 California sites were used to test a ride-hailing demand model. Values are not order counts.")};
    if (!conversions[d.id]?.taxi?.flowGrid) return d;
    return {...d, kind:say("出租车网格流量","Taxi grid flow"),
      period:say("2014-01 至 12","Jan – Dec 2014"), note:""};
  }

  function detail(root, item, group) {
    const d = atlasItem(item);
    const summary = el("dl", "viz-facts");
    const fields = [
      [say("地区", "Location"), d.area], [say("研究任务", "Task"), tr(d.task)],
      [say("数据形态", "Data type"), d.shapes.map(tr).join(" · ")],
      [tr("规模"), conversions[d.id]?.taxi?.od==="tod" ? d.scale.replace(/，|, /,"\n") : d.scale], [say("采样间隔", "Sampling"), d.sample], [say("时间范围", "Period"), d.period]
    ];
    const conversion = conversions[d.id];
    if (d.id === "64") fields.splice(3,1,
      [say("出租车","Taxis"),"435"],[say("轨迹数","Trips"),"695,085"],[say("路段数","Road segments"),"11,095"]);
    if (d.id === "65") fields.splice(3,1,
      [say("用户数","Users"),"1,677"],[say("轨迹数","Trajectories"),"1,018,312"]);
    if (d.id === "63") fields.splice(3,1,
      [say("用户数","Users"),"182"],[say("轨迹数","Trajectories"),"18,670"],
      [say("GPS 轨迹点","GPS points"),"24,876,978"]);
    if (d.id === "62") fields[3][1] = d.scale.replace(/、|, /, "\n");
    if (d.id === "54") fields[3][1] = d.scale.replace(/，共 |, /, "\n");
    if (conversion?.tracks?.referenceCount) {
      const count = conversion.tracks.referenceCount.toLocaleString("en-US");
      fields.splice(4,0,[say("真值路段记录","Reference segments"),count+say(" 条","")]);
      if (conversion.tracks.utc) fields[6][1]=d.period+" UTC";
    }
    if (conversion?.world) {
      const {users,venues,pairs,relations} = conversion.world;
      fields.splice(3,0,
        [say("签到用户","Users"),users],
        [say("兴趣点","Venues"),venues],
        relations ? [say("社交关系","Social ties"),relations+say(" 条记录"," records")] :
          [say("好友关系","Friendships"),pairs.toLocaleString("en-US")+say(" 对"," pairs")]);
    }
    if (conversion?.checkins) {
      const {users, venues, types, matched} = conversion.checkins;
      if(matched){
        fields[3][0]=say("原始签到","Raw check-ins");
        fields.splice(4,0,[say("匹配签到","Matched visits"),matched+say(" 条"," records")]);
      }
      fields.splice(3,0,
        [say("用户数量","Users"),users],
        [say("兴趣点","Venues"),venues+(types?say(" 个 · "+types+" 类"," · "+types+" types"):say(" 个",""))]);
    }
    if (conversion && d.note) fields.push([tr("备注"),d.note]);
    for (const [label, value] of fields) {
      const field = el("div", label === tr("备注") ? "metr-remark" : "");
      field.append(el("dt", "", label), el("dd", "", value));
      summary.append(field);
    }
    const split = el("div", "viz-split");
    const info = el("section", "viz-info sheet");
    info.append(el("h2", "", say("数据概况", "Dataset profile")), summary);
    let trends;
    if (conversion?.tracks || conversion?.world || conversion?.checkins || conversion?.risk || conversion?.metro || conversion?.taxi || conversion?.demand) {
      const source = conversion.tracks || conversion.world || conversion.checkins || conversion.risk || conversion.demand || conversion.metro || conversion.taxi;
      const atlas = conversion.tracks ? conversion.tracks.player : conversion.world ? gowallaAtlas : conversion.checkins ? placesAtlas : conversion.risk ? riskAtlas : conversion.demand ? demandAtlas : conversion.taxi ? taxiAtlas : metroAtlas;
      info.classList.add("metr-info", "metro-info");
      const art = plate(group, false, source.art);
      art.alt = say(...source.alt);
      info.prepend(art);
      const player = atlas.detail(source, info);
      split.append(player.panel,info);
      trends = player.chart;
    } else if (d.mapSource) {
      info.classList.add("metr-info");
      const { region } = d.mapSource;
      const art = plate(group, false, region.art);
      art.alt = say(...region.alt);
      info.prepend(art);
      const note = el("div", "metr-note");
      function showBands(metric) {
        note.replaceChildren();
        note.dataset.metric = metric.key;
        note.classList.toggle("metr-flow", metric.key === "flow");
        metric.bands.forEach((pair,i) => {
          const line = el("p","m" + i);
          line.append(el("i"), el("span","",say(...pair)));
          note.append(line);
        });
        let hint = say(...metric.hint);
        if (region.sharedSites) return;
        if (region.metrics.length > 1 && region !== luohu && metric.key !== "mph") hint += say("点击传感器可查看三项读数。", " Select a sensor for all three readings.");
        note.append(el("small","",hint));
      }
      showBands(region.metrics[0]);
      info.append(note);
      split.append(metrMap(d.mapSource, false, showBands), info);
    }
    const files = el("section", "sheet viz-files");
    conversionPanel(files,conversion,item);
    root.append(split);
    if (trends) root.append(trends);
    root.append(files);
    const index = group.items.indexOf(item);
    const adjacent = el("div", "viz-neighbors");
    if (index > 0) adjacent.append(routeLink("← " + group.items[index - 1].name, { dataset: group.items[index - 1].id }));
    if (index + 1 < group.items.length) {
      const next = group.items[index + 1];
      adjacent.append(routeLink(next.name + " →", { dataset: next.id }, "text-link viz-next"));
    }
    root.append(adjacent);
  }


  function draw(root) {
    const params = new URLSearchParams(location.search);
    if (params.get("scene") === pending.id && !pending.items.length) params.delete("scene");
    const item = catalog.items.find(d => d.id === params.get("dataset"));
    const group = groups.find(g => item ? g.items.includes(item) : g.id === params.get("scene"));
    const title = byId("visualization-title");
    const desc = byId("visualization-count");
    const crumbs = byId("visualization-path");
    const header = title.closest("header");
    header.querySelector(".viz-filters")?.remove();
    const home = say("数据集可视化", "Dataset Atlas");
    const count = catalog.items.length, previews = count;
    title.textContent = item ? item.name : group ? group.title() : home;
    desc.textContent = item ? [localItem(item).area, item.id === "47" ? say("兴趣点签到及社交关系", atlasItem(item).kind) : atlasItem(item).kind].join(" · ") : group ? group.summary?.() || "" :
      say(scenes.length + " 个场景 · " + count + " 个数据集 · " + previews + " 个可预览", scenes.length + " scenarios · " + count + " datasets · " + previews + " previews");
    crumbs.replaceChildren();
    crumbs.hidden = !group && !params.has("dataset") && !params.has("scene");
    if (!crumbs.hidden) crumbs.append(routeLink("← " + home));
    if (item) crumbs.append(" / ", routeLink(group.title(), { scene: group.id }));
    root.replaceChildren();
    if ((!item && params.has("dataset")) || (!group && params.has("scene"))) {
      title.textContent = say("找不到该数据集或场景", "Dataset or scenario not found");
      desc.textContent = "";
    } else if (item) detail(root, item, group);
    else overview(root, group, params);
    document.title = title.textContent + " · AgentCity";
  }

  async function loadCatalog() {
    const items = await json("./static/atlas-scenes.json");
    for (const group of groups) group.items = [];
    for (const d of items) {
      const config = conversions[d.id];
      d.mapSource = config?.mapSource;
      if (config?.metadata) {
        const { en, ...metadata } = config.metadata;
        Object.assign(d, metadata);
        Object.assign(d.en, en);
      }
      const group = scenes.find(g => g.topics.includes(d.topic)) || pending;
      group.items.push(d);
    }
    catalog = { items };
  }

  async function render() {
    const root = byId("visualization-catalog");
    if (!catalog) {
      root.replaceChildren(skeleton(tr("读取数据集…")));
      try {
        await (loading ||= loadCatalog());
      } catch {
        root.replaceChildren(failure(tr("无法加载数据集。"), render));
        return;
      } finally {
        loading = null;
      }
    }
    if (currentPage === "visualization") draw(root);
  }
  return render;
})();

"use strict";

// Local Web Mercator basemap + a preview day at the dataset's native interval.
const metrMap = (() => {
  const assetRoot = "./static/assets/dataset-atlas/";
  const W = 1000, H = 562.5;
  const say = (zh, en) => document.documentElement.lang === "en" ? en : zh;
  const requests = new Map();
  // Each local 16:9 raster is cropped in zoom-11 Web Mercator tile units.
  function project([lng, lat], [left, top, span]) {
    return [((lng + 180) / 360 * 2048 - left) * W / span,
      ((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) * 1024 - top) * W / span];
  }
  function svg(tag, attr) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k,v] of Object.entries(attr)) node.setAttribute(k, v);
    return node;
  }
  function button(label, action, cls = "") {
    const b = el("button", "metr-btn ui-press " + cls, label);
    b.type = "button";
    b.onclick = action;
    return b;
  }
  function madridCredit() {
    const credit = el("div", "metr-match", say("点位匹配：马德里市政府 · ", "Matched via Ayuntamiento de Madrid · "));
    const source = (name, path) => {
      const a = el("a","",name);
      a.href = path.startsWith("https://") ? path : "https://datos.madrid.es/dataset/" + path;
      a.target = "_blank";
      a.rel = "noopener";
      return a;
    };
    credit.append(source(say("交通记录","Traffic"),"208627-0-transporte-ptomedida-historico/resource/208627-77-transporte-ptomedida-historico-zip"),
      " · ",source(say("监测点坐标","Locations"),"202468-0-intensidad-trafico/resource/202468-44-intensidad-trafico-csv"),
      " (",source("CC BY 4.0","https://creativecommons.org/licenses/by/4.0/"),")");
    return credit;
  }
  function credits(small) {
    const box = el("div", "metr-credit");
    for (const [name, url] of [["OpenFreeMap","https://openfreemap.org/"],["© OpenMapTiles","https://openmaptiles.org/"],["© OpenStreetMap","https://www.openstreetmap.org/copyright"]]) {
      const node = el(small ? "span" : "a", "", name);
      if (!small) { node.href = url; node.target = "_blank"; node.rel = "noopener"; }
      box.append(node);
    }
    return box;
  }
  // Labels stay anchored to the geography but their text never scales with the raster.
  function placeLabels(surface, places) {
    const items = places.map(([name,cx,cy,dx,dy,size,minZoom = 1,maxZoom = Infinity]) => {
      if (Array.isArray(name)) name = say(...name);
      const group = svg("g", {"pointer-events": "none"});
      if (Math.abs(dx) > size * name.length * .32 + 15) {
        const end = dx - Math.sign(dx) * (size * name.length * .28 + 5);
        group.append(svg("line", {x1:0, y1:0, x2:end, y2:dy-5, stroke:"#53676a", "stroke-opacity":.65}));
      }
      const text = svg("text", {x:dx, y:dy, "text-anchor":"middle", "font-family":"Arial, sans-serif",
        "font-weight":size >= 18 ? 700 : 500, "font-size":size, "paint-order":"stroke",
        stroke:"#fffdf8", "stroke-width":3, fill: ["Pacific Ocean", "Puget Sound", "Lake Washington"].includes(name) ? "#3e7187" : "#47595b"});
      text.textContent = name;
      group.append(text);
      surface.append(group);
      return {group, cx, cy, minZoom, maxZoom};
    });
    let previous;
    return zoom => {
      if (zoom === previous) return;
      previous = zoom;
      for (const {group, cx, cy, minZoom, maxZoom} of items) {
        group.style.display = zoom < minZoom || zoom > maxZoom ? "none" : "";
        group.setAttribute("transform", "translate(" + cx + " " + cy + ") scale(" + 1/zoom + ")");
      }
    };
  }
  // Seattle codes combine direction, route and hundredths of a mile (e.g. d005es15036).
  function milepostLabel(code) {
    const route = Number(code.slice(1,4)), inc = code[0] === "i";
    const direction = route === 5 || route === 405
      ? (inc ? say("北向", "NB") : say("南向", "SB"))
      : (inc ? say("东向", "EB") : say("西向", "WB"));
    return (route === 520 ? "SR-" : "I-") + route + " " + direction +
      " · MP " + (Number(code.slice(6))/100).toFixed(2);
  }

  // Geographic context only. The route is traced on rotterdam-roads.webp
  // (A20, A4, A15, A16); no individual segment is assigned to the trace.
  function drawBeltway(surface) {
    const d = "M72 224 Q76 217 96 218 L138 217 Q145 217 153 224 Q167 236 183 225 " +
      "L230 196 Q252 186 268 178 L302 171 Q318 170 325 164 L376 151 Q394 143 398 163 " +
      "L409 204 Q413 216 407 231 Q400 246 407 263 L425 304 Q428 312 441 315 " +
      "Q452 317 457 337 L468 370 Q475 387 456 397 L433 411 Q413 425 378 414 " +
      "Q356 408 324 418 Q278 431 253 420 L200 399 Q163 385 122 386 " +
      "Q113 386 109 372 L93 327 Q79 308 82 282 L72 237 Z";
    for (const [stroke,width] of [["#fffdf4",10],["#326572",5]]) {
      surface.append(svg("path",{d, stroke, fill:"none", "stroke-width":width, "stroke-linejoin":"round"}));
    }
    for (const [name,x,y] of [["A20",266,179],["A4",82,286],["A15",253,420],["A16",408,229]]) {
      surface.append(svg("rect",{x:x-22,y:y-13,width:44,height:26,rx:5,fill:"#284f5b",stroke:"#fffdf4","stroke-width":2}));
      const label = svg("text",{x,y:y+6,"text-anchor":"middle","font-size":16,"font-weight":700,fill:"white"});
      label.textContent = name;
      surface.append(label);
    }
  }

  // The 208 selectable sectors are indexed by ID, independently of the basemap.
  function drawSpeedRing(panel, ids, small) {
    const cx = 767, cy = 305;
    function polar(i, r) {
      const a = 2 * Math.PI * i / ids.length;
      return [cx - r * Math.sin(a), cy - r * Math.cos(a)];
    }
    function textAt([x,y], content, size, bold = false) {
      const label = svg("text", {x,y,"text-anchor":"middle","dominant-baseline":"central",
        "font-size":size,"font-weight":bold ? 700 : 500,fill:bold ? "#20373b" : "#526969"});
      label.textContent = content;
      panel.append(label);
      return label;
    }
    const paths = ids.map((id,i) => {
      if (i % (small ? 52 : 26) === 0) textAt(polar(i,191), "#" + id, 16);
      const corners = [polar(i-.5,112),polar(i-.5,164),polar(i+.5,164),polar(i+.5,112)];
      return "M" + corners.join("L") + "Z";
    });
    textAt([cx,cy-55], say("低于 70 km/h","Below 70 km/h"), 19);
    const percent = textAt([cx,cy-3], "", 51, true);
    const fraction = textAt([cx,cy+50], "", 18);
    return {
      paths, anchors: ids.map((_,i) => polar(i,138)),
      refresh(counts) {
        const slow = counts[0] + counts[1], valid = ids.length - counts[3];
        percent.textContent = valid ? (100*slow/valid).toFixed(1) + "%" : "—";
        fraction.textContent = slow + " / " + valid + say(" 个路段", " segments");
      }
    };
  }

  // Keep diagrams without road coordinates on an opaque sheet.
  function drawTopology(surface, data, ring, small) {
    const panel = svg("g", {"pointer-events": "none"});
    panel.append(svg("rect", {x:549,y:16,width:437,height:530,rx:16,
      fill:"#fcfbf6",stroke:"#c9ccc0","stroke-width":1.5}));
    function caption(x, content, title) {
      const label = svg("text", {x, y:55, fill:title ? "#213438" : "#5d6e6b",
        "font-size":title ? 22 : 16, "font-weight":title ? 700 : 500,
        "text-anchor":title ? "start" : "end"});
      label.textContent = content;
      panel.append(label);
    }
    caption(572, ring ? say("路段车速","Segment speeds") : say("路段拓扑","Road network"), true);
    caption(962, ring ? say("按编号排列","By segment ID") : say("示意图 · 非地理位置","Schematic · not to scale"), false);
    panel.append(svg("path", {d:"M572 72H962", stroke:"#d9dcd1"}));
    surface.append(panel);
    if (ring) return drawSpeedRing(panel, data.ids, small);
    const lines = data.edges.map(([i,j]) => "M" + data.positions[i] + "L" + data.positions[j]);
    panel.append(svg("path", {d:lines.join(""),stroke:"#92a7a4","stroke-width":2.3,fill:"none"}));
  }

  // Madrid's sites cluster around Legazpi. Keep the city-wide locator fixed
  // while the detailed map follows the same zoom-11 projection as other cities.
  function madridLocator() {
    const inset = svg("g", {class:"metr-locator"});
    inset.append(svg("rect", {x:15,y:15,width:192,height:192,rx:10,fill:"#fff",stroke:"#cccac0"}),
      svg("image", {href:assetRoot+"madrid-locator.webp",x:20,y:20,width:182,height:182}));
    const title = svg("text", {x:111,y:107,"text-anchor":"middle",fill:"#21383d",stroke:"#fffdf8",
      "stroke-width":4,"paint-order":"stroke","font-size":24,"font-weight":700});
    title.textContent = "Madrid";
    inset.append(title, svg("rect", {x:106,y:130,width:17,height:12,rx:2,
      stroke:"#963b25","stroke-width":2.8,fill:"#c36440","fill-opacity":.28}));
    return inset;
  }

  // Separate close markers only at scales where they overlap. Link each
  // displaced marker back to its projected position and converge on zoom.
  function separateSites(points, radius) {
    for (let pass = 0; pass < 10; pass++) {
      for (let i = 0; i < points.length; i++) {
        for (let j = 0; j < i; j++) {
          const a = points[i], b = points[j];
          const dx = a[0]-b[0], dy = a[1]-b[1], distance = Math.hypot(dx,dy);
          if (!distance || distance >= radius*2.2) continue;
          const step = (radius*2.2-distance)/(2*distance);
          a[0] += dx*step; a[1] += dy*step;
          b[0] -= dx*step; b[1] -= dy*step;
        }
      }
    }
  }

  function paint(root, data, small, region, onMetric) {
    const radius = region.ring ? 0 : (small ? region.miniRadius : region.radius);
    const metrics = region.metrics;
    let metric = metrics[0];
    const multi = metrics.length > 1;
    root.dataset.metric = metric.key;
    root.classList.toggle("metr-flow", metric.key === "flow");
    const view = el("div", "metr-view");
    const map = svg("svg", { viewBox: "0 0 1000 562.5", "aria-hidden": true, class: "metr-svg" });
    const surface = svg("g", {});
    surface.append(svg("image", { href: assetRoot + region.basemap, width: W, height: H }));
    if (region.ring) drawBeltway(surface);
    const labelSurface = region.network ? svg("g", {"pointer-events":"none"}) : surface;
    const resizeLabels = region.places && placeLabels(labelSurface, region.places);
    resizeLabels?.(1);
    const topology = Boolean(data.positions || region.ring);
    let ring;
    if (topology) {
      root.classList.add("metr-topology");
      ring = drawTopology(surface, data, region.ring, small);
    }
    const anchors = ring?.anchors ?? data.positions ?? data.coords.map(point => project(point, region.crop));
    // WSDOT bearings follow increasing mileage. Offset in screen units, not miles.
    const sides = data.azimuths?.map((bearing,i) => {
      const angle = bearing * Math.PI / 180;
      const sign = data.mileposts[i][0] === "i" ? 1 : -1;
      return [sign * Math.cos(angle), sign * Math.sin(angle)];
    });
    function markerPoint(i, r) {
      const [x,y] = anchors[i], [dx,dy] = sides[i];
      return [x + dx*r, y + dy*r];
    }
    const points = sides ? anchors.map((_,i) => markerPoint(i,radius)) : anchors.map(p => p.slice());
    const leaders = data.municipalIds && anchors.map(([x1,y1]) => {
      const line = svg("line",{x1,y1,stroke:"#465e60","stroke-width":1.3,"pointer-events":"none"});
      surface.append(line);
      return line;
    });
    function spaceMarkers(r) {
      anchors.forEach((p,i) => points[i] = p.slice());
      separateSites(points,r);
      leaders.forEach((line,i) => {
        line.setAttribute("x2",points[i][0]);
        line.setAttribute("y2",points[i][1]);
      });
    }
    if (leaders && small) spaceMarkers(radius);
    // PeMS separates mainline and HOV detectors, even when they share a coordinate.
    const shared = new Map();
    const colocated = [];
    if (region.sharedSites) data.coords.forEach((coord,i) => {
      const key = coord.join(",");
      if (!shared.has(key)) shared.set(key, []);
      const group = shared.get(key);
      group.push(i);
      colocated[i] = group;
    });
    const dots = region.network ? [] : points.map(([cx,cy],i) => {
      const dot = ring ? svg("path", {d:ring.paths[i], "data-index":i})
        : svg("circle", {cx, cy, r: radius, "data-index":i});
      if (colocated[i]?.length === 2) dot.dataset.half = i === colocated[i][0] ? "left" : "right";
      surface.append(dot);
      return dot;
    });
    map.append(surface);
    const network = region.network && qTraffic.create(map, labelSurface, data, points, metric, small, svg);
    if (network) root.classList.add("metr-beijing");
    const targets = network ? network.centers : points;
    const maxScale = network ? 32 : 8;
    if (data.municipalIds) {
      root.classList.add("metr-madrid");
      map.append(madridLocator());
    }
    if (region.locator) map.append(svg("image", {
      class: "metr-locator", href: assetRoot + region.locator, x: 16, y: 16, width: 125, height: 145
    }));
    view.append(map);
    const evening = data.peak ?? region.evening ?? "17:25";
    let t = data.ticks.indexOf(evening);
    let labels = metric.labels.map(pair => say(...pair));
    function color() {
      if (network) return network.color(t);
      const counts = [0,0,0,0];
      data[metric.key][t].forEach((v,i) => {
        const n = metric.level(v);
        dots[i].setAttribute("class", "metr-dot m" + n);
        counts[n]++;
      });
      ring?.refresh(counts);
      return counts;
    }
    if (small) {
      color();
      const peak = data.ticks[t] + " · " + say("晚高峰",data.municipalIds ? "Peak" : "Evening peak");
      const stamp = el("span", "metr-stamp", data.date + (data.mileposts || data.municipalIds ? "\n" : " · ") + peak);
      if (data.mileposts || data.municipalIds || topology) stamp.classList.add("metr-stamp-compact");
      view.append(stamp);
      root.replaceChildren(view, credits(true));
      return;
    }

    const head = el("div", "metr-head");
    const heading = el("div");
    heading.append(el("h2", "", say(...region.title)),
      el("span", "muted", data.date + say(" · 历史回放"," · Historical replay")));
    const expand = button(say("放大地图","Enlarge"), toggleSize, "metr-enlarge");
    expand.append(icon("external"));
    head.append(heading, expand);
    const presets = el("div", "metr-presets");
    const clock = el("strong", "metr-time");
    const mean = el("span", "metr-mean");
    const times = region.shortcuts?.map(([label,time]) => [say(...label),time])
      ?? [[say("早高峰","Morning"),"08:00"],[say("午间","Midday"),"12:00"],[say("晚高峰","Evening"),evening]];
    const shortcuts = times.map(([label,time]) => {
      const b = button(label, () => { stop(); update(data.ticks.indexOf(time)); });
      b.title = time;
      return b;
    });
    const hour = el("div", "metr-hour");
    hour.append(clock,mean);
    const choices = el("div", "metr-choices");
    choices.append(...shortcuts);
    presets.append(hour, choices);
    const legend = el("div", "metr-legend");
    const values = labels.map((word,i) => {
      const cell = el("div", "metr-key m" + i);
      const count = el("strong");
      cell.append(el("i"),el("span", "", word),count);
      legend.append(cell);
      return count;
    });
    const modeBar = el("div", "metr-modes");
    if (multi) {
      root.classList.add("metr-multi");
      modeBar.setAttribute("role", "group");
      modeBar.setAttribute("aria-label", topology ? say("数据版本", "Data version") : say("地图指标", "Map metric"));
      for (const m of metrics) {
        const option = button(say(...m.name), () => {
          if (metric === m) return;
          metric = m;
          root.dataset.metric = m.key;
          root.classList.toggle("metr-flow", m.key === "flow");
          labels = m.labels.map(pair => say(...pair));
          legend.querySelectorAll(".metr-key span").forEach((e,i) => e.textContent = labels[i]);
          for (const b of modeBar.children) b.setAttribute("aria-pressed", String(b === option));
          onMetric?.(m);
          update(t);
        });
        option.setAttribute("aria-pressed", String(m === metric));
        modeBar.append(option);
      }
    }
    const slider = el("input", "metr-range");
    slider.type = "range"; slider.min = 0; slider.max = data.ticks.length - 1;
    slider.setAttribute("aria-label", say("选择观测时间","Observation time"));
    slider.oninput = () => { stop(); update(+slider.value); };
    const track = el("div", "metr-track");
    const ruler = el("div", "metr-ruler");
    const marks = region.ruler ?? ["00:00","06:00","12:00","18:00",data.ticks.at(-1)];
    for (const tick of marks) {
      const mark = el("span", "", tick);
      if (region.ruler && tick !== marks[0] && tick !== marks.at(-1)) {
        mark.style.left = 100 * data.ticks.indexOf(tick) / (data.ticks.length - 1) + "%";
        mark.className = "metr-tick";
      }
      ruler.append(mark);
    }
    track.append(slider,ruler);
    const timeline = el("div", "metr-timeline");
    let timer;
    const play = button("", () => {
      if (timer) return stop();
      play.textContent = say("暂停","Pause");
      timer = setInterval(() => {
        if (!root.isConnected || byId("visualization").hidden || document.hidden) return stop();
        if (waiting === -1) update((t + 1) % data.ticks.length);
      }, region.frameMs ?? 250);
    }, "metr-play");
    function stop() {
      clearInterval(timer); timer = null;
      play.textContent = say("播放","Play");
    }
    stop();
    timeline.append(play, track);
    let scale = 1, x = 0, y = 0, selection = -1, hover = -1;
    const controls = el("div", "metr-tools");
    const zoomStep = ring ? 1.5 : 2;
    const zoomIn = button("+", () => zoom(zoomStep));
    const zoomOut = button("−", () => zoom(1/zoomStep));
    zoomIn.setAttribute("aria-label", say("放大","Zoom in"));
    zoomOut.setAttribute("aria-label", say("缩小","Zoom out"));
    const reset = button(say("复位","Reset"), () => { select(-1); scale = 1; move(0,0); });
    controls.append(zoomIn, zoomOut, reset);
    const tip = el("div", "metr-tip");
    function locate(i) {
      select(i);
      if (i < 0) { scale = 1; move(0,0); }
      else {
        scale = network ? 16 : 4;
        move(W/2 - targets[i][0]*scale, H/2 - targets[i][1]*scale);
      }
    }
    const search = network && qTraffic.search(data.ids, locate, say);
    const selectBox = network ? search.form : el("select", "metr-select");
    const count = data.ids.length;
    const allSites = topology ? say("全部 " + count + " 个路段", "All " + count + " segments")
      : data.municipalIds ? say("全部 " + count + " 个监测点", "All " + count + " monitors")
      : data.mileposts ? say("全部 " + count + " 个站点", "All " + count + " sites")
      : say("全部 " + count + " 个传感器", "All " + count + " sensors");
    if (!network) {
      selectBox.setAttribute("aria-label", topology ? say("定位路段","Locate segment") : data.municipalIds ? say("定位监测点","Locate monitor") : data.mileposts ? say("定位站点","Locate site") : say("定位传感器","Locate sensor"));
      selectBox.add(new Option(allSites, "-1"));
      data.ids.map((id,i) => [id,i]).sort(([a],[b])=>a.localeCompare(b, "en", {numeric:true})).forEach(([id,i]) => selectBox.add(new Option("#" + id,i)));
      selectBox.onchange = () => locate(+selectBox.value);
    }
    view.append(controls, tip);
    const foot = el("div", "metr-foot");
    const attribution = credits(false);
    if (data.municipalIds) attribution.append(madridCredit());
    foot.append(selectBox, attribution);
    function inspect() {
      const i = hover >= 0 ? hover : selection;
      tip.hidden = true;
      if (i < 0) return;
      const xx = targets[i][0]*scale + x, yy = targets[i][1]*scale + y;
      if (xx < 0 || xx > W || yy < 0 || yy > H) return;
      function reading(index) {
        const v = data[metric.key][t][index];
        const value = v == null ? labels[3] : metric.format(v) + " · " + labels[metric.level(v)];
        return "#" + data.ids[index] + " · " + value;
      }
      const others = colocated[i]?.filter(index => index !== i) || [];
      tip.textContent = [i, ...others].map(reading).join("\n");
      if (data.municipalIds) {
        tip.append(el("span", "metr-other-values", say("市政编号 ","Municipal ID ") + data.municipalIds[i]));
      }
      if (data.mileposts) {
        tip.append(el("span", "metr-other-values", milepostLabel(data.mileposts[i])));
      }
      if (multi) {
        const details = el("span", "metr-other-values");
        details.textContent = metrics.filter(m => m !== metric).map(m => {
          const v = data[m.key][t][i];
          return say(...m.name) + " " + (v == null ? "—" : m.format(v));
        }).join(" · ");
        tip.append(details);
      }
      const w = view.clientWidth;
      tip.hidden = false;
      tip.style.left = Math.max(4,Math.min(w-tip.offsetWidth-4, xx/W*w-tip.offsetWidth/2)) + "px";
      tip.style.top = (yy/H*view.clientHeight + (yy < 135 ? 14 : -tip.offsetHeight-14)) + "px";
    }
    function select(i) {
      if (network) {
        selection = i; hover = -1;
        network.select(i);
        search.show(i);
        inspect();
        return;
      }
      if (selection >= 0) dots[selection].removeAttribute("data-selected");
      selection = i; hover = -1; selectBox.value = i;
      if (i >= 0) {
        dots[i].setAttribute("data-selected", "");
        surface.append(dots[i]);
      }
      inspect();
    }
    function move(left,top) {
      x = Math.max(W*(1-scale),Math.min(0,left));
      y = Math.max(H*(1-scale),Math.min(0,top));
      surface.setAttribute("transform", "translate(" + x + " " + y + ") scale(" + scale + ")");
      resizeLabels?.(scale);
      if (network) network.move(scale,x,y);
      const markerSize = scale === 1 ? radius : Math.min(topology || leaders ? 12 : 7, radius * Math.sqrt(scale));
      if (leaders) spaceMarkers(markerSize / scale);
      if (!ring) dots.forEach((dot,i) => {
        const r = markerSize / scale;
        dot.setAttribute("r", r);
        if (sides) points[i] = markerPoint(i,r);
        if (sides || leaders) {
          dot.setAttribute("cx", points[i][0]);
          dot.setAttribute("cy", points[i][1]);
        }
      });
      map.classList.toggle("is-zoomed",scale>1);
      zoomIn.disabled = scale >= maxScale; zoomOut.disabled = scale <= 1;
      inspect();
    }
    function zoom(by) {
      const old = scale;
      scale = Math.max(1,Math.min(maxScale,scale*by));
      const i = selection;
      const [cx, cy] = i >= 0 ? targets[i] : old === 1 && region.focus
        ? region.focus : [(W/2-x)/old, (H/2-y)/old];
      move(W/2-cx*scale,H/2-cy*scale);
    }
    const pick = e => network ? network.hit(e) : +(e.target.dataset.index ?? -1);
    let drag;
    map.onpointerdown = e => {
      if (e.button !== 0) return;
      drag = {sx:e.clientX, sy:e.clientY, x, y, i: pick(e), moved:false};
      map.setPointerCapture(e.pointerId);
    };
    map.onpointermove = e => {
      if (drag) {
        const dx = e.clientX-drag.sx, dy = e.clientY-drag.sy;
        if (Math.hypot(dx,dy)>4) drag.moved = true;
        if (drag.moved && scale>1) move(drag.x+dx*W/view.clientWidth, drag.y+dy*H/view.clientHeight);
      } else if (e.pointerType === "mouse") {
        const next = pick(e);
        if (hover !== next) { hover = next; inspect(); }
      }
    };
    map.onpointerup = () => {
      if (drag && !drag.moved) select(+(drag.i ?? -1));
      drag = null;
    };
    map.onpointercancel = () => {drag = null;};
    map.onpointerleave = () => { hover = -1; inspect(); };
    let waiting = -1, debounce;
    function update(index) {
      if (network && !data.kmh[index]) {
        if (waiting === index) return;
        clearTimeout(debounce);
        waiting = index;
        root.setAttribute("aria-busy","true");
        mean.textContent = say("正在加载 ", "Loading ") + data.ticks[index] + "…";
        debounce = setTimeout(() => {
          qTraffic.requestFrame(data,index).then(() => {
            if (waiting === index) update(index);
          }).catch(() => {
            if (waiting !== index) return;
            waiting = -1;
            stop();
            root.removeAttribute("aria-busy");
            slider.value = t;
            mean.textContent = say("加载失败，请重选时刻", "Select the time again to retry");
          });
        }, 75);
        return;
      }
      if (waiting !== -1) {
        clearTimeout(debounce);
        waiting = -1;
        root.removeAttribute("aria-busy");
      }
      t = index;
      const counts = color();
      values.forEach((v,i) => v.textContent = counts[i]);
      clock.textContent = data.ticks[t];
      if (network) mean.textContent = metric.summary(data.means[t], 1);
      else {
        const valid = data[metric.key][t].filter(v => v != null && (!data.positions || v > 0));
        const total = valid.reduce((a,b) => a+b, 0);
        mean.textContent = metric.summary(total, valid.length);
      }
      slider.value = t;
      slider.setAttribute("aria-valuetext",data.ticks[t]);
      shortcuts.forEach((b,i) => b.setAttribute("aria-pressed",times[i][1] === data.ticks[t]));
      inspect();
    }
    function toggleSize() {
      const existing = root.closest("dialog");
      if (existing) return existing.close();
      const modal = el("dialog","metr-modal");
      modal.setAttribute("aria-label",heading.firstChild.textContent);
      const marker = document.createComment("map");
      root.before(marker);
      byId("visualization").append(modal);
      modal.append(root);
      expand.textContent = say("关闭","Close");
      const close = () => modal.close();
      window.addEventListener("popstate", close);
      modal.onclose = () => {
        window.removeEventListener("popstate", close);
        marker.replaceWith(root); modal.remove();
        expand.replaceChildren(say("放大地图","Enlarge"), icon("external"));
        expand.focus({preventScroll:true}); inspect();
      };
      modal.showModal(); inspect();
    }
    const stage = el("div", "metr-stage");
    if (multi) stage.append(modeBar, view);
    root.replaceChildren(head,presets,multi ? stage : view,timeline,legend,foot);
    move(0,0);
    update(t);
  }

  function render({url: source, region}, small = false, onMetric) {
    const root = el(small ? "div" : "section", small ? "metr-mini" : "sheet metr-panel");
    function load() {
      root.replaceChildren(el("p", "muted", say("正在加载路况地图…","Loading traffic map…")));
      const key = region.network && small ? source + "#card" : source;
      if (!requests.has(key)) requests.set(key, region.network ? qTraffic.load(source, small) : json(source));
      requests.get(key).then(data => paint(root, data, small, region, onMetric)).catch(() => {
        requests.delete(key);
        root.replaceChildren(el("p","muted",say("地图加载失败","Map unavailable")));
        if (!small) root.append(button(say("重试","Retry"),load));
      });
    }
    load();
    return root;
  }
  return render;
})();


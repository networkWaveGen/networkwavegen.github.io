"use strict";

// Large road networks are rendered as one canvas, not thousands of DOM nodes.
const qTraffic = (() => {
  async function binary(path) {
    const response = await fetch(path);
    if (!response.ok) throw Error("Could not load " + path);
    return response.arrayBuffer();
  }

  const dayUrl = "./static/q-traffic-day.bin";
  let setup, allFrames;
  const pending = new Map();

  function unpack(view) {
    return Float32Array.from(view, value => value/100);
  }

  async function prepare(source) {
    const [meta, network] = await Promise.all([json(source), binary("./static/q-traffic-map.bin")]);
    const n = meta.count;
    if (network.byteLength !== n*16) throw Error("Incomplete Q_TRAFFIC network");
    const ids = new Uint32Array(network,0,n);
    const xy = new Int32Array(network,n*4,n*2);
    const starts = new Uint16Array(network,n*12,n);
    const coords = Array.from(ids, (_,i) => [xy[2*i]/1e6, xy[2*i+1]/1e6]);
    const kmh = new Array(meta.ticks.length);
    kmh[meta.ticks.indexOf(meta.peak)] = unpack(new Uint16Array(network,n*14,n));
    return {...meta, ids, coords, starts, kmh};
  }

  function fillDay(data, bytes) {
    const n = data.count;
    if (bytes.byteLength !== data.ticks.length*n*2) throw Error("Incomplete Q_TRAFFIC day");
    for (let t=0; t<data.ticks.length; t++) {
      data.kmh[t] ??= unpack(new Uint16Array(bytes,t*n*2,n));
    }
  }

  async function load(source, small) {
    setup ??= prepare(source).catch(error => { setup = null; throw error; });
    const data = await setup;
    // One evening frame ships with the network. Neither the card nor the
    // first map render has to wait for an entire day of observations.
    if (!small && !allFrames) {
      allFrames = binary(dayUrl).then(bytes => fillDay(data,bytes))
        .catch(() => { allFrames = null; }); // individual frames remain available
    }
    return data;
  }

  async function readFrame(data, t) {
    const size = data.count*2;
    const response = await fetch(dayUrl, { headers: { Range: "bytes=" + (t*size) + "-" + ((t+1)*size-1) } });
    if (!response.ok) throw Error("Frame unavailable");
    const bytes = await response.arrayBuffer();
    if (response.status === 200) return fillDay(data,bytes);
    if (bytes.byteLength !== size) throw Error("Incomplete traffic frame");
    data.kmh[t] = unpack(new Uint16Array(bytes));
  }

  function requestFrame(data,t) {
    if (!pending.has(t)) pending.set(t,readFrame(data,t).finally(() => pending.delete(t)));
    return pending.get(t);
  }

  function create(map, labels, data, points, metric, small, svg) {
    const layer = svg("foreignObject", {x:0,y:0,width:1000,height:562.5,"pointer-events":"none"});
    const canvas = document.createElement("canvas");
    canvas.className = "q-network";
    canvas.width = small ? 1200 : 2400;
    canvas.height = canvas.width * 9 / 16;
    const ctx = canvas.getContext("2d");
    layer.append(canvas);
    map.append(layer, labels);
    const {starts, ids} = data;
    const origin = i => starts[i] === 65535 ? points[i] : points[starts[i]];
    const centers = points.map(([x,y],i) => [(x+origin(i)[0])/2, (y+origin(i)[1])/2]);
    const colors = ["#c33c2a","#df9427","#30836a","#71798a"];
    let scale = 1, x = 0, y = 0, selected = -1, frame;
    const visible = [];
    let pending = 0;

    function line(i) {
      const a = origin(i), b = points[i];
      ctx.moveTo(a[0], a[1]);
      // A round cap marks the known endpoint when the start is unavailable.
      ctx.lineTo(b[0]+.0001, b[1]);
    }
    function draw() {
      pending = 0;
      if (!frame) return;
      const k = canvas.width/1000;
      ctx.setTransform(k,0,0,k,0,0);
      ctx.clearRect(0,0,1000,563);
      ctx.translate(x,y);
      ctx.scale(scale,scale);
      ctx.lineCap = "round";
      const width = Math.min(6,(small ? 1.95 : 1.48)*Math.sqrt(scale))/scale;
      ctx.lineWidth = width;
      ctx.globalAlpha = .91;
      for (let level=3; level>=0; level--) {
        ctx.strokeStyle = colors[level];
        ctx.beginPath();
        for (const i of visible) if (metric.level(frame[i]) === level) line(i);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if (selected >= 0) {
        ctx.beginPath();
        line(selected);
        ctx.lineWidth = width + 4/scale;
        ctx.strokeStyle = "#132f37";
        ctx.stroke();
        ctx.lineWidth = width + 1/scale;
        ctx.strokeStyle = colors[metric.level(frame[selected])];
        ctx.stroke();
        const [cx,cy] = centers[selected];
        ctx.beginPath();
        ctx.arc(cx,cy,9/scale,0,Math.PI*2);
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 5/scale;
        ctx.stroke();
        ctx.strokeStyle = "#132f37";
        ctx.lineWidth = 2.5/scale;
        ctx.stroke();
      }
    }
    function schedule() {
      if (!pending) pending = requestAnimationFrame(draw);
    }
    function move(zoom, left, top) {
      scale = zoom; x = left; y = top;
      labels.setAttribute("transform", "translate(" + x + " " + y + ") scale(" + scale + ")");
      const minX = -x/scale, minY = -y/scale, maxX = (1000-x)/scale, maxY = (562.5-y)/scale;
      visible.length = 0;
      for (let i=0; i<ids.length; i++) {
        const a = origin(i), b = points[i];
        if (Math.max(a[0],b[0]) >= minX && Math.min(a[0],b[0]) <= maxX &&
            Math.max(a[1],b[1]) >= minY && Math.min(a[1],b[1]) <= maxY) visible.push(i);
      }
      if (frame) schedule();
    }
    function hit(event) {
      const rect = map.getBoundingClientRect();
      const px = ((event.clientX-rect.left)*1000/rect.width-x)/scale;
      const py = ((event.clientY-rect.top)*562.5/rect.height-y)/scale;
      let nearest = -1, best = ((event.pointerType === "touch" ? 13 : 6)*1000/rect.width/scale)**2;
      for (const i of visible) {
        const [ax,ay] = origin(i), [bx,by] = points[i];
        const dx=bx-ax, dy=by-ay;
        const t = Math.max(0, Math.min(1, ((px-ax)*dx+(py-ay)*dy)/(dx*dx+dy*dy || 1)));
        const dist = (px-ax-t*dx)**2 + (py-ay-t*dy)**2;
        if (dist < best) { nearest=i; best=dist; }
      }
      return nearest;
    }
    move(1,0,0);
    return {
      centers, move, hit,
      color(t) {
        frame = data.kmh[t];
        if (small) draw(); else schedule();
        const counts = [0,0,0,0];
        for (const v of frame) counts[metric.level(v)]++;
        return counts;
      },
      select(i) { selected=i; schedule(); }
    };
  }

  function search(ids, locate, say) {
    const form = el("form","q-search");
    const field = el("input","metr-select");
    field.type = "search";
    field.inputMode = "numeric";
    field.autocomplete = "off";
    field.placeholder = say("输入路段 ID","Enter segment ID");
    field.setAttribute("aria-label",field.placeholder);
    const list = el("datalist");
    list.id = "q-traffic-ids";
    field.setAttribute("list",list.id);
    const submit = el("button","metr-btn ui-press",say("定位","Locate"));
    submit.type = "submit";
    const indices = new Map(Array.from(ids, (id,i) => [String(id), i]));
    const query = () => field.value.trim().replace(/^#/,"");
    function suggest() {
      const q = query();
      field.setCustomValidity("");
      list.replaceChildren();
      for (const id of indices.keys()) {
        if (id.startsWith(q)) list.append(new Option(id,id));
        if (list.children.length >= 12) break;
      }
    }
    field.onfocus = suggest;
    field.oninput = () => {
      suggest();
      if (!query()) locate(-1);
    };
    form.onsubmit = event => {
      event.preventDefault();
      const q=query(), i=indices.get(q);
      if (q && i === undefined) {
        field.setCustomValidity(say("未找到这个路段 ID","No matching segment ID"));
        field.reportValidity();
      } else locate(i ?? -1);
    };
    form.append(field, list, submit);
    return { form, show(i) { field.setCustomValidity(""); field.value = i < 0 ? "" : ids[i]; } };
  }
  return {load,create,search,requestFrame};
})();


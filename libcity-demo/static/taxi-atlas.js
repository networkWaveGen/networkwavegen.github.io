"use strict";

// Interactive taxi grid flows. Each dataset supplies its own dates and geometry.
const taxiAtlas = (() => {
  const say=(zh,en)=>document.documentElement.lang==="en" ? en : zh;
  const fmt=v=>v.toLocaleString("en-US");
  const cache=new Map();
  const base=new Image();
  const mapURL="./static/assets/dataset-atlas/beijing-roads.webp";
  // Label anchors from the Beijing road atlas, in its 1000-unit map plane.
  const places=[
    [521,328,"北京","Beijing"],[344,329,"石景山","Shijingshan"],[420,258,"海淀","Haidian"],
    [585,306,"朝阳","Chaoyang"],[408,392,"丰台","Fengtai"]
  ];

  function get(source,day=source.sample,preview=false) {
    if(source.bike)return bikeAtlas.load(source,day,preview);
    if(source.regrid)return portoAtlas.load(source,day,preview);
    if(source.od==="zones") return nycZones.load(source,day,preview);
    if(source.od) return stdnTaxi.load(source,day,preview);
    if(source.flowGrid)return nycFlow.load(source,day);
    if(source.nyc) return nycTaxi.load(source,day);
    const url="./static/"+source.folder+"/"+day+".json";
    if(!cache.has(url)) cache.set(url,json(url).catch(err=>{
      cache.delete(url); throw err;
    }));
    return cache.get(url);
  }
  function button(name,action,cls="") {
    const node=el("button","metr-btn ui-press "+cls,name);
    node.type="button"; node.onclick=action;
    return node;
  }
  function credit(small) {
    const box=el("div","metr-credit");
    for(const [name,url] of [["OpenFreeMap","https://openfreemap.org/"],["© OpenMapTiles","https://openmaptiles.org/"],["© OpenStreetMap","https://www.openstreetmap.org/copyright"]]){
      const a=el(small?"span":"a","",name);
      if(!small) { a.href=url; a.target="_blank"; a.rel="noopener noreferrer"; }
      box.append(a);
    }
    return box;
  }

  // Piecewise bins are fixed over all dates and times, including playback.
  const ramps=[
    {cuts:[1,50,150,300,500,800,1200], colors:["#ffe8a2","#ffd364","#ffae3c","#fc7928","#e8411e","#bf1e20","#860e28"]},
    {cuts:[1,25,75,150,250,400,600], colors:["#c6e7ef","#8cd5e4","#50b4d6","#318ac7","#1862a7","#154588","#102d5b"]},
    {cuts:[1,25,75,150,250,400,600], colors:["#ffedbe","#ffdc92","#fabe64","#f49535","#ed661d","#c83e12","#9a2b0d"]},
    {cuts:[-Infinity,-9,-4,0,1,5,10],colors:["#ad380a","#ed7325","#fbb459","#eee9da","#74c3db","#287fc3","#134784"]}
  ];
  function measure(a,b,mode) { return [a+b,a,b,a-b,a][mode]; }
  // Cell boundaries in raster pixels, then normalized for drawing and picking.
  // Use the exact zoom-11 Web Mercator crop shared with the Beijing road view.
  function geometry(grid,crop) {
    const even=Array.from({length:33},(_,i)=>i/32);
    const plain={xs:even,ys:even,ratio:1};
    if(!grid) {
      // TAXIBJ: no coordinates, retain its original approximate registration.
      return {plain,map:{...plain,left:1198,top:524,height:888}};
    }
    const [west,north,span]=crop;
    const scale=3200/span;
    const x=grid.lon.map(lon=>((lon+180)/360*2048-west)*scale);
    const y=grid.lat.map(lat=>((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*1024-north)*scale);
    const left=x[0], top=y[0], width=x[32]-left, height=y[32]-top;
    const xs=x.map(v=>(v-left)/width),ys=y.map(v=>(v-top)/height);
    return {plain,map:{xs,ys,ratio:width/height,left,top,height}};
  }

  // Share the transform between drawing, tooltips and pointer hit-testing.
  function rotate(x,y,a){
    if(!a) return [x,y];
    const c=Math.cos(a),s=Math.sin(a);
    return [x*c-y*s,x*s+y*c];
  }
  function center(view,id) {
    if(view.zones) return view.zones[id].center;
    const {xs,ys,angle,flipRows}=view.map ? view.layout.map : view.layout.plain;
    const cols=xs.length-1,c=id%cols,row=Math.floor(id/cols),r=flipRows?ys.length-2-row:row;
    return rotate((xs[c]+xs[c+1])/2-.5,(ys[r]+ys[r+1])/2-.5,angle);
  }

  function gridSize(view,width,height) {
    const ratio=view.zones?1:(view.map ? view.layout.map : view.layout.plain).ratio;
    const h=.954*Math.min(height,width/ratio);
    return [h*ratio,h];
  }

  function draw(canvas,frame,view) {
    if(view.zones) return nycZones.draw(canvas,frame,view,measure,say);
    const {mode,opacity,map,zoom,x,y,selected,hover}=view;
    const ctx=canvas.getContext("2d");
    const w=canvas.width,h=canvas.height;
    const [gw,gh]=gridSize(view,w,h);
    const {xs,ys,left,top,height,angle,backdrop,labels,flipRows}=map ? view.layout.map : view.layout.plain;
    const cols=xs.length-1,rows=ys.length-1;
    const f=height ? gh/height : 0;
    ctx.fillStyle="#f7f4ea";
    ctx.fillRect(0,0,w,h);
    ctx.save();
    ctx.translate(w/2+gw*x,h/2+gh*y);
    ctx.scale(zoom,zoom);
    if(backdrop) backdrop(ctx,gh,zoom);
    if(angle) ctx.rotate(angle);
    ctx.translate(-gw/2,-gh/2);
    if(map && !backdrop && base.naturalWidth) ctx.drawImage(base,-left*f,-top*f,3200*f,1800*f);
    const {cuts,colors}=view.ramps[mode];
    const gap=Math.min(gh/rows*.075,(angle?3.2:1.4)/zoom);
    function cell(i,stroke) {
      const c=i%cols,row=Math.floor(i/cols),r=flipRows?rows-1-row:row;
      const x=xs[c]*gw,y=ys[r]*gh,width=(xs[c+1]-xs[c])*gw,height=(ys[r+1]-ys[r])*gh;
      if(stroke) ctx.strokeRect(x,y,width,height);
      else ctx.fillRect(x+gap/2,y+gap/2,width-gap,height-gap);
    }
    frame.forEach(([a,b],i)=>{
      const value=measure(a,b,mode);
      if(!value && !(view.bike && mode===3 && a+b>0)) return;
      let k=cuts.length-1;
      while(k>0 && value<cuts[k]) k--;
      ctx.globalAlpha=opacity*(mode===3 ? 1 : [.41,.62,.76,.88,.95,1,1][k]);
      ctx.fillStyle=colors[k];
      cell(i,false);
    });
    ctx.globalAlpha=1;
    ctx.strokeStyle=map&&view.flowGrid?"#fffef2bc":map?"#61523650":"#61523636";
    ctx.lineWidth=1.6/zoom;
    const x0=xs[0]*gw,x1=xs[cols]*gw,y0=ys[0]*gh,y1=ys[rows]*gh;
    ctx.strokeRect(x0,y0,x1-x0,y1-y0);
    if(!map || angle || view.bike || view.od || view.flowGrid || view.regrid) {
      ctx.beginPath();
      for(let i=1;i<cols;i++){
        ctx.moveTo(xs[i]*gw,y0); ctx.lineTo(xs[i]*gw,y1);
      }
      for(let i=1;i<rows;i++){
        ctx.moveTo(x0,ys[i]*gh); ctx.lineTo(x1,ys[i]*gh);
      }
      ctx.lineWidth=(map&&view.flowGrid?1.6:.8)/zoom; ctx.stroke();
    }
    if(flipRows && !view.regrid && view.od!=="tod" && view.od!=="bike39") nycGrid.numbers(ctx,gw,gh,view,frame,measure);
    if(mode===4 && map) stdnTaxi.routes(ctx,gh,view,frame);
    if(!map && ((view.od && view.od!=="tod") || view.bike || view.flowGrid || view.regrid)) stdnTaxi.matrix(ctx,gw,frame,mode,opacity,cuts,measure,cols);
    else if(!map && view.nyc) nycTaxi.matrix(ctx,gh,frame,mode,opacity,cuts,measure);
    if(map && !backdrop && base.naturalWidth) {
      ctx.save();
      ctx.lineJoin="round";ctx.textAlign="center";
      ctx.strokeStyle="#fffdf3df";ctx.fillStyle="#303d42db";
      ctx.lineWidth=7/zoom;
      for(const [u,v,zh,en] of places){
        const px=(u*3.2-left)*f,py=(v*3.2-top)*f;
        const name=say(zh,en);
        ctx.font="600 "+((zh==="北京"?38:30)/zoom)+"px sans-serif";
        ctx.strokeText(name,px,py);ctx.fillText(name,px,py);
      }
      ctx.restore();
    }
    if(labels) {
      ctx.save();
      ctx.translate(gw/2,gh/2);
      ctx.rotate(-angle);
      labels(ctx,gh,zoom,say,view.od==="tod");
      ctx.restore();
    }
    for(const id of [selected,hover]) if(id>=0) {
      ctx.lineWidth=7/zoom; ctx.strokeStyle="white"; cell(id,true);
      ctx.lineWidth=4/zoom; ctx.strokeStyle="#192f39"; cell(id,true);
    }
    ctx.restore();
  }

  function initial(source,data){
    const layout=source.bike ? bikeAtlas.geometry(source,data.grid) : source.regrid ? portoAtlas.geometry(data) : source.flowGrid ? nycFlow.geometry() : data.zones ? {} : source.od==="tlc" ? nycGrid.geometry(data.grid) : source.od ? stdnTaxi.geometry(source.od) : source.nyc ? nycTaxi.geometry() : geometry(data.grid,source.crop);
    const bins=source.regrid && data.original?source.originalBins:source.bins;
    let palette=source.bike ? (source.od ? bikeAtlas.odRamps : bikeAtlas.ramps) : bins ? ramps.map((r,i)=>({...r,cuts:bins[i]})) : ramps;
    if(source.od==="bike39"){
      const cuts=source.slots===48?
        [[1,3,7,15,30,55,90],[1,2,4,8,16,30,50],[1,2,4,8,16,30,50],
          [-Infinity,-11,-3,0,1,4,12],[1,2,3,5,8,12,18]]:
        [[1,5,12,26,55,100,165],[1,3,6,15,30,55,90],[1,3,6,15,30,55,90],
          [-Infinity,-17,-5,0,1,6,18],[1,3,5,9,15,22,32]];
      palette=palette.map((r,i)=>({...r,cuts:cuts[i]}));
    }
    if(source.od==="bike38"){
      const cuts=[[1,3,8,18,40,75,125],[1,2,4,10,20,40,70],[1,2,4,10,20,40,70],
        [-Infinity,-14,-4,0,1,5,15],[1,2,4,7,10,20,35]];
      palette=palette.map((r,i)=>({...r,cuts:cuts[i]}));
    }
    if(source.od==="bike37"){
      // Hourly counts have a broader range than the half-hour DSAN grid.
      const cuts=[[1,10,30,60,120,220,360],[1,5,15,30,60,110,180],[1,5,15,30,60,110,180],
        [-Infinity,-29,-9,0,1,10,30],[1,2,4,7,12,20,30]];
      palette=palette.map((r,i)=>({...r,cuts:cuts[i]}));
    }
    if(source.od==="tod") palette.push({...stdnTaxi.ramp,cuts:[1,5,10,20,40,70,100]});
    else if(source.odPrimary) palette.push({cuts:[1,2,3,4,5,7,10],
      colors:["#85d3cb","#42b6af","#178c95","#106b80","#154568","#103753","#0e2946"]});
    else if(source.od && !source.bike) palette.push(data.zones?nycZones.ramp:stdnTaxi.ramp);
    return {layout,bike:source.bike,regrid:source.regrid,flowGrid:source.flowGrid,odPrimary:source.odPrimary,zones:data.zones,nyc:source.nyc,od:source.od,ramps:palette,mode:0,map:true,opacity:source.flowGrid ? .67 : source.bike ? .86 : .79,zoom:1,x:0,y:0,...layout.city,selected:-1,hover:-1};
  }
  function surface(container,render,source) {
    const canvas=el("canvas","taxi-map");
    canvas.width=1600; canvas.height=1024;
    container.append(canvas);
    const resize=new ResizeObserver(()=>{
      if(!container.clientWidth) return;
      const w=Math.round(canvas.height*container.clientWidth/container.clientHeight);
      if(w>0 && canvas.width!==w) {canvas.width=w; render();}
    });
    resize.observe(container);
    if(source.od==="tlc") nycGrid.loadDetail(render);
    if(source.od==="zones" && !container.closest(".taxi-mini"))nycZones.loadDetail(render);
    const atlas=source.od==="bike39" ? bikeAtlas.chiMap : source.od==="bike38" ? bikeAtlas.dcMap : source.regrid ? portoAtlas.prepare(source.regrid,render,container.closest(".taxi-mini")) : source.flowGrid ? nycFlow : source.od==="zones" ? nycZones : source.od==="tlc" ? nycGrid : source.od==="tod" ? nycTaxi : source.od ? stdnTaxi : source.nyc ? nycTaxi : null;
    const raster=atlas?.image || base;
    if(!raster.src) raster.src=atlas?.url || mapURL;
    if(!raster.complete) raster.addEventListener("load",render,{once:true});
    return canvas;
  }
  function busiestZone(frame,direction){
    return frame.reduce((best,pair,id)=>pair[direction]>frame[best][direction]?id:best,0);
  }
  function thumbnail(source){
    const root=el("div","taxi-mini metr-mini");
    const stage=el("div","taxi-view");
    root.append(stage,credit(true));
    get(source,source.sample,true).then(data=>{
      const state=initial(source,data);
      const t=data.ticks.indexOf(source.sampleTime||"08:00");
      let frame=data.flows[t];
      if(source.odPrimary || (source.bike && source.od)){
        const id=busiestZone(frame,state.zones||source.bike?1:0);
        Object.assign(state,{mode:4,selected:id});
        if(source.od==="bike39")Object.assign(state,{zoom:3.85,x:-.19,y:.43});
        else if(source.od==="bike38")Object.assign(state,{zoom:2.65,x:-.29,y:-.36});
        else if(source.od==="bike37")Object.assign(state,{zoom:2.35,x:.025,y:-.24});
        else if(source.od==="bike36")Object.assign(state,{zoom:1.65,x:.07,y:-.15});
        else if(source.bike)Object.assign(state,{zoom:2.25,x:.12,y:-.645});
        if(state.zones){
          const [x,y]=state.zones[id].center;
          Object.assign(state,{zoom:4,x:-4*x,y:-4*y});
        }
        frame=data.od(t,id,false).frame;
      }
      const render=()=>draw(canvas,frame,state);
      const canvas=surface(stage,render,source);
      render();
      const stamp=el("span","metr-stamp",data.date+" · 08:00 · "+(source.od==="tod"?say("网格 OD","Grid OD"):source.odPrimary?say("分区 OD","Zone OD"):say("总流量","Total")));
      if(source.bike)stamp.textContent=data.date+" · "+data.ticks[t]+(source.od==="bike37"||source.od==="bike38"||source.od==="bike39"?say(" · 单车 OD"," · Bike OD"):source.od?say(" · 骑行 OD"," · Bike OD"):say(" · 借还总量"," · Activity"));
      if(source.regrid)stamp.textContent=data.date+" · "+data.ticks[t]+(source.regrid==="austin"?" CDT · ":" UTC · ")+say("城区重算","City regrid");
      if((!source.bike || source.od) && (source.nyc || source.regrid || source.bike)) {stamp.style.bottom="auto";stamp.style.top="var(--s2)";}
      stage.append(stamp);
    }).catch(()=>root.replaceChildren(el("p","muted",say("预览暂不可用","Preview unavailable"))));
    return root;
  }

  function detail(source,info){
    const panel=el("section","sheet metr-panel metro-panel taxi-panel");
    const chart=el("section","sheet metro-chart taxi-chart");
    chart.hidden=true;
    const guide=el("div","metr-note metro-guide");
    const ranking=source.bike?bikeAtlas.guide(info,guide,source):source.odPrimary?el("div","metr-note od-ranking"):null;
    if(source.bike){
      panel.classList.add("bike-panel");
      if(source.od)panel.classList.add("bike-od-panel");
    } else if(source.regrid){
      panel.classList.add("stdn-panel","porto-panel");
      guide.classList.add("porto-guide");
      if(source.regrid==="porto"){
        guide.append(el("strong","",say("20 × 10 网格 · 200 格","20 × 10 grid · 200 cells")));
      } else if(source.regrid==="austin"){
        panel.classList.add("austin-panel");
        guide.append(el("strong","",say("16 × 8 网格 · 128 格","16 × 8 grid · 128 cells")));
      }
    } else if(source.od==="tod"){
      panel.classList.add("stdn-panel","tod-panel");
      ranking.hidden=true;
      info.append(ranking);
      guide.append(el("strong","",say("15 × 5 网格 · 75 格","15 × 5 grid · 75 cells")),
        el("small","",say("选择网格，切换去向或来源。箭头最多标出 5 个主要跨格方向，不代表行驶路线。总行程含同格行程，起讫量为出发与到达之和。",
          "Select a cell to explore destinations or origins. Arrows mark up to five leading links, not driven routes. Totals include trips within the cell. Both adds departures and arrivals.")),
        el("small","",say("原始数据没有网格经纬度。曼哈顿底图为近似对齐，切换至纯网格可核对原始行列和数值。",
          "The source has no cell coordinates. Manhattan is approximately aligned. Grid view preserves the original row and column indices.")));
    } else if(ranking){
      panel.classList.add("stdn-panel","tlc-panel","zone-panel");
      guide.append(el("strong","",say("跨区行程 · 起点与终点","Inter-zone trips · OD")),
        el("small","",say("点击分区，切换去向或来源。箭头连接最多 5 个主要分区，不代表实际行驶路线。",
          "Select a zone and switch between destinations and origins. Arrows show up to five links, not driven routes.")),
        el("small","",say("仅统计在同一时段内上下车的跨区行程。6 月 30 日的 23 时记录并入 22 时。",
          "Only trips between zones within one time slot are counted. June 30’s 23:00 trips are grouped into 22:00.")));
      ranking.hidden=true;
      info.append(ranking);
    } else if(source.od==="zones"){
      panel.classList.add("stdn-panel","tlc-panel","zone-panel");
      guide.append(el("strong","",say("纽约出租车分区 · 263 区","NYC taxi zones · 263 areas")),
        el("small","",say("按原始分区边界绘制。点击地图或从下方列表选择分区，查看全天流入和流出变化。",
          "Mapped from source boundaries. Select a zone on the map or in the list to see hourly flows.")),
        el("small","",say("仅统计跨区行程。流出按上车时间统计，流入按下车时间统计。分区 OD 的箭头标出最多 5 条主要联系。",
          "Inter-zone trips only. Outflow uses pickup time and inflow uses drop-off time. OD arrows show up to five leading links.")),
        el("small","",say("转换脚本将 3 月 31 日 23 时的记录并入 22 时，最后一小时保留原表零值。",
          "The conversion groups March 31’s 23:00 records into 22:00. The last hour retains its original zero.")));
    } else if(source.od==="tlc"){
      panel.classList.add("stdn-panel","tlc-panel");
      guide.append(el("strong","",say("10 × 20 网格 · 200 格","10 × 20 grid · 200 cells")),
        el("small","",say("按原始网格经纬度绘制。默认聚焦纽约城区，选择「全域」可查看全部网格。",
          "Mapped from source polygons. The city view focuses on New York. Full extent shows all cells.")),
        el("small","",say("仅统计跨格行程。按到达小时为起点记一次流出、终点记一次流入。网格 OD 来自纽约绿车行程记录。",
          "Green taxi trips crossing cells count once at the origin and once at the destination, both by arrival hour. OD uses the original trip records.")),
        el("small","",say("转换脚本将 3 月 31 日 23 时的行程并入 22 时，最后一小时保留原表的零值。",
          "The conversion groups March 31’s 23:00 trips into 22:00. The last hour retains its original zero.")));
    } else if(source.od) {
      panel.classList.add("stdn-panel");
      const dsan=source.od==="dsan";
      guide.append(el("strong","",dsan ? say("16 × 12 网格 · 192 格","16 × 12 grid · 192 cells") :
          say("10 × 20 网格 · 200 格","10 × 20 grid · 200 cells")),
        el("small","",dsan ? say("每 30 分钟统计一次。总量为流入与流出次数之和，净流入量为流入次数减去流出次数。",
          "Half-hour counts. Total adds inflow and outflow. Net subtracts outflow from inflow.") :
          say("总量为出发与到达次数之和，净出发量为两者之差。每 30 分钟统计一次。",
          "Half-hour counts. Total adds departures and arrivals. Net subtracts arrivals from departures.")),
        el("small","",dsan ? say("网格 OD 来自 DSAN 原始数据，按出发时段统计。选择网格查看去向或来源，箭头标出最多 5 条主要联系。",
          "OD uses the original DSAN transitions by departure time. Select a cell for its destinations or origins. Arrows highlight up to five links.") :
          say("选择网格 OD，点击网格查看去向或来源。按出发时段汇总，箭头标出最频繁的 5 条跨格联系。OD 记录与进出量分开统计。",
          "In OD mode, select a cell to see trips to or from it by departure time. Arrows show up to five leading links. OD counts are separate from volumes.")),
        el("small","",say("原始数据未提供经纬度。底图参考历史行程近似对齐，纯网格保留原始行列。",
          "Cell coordinates are unavailable. Map alignment uses historical trips and is approximate. Grid view keeps the original axes.")));
    } else if(source.flowGrid){
      panel.classList.add("stdn-panel","tlc-panel");
      guide.append(el("strong","",say("16 × 8 网格 · 128 格","16 × 8 grid · 128 cells")),
        el("small","",say("总量为流入与流出之和，净流入为两者之差。点击网格查看逐小时变化。",
          "Total adds inflow and outflow. Net is inflow minus outflow. Select a cell for its hourly profile.")),
        el("small","",say("原始数据未提供网格坐标，地图按历史行程近似对齐。每格颜色表示整格统计值，不代表格内各处的流量。切换至「纯网格」查看全部数值。",
          "Cell boundaries are estimated from historical trips. Color represents a whole cell, not individual locations. Grid view shows all values.")),
        el("small","",say("转换脚本仅保留时间戳唯一的记录，共 264 个完整日期。缺失时段未插值。",
          "Only unique timestamps are retained: 264 complete days, without interpolation.")));
    } else if(source.nyc) {
      guide.append(el("strong","",say("15 × 5 网格 · 75 格","15 × 5 grid · 75 cells")),
        el("small","",say("每半小时统计一次。总量为上车与下车次数之和，净上车量为上车次数减去下车次数。",
          "Half-hour counts. Total adds pickups and drop-offs. Net subtracts drop-offs from pickups.")),
        el("small","",say("原始数据未提供网格经纬度。地图参考曼哈顿街区走向和历史行程坐标近似对齐。切换到纯网格可查看原始行列和数值。",
          "The source has no cell coordinates. Approximate alignment uses Manhattan streets and historical trip coordinates. Grid view shows the original rows, columns and counts.")));
    } else if(source.crop) {
      guide.append(el("strong","",say("32 × 32 网格 · 1,024 格","32 × 32 grid · 1,024 cells")),
        el("small","",say("按网格经纬度绘制。悬停或点击网格可查看中心坐标和每小时的流入、流出次数。",
          "Georeferenced grid. Hover or select a cell for its center coordinates and hourly flows.")),
        el("small","",source.coverage ? say(...source.coverage) : say("每月选取一个样本日，避开全域流量为零的时段。","One sample day per month, excluding days with all-zero hours.")));
    } else guide.append(el("strong","",say("32 × 32 网格 · 1,024 格","32 × 32 grid · 1,024 cells")),
      el("small","",say("流量指跨网格的进出次数，不是乘客上下车人数。每个时段选取一个完整的周三回放。","Counts are grid crossings, not passenger pickups or drop-offs. One complete Wednesday per period.")),
      el("small","",say("原始数据未提供网格经纬度。北京底图按环路近似配准，仅供参照。","The source has no cell coordinates. Alignment to Beijing’s ring roads is approximate.")));
    const calendar=source.flowGrid?el("div","metr-note flow-calendar"):null;
    if(calendar)info.append(calendar);
    info.append(guide);
    function load(){
      panel.replaceChildren(el("p","muted",source.od==="zones"?say("正在加载分区流量…","Loading zone flows…"):say("正在加载网格流量…","Loading grid flows…")));
      get(source).then(data=>{
        chart.hidden=false;
        if(data.grid && !source.regrid){
          const {lon,lat}=data.grid;
          const isWest=lon[0]<0;
          const facts=info.querySelector(".viz-facts");
          for(const [label,low,high,unit] of [
            [say("经度范围","Longitude"),Math.abs(lon[0]),Math.abs(lon.at(-1)),isWest?"°W":"°E"],
            [say("纬度范围","Latitude"),Math.min(...lat),Math.max(...lat),"°N"]
          ]){
            const row=el("div");
            row.append(el("dt","",label),el("dd","",low+unit+" – "+high+unit));
            facts.append(row);
          }
        }
        render(panel,chart,data,source,ranking,calendar);
      }).catch(err=>{
        console.error(err);
        panel.replaceChildren(button(say("重新加载流量","Reload flows"),load));
      });
    }
    load();
    return {panel,chart};
  }

  function render(panel,chart,data,source,ranking,calendar){
    let layersForDay=data.layers;
    const rank=ranking?(source.bike?bikeAtlas.ranking:nycZones.ranking)(ranking,say,cellName,id=>{
      select(id);
      if(state.zoom>1)zoom(1);
    },id=>{state.hover=id;paint();}):null;
    const state=initial(source,data);
    const {nyc,regrid}=source, tod=source.od==="tod", stdn=source.od==="stdn", tlc=source.od==="tlc";
    const departures=(stdn && !source.bike) || tod;
    const zones=state.zones;
    const bikeOD=source.bike && !!source.od, bike37=source.od==="bike37", dc=source.od==="bike38", chi=source.od==="bike39";
    const geoBike=bike37 || dc || chi;
    const cityView=tlc || source.flowGrid || bikeOD;
    const flow=source.bike || regrid || source.flowGrid || source.od==="dsan" || tlc || !!zones;
    const cols=zones?0:state.layout.plain.xs.length-1, rows=zones?0:state.layout.plain.ys.length-1;
    const inLabel=source.bike&&!geoBike?say("还车 ","Returns "):flow?say("流入 ","Inflow "):departures?say("出发 ","Departures "):nyc?say("上车 ","Pickups "):say("流入 ","Inflow ");
    const outLabel=source.bike&&!geoBike?say("借车 ","Rentals "):flow?say("流出 ","Outflow "):departures?say("到达 ","Arrivals "):nyc?say("下车 ","Drop-offs "):say("流出 ","Outflow ");
    // Labels stay in the archive's row convention.
    function cellName(id) {
      if(zones) return id<0?say("全部分区","All zones"):(id+1)+" · "+zones[id].name;
      if(regrid){
        const scope=data.original?say("原始全域","Original"):say("城区重算","City regrid");
        return id<0?scope:scope+" · "+say("网格 ","Cell ")+"("+Math.floor(id/cols)+", "+id%cols+")";
      }
      if(id<0) return say("全部网格","All cells");
      const row=Math.floor(id/cols);
      const original=data.grid?.rowIds?.[row] ?? row;
      return say("网格 ","Cell ")+"("+original+", "+id%cols+")";
    }
    let last=data.ticks.length-1;
    let peaks=["08:00","12:00","18:00"].map(time=>data.ticks.indexOf(time));
    let t=source.sampleTime?data.ticks.indexOf(source.sampleTime):peaks[0],timer,drag;
    const head=el("div","metr-head"), title=el("div");
    const dates=el((nyc||regrid||dc||chi)&&!calendar?"input":"select","metr-select taxi-days");
    dates.setAttribute("aria-label",say("回放日期","Sample date"));
    const updateCalendar=calendar?nycFlow.calendarControls(calendar,dates,data.days,say):null;
    if((nyc||regrid||dc||chi)&&!calendar) {
      dates.type="date";dates.min=source.start||"2014-01-01";dates.max=source.end||"2014-12-31";
    } else if(!calendar)source.days.forEach(day=>dates.add(new Option(day,day)));
    dates.value=data.date;
    title.append(el("h2","",chi?say("芝加哥共享单车 OD","Chicago bike OD"):dc?say("华盛顿特区共享单车 OD","DC bike OD"):bikeOD?say("纽约共享单车 OD","NYC bike OD"):source.bike?say("纽约共享单车","New York bike sharing"):regrid==="austin"?say("奥斯汀网约车网格流量","Austin ride-hailing flows"):regrid?say("波尔图出租车网格流量","Porto taxi flows"):tod?say("纽约出租车网格 OD","NYC taxi grid OD"):source.odPrimary?say("纽约出租车分区 OD","NYC taxi zone OD"):zones?say("纽约出租车分区进出量","NYC taxi zone flows"):(source.od||source.flowGrid)?say("纽约出租车网格流量","NYC taxi flows"):nyc?say("纽约出租车上下车量","NYC taxi activity"):say("北京出租车网格流量","Beijing taxi flows")),dates);
    const interval=chi?el("select","metr-select bike-interval"):null;
    if(interval){
      interval.setAttribute("aria-label",say("采样间隔","Sampling interval"));
      interval.style.fontSize="var(--caption)";
      interval.style.height="2rem";
      for(const m of [30,60]) interval.add(new Option(m+say(" 分钟"," min"),m));
      title.append(interval);
    }
    const enlarge=button(say("放大地图","Enlarge"),toggleSize,"metr-enlarge");
    enlarge.append(icon("external"));
    head.append(title,enlarge);
    const alert=el("p","muted");
    alert.hidden=true; alert.setAttribute("role","status");
    dates.onchange=async()=>{
      stop();
      if(!dates.value || !dates.validity.valid){dates.value=data.date;return;}
      dates.disabled=true; alert.hidden=true;
      if(interval)interval.disabled=true;
      try {
        const target=chi ? {...source,slots:1440/+interval.value,folder:"bikechi/"+interval.value} : source;
        const next=await get(target,dates.value);
        const switching=chi && target.slots!==source.slots;
        if(switching){
          stop();
          // Retain the containing time bucket, selected cell, OD direction and map viewport.
          t=Math.floor(t*target.slots/source.slots);
          source=target;
        }
        layersForDay=next.layers;
        data=regrid?layersForDay[+data.original]:next;
        if(switching){
          peaks=["08:00","12:00","18:00"].map(time=>data.ticks.indexOf(time));
          state.ramps=initial(source,data).ramps;
          const comparing=chart.querySelector(".bike-tabs button:last-child").getAttribute("aria-pressed")==="true";
          chart.replaceChildren();
          plot=buildPlot();
          if(comparing)chart.querySelector(".bike-tabs button:last-child").click();
          legend();
        }
        if(last!==data.ticks.length-1){
          last=data.ticks.length-1;
          t=Math.min(t,last);
          setRuler();
          chart.querySelector(".metro-plot").setAttribute("aria-valuemax",last);
        }
        update();
      }
      catch {dates.value=data.date; alert.textContent=say("该日期加载失败，请重试。","Could not load this date. Retry."); alert.hidden=false;}
      finally {
        dates.disabled=false;
        if(interval){interval.disabled=false;interval.value=String(1440/source.slots);}
      }
    };
    if(interval)interval.onchange=dates.onchange;
    const presets=el("div","metr-presets"), hour=el("div","metr-hour");
    const clock=el("strong","metr-time"), incoming=el("span","metro-in"), outgoing=el("span","metro-out");
    hour.append(clock,incoming,outgoing);
    if(source.odPrimary)outgoing.hidden=true;
    const choices=el("div","metr-choices");
    const buttons=[say("早高峰","Morning"),say("午间","Midday"),say("晚高峰","Evening")].map((v,i)=>button(v,()=>seek(peaks[i])));
    choices.append(...buttons);presets.append(hour,choices);
    const toolbar=el("div","metro-toolbar"), modes=el("div","metro-modes"), layers=el("div","metro-modes taxi-layers");
    const labels=geoBike ? [say("进出总量","Activity"),say("流入","Inflow"),say("流出","Outflow"),say("净流入","Net flow")] :
      source.bike ? [say("借还总量","Activity"),say("还车","Returns"),say("借车","Rentals"),say("净流入","Net flow")] : flow ? [say("总量","Total"),say("流入","Inflow"),say("流出","Outflow"),say("净流入","Net"),zones?say("分区 OD","OD"):say("网格 OD","OD")] :
      departures ? [say("总量","Total"),say("出发","Depart"),say("到达","Arrive"),say("净出发","Net"),say("网格 OD","OD")] :
      nyc ? [say("总量","Total"),say("上车","Pickups"),say("下车","Drop-offs"),say("净上车","Net")] :
      [say("总流量","Total"),say("流入","Inflow"),say("流出","Outflow"),say("净流入","Net")];
    if(bikeOD)labels.push(geoBike?say("单车 OD","Bike OD"):say("骑行 OD","Bike OD"));
    if(source.flowGrid || regrid)labels.pop();
    if(source.odPrimary)labels[0]=tod?say("起讫量","Both"):say("进出量","In + out");
    const switches=labels.map((v,i)=>button(v,()=>{
      state.mode=i;
      legend();
      if(i===4 && state.selected<0){
        const frame=data.flows[t];
        const outIndex=flow?1:0;
        const direction=state.reverse?1-outIndex:outIndex;
        const busiest=busiestZone(frame,direction);
        select(busiest);
        if(zones)zoom(4/state.zoom);
        else if(state.zoom>1 && !bikeOD)zoom(1);
      } else if(zones && i===4)zoom(4/state.zoom);
      else paint();
    }));
    modes.append(...switches);
    const mapBtn=button(regrid?say("城区重算","City regrid"):zones?say("纽约全景","City"):chi?say("芝加哥城区","City"):dc?say("华盛顿城区","City"):cityView?say("纽约城区","City"):nyc?say("纽约底图","New York"):say("北京底图","Beijing"),()=>changeLayer(true));
    const plainBtn=button(zones?say("纯分区","Zones"):say("纯网格","Grid"),()=>changeLayer(false));
    const overview=regrid?button(say("原始全域","Original"),()=>changeLayer(true,true)):cityView?button(say("全域","Full extent"),()=>changeLayer(true,true)):null;
    const district=zones?button(say("曼哈顿","Manhattan"),()=>changeLayer(true,true)):null;
    layers.append(mapBtn);
    if(district) layers.append(district);
    if(overview)layers.append(overview);
    layers.append(plainBtn);
    toolbar.append(modes);
    if(regrid!=="porto" && regrid!=="austin")toolbar.append(layers);

    const stage=el("div","metro-stage");
    const view=el("div","taxi-view");
    const canvas=surface(view,paint,source);
    canvas.tabIndex=0;
    canvas.setAttribute("aria-label",zones?say("选择分区，方向键移动，按 Esc 清除","Select a zone, arrow keys to move, Esc to clear"):say("选择网格，方向键移动，按 Esc 清除","Select a cell, use arrow keys to move, Esc to clear"));
    const tip=el("div","metr-tip metro-tip");
    tip.hidden=true;
    const tools=el("div","metr-tools");
    const plus=button("+",()=>zoom(2)),minus=button("−",()=>zoom(.5));
    plus.setAttribute("aria-label",say("放大","Zoom in"));minus.setAttribute("aria-label",say("缩小","Zoom out"));
    tools.append(plus,minus,button(say("复位","Reset"),reset));
    const flag=el("span","taxi-flag",dc||chi?"":source.bike?say("纽约 · 网格近似对齐","NYC · Estimated grid"):zones?say("纽约 · 出租车分区","NYC · Taxi zones"):tlc?say("纽约 · 经纬度网格","NYC · Geo grid"):(source.od||source.flowGrid)?say("纽约 · 近似对齐","NYC · Approximate"):nyc?say("曼哈顿 · 近似对齐","Manhattan · Approximate"):data.grid ? say("北京 · 经纬度网格","Beijing · Geo grid") : say("北京","Beijing"));
    const zero=el("span","taxi-zero",zones?say("此时段全部分区流量为 0","All zones are zero at this hour"):say("此时段全部网格流量为 0","All cells are zero at this hour"));
    zero.hidden=true;
    view.append(flag,tools,zero,tip);
    const strip=el("div","taxi-key"),scale=el("div","taxi-scale");
    const opacity=el("input","metr-range");
    opacity.type="range";opacity.min=0;opacity.max=100;opacity.value=Math.round(state.opacity*100);
    opacity.oninput=()=>{state.opacity=+opacity.value/100; paint();};
    const alpha=el("label","taxi-alpha",say("不透明度","Opacity"));
    alpha.append(opacity);
    strip.append(scale,alpha);
    const od=source.od ? stdnTaxi.controls(state,paint,say) : null;
    if(od) stage.append(od.root);
    stage.append(view,strip);

    const timeline=el("div","metr-timeline"),track=el("div","metr-track");
    const slider=el("input","metr-range");
    slider.type="range";slider.min=0;slider.max=last;
    slider.setAttribute("aria-label",say("回放时间","Replay time"));
    slider.oninput=()=>seek(+slider.value);
    const ruler=el("div","metr-ruler");
    function setRuler(){
      slider.max=last;
      ruler.replaceChildren();
      for(const i of [0,...[6,12,18].map(h=>h*(source.slots||data.ticks.length)/24),last]){
        const tick=el("span","",data.ticks[i]);
        if(i>0&&i<last){tick.className="metr-tick";tick.style.left=i*100/last+"%";}
        ruler.append(tick);
      }
    }
    setRuler();
    const play=button("",()=>{
      if(timer) return stop();
      play.textContent=say("暂停","Pause");
      timer=setInterval(()=>{
        if(!panel.isConnected || byId("visualization").hidden || document.hidden) return stop();
        t=(t+1)%data.ticks.length;update();
      },620);
    },"metr-play");
    track.append(slider,ruler);timeline.append(play,track);
    const footer=el("div","metr-foot");
    const focus=button("",()=>select(-1),"taxi-focus");
    const picker=zones?nycZones.picker(zones,say,id=>{
      select(id);
      if(id<0) changeLayer(true);
      else zoom(4/state.zoom);
    }):null;
    footer.append(picker||focus,credit(false));
    panel.replaceChildren(head,alert,presets,toolbar,stage,timeline,footer);
    // On narrow screens move the zoom controls outside the data area.
    new ResizeObserver(()=>{
      const compact=view.clientWidth<560;
      const parent=compact ? toolbar : view;
      if(tools.parentNode!==parent) {
        tools.className=compact?"metro-tools":"metr-tools";
        parent.append(tools);
      }
      const labelParent=compact ? footer : view;
      if(flag.parentNode!==labelParent) labelParent.append(flag);
    }).observe(view);
    const buildPlot=()=>(source.bike?bikeAtlas.trends:metroAtlas.trends)(chart,data,seek,()=>select(-1),{
      back:cellName(-1),name:cellName,suffix:say(" · 全天流量变化"," · Daily flows"),
      incoming:inLabel,outgoing:outLabel,seek:say("拖动选择时间","Choose time")
    });
    let plot=buildPlot();
    const note=el("small","muted",say("全部网格逐时汇总后，流入和流出相等，两条曲线重合。选择单格可对比差异。",
      "Across all cells the two curves coincide. Select a cell to compare inflow and outflow."));
    if(tod)note.textContent=say("每次行程各计一次出发与到达，全部网格的两条曲线重合。选择单格可查看差异。",
      "Each trip has one origin and one destination. Select a cell to compare departures with arrivals.");
    else if(source.odPrimary)note.textContent=say("每次跨区行程对应一次流出和一次流入，全市两条曲线重合。选择分区可对比差异。",
      "Every trip has one origin and one destination. Citywide totals coincide. Select a zone to compare flows.");
    if(regrid==="austin")note.textContent=say("每次跨格移动在同一小时计一次流出和一次流入，因此汇总曲线重合。点击网格可对比差异。",
      "Each crossing counts an exit and an entry in the same hour, so totals coincide. Select a cell to compare flows.");
    else if(regrid)note.textContent=say("每次跨格移动同时涉及流出与流入，汇总曲线通常接近。点击单格可对比差异。",
      "Each crossing has an exit and an entry, so totals tend to overlap. Select a cell to compare its flows.");
    if(bike37)note.textContent=say("每次跨格移动同时计入流入和流出，全市两条日曲线重合。选择单格可对比差异。","Citywide daily curves coincide because each crossing counts on both sides. Select one cell to compare.");
    if(bike37)chart.querySelector(".bike-series").append(note);
    else if(!source.bike)chart.append(note);
    function legend(){
      switches.forEach((b,i)=>b.setAttribute("aria-pressed",String(i===state.mode)));
      if(chi)flag.textContent=state.mode===3?say("橙色净流出 · 青色净流入","Orange: loss · Teal: gain"):say("芝加哥 · 经纬度网格","Chicago · Geo grid");
      else if(dc)flag.textContent=state.mode===3?say("橙色净流出 · 青色净流入","Orange: loss · Teal: gain"):say("华盛顿特区 · 经纬度网格","Washington, DC · Geo grid");
      else if(bike37)flag.textContent=state.mode===3?say("橙色净流出 · 青色净流入","Orange: loss · Teal: gain"):say("纽约 · 经纬度网格","NYC · Geo grid");
      else if(source.bike)flag.textContent=state.mode===4?say("按出发时段 · 网格近似对齐","Departure slot · Estimated grid"):state.mode===3?
        say("橙色净流出 · 青色净流入 · 网格近似对齐","Orange: loss · Teal: gain · Estimated grid"):
        say("纽约 · 网格近似对齐","NYC · Estimated grid");
      scale.replaceChildren();
      const {cuts,colors}=state.ramps[state.mode];
      colors.forEach((color,i)=>{
        const item=el("span"),bar=el("i");
        bar.style.background=color;
        const low=cuts[i],high=cuts[i+1];
        const range=i===0 && state.mode===3 ? "≤"+(cuts[1]-1) : i===6 ? low+"+" : low===high-1 ? String(low) : low+"–"+(high-1);
        item.title=range;
        item.append(bar,el("span","",state.mode===3 ? (i===0 ? range : i===6 ? "≥"+low : (low>0?"+":"")+low) : i===6 ? low+"+" : String(low)));
        scale.append(item);
      });
    }
    function changeLayer(map,full=false){
      if(regrid){
        const original=map?full:data.original;
        const changed=original!==data.original;
        data=layersForDay[+original];
        const {layout,ramps}=initial(source,data);
        Object.assign(state,{layout,ramps,map,x:0,y:0,zoom:1,hover:-1});
        const title=original?say("原始全域","Original"):say("城区重算","City regrid");
        flag.textContent=title+(regrid==="austin"?" · CDT":" · UTC");
        mapBtn.setAttribute("aria-pressed",String(map&&!original));
        overview.setAttribute("aria-pressed",String(map&&original));
        plainBtn.setAttribute("aria-pressed",String(!map));
        syncZoom();legend();select(changed?-1:state.selected);
        return;
      }
      state.map=map; flag.hidden=!map;
      if(zones){
        const [x,y]=nycZones.manhattan;
        state.hover=-1;
        Object.assign(state,full?{x:-2*x,y:-2*y,zoom:2}:{x:0,y:0,zoom:1});
        district.setAttribute("aria-pressed",String(full));
        syncZoom();
      } else if(cityView){
        state.hover=-1;
        Object.assign(state,map&&!full ? state.layout.city : {x:0,y:0,zoom:1});
        syncZoom();
      } else if(nyc && state.zoom>1) zoom(1);
      mapBtn.setAttribute("aria-pressed",String(map&&!full));
      plainBtn.setAttribute("aria-pressed",String(!map));
      paint();
    }
    function stop(){ clearInterval(timer); timer=null; play.textContent=say("播放","Play"); }
    function seek(index){stop();t=index;update();}
    function select(id){
      if(id<0 && state.mode===4){state.mode=0;legend();}
      state.selected=id; state.hover=-1;
      focus.textContent=id<0 ? say("点击网格查看全天变化","Select a cell for its daily profile") : cellName(id)+say("  ·  清除 ×","  ·  Clear ×");
      focus.disabled=id<0;
      if(picker) picker.value=String(id);
      update();
    }
    function update(){
      if(updateCalendar)updateCalendar(data.date);
      const [a,b]=data.totals[t];
      zero.hidden=a+b!==0;
      clock.textContent=data.ticks[t];
      incoming.textContent=tod?say("总行程 "+fmt(a)+" 次","Trips "+fmt(a)):source.odPrimary?say("全市跨区行程 "+fmt(a)+" 次","Citywide trips "+fmt(a)):inLabel+fmt(a);
      outgoing.textContent=outLabel+fmt(b);
      buttons.forEach((button,i)=>button.setAttribute("aria-pressed",String(t===peaks[i])));
      slider.value=t;slider.setAttribute("aria-valuetext",data.ticks[t]);
      plot(t,state.selected,data);
      note.hidden=state.selected>=0 || (!bike37 && !regrid && ((nyc&&!tlc&&!source.odPrimary) || !data.totals.every(([a,b])=>a===b)));
      paint();
    }
    function paint(){
      const frame=od ? od.update(data,t,cellName) : data.flows[t];
      if(chi && state.mode===4)flag.textContent=state.reverse?say("按到达时段 · 当地时间","Arrivals · Local time"):say("按出发时段 · 当地时间","Departures · Local time");
      if(dc && state.mode===4)flag.textContent=state.reverse?say("按到达小时 · 当地时间","Arrival hour · Local time"):say("按出发小时 · 当地时间","Departure hour · Local time");
      if(rank)rank(state,data,t,frame);
      draw(canvas,frame,state);
      const id=state.hover>=0 || state.mode===4 ? state.hover : state.selected;
      tip.hidden=true;
      if(id<0) return;
      const h=view.clientHeight, w=view.clientWidth;
      const [gw,gh]=gridSize(state,w,h),[cx,cy]=center(state,id);
      const x=w/2+gw*(state.x+cx*state.zoom);
      const y=h/2+gh*(state.y+cy*state.zoom);
      if(x<0||y<0||x>w||y>h) return;
      const [a,b]=data.flows[t][id];
      tip.replaceChildren(el("strong","",cellName(id)+" · "+data.ticks[t]),
        el("span","",(nyc?inLabel:say("流入 ","In "))+fmt(a)+(nyc?"  ·  "+outLabel:say("  ·  流出 ","  ·  Out "))+fmt(b)),
        el("span","",say("总流量 ","Total ")+fmt(a+b)+(departures?say("  ·  净出发 ","  ·  Net "):nyc&&!flow?say("  ·  净上车 ","  ·  Net "):say("  ·  净流入 ","  ·  Net "))+(a>b?"+":"")+fmt(a-b)));
      if(state.mode===4){
        const count=frame[id][0],route=state.reverse?[id,state.selected]:[state.selected,id];
        tip.replaceChildren(el("strong","",data.ticks[t]+" · OD "+fmt(count)+say(" 次"," trips")),
          el("span","",route.map(cellName).join(" → ")));
      }
      if(zones && state.mode!==4){
        tip.firstChild.textContent=cellName(id);
        tip.firstChild.after(el("span","",nycZones.borough(zones[id].borough,say)+" · "+data.ticks[t]));
      }
      if(data.grid){
        const {lon,lat}=data.grid,c=id%cols,r=Math.floor(id/cols);
        const lng=Math.abs((lon[c]+lon[c+1])/2).toFixed(5);
        const latitude=((lat[r]+lat[r+1])/2).toFixed(5);
        tip.append(el("span","",say("中心 ","Center ")+lng+(lon[c]<0?"°W · ":"°E · ")+latitude+"°N"));
      }
      tip.hidden=false;
      tip.style.left=Math.max(3,Math.min(w-tip.offsetWidth-3,x-tip.offsetWidth/2))+"px";
      const gap=zones?14:gh*state.zoom/(tlc||regrid?rows:nyc?22:64)+6;
      tip.style.top=Math.max(3,Math.min(h-tip.offsetHeight-3,y>tip.offsetHeight+gap?y-gap-tip.offsetHeight:y+gap))+"px";
    }

    function move(x,y){
      const limit=(state.zoom-1)/2;
      state.x=Math.max(-limit,Math.min(limit,x));
      state.y=Math.max(-limit,Math.min(limit,y));
      paint();
    }
    function syncZoom(){
      plus.disabled=state.zoom===(tlc&&state.map?8:4);minus.disabled=state.zoom===1;
      canvas.classList.toggle("zoomed",state.zoom>1);
      if(zones && state.zoom!==1)mapBtn.setAttribute("aria-pressed","false");
      if(cityView){
        overview.setAttribute("aria-pressed",String(state.map&&state.zoom===1));
        mapBtn.setAttribute("aria-pressed",String(state.map&&state.zoom>1));
      }
    }
    function zoom(by){
      const id=state.selected;
      state.zoom=Math.min(tlc&&state.map?8:4,Math.max(1,state.zoom*by));
      state.hover=-1;
      syncZoom();
      if(id<0) move(state.x*by,state.y*by);
      else {const [cx,cy]=center(state,id);move(-cx*state.zoom,-cy*state.zoom);}
    }
    function reset(){select(-1);if(zones)changeLayer(true);else if(regrid)changeLayer(state.map,data.original);else if(cityView)changeLayer(state.map);else zoom(.25);}
    function hit(e){
      const r=canvas.getBoundingClientRect();
      const [gw,gh]=gridSize(state,r.width,r.height);
      const x=((e.clientX-r.left-r.width/2)/gw-state.x)/state.zoom;
      const y=((e.clientY-r.top-r.height/2)/gh-state.y)/state.zoom;
      if(zones) return nycZones.hit(zones,x,y);
      const {xs,ys,angle=0,flipRows}=state.map ? state.layout.map : state.layout.plain;
      const [u,v]=rotate(x,y,-angle);
      const col=xs.findIndex(edge=>edge>u+.5)-1;
      const row=ys.findIndex(edge=>edge>v+.5)-1;
      return row<0||row>=rows||col<0||col>=cols ? -1 : (flipRows?rows-1-row:row)*cols+col;
    }
    canvas.onpointerdown=e=>{
      if(e.button!==0)return;
      drag={x:e.clientX,y:e.clientY,left:state.x,top:state.y,id:hit(e)};
      canvas.setPointerCapture(e.pointerId);
    };
    canvas.onpointermove=e=>{
      if(drag){
        const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
        if(Math.hypot(dx,dy)>5)drag.moved=true;
        if(drag.moved && state.zoom>1){
          state.hover=-1;
          const [gw,gh]=gridSize(state,view.clientWidth,view.clientHeight);
          move(drag.left+dx/gw,drag.top+dy/gh);
        }
      } else if(e.pointerType==="mouse"){
        const id=hit(e);
        if(id!==state.hover){state.hover=id;paint();}
      }
    };
    canvas.onpointerup=()=>{if(drag&&!drag.moved) select(drag.id===state.selected?-1:drag.id);drag=null;};
    canvas.onpointercancel=()=>{drag=null;};
    canvas.onpointerleave=()=>{state.hover=-1;paint();};
    canvas.onkeydown=e=>{
      if(e.key==="Escape") return select(-1);
      if(zones){
        if(!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key))return;
        e.preventDefault();
        const delta=e.key==="ArrowUp"||e.key==="ArrowLeft"?-1:1;
        select(state.selected<0?0:Math.max(0,Math.min(zones.length-1,state.selected+delta)));
        if(state.zoom>1) zoom(1);
        return;
      }
      const keys=stdn && state.map ? {ArrowLeft:-cols,ArrowRight:cols,ArrowUp:1,ArrowDown:-1} :
        {ArrowLeft:-1,ArrowRight:1,ArrowUp:(tlc||regrid||tod||geoBike)&&state.map?cols:-cols,ArrowDown:(tlc||regrid||tod||geoBike)&&state.map?-cols:cols};
      const id=state.selected, delta=keys[e.key];
      if(!delta)return;
      e.preventDefault();
      if(id>=0 && ((delta===1&&id%cols===cols-1)||(delta===-1&&id%cols===0)))return;
      if(id>=0 && (id+delta<0 || id+delta>=rows*cols))return;
      select(id<0?Math.floor(rows/2)*cols+Math.floor(cols/2):id+delta);
      if(state.zoom>1) zoom(1);
    };
    function toggleSize(){
      const current=panel.closest("dialog");
      if(current)return current.close();
      const dialog=el("dialog","metr-modal taxi-modal");
      dialog.setAttribute("aria-label",title.firstChild.textContent);
      const marker=document.createComment("taxi");
      panel.before(marker);
      byId("visualization").append(dialog);dialog.append(panel);
      enlarge.textContent=say("关闭","Close");
      const close=()=>dialog.close();
      window.addEventListener("popstate",close);
      dialog.onclose=()=>{
        window.removeEventListener("popstate",close);
        marker.replaceWith(panel);dialog.remove();
        enlarge.replaceChildren(say("放大地图","Enlarge"),icon("external"));
        enlarge.focus({preventScroll:true});paint();
      };
      dialog.showModal();
    }
    new ResizeObserver(paint).observe(view);
    minus.disabled=true;
    legend();stop();changeLayer(true);
    if(source.odPrimary || bikeOD)switches[4].click();
    else select(-1);
  }
  return {thumbnail,detail,credit};
})();



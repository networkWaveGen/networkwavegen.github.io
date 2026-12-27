"use strict";
// Gowalla & Brightkite | monthly aggregate atlas. Coordinates and transitions are never tied to IDs here.
const gowallaAtlas=(()=>{
  const say=(a,b)=>document.documentElement.lang==="en"?b:a;
  const fmt=n=>n.toLocaleString("en-US");
  const title=row=>say(row[0],row[1]);
  const box=(cls,...kids)=>{const a=el("div",cls);a.append(...kids);return a;};
  function btn(label,fn,cls="metr-btn"){
    const b=el("button",cls,label);b.type="button";b.onclick=fn;return b;
  }
  function choices(names,fn){
    return box("metr-choices",...names.map((v,i)=>btn(v,()=>fn(i))));
  }
  function active(node,k){Array.from(node.children).forEach((b,i)=>b.setAttribute("aria-pressed",i===k));}
  function select(name,names,fn){
    const s=el("select","metr-select");s.setAttribute("aria-label",name);
    names.forEach((v,i)=>s.add(new Option(v,i)));s.onchange=()=>fn(+s.value);return s;
  }
  // Only the three cartographic layers are common. Scope all observations,
  // rankings, transitions and city tiles to the dataset, including in the cache.
  const cache=new Map(), shared=new Set(["land.bin","detail.bin","lines.bin"]);
  const loader=source=>file=>{
    const url="./static/"+(shared.has(file)?"gowalla":source.key)+"/"+file;
    if(!cache.has(url)){
      cache.set(url,fetch(url).then(async res=>{
        if(!res.ok)throw Error(url+" "+res.status);
        if(file.endsWith(".json"))return res.json();
        const data=new Response(res.body.pipeThrough(new DecompressionStream("gzip")));
        return file.startsWith("grid")?new Int32Array(await data.arrayBuffer()):data.json();
      }).catch(e=>{cache.delete(url);throw e;}));
    }
    return cache.get(url);
  };
  const W=1080,H=582,rad=Math.PI/180;
  const world=[0,13,372];
  const miller=lat=>Math.asinh(Math.tan(lat*.8*rad))/(.8*rad);
  const inv=y=>Math.atan(Math.sinh(y*.8*rad))/(.8*rad);
  const clamp=(n,l,r)=>Math.max(l,Math.min(n,r));
  function dates(first,count){
    const [year,m]=first.split("-").map(Number);
    return [say("全部时间","All dates"),...Array.from({length:count},(_,i)=>
      new Date(Date.UTC(year,m-1+i,1)).toISOString().slice(0,7))];
  }
  const ticksFor=(last,n)=>Array.from({length:n+1},(_,i)=>Math.round(last*i/n));
  const palette=["#3c7d81","#be6f45","#768c57","#5976a0","#b28947","#9b6477","#7a719e","#809399"];
  const canvas=mini=>{const c=el("canvas","poi-map");c.width=W*(mini?1:1.65);c.height=Math.round(c.width*H/W);return c;};
  function credit(mini=false){
    const a=el(mini?"span":"a","risk-credit","Natural Earth");
    if(!mini){a.href="https://www.naturalearthdata.com/";a.target="_blank";a.rel="noopener noreferrer";}
    return a;
  }
  function projection(c,[x,y,width]){
    const g=c.getContext("2d"),s=W/width;
    g.setTransform(c.width/W,0,0,c.height/H,0,0);
    const X=v=>W/2+(v-x)*s,Y=v=>H/2+(y-miller(v))*s;
    const lon=v=>x+(v-W/2)/s,lat=v=>inv(y-(v-H/2)/s);
    return {g,X,Y,lon,lat,s,width};
  }
  function basemap(v,land,lines){
    const {g,X,Y,lon,lat,width}=v;
    const l=lon(0),r=lon(W),b=lat(H),t=lat(0);
    g.fillStyle="#bcd6df";g.fillRect(0,0,W,H);
    g.strokeStyle="#f3f8f455";g.lineWidth=1;
    const step=width>190?30:width>50?10:width>10?2:width>2?.5:.1;
    g.beginPath();
    for(let i=Math.ceil(l/step);i*step<r;i++){g.moveTo(X(i*step),0);g.lineTo(X(i*step),H);}
    for(let i=Math.ceil(b/step);i*step<t;i++){g.moveTo(0,Y(i*step));g.lineTo(W,Y(i*step));}
    g.stroke();
    g.lineJoin="round";g.lineCap="round";
    function layer(paths,color,stroke,weight){
      if(!paths)return;
      g.lineWidth=weight;g.fillStyle=color||"transparent";g.strokeStyle=stroke||"transparent";
      for(const [[x0,y0,x1,y1],shape] of paths){
        if(x0>r*1e4||x1<l*1e4||y0>t*1e4||y1<b*1e4)continue;
        g.beginPath();
        for(const ring of shape){
          for(let i=0;i<ring.length;i+=2){
            const a=X(ring[i]/1e4),b=Y(ring[i+1]/1e4);
            if(i)g.lineTo(a,b);else g.moveTo(a,b);
          }
          if(color)g.closePath();
        }
        if(color)g.fill("evenodd");
        if(stroke)g.stroke();
      }
    }
    layer(land[0],"#f4efdf","#b6b4a6",.92);
    if(width<26)layer(land[2],"#dfd8c9",null,1);
    if(lines&&width<12){
      layer(lines[0],null,"#fffcf4",width<2?2.3:1.1);
      layer(lines[1],null,"#9ec6d3",1.8);
    }
    layer(land[1],"#bcd6df",null,1);
    if(width>300){
      g.save();g.textAlign="center";g.fillStyle="#527985";g.font="italic 16px Georgia,serif";
      for(const [x,y,name] of [[-145,-8,"Pacific Ocean"],[-23,-28,"Atlantic Ocean"],[80,-23,"Indian Ocean"]])g.fillText(name,X(x),Y(y));
      g.restore();
    }
  }
  function streetMap({g,X,Y},[bounds,layers]){
    const [l,b,r,t]=bounds;
    g.save();g.beginPath();g.rect(X(l),Y(t),X(r)-X(l),Y(b)-Y(t));g.clip();
    g.fillStyle="#eae6dc";g.fillRect(0,0,W,H);
    function render(index,color,weight=0){
      g.strokeStyle=color;g.fillStyle=color;g.lineWidth=weight||1;
      for(const parts of layers[index]){
        g.beginPath();
        for(const pts of parts){
          for(let i=0;i<pts.length;i+=2){
            const x=X(pts[i]/1e4),y=Y(pts[i+1]/1e4);
            if(!i)g.moveTo(x,y);else g.lineTo(x,y);
          }
        }
        if(weight)g.stroke();else g.fill("evenodd");
      }
    }
    render(2,"#cbdac3");render(0,"#aacedb");render(1,"#aacedb",1.5);
    render(3,"#fffdf6",1.2);render(4,"#fffefa",2);render(5,"#d1bfa0",3.5);render(5,"#fff2c5",2.2);
    g.restore();
  }
  const work=document.createElement("canvas");work.width=W/2;work.height=H/2;
  const kernel=[];
  for(let dx=-14;dx<=14;dx++)for(let dy=-14;dy<=14;dy++){
    const k=Math.exp(-(dx*dx+dy*dy)/12);if(k>.008)kernel.push([dx,dy,k]);
  }
  function heat(v,grid,level,hits){
    const {g,X,Y}=v,w=work.width,h=work.height,scale=10**level;
    const z=new Float32Array(w*h);
    for(let i=0;i<grid.length;i+=5){
      const a=X((grid[i]+.5)/scale),b=Y((grid[i+1]+.5)/scale);
      if(a<-30||a>W+30||b<-30||b>H+30)continue;
      const ix=Math.round(a/2),iy=Math.round(b/2);
      for(const [dx,dy,k] of kernel){
        const x=ix+dx,y=iy+dy;
        if(x>=0&&x<w&&y>=0&&y<h)z[y*w+x]+=grid[i+2]*k;
      }
      if(hits)hits.push({a,b,r:13,index:i});
    }
    const ctx=work.getContext("2d"),im=ctx.createImageData(w,h),p=im.data;
    const ramp=[[255,220,132,0],[255,198,87,76],[249,150,46,150],[235,85,29,198],[183,51,38,227],[113,23,40,246]];
    for(let i=0;i<z.length;i++){
      if(!z[i])continue;
      const m=Math.min(4.999,Math.log1p(z[i])/[2.73,2.19,1.78][level]),k=Math.floor(m);
      for(let j=0;j<4;j++)p[i*4+j]=ramp[k][j]+(ramp[k+1][j]-ramp[k][j])*(m-k);
    }
    ctx.putImageData(im,0,0);g.drawImage(work,0,0,W,H);
  }
  function labels(v,items,mini=false,obstacles=[]){
    const {g}=v,seen=[];
    g.save();g.font="600 "+(mini?28:17)+"px sans-serif";g.textAlign="center";g.textBaseline="middle";
    g.lineWidth=mini?7:4;g.strokeStyle="#fffaf0ec";g.fillStyle="#233d42";
    for(const [a,b,name,r=3] of items){
      const half=g.measureText(name).width/2+5,h=mini?21:14;
      const pos=[[a,b-r-h],[a+half+r+3,b],[a-half-r-3,b],[a,b+h+r]].find(([x,y])=>
        x>half+5&&x<W-half-5&&y>h&&y<H-h&&!(x+half>W-92&&y<224)
        &&!seen.some(([u,v,w])=>Math.abs(u-x)<w+half&&Math.abs(v-y)<h*2)
        &&!obstacles.some(o=>Math.abs(o.a-x)<half+o.r&&Math.abs(o.b-y)<h+o.r));
      if(!pos)continue;
      seen.push([...pos,half]);g.strokeText(name,...pos);g.fillText(name,...pos);
      if(seen.length>=(mini?5:12))break;
    }
    g.restore();
  }
  function thumbnail(source){
    const load=loader(source);
    const c=canvas(true),node=box("poi-mini",c,el("span","poi-stamp",say("全球 · 签到热度","Global · Check-ins")),credit(true));
    Promise.all([load("land.bin"),load("grid-0-0.bin")]).then(([land,data])=>{
      const v=projection(c,world);basemap(v,land);heat(v,data,0);c.dataset.ready="true";
    }).catch(()=>node.replaceChildren(el("span","muted",say("暂无预览","Preview unavailable"))));
    return node;
  }
  function detail(source,info){
    const load=loader(source);
    const panel=el("section","sheet metr-panel poi-panel gow-panel"),chart=box("poi-charts gow-charts");
    const guide=box("metr-note poi-guide");info.append(guide);
    function start(){
      panel.replaceChildren(el("span","muted",say("正在加载全球签到地图…","Loading check-ins…")));
      Promise.all(["stats.json","land.bin","locations.bin","ct-0.bin","co-0.bin","grid-0-0.bin"].map(load))
        .then(args=>render(source,panel,chart,guide,...args)).catch(e=>{
          console.error(e);panel.replaceChildren(btn(say("重新加载","Retry"),start));
        });
    }
    start();return {panel,chart};
  }

  function render(source,panel,charts,guide,data,land,places,ct,co,initial){
    const load=loader(source),countMonths=data.monthly.length;
    const local=say("城市","City"),nation=say("国家/地区","Country/region");
    const metricNames=say(["签到次数","活跃用户","活跃地点"],["Check-ins","Users","Venues"]);
    const months=dates(data.first||source.first,countMonths),areas=[world,[-101,47,105],[12,61,71],[103,37,117],[-60,-16,98],[22,1,146],[145,-27,78]];
    let view=world,mode=0,month=0,origin=-1,kind=1,rankType=0,sankType=0,period=0,metric=0;
    const highlights=ct[0].slice(0,10).map(row=>row[0]);
    let street=null,streetKey=-1;
    let hits=[],drag,grid=initial,level=0,fine,lines,timer,request=0,changing=false,raf;
    let frames=[ct,co];
    const loc=(k,id)=>places[k][id],name=(k,id)=>title(loc(k,id));
    const c=canvas(false),tip=box("poi-tip"),notice=box("gow-notice");
    c.setAttribute("aria-label",say("全球签到地图，滚轮缩放，拖动平移","Global check-ins. Scroll to zoom, drag to pan."));
    tip.hidden=notice.hidden=true;
    const expand=btn(say("放大地图","Enlarge"),enlarge,"metr-btn metr-enlarge");
    expand.append(icon("external"));
    const header=box("metr-head",box("",el("h2","",say("全球签到分布","Global check-ins")),el("span","muted","UTC · "+say("按月汇总","Monthly"))),expand);
    const modes=choices(say(["签到热力","城市分布","移动流向"],["Heatmap","Cities","Flows"]),k=>{
      if(k===2&&view[2]<13){view=world;regions.value="0";}
      mode=k;origin=-1;paint();
    });
    const flowType=select(say("流向层级","Flow level"),[say("跨城市","Between cities"),say("跨国家/地区","International")],k=>{kind=k;origin=-1;paint();});
    const regions=select(say("定位区域","Map region"),say(["全球","北美洲","欧洲","亚洲","南美洲","非洲","大洋洲"],["World","North America","Europe","Asia","South America","Africa","Oceania"]),k=>{
      origin=-1;view=areas[k];draw();
    });
    const focusOption=new Option("",-1);focusOption.hidden=true;regions.add(focusOption);
    function focus(text){focusOption.text=text;regions.value="-1";}
    const filters=box("poi-filters",flowType,regions);
    const clock=el("strong","metr-time");
    const nums=metricNames.map(()=>el("strong"));
    const stats=box("poi-stats",clock,...nums.map((n,i)=>box("",el("span","",metricNames[i]),n)));
    const plus=btn("+",()=>zoom(.48)),minus=btn("−",()=>zoom(2)),reset=btn(say("复位","Reset"),()=>{
      view=world;regions.value=0;origin=-1;draw();
    });
    plus.setAttribute("aria-label",say("放大","Zoom in"));minus.setAttribute("aria-label",say("缩小","Zoom out"));
    const stage=box("poi-stage",c,box("poi-tools",plus,minus,reset),tip,notice);
    const legend=box("poi-legend"),all=btn(months[0],()=>seek(0)),play=btn("",playPause,"metr-btn metr-play");
    const slider=el("input","metr-range");slider.type="range";slider.min=0;slider.max=countMonths;
    slider.setAttribute("aria-label",say("签到月份","Check-in month"));slider.oninput=()=>seek(+slider.value);
    const ruler=box("metr-ruler");
    for(const k of ticksFor(countMonths,4)){
      const n=el("span",k&&k!==countMonths?"metr-tick":"",k?months[k]:say("全部","All"));
      if(n.className)n.style.left=k*100/countMonths+"%";ruler.append(n);
    }
    const attribution=box("risk-credit");
    for(const [label,url] of [["Natural Earth","https://www.naturalearthdata.com/"],["OpenFreeMap","https://openfreemap.org/"],["© OpenMapTiles","https://openmaptiles.org/"],["© OpenStreetMap","https://www.openstreetmap.org/copyright"]]){
      const a=el("a","",label);a.href=url;a.target="_blank";a.rel="noopener noreferrer";attribution.append(a);
    }
    panel.replaceChildren(header,box("poi-bar",modes,filters),stats,stage,box("poi-bar",legend,all),
      box("metr-timeline",play,box("metr-track",slider,ruler)),attribution);
    const trend=el("section","sheet poi-trend"),top=el("section","sheet poi-top"),sank=el("section","sheet poi-sankey");
    const plot=box("poi-plot"),bars=box("poi-bars"),ribbons=box("poi-ribbons"),readout=el("strong","poi-value");
    const axis=select(say("时间粒度","Time grouping"),say(["按月","按星期","按小时"],["Monthly","Weekday","Hourly"]),k=>{period=k;pointerIndex=-1;drawTrend();});
    const metrics=choices(metricNames,k=>{metric=k;drawTrend();});
    plot.tabIndex=0;plot.setAttribute("role","slider");plot.setAttribute("aria-label",say("签到趋势","Check-in trend"));
    const trendNote=el("small","muted");
    trend.append(box("poi-bar",el("h2","",say("签到趋势","Activity trend")),axis),metrics,plot,readout,trendNote);
    const tab=choices([local,nation],k=>{rankType=k;drawRanks();});
    const topTitle=el("h2"),coverage=el("small","muted");
    top.append(box("poi-bar",topTitle,tab),bars,coverage);
    const transfer=select(say("转移层级","Flow grouping"),[local,nation],k=>{sankType=k;drawSankey();});
    const scope=select(say("流向数量","Flow count"),[say("热门 20 条","Top 20"),say("全部流向","All flows")],drawSankey);
    const ribbonTitle=el("h2"),summary=el("span","muted");
    sank.append(box("poi-bar",ribbonTitle,box("poi-filters",scope,transfer)),summary,ribbons,el("small","muted",say(
      "统计同一用户相邻两次签到跨区的次数，按后一次签到的月份汇总。未匹配地点和时间相同的歧义记录不参与连线，带宽不代表人数。",
      "Consecutive check-ins across areas, grouped by arrival month. Unmatched locations and timestamp ties are excluded. Width counts transitions, not users.")));
    const about=el("details","sheet gow-about"),social=box("gow-social");
    const captions=["0","1–2","3–5","6–10","11–20","21–50","51+"];
    data.social.forEach((n,i)=>{
      const bar=el("i");bar.style.width=n/Math.max(...data.social)*100+"%";
      social.append(box("",el("span","",captions[i]),box("",bar),el("strong","",fmt(n))));
    });
    const mapped=fmt(data.total[0]-data.ignored),ignored=fmt(data.ignored);
    const pairs=fmt(data.pairs||source.pairs);
    const notes=box("gow-notes",el("h3","",say("统计口径","How to read this atlas")),
      el("p","",say("共 "+fmt(data.total[0])+" 条签到，其中 "+mapped+" 条可定位。"+ignored+" 条坐标越界或为 (0,0) 的记录只计入总量与趋势。首尾月份非完整月。",
        "Of "+fmt(data.total[0])+" check-ins, "+mapped+" are mapped. Totals and trends include "+ignored+" out-of-range or (0,0) records. First and last months are partial.")),
      el("p","",say("使用 Natural Earth 国家与建成区边界近似匹配。建成区内有多个城市中心时，按同一国家或地区内最近的中心归类；未匹配的不纳入对应排名和转移。","Approximate Natural Earth boundaries. Where built-up areas contain several centres, use the nearest in the same country/region. Unmatched visits are excluded from the corresponding rankings and flows.")),
      el("p","",say("好友分布基于转换包中的签到用户。"+(data.relations?fmt(data.relations)+" 条社交关系记录按用户对去重，":"双向关系去重后")+"共 "+pairs+" 对好友，不随月份变化。",
        (data.relations?fmt(data.relations)+" relationship records reduce to ":"The converted network has ")+pairs+" unique friendship pairs. Friend counts apply to the full period.")));
    about.append(el("summary","",say("好友数量分布与统计说明","Friend counts & methodology")),box("poi-pair",box("",el("h3","",say("每人好友数 · 用户人数","Friends per user · Users")),social),notes));
    charts.replaceChildren(box("poi-pair",trend,top),sank,about);
    function pause(){
      clearInterval(timer);timer=null;play.textContent=say("播放","Play");
    }
    function playPause(){
      if(timer)return pause();
      play.textContent=say("暂停","Pause");
      const tick=()=>{
        if(!panel.isConnected||byId("visualization").hidden||document.hidden)return pause();
        if(!changing)seek(month%countMonths+1,true);
      };
      timer=setInterval(tick,1300);tick();
    }
    async function seek(k,auto=false){
      if(!auto)pause();
      if(auto)pointerIndex=-1;
      const seq=++request;changing=true;slider.value=k;
      try{
        const result=await Promise.all([load("ct-"+k+".bin"),load("co-"+k+".bin"),load("grid-"+k+"-0.bin")]);
        if(seq!==request)return;
        month=k;frames=result.slice(0,2);grid=result[2];level=0;origin=-1;paint();
      }catch(e){
        if(seq!==request)return;
        slider.value=month;pause();notice.hidden=false;notice.textContent=say("月度数据加载失败，请重试","Could not load month. Try again.");
      }finally{if(seq===request)changing=false;}
    }
    function paint(){
      active(modes,mode);flowType.hidden=mode!==2;
      clock.textContent=months[month];all.setAttribute("aria-pressed",!month);
      (month?data.monthly[month-1]:data.total).forEach((v,k)=>nums[k].textContent=fmt(v));
      slider.value=month;slider.setAttribute("aria-valuetext",months[month]);
      const explain=[
        say("颜色越深，签到越密集。点击热点逐级放大，悬停查看网格内的签到、用户和地点数。","Darker areas show more visits. Select a hotspot to zoom; hover for grid statistics."),
        say("气泡大小和颜色深浅表示签到次数。点击城市，查看局部签到热力。","Size and colour show check-ins. Select a city to zoom to its heatmap."),
        say("箭头表示连续签到的转移方向，线宽表示次数，并非实际路线。点击起点查看去向。","Arrows link consecutive visits, not real routes. Width shows volume. Select an origin for destinations.")
      ];
      guide.replaceChildren(el("strong","",modes.children[mode].textContent),el("p","",explain[mode]),
        el("small","",say("按 UTC 汇总。地图缩放不改变全球统计。","All times UTC. Zooming does not filter global totals.")));
      draw();drawRanks();drawTrend();drawSankey();
    }
    function navigate(k,id){
      const row=loc(k,id);focus(title(row));mode=0;origin=-1;
      if(!k)view=[row[2],miller(row[3]),.82];
      else {
        const [l,b,r,t]=row[4],lo=miller(b),hi=miller(t);
        view=[(l+r)/2,(lo+hi)/2,Math.min(world[2],Math.max(1.4,r-l,(hi-lo)*W/H)*1.18)];
      }
      paint();
    }
    function enlarge(){
      const open=panel.closest("dialog");if(open)return open.close();
      const modal=el("dialog","metr-modal poi-modal"),marker=document.createComment(source.name);
      panel.before(marker);byId("visualization").append(modal);modal.append(panel);
      modal.setAttribute("aria-label",header.textContent);expand.textContent=say("关闭","Close");
      const close=()=>modal.close();window.addEventListener("popstate",close);
      modal.onclose=()=>{window.removeEventListener("popstate",close);marker.replaceWith(panel);modal.remove();
        expand.replaceChildren(say("放大地图","Enlarge"),icon("external"));expand.focus({preventScroll:true});};
      modal.showModal();
    }

    let pendingGrid="",failed="";
    function draw(){
      const v=projection(c,view),small=c.clientWidth<475;
      c.dataset.level=String(level);
      const want=v.width<8?2:v.width<90?1:0;
      const file="grid-"+month+"-"+want+".bin";
      if(mode!==0||pendingGrid!==file)pendingGrid="";
      hits=[];tip.hidden=notice.hidden=true;
      const cityId=v.width<2?highlights.find(id=>{
        const [,,x,y]=loc(0,id);return Math.abs(view[0]-x)<.74&&Math.abs(view[1]-miller(y))<.55;
      }):undefined;
      if(cityId!==streetKey){
        streetKey=cityId;street=null;
        if(cityId!==undefined)load("city-"+cityId+".bin").then(d=>{
          if(streetKey===cityId){street=d;draw();}
        }).catch(()=>{street=null;});
      }
      if(v.width<65&&!fine){
        load("detail.bin").then(d=>{fine=d;draw();}).catch(()=>{fine=land;});
        fine=land;
      }
      if(v.width<12&&!lines&&cityId===undefined){
        lines=[];load("lines.bin").then(d=>{lines=d;draw();}).catch(()=>{lines=[];});
      }
      basemap(v,v.width<65?fine:land,lines);
      if(street)streetMap(v,street);
      c.dataset.street=street?"true":"false";
      plus.disabled=v.width<=.36;minus.disabled=v.width>=world[2];
      legend.replaceChildren();
      if(!mode){
        if(want!==level&&failed!==file){
          notice.textContent=say("正在加载网格…","Loading grid…");notice.hidden=false;
          if(pendingGrid!==file){
            pendingGrid=file;
            load(file).then(d=>{if(pendingGrid===file){level=want;grid=d;pendingGrid="";draw();}})
              .catch(()=>{pendingGrid="";failed=file;draw();});
          }
          return;
        }
        pendingGrid="";
        if(want===level)heat(v,grid,level,hits);
        else {notice.hidden=false;notice.textContent=say("网格加载失败，刷新后重试","Grid unavailable. Reload to retry.");}
        const list=[];
        for(const [id] of frames[0][0]){
          const [,,x,y]=loc(0,id),a=v.X(x),b=v.Y(y);
          if(a<0||a>W||b<0||b>H||list.some(([u,w])=>Math.hypot(u-a,w-b)<(small?165:96)))continue;
          list.push([a,b,name(0,id)]);
          if(list.length>15)break;
        }
        labels(v,list,small);
        legend.append(say("低","Low"),el("i","poi-gradient"),say("高","High"),el("span","muted"," · "+10**(-level)+"° "+say("网格","grid")));
      }else if(mode===1){
        bubbles(v,small);
        legend.append(el("span","gow-dots"),say("签到次数 · 少到多","Check-ins · Low to high"));
      }else{
        flows(v,small);
        if(origin>=0)legend.append(btn("← "+name(kind,origin)+" · "+say("全部流向","All flows"),()=>{origin=-1;draw();},"text-link"));
        else legend.append(el("i","gow-arrow","⟶"),say("视野内主要流向 · 最多 20 条","Top 20 flows in view"));
      }
      if(!hits.length&&notice.hidden){
        notice.hidden=false;notice.textContent=say("当前范围暂无匹配数据","No matches in this view");
      }
      c.dataset.ready="true";
    }
    function dot(g,a,b,r,color){
      g.beginPath();g.arc(a,b,r,0,Math.PI*2);g.fillStyle=color;g.fill();g.lineWidth=1.7;g.strokeStyle="#fffaf1";g.stroke();
    }
    function bubbles(v,small){
      const rows=frames[0][0],max=rows[0]?.[1]||1,list=[];
      for(const [id,n,u,p] of rows){
        const [,,x,y]=loc(0,id),a=v.X(x),b=v.Y(y);
        if(a<0||a>W||b<0||b>H)continue;
        const k=(n/max)**.42,r=3+21*k;
        if(hits.some(m=>Math.hypot(a-m.a,b-m.b)<(m.r+r)*.78))continue;
        hits.push({a,b,r,id,info:[n,u,p],color:k>.55?"#a93d29ec":k>.25?"#d97735e8":k>.1?"#dda044e0":"#3c8589d9"});
        list.push([a,b,name(0,id),r]);
      }
      for(const h of hits.slice().reverse())dot(v.g,h.a,h.b,h.r,h.color);
      labels(v,list,small,hits.slice(0,20));
    }
    function flows(v,small){
      const {g,X,Y}=v,rows=frames[kind][1],nodes=new Map(),paths=[],labelsFor=[];
      const point=id=>[X(loc(kind,id)[2]),Y(loc(kind,id)[3])];
      const inside=([a,b])=>a>0&&a<W&&b>0&&b<H;
      for(const [from,to,n] of rows){
        if(origin>=0&&from!==origin)continue;
        const A=point(from),B=point(to);
        if(!inside(A)||!inside(B))continue;
        nodes.set(from,A);nodes.set(to,B);paths.push([A,B,n,from,to]);
        if(paths.length===20)break;
      }
      for(const [[x,y],[u,w],n,from,to] of paths.slice().reverse()){
        const dx=u-x,dy=w-y,len=Math.hypot(dx,dy);
        if(!len)continue;
        const bend=Math.min(96,12+len*.19);
        const cx=(x+u)/2-dy/len*bend,cy=clamp((y+w)/2+dx/len*bend,5,H-5);
        const t=.62,q=1-t,a=x*q*q+cx*2*t*q+u*t*t,b=y*q*q+cy*2*t*q+w*t*t;
        g.strokeStyle="#a64430cf";g.lineWidth=1+5*Math.sqrt(n/paths[0][2]);
        g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(cx,cy,u,w);g.stroke();
        g.save();g.translate(a,b);g.rotate(Math.atan2((cy-y)*q+(w-cy)*t,(cx-x)*q+(u-cx)*t));
        g.fillStyle="#89341d";g.beginPath();g.moveTo(7,0);g.lineTo(-5,-5);g.lineTo(-5,5);g.closePath();g.fill();g.restore();
        hits.push({a,b,r:11,id:from,text:name(kind,from)+" → "+name(kind,to),desc:fmt(n)+say(" 次转移"," transitions")});
      }
      for(const [id,[a,b]] of nodes){
        const outgoing=rows.reduce((s,row)=>row[0]===id?s+row[2]:s,0);
        dot(g,a,b,id===origin?10:6,id===origin?"#bf5831":"#206b73");
        hits.push({a,b,r:8,id:outgoing?id:-1,text:name(kind,id),desc:say("出发 ","Departures ")+fmt(outgoing)});
        labelsFor.push([a,b,name(kind,id),7]);
      }
      labels(v,labelsFor,small,hits);
    }
    function move(x,y,w){
      const limit=miller(90);
      view=[clamp(x,Math.min(0,w/2-180),Math.max(0,180-w/2)),clamp(y,-limit+w*H/W/2,limit-w*H/W/2),w];
      if(w>=world[2]){view=world;regions.value="0";}else focus(say("当前视野","Custom"));
      cancelAnimationFrame(raf);raf=requestAnimationFrame(draw);
    }
    function zoom(by,a=W/2,b=H/2){
      const [x,y,w]=view,size=clamp(w*by,.36,world[2]);
      move(x+(a-W/2)*(w-size)/W,y-(b-H/2)*(w-size)/W,size);
    }
    function pointer(e){
      const rect=c.getBoundingClientRect(),a=(e.clientX-rect.left)*W/rect.width,b=(e.clientY-rect.top)*H/rect.height;
      let best=Infinity,hit;
      for(const h of hits){
        const dist=Math.hypot(h.a-a,h.b-b);
        if(dist<best&&dist<h.r+6){hit=h;best=dist;}
      }
      return {a,b,hit};
    }
    function inspect({a,b,hit}){
      tip.hidden=!hit;if(!hit)return;
      let {text,desc,info,index}=hit;
      if(mode===0){
        info=grid.subarray(index+2,index+5);
        text=((grid[index+1]+.5)/10**level).toFixed(level+1)+"°, "+((grid[index]+.5)/10**level).toFixed(level+1)+"°";
      }else if(mode===1)text=name(0,hit.id);
      if(info)desc=metricNames.map((t,i)=>t+" "+fmt(info[i])).join(" · ");
      tip.replaceChildren(el("strong","",text),el("span","",desc));
      const x=a/W*c.clientWidth,y=b/H*c.clientHeight;
      tip.style.left=clamp(x-tip.offsetWidth/2,3,c.clientWidth-tip.offsetWidth-3)+"px";
      tip.style.top=clamp(y>tip.offsetHeight+18?y-tip.offsetHeight-15:y+14,2,c.clientHeight-tip.offsetHeight-2)+"px";
    }
    c.onwheel=e=>{
      e.preventDefault();const {a,b}=pointer(e);zoom(e.deltaY>0?1.28:.78,a,b);
    };
    c.onpointerdown=e=>{
      if(e.button!==0)return;
      drag={...pointer(e),view};c.setPointerCapture(e.pointerId);
    };
    c.onpointermove=e=>{
      const p=pointer(e);
      if(!drag){inspect(p);return;}
      const [x,y,w]=drag.view,dx=p.a-drag.a,dy=p.b-drag.b;
      if(Math.hypot(dx,dy)>6)drag.moved=true;
      if(drag.moved)move(x-dx*w/W,y+dy*w/W,w);
    };
    c.onpointercancel=()=>drag=null;c.onpointerleave=()=>tip.hidden=true;
    c.onpointerup=()=>{
      if(!drag)return;
      const {a,b,hit,moved}=drag;drag=null;if(moved)return;
      if(mode===1&&hit)return navigate(0,hit.id);
      if(mode===2&&hit){origin=hit.id===origin?-1:hit.id;draw();return;}
      if(mode===2&&origin>=0){origin=-1;draw();return;}
      const [x,y,w]=view;
      const nx=x+((hit?.a??a)-W/2)*w/W,ny=y-((hit?.b??b)-H/2)*w/W;
      move(nx,ny,Math.max(.36,w*.23));
    };
    function drawRanks(){
      topTitle.textContent=say("热门地区","Top locations");active(tab,rankType);
      const rows=frames[rankType][0],total=rows.reduce((s,r)=>s+r[1],0);
      coverage.textContent=months[month]+" · "+say("匹配签到 ","Matched ")+fmt(total);
      bars.replaceChildren();
      for(const [id,n] of rows.slice(0,10)){
        const b=btn("",()=>{navigate(rankType,id);panel.scrollIntoView({block:"nearest"});},"poi-rank");
        const fill=el("i");fill.style.width=100*n/rows[0][1]+"%";fill.style.background=palette[rankType];
        b.title=name(rankType,id);b.append(el("span","",b.title),box("",fill),el("strong","",fmt(n)));bars.append(b);
      }
    }

    function graph(node,w,h){
      const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");
      svg.setAttribute("viewBox","0 0 "+w+" "+h);node.replaceChildren(svg);
      return (tag,attrs,txt="",parent=svg)=>{
        const n=document.createElementNS(ns,tag);
        for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
        n.textContent=txt;parent.append(n);return n;
      };
    }
    let pointerIndex=-1;
    function drawTrend(){
      const w=plot.clientWidth;if(!w)return;
      const series=[data.monthly,data.weekday,data.hourly][period].map(row=>row[metric]);
      const label=i=>period===0?months[i+1]:period===1?say(["周一","周二","周三","周四","周五","周六","周日"],["Mon","Tue","Wed","Thu","Fri","Sat","Sun"])[i]:String(i).padStart(2,"0")+":00";
      const last=series.length-1,left=w<380?39:51,right=22,bottom=213;
      const peak=Math.max(...series),unit=10**Math.floor(Math.log10(peak));
      const ceiling=Math.ceil(peak/unit*2)*unit/2;
      const x=i=>left+(w-left-right)*i/last,y=n=>bottom-(bottom-16)*n/ceiling;
      const add=graph(plot,w,250);
      active(metrics,metric);
      for(let i=0;i<=4;i++){
        const n=ceiling*i/4,Y=y(n);
        add("path",{d:"M"+left+" "+Y+"H"+x(last),stroke:"var(--line)","stroke-dasharray":"3 3"});
        const v=n>=1e6?(n/1e6)+"M":n>=1e3?+(n/1e3).toFixed(1)+"k":fmt(n);
        add("text",{x:left-6,y:Y+4,"text-anchor":"end"},v);
      }
      const ticks=period===1?[0,1,2,3,4,5,6]:period===2?(w<380?[0,12,23]:[0,6,12,18,23]):ticksFor(last,w<380?2:4);
      for(const i of ticks)add("text",{x:x(i),y:235,"text-anchor":"middle"},label(i));
      const d=series.map((n,i)=>(i?"L":"M")+x(i)+" "+y(n)).join("");
      add("path",{d:d+"V"+bottom+"H"+left+"Z",fill:"#c468351c"});
      add("path",{d,stroke:"var(--action-deep)","stroke-width":2.5,fill:"none"});
      const mark=pointerIndex>=0&&pointerIndex<=last?pointerIndex:!period&&month?month-1:series.indexOf(peak);
      add("path",{d:"M"+x(mark)+" 10V"+bottom,stroke:"var(--action-deep)","stroke-dasharray":"4 3"});
      add("circle",{cx:x(mark),cy:y(series[mark]),r:5,fill:"var(--action-deep)",stroke:"var(--sheet)","stroke-width":2});
      readout.textContent=label(mark)+" · "+metricNames[metric]+" "+fmt(series[mark]);
      plot.setAttribute("aria-valuemax",last);plot.setAttribute("aria-valuemin",0);
      plot.setAttribute("aria-valuenow",mark);plot.setAttribute("aria-valuetext",readout.textContent);
      trendNote.textContent=period?say("全期汇总 · UTC","All dates · UTC"):say("点击月份联动地图与排名。首尾月份数据不完整。","Select a month to update the map and rankings. First and last months are partial.");
      const pick=e=>clamp(Math.round((e.clientX-plot.getBoundingClientRect().left-left)/(w-left-right)*last),0,last);
      plot.onpointermove=e=>{const n=pick(e);if(n!==pointerIndex){pointerIndex=n;drawTrend();}};
      plot.onpointerleave=()=>{pointerIndex=-1;drawTrend();};
      plot.onclick=e=>{pointerIndex=pick(e);if(!period)seek(pointerIndex+1);else drawTrend();};
      plot.onkeydown=e=>{
        const n={ArrowLeft:mark-1,ArrowRight:mark+1,Home:0,End:last}[e.key];
        if(n===undefined)return;
        e.preventDefault();pointerIndex=clamp(n,0,last);if(!period)seek(pointerIndex+1);else drawTrend();
      };
    }
    function drawSankey(){
      const w=ribbons.clientWidth;if(!w)return;
      const links=frames[sankType][1],rows=scope.value==='0'?links.slice(0,20):links;
      ribbonTitle.textContent=sankType?say("跨国家与地区转移","International transitions"):say("城市间签到转移","City transitions");
      const total=rows.reduce((s,r)=>s+r[2],0);
      const titleText=months[month]+" · "+(scope.value==="0"?say("所示 ","Shown ")+fmt(total)+" / ":"")+fmt(links.reduce((s,r)=>s+r[2],0))+say(" 次转移"," transitions");
      summary.textContent=titleText;
      if(!total){ribbons.replaceChildren(el("p","muted",say("当月暂无跨区转移","No transitions this month")));return;}
      const small=w<640,h=small?330:386,side=small?Math.min(w*.265,95):Math.min(w*.21,170);
      const add=graph(ribbons,w,h),a=side,b=w-side,mid=w/2;
      const group=d=>{
        const counts=new Map();
        for(const row of rows)counts.set(row[d],(counts.get(row[d])||0)+row[2]);
        const ids=[...counts.keys()].sort((x,y)=>counts.get(y)-counts.get(x));
        return ids.length<=8?ids:[...ids.slice(0,7),-1];
      };
      const left=group(0),right=group(1);
      const mat=left.map(()=>right.map(()=>0));
      for(const [f,t,n] of rows){
        const i=left.indexOf(f),j=right.indexOf(t);
        mat[i<0?7:i][j<0?7:j]+=n;
      }
      const scale=(h-52-19*(Math.max(left.length,right.length)-1))/total;
      const label=id=>id<0?say("其他","Other"):name(sankType,id);
      function column(ids,x,first){
        const pos=[],pad=(h-52-scale*total)/Math.max(1,ids.length-1);
        let cursor=38;
        add("text",{x:first?0:w,y:15,"text-anchor":first?"start":"end",class:"poi-axis"},first?say("上一次签到","From"):say("下一次签到","To"));
        ids.forEach((id,i)=>{
          const n=first?mat[i].reduce((p,v)=>p+v,0):mat.reduce((p,row)=>p+row[i],0);
          const size=n*scale;pos.push(cursor);
          const rect=add("rect",{x:first?x-8:x,y:cursor,width:8,height:Math.max(1,size),fill:palette[i]});
          const s=label(id)+(small?"":"  "+fmt(n));
          const text=add("text",{x:first?x-12:x+12,y:cursor+size/2+4,"text-anchor":first?"end":"start"},s);
          while(text.getComputedTextLength()>side-15&&text.textContent.length>2)text.textContent=text.textContent.slice(0,-2)+"…";
          for(const node of [rect,text]){
            add("title",{},label(id)+" · "+fmt(n),node);
            node.onpointerenter=()=>summary.textContent=label(id)+" · "+fmt(n);
            node.onpointerleave=()=>summary.textContent=titleText;
          }
          cursor+=size+pad;
        });
        return pos;
      }
      const from=column(left,a,true),to=column(right,b,false);
      mat.forEach((row,i)=>row.forEach((n,j)=>{
        if(!n)return;
        const y=from[i],z=to[j],size=n*scale;
        const d="M"+a+" "+y+"C"+mid+" "+y+" "+mid+" "+z+" "+b+" "+z+
          "v"+size+"C"+mid+" "+(z+size)+" "+mid+" "+(y+size)+" "+a+" "+(y+size)+"Z";
        const detail=label(left[i])+" → "+label(right[j])+" · "+fmt(n)+say(" 次"," transitions");
        const node=add("path",{d,fill:palette[i],stroke:palette[i],"stroke-width":.45,class:"poi-link"});
        add("title",{},detail,node);
        node.onpointerenter=node.onclick=()=>summary.textContent=detail;
        node.onpointerleave=()=>summary.textContent=titleText;
        from[i]+=size;to[j]+=size;
      }));
    }
    new ResizeObserver(drawTrend).observe(plot);
    new ResizeObserver(drawSankey).observe(ribbons);
    new ResizeObserver(()=>{if(c.clientWidth)draw();}).observe(c);
    pause();paint();
  }
  return {thumbnail,detail};
})();


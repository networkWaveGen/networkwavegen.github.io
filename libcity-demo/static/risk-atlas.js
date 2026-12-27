"use strict";
const riskAtlas = (() => {
  const say=(zh,en)=>document.documentElement.lang==="en"?en:zh;
  const colors=["#f5ede1","#f6d798","#f2a54e","#d86036","#902d30"];
  const seq=n=>Array.from({length:n},(_,i)=>i);
  const hours=seq(24), week=seq(7);
  const sum=arr=>arr.reduce((a,b)=>a+b,0);
  const fmt=(n,d=3)=>n.toLocaleString("en-US",{maximumFractionDigits:d});
  const time=h=>String(h).padStart(2,"0")+":00";
  const location=i=>"("+Math.floor(i/20)+", "+i%20+")";
  const cache=new Map();
  function read(key) {
    if(!cache.has(key)) cache.set(key,json("./static/"+key+".json").catch(e=>{cache.delete(key);throw e;}));
    return cache.get(key);
  }
  function btn(txt,action,cls="metr-btn") {
    const b=el("button",cls,txt);
    b.type="button"; b.onclick=action;
    return b;
  }
  function box(cls,...kids) {
    const node=el("div",cls); node.append(...kids); return node;
  }
  function label(node,name) {node.setAttribute("aria-label",name);return node;}
  function bands(values) {
    const a=values.filter(v=>v>0).sort((x,y)=>x-y);
    return [.50,.80,.95].map(p=>a[Math.ceil(p*a.length)-1]||0);
  }
  const level=(v,cuts)=>v===0?0:1+cuts.filter(c=>v>c).length;
  function aggregate(data,days,cumulative) {
    const count=sum(days.map(d=>data.counts[d]));
    const values=hours.map(h=>seq(400).map(i=>sum(days.map(d=>data.sums[24*d+h][i]))));
    values.forEach((row,h)=>row.forEach((v,i)=>{
      row[i]=cumulative?v+(h?values[h-1][i]:0):v/count;
    }));
    return {values,cuts:bands(cumulative?values[23]:values.flat())};
  }
  function raster(data,small,choose,inspect) {
    const grid=box("risk-grid");
    const cells=seq(400).map(i=>{
      const active=i in data.nodes;
      const cell=active&&!small?btn("",()=>choose(i),"risk-cell"):el("span",active?"risk-cell":"risk-off");
      if(active&&!small) {
        cell.onpointerenter=cell.onfocus=()=>inspect(i);
        cell.onpointerleave=cell.onblur=()=>inspect(-1);
      }
      grid.append(cell);
      return cell;
    });
    return {grid,paint(row,cuts,selected){
      for(const id of Object.keys(data.nodes)){
        const cell=cells[id],v=row[id];
        cell.classList.toggle("risk-zero",v===0);
        cell.style.backgroundColor=colors[level(v,cuts)];
        if(!small){
          label(cell,location(+id)+" · "+fmt(v));
          cell.setAttribute("aria-pressed",String(+id===selected));
        }
      }
    }};
  }
  // OpenFreeMap mosaics. GSNet gives indices, not georeferenced polygons.
  // Keep the observed row/column order. The taxi peaks in the source grid
  // provide approximate landmarks, not precise accident locations.
  const maps={
    "nyc-risk": {
      // Midtown (8,3–4), LGA (7,10), JFK (14,14–15).
      image:"nyc-grid-10", tiles:[1024,299,382,6,5],
      extent:[-74.05,40.91,-73.70,40.55], center:-73.89,
      places:[
      [-74.105,40.78,"新泽西州","New Jersey"],[-73.861,40.852,"布朗克斯","Bronx"],
      [-73.978,40.77,"曼哈顿","Manhattan"],[-73.818,40.733,"皇后区","Queens"],
      [-73.953,40.645,"布鲁克林","Brooklyn"],[-74.061,40.583,"纽约湾","New York Bay"],
      [-73.758,40.835,"长岛海峡","Long Island Sound"]
    ]
    },
    "chicago-risk": {
      // O'Hare (2,1), Loop (7,14–15), Midway (12,9).
      image:"chi-grid", tiles:[4096,1045,1519,12,7],
      extent:[-87.94,42.02,-87.52,41.641], center:-87.706,
      places:[
        [-87.904,41.978,"奥黑尔机场","O’Hare"],
        [-87.785,41.889,"奥克帕克","Oak Park"],
        [-87.632,41.88,"芝加哥","Chicago"],
        [-87.752,41.785,"中途机场","Midway"],
        [-87.748,41.981,"杰斐逊公园","Jefferson Park"],
        [-87.525,41.935,"密歇根湖","Lake Michigan"]
      ]
    }
  };
  function cityMap(grid,small,source){
    const {image,tiles,extent,center,places}=maps[source.key];
    const [n,x0,y0,cols,rows]=tiles;
    const x=lon=>(lon+180)*n/360-x0;
    const y=lat=>(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*n/2-y0;
    const west=x(extent[0]),east=x(extent[2]),north=y(extent[1]),south=y(extent[3]);
    const height=(south-north)*1.075,width=height*(small?16/9:1);
    const left=x(center)-width/2,top=Math.min(rows-height,(north+south-height)/2);
    const pct=v=>100*v+"%";
    const layer=box("risk-geo");
    const img=el("img");
    img.alt="";img.draggable=false;
    img.src="./static/assets/dataset-atlas/"+image+".webp";
    Object.assign(img.style,{left:pct(-left/width),top:pct(-top/height),width:pct(cols/width),height:pct(rows/height)});
    layer.append(img);
    const view=box("risk-city",layer,grid);
    view.style.setProperty("--gx",pct((west-left)/width));
    view.style.setProperty("--gy",pct((north-top)/height));
    view.style.setProperty("--gw",pct((east-west)/width));
    view.style.setProperty("--gh",pct((south-north)/height));
    const captions=box("risk-places");
    places.forEach(([lon,lat,zh,en],i)=>{
      if(small&&![2,3,4].includes(i))return;
      const name=el("span",i>=5?"risk-water":"",say(zh,en));
      name.style.left=pct((x(lon)-left)/width);
      name.style.top=pct((y(lat)-top)/height);
      captions.append(name);
    });
    if(!small) captions.append(el("small","risk-registration",say("近似对齐","Approximate alignment")));
    view.append(captions);
    return view;
  }
  function credits(small){
    const credit=box("risk-credit");
    for(const [name,url] of [["OpenFreeMap","https://openfreemap.org/"],["© OpenMapTiles","https://openmaptiles.org/"],["© OpenStreetMap","https://www.openstreetmap.org/copyright"]]){
      const node=el(small?"span":"a","",name);
      if(!small){node.href=url;node.target="_blank";node.rel="noopener noreferrer";}
      credit.append(node);
    }
    return credit;
  }


  function thumbnail(source) {
    const root=box("risk-mini");
    read(source.key).then(data=>{
      const grid=raster(data,true), {values,cuts}=aggregate(data,week,false);
      grid.paint(values[18],cuts);
      root.replaceChildren(cityMap(grid.grid,true,source),credits(true),el("span","",source.start.slice(0,4)+say(" · 18:00 · 平均风险 · 近似对齐"," · 18:00 · Mean risk · Approx.")));
    }).catch(()=>root.textContent=say("暂无预览","Preview unavailable"));
    return root;
  }

  function detail(source,info) {
    const panel=el("section","sheet metr-panel risk-panel");
    const chart=box("risk-charts");
    const guide=box("metr-note risk-guide");
    info.append(guide);
    function load() {
      panel.replaceChildren(el("p","muted",say("正在加载风险网格…","Loading risk grid…")));
      Promise.all([read(source.key),read(source.key+"-days")]).then(([data,days])=>
        render(panel,chart,guide,data,days,source)).catch(err=>{
          console.error(err);
          panel.replaceChildren(btn(say("加载失败，重试","Retry"),load));
        });
    }
    load();
    return {panel,chart};
  }

  function render(panel,chart,guide,data,daily,source) {
    const city=say(...source.city);
    const ids=Object.keys(data.nodes).map(Number);
    const names=say(["周一","周二","周三","周四","周五","周六","周日"],["Mon","Tue","Wed","Thu","Fri","Sat","Sun"]);
    const modes=say(["历史平均","单日回放","累计风险"],["Hourly means","Daily replay","Cumulative"]);
    const groups=[week,week.slice(0,5),week.slice(5),...week.map(i=>[i])];
    let h=18, mode=0, chosen=-1, hover=-1, timer, values, cuts, totals, series, baseline;
    const scope=el("span","muted");
    const expand=btn(say("放大网格","Enlarge"),enlarge,"metr-btn metr-enlarge");
    expand.append(icon("external"));
    const header=box("metr-head",box("",el("h2","",city+say("交通事故风险"," crash risk")),scope),expand);
    const choices=modes.map((name,i)=>btn(name,()=>{
      if(mode!==i){ mode=i; if(i===2)h=23; refresh(); }
    }));
    const filter=label(el("select","metr-select"),say("日期范围","Day group"));
    [...say(["全部日期","工作日","周末"],["All days","Weekdays","Weekends"]),...names].forEach((s,i)=>filter.add(new Option(s,i)));
    const date=label(el("input","metr-select"),say("回放日期","Replay date"));
    date.type="date"; date.min=source.start; date.max=source.end; date.value=source.sample;
    date.onchange=()=>{
      if(!date.value||!date.validity.valid)date.value=date.dataset.last;
      refresh();
    };
    filter.onchange=refresh;
    const toolbar=box("risk-bar",box("metr-choices",...choices),filter,date);
    const clock=el("strong","metr-time"),total=el("strong"),positive=el("strong");
    const stats=box("risk-stats",clock,box("",el("span","",say("风险总值","Total risk")),total),box("",el("span","",say("非零网格","Nonzero cells")),positive));
    const map=raster(data,false,choose,i=>{hover=i;inspect();});
    const ranking=box("risk-ranking"),detail=box("risk-reading");
    const selector=label(el("select","metr-select"),say("选择网格","Select cell"));
    selector.add(new Option(say("全市 · "+ids.length+" 个网格","City · "+ids.length+" cells"),-1));
    ids.forEach(i=>selector.add(new Option(location(i)+" · #"+data.nodes[i],i)));
    selector.onchange=()=>choose(+selector.value);
    const sidebar=box("risk-side",el("strong","",say("高风险网格","Highest risk")),ranking,selector,detail);
    const frame=cityMap(map.grid,false,source);
    const credit=credits(false);
    const opacity=el("input");
    opacity.type="range";opacity.min=0;opacity.max=100;opacity.value=66;
    opacity.oninput=()=>frame.style.setProperty("--intensity",opacity.value/100);
    const fade=el("label","",say("色块浓度","Opacity"));
    fade.append(opacity);
    const slider=label(el("input","metr-range"),say("回放时间","Replay hour"));
    slider.type="range";slider.min=0;slider.max=23;
    slider.oninput=()=>seek(+slider.value);
    const play=btn("",()=>{if(timer)return stop();
      play.textContent=say("暂停","Pause");
      timer=setInterval(()=>{
        if(!panel.isConnected||byId("visualization").hidden||document.hidden)return stop();
        h=(h+1)%24;paint();
      },850);
    },"metr-btn metr-play");
    const ruler=box("metr-ruler");
    for(const k of [0,6,12,18,23]){
      const mark=el("span",k&&k!==23?"metr-tick":"",time(k));
      if(mark.className)mark.style.left=(100*k/23)+"%";
      ruler.append(mark);
    }
    const presets=[8,12,18,22].map((k,i)=>btn(say(["早高峰","午间","晚高峰","夜间"],["AM peak","Noon","PM peak","Night"])[i],()=>seek(k)));
    const timeline=box("metr-timeline",play,box("metr-track",slider,ruler));
    const palette=box("risk-palette",...colors.map(c=>{const s=el("span");s.style.background=c;return s;}));
    const legend=box("risk-scale",el("span","",say("零","0")),palette,el("span","",say("高","High")));
    const layers=box("risk-bar risk-layers",fade,box("metr-choices",...presets));
    const stage=box("risk-stage",box("risk-base",frame,box("risk-bar risk-map-key",legend,credit)),sidebar);
    panel.replaceChildren(header,toolbar,stats,layers,stage,timeline);
    const method=el("p"),limits=el("p");
    guide.replaceChildren(el("strong","",say("网格风险值","Grid risk score")),method,limits,
      el("small","",say(city+"底图为近似对齐，非事故点位。风险值不是事故概率。","Approximate alignment, not crash locations. Scores are not probabilities.")));

    const heading=el("h2"),readout=box("risk-readout");
    const clear=btn(say("返回全市","City view"),()=>choose(-1));
    const plot=label(el("div","risk-plot"),say("逐小时风险，方向键调整时间","Hourly risk, arrow keys change time"));
    plot.tabIndex=0;plot.setAttribute("role","slider");
    plot.setAttribute("aria-valuemin",0);plot.setAttribute("aria-valuemax",23);
    const trend=el("section","sheet risk-trend");
    trend.append(box("risk-bar",heading,clear),readout,plot);
    const calendar=el("section","sheet risk-calendar");
    const weekgrid=box("risk-week"), weekNote=el("span","muted");
    calendar.append(box("risk-bar",el("h2","",say("一周风险分布","Weekly risk profile")),weekNote),weekgrid);
    chart.replaceChildren(trend,calendar);
    const weekly=data.sums.map((row,i)=>sum(row)/data.counts[Math.floor(i/24)]);
    const min=Math.min(...weekly),max=Math.max(...weekly);
    const hint=say("全市各时段平均风险总值 · 点击查看网格","Mean city totals · Select a time to view grid");
    weekNote.textContent=hint;
    weekgrid.append(el("span"),...hours.map(k=>el("span","",k%3===0||k===23?String(k).padStart(2,"0"):"")));
    const slots=[];
    for(const d of week){
      weekgrid.append(el("span","",names[d]));
      for(const k of hours){
        const v=weekly[24*d+k];
        const slot=btn("",()=>{mode=0;filter.value=d+3;h=k;refresh();panel.scrollIntoView({block:"center"});},"risk-slot");
        slot.style.background=colors[Math.round((v-min)/(max-min)*4)];
        slot.title=names[d]+" · "+time(k)+" · "+fmt(v);
        label(slot,slot.title);
        slot.onfocus=slot.onpointerenter=()=>weekNote.textContent=slot.title;
        slot.onblur=slot.onpointerleave=()=>weekNote.textContent=hint;
        slots.push(slot);weekgrid.append(slot);
      }
    }
    calendar.append(box("risk-week-scale",el("span","",fmt(min,2)),palette.cloneNode(true),el("span","",fmt(max,2))));


    function refresh(){
      stop();
      choices.forEach((b,i)=>b.setAttribute("aria-pressed",i===mode));
      date.hidden=mode!==1;filter.hidden=mode===1;
      date.dataset.last=date.value;
      const days=groups[+filter.value];
      scope.textContent=mode===1?date.value:source.start.slice(0,4)+" · "+sum(days.map(i=>data.counts[i]))+say(" 天"," days");
      if(mode===1){
        const offset=(date.valueAsNumber-Date.parse(source.start))/3600000;
        values=hours.map(k=>{
          const row=Array(400).fill(0), pairs=daily[offset+k];
          for(let j=0;j<pairs.length;j+=2)row[pairs[j]]=pairs[j+1];
          return row;
        });
        cuts=[1,2,3];
      }else ({values,cuts}=aggregate(data,days,mode===2));
      totals=values.map(sum);
      method.textContent=[
        say("汇总所选日期同一小时的风险，再除以天数。工作日按周一至周五计算。","Mean for the selected days at each hour. Weekdays are Monday–Friday."),
        say("显示所选日期每个小时的原始风险值。","Raw hourly risk scores on the selected date."),
        say("汇总所选日期每天从 00:00 到当前小时（含）的风险，23:00 为全天合计。","Sum from midnight through this hour across selected days. 23:00 includes the full day.")
      ][mode];
      limits.textContent=say("米白为零，正值由浅至深。分界值：","Ivory means zero. Positive values darken at thresholds of ")+cuts.map(v=>fmt(v,4)).join(" / ")+say("。",".");
      if(mode!==1) limits.textContent+=mode===0?
        say("按所选日期各小时网格均值的非零值第 50、80、95 百分位划分。"," Based on the 50th, 80th and 95th percentiles of positive hourly means."):
        say("按全天累计非零值的第 50、80、95 百分位划分。"," Based on the 50th, 80th and 95th percentiles of positive full-day totals.");
      choose(chosen);
    }
    function choose(i){
      chosen=i;selector.value=i;
      clear.hidden=i<0;
      heading.textContent=(i<0?say("全市","City"):say("网格 ","Cell ")+location(i))+" · "+(mode===2?say("累计风险变化","Cumulative risk"):say("全天风险变化","Hourly risk"));
      series=i<0?totals:values.map(row=>row[i]);
      baseline=i<0?null:totals.map(x=>x/ids.length);
      paint();
    }
    function inspect(){
      const i=hover<0?chosen:hover;
      if(i<0){
        detail.replaceChildren(el("span","",say("点击网格，对比该区域与全市网格均值。","Select a cell to compare with the city mean.")));
        return;
      }
      const row=values[h],v=row[i],rank=1+ids.filter(j=>row[j]>v).length;
      detail.replaceChildren(el("strong","",location(i)+" · #"+data.nodes[i]),
        el("span","",say("风险值 ","Risk ")+fmt(v,4)),
        el("span","",say("全市排名 ","Rank ")+(v?rank+" / "+ids.length:"—")));
    }
    function paint(){
      const row=values[h],order=ids.filter(i=>row[i]>0).sort((i,j)=>row[j]-row[i]);
      clock.textContent=time(h);total.textContent=fmt(totals[h],2);positive.textContent=order.length+" / "+ids.length;
      slider.value=h;slider.setAttribute("aria-valuetext",time(h));
      presets.forEach((b,i)=>b.setAttribute("aria-pressed",h===[8,12,18,22][i]));
      map.paint(row,cuts,chosen);
      map.grid.querySelector(".risk-pointed")?.classList.remove("risk-pointed");
      ranking.replaceChildren(...order.slice(0,5).map(i=>{
        const b=btn("",()=>choose(i),"risk-rank");
        const bar=el("i");
        bar.style.width=100*row[i]/row[order[0]]+"%";
        b.onpointerenter=b.onfocus=()=>map.grid.children[i].classList.add("risk-pointed");
        b.onpointerleave=b.onblur=()=>map.grid.children[i].classList.remove("risk-pointed");
        b.append(el("span","",location(i)),el("strong","",fmt(row[i])),bar);
        b.setAttribute("aria-pressed",i===chosen);
        return b;
      }));
      if(!order.length)ranking.append(el("span","muted",say("本时段风险均为零","All scores are zero")));
      inspect();
      slots.forEach((b,i)=>b.classList.toggle("is-current",mode===0&&(+filter.value-3)*24+h===i));
      readout.replaceChildren(el("strong","",time(h)),el("span","", (chosen<0?say("全市总值 ","City total "):say("当前网格 ","Cell "))+fmt(series[h],4)));
      if(baseline)readout.append(el("span","",say("网格均值 ","City mean ")+fmt(baseline[h],4)));
      draw();
    }
    function stop(){clearInterval(timer);timer=null;play.textContent=say("播放","Play");}
    function seek(k){stop();h=k;paint();}
    function enlarge(){
      const open=panel.closest("dialog");
      if(open)return open.close();
      const modal=label(el("dialog","metr-modal risk-modal"),header.textContent);
      const marker=document.createComment("risk");
      panel.before(marker);byId("visualization").append(modal);modal.append(panel);
      expand.textContent=say("关闭","Close");
      const close=()=>modal.close();
      window.addEventListener("popstate",close);
      modal.onclose=()=>{
        window.removeEventListener("popstate",close);
        marker.replaceWith(panel);modal.remove();
        expand.replaceChildren(say("放大网格","Enlarge"),icon("external"));
        expand.focus({preventScroll:true});
      };
      modal.showModal();
    }

    const left=51,right=19;
    function draw(){
      const w=plot.clientWidth;
      if(!w||!series)return;
      const peak=Math.max(...series,...(baseline||[]))||1;
      const unit=10**Math.floor(Math.log10(peak));
      const ceiling=Math.ceil(peak/unit*2)*unit/2;
      const x=k=>left+(w-left-right)*k/23, y=v=>164-148*v/ceiling;
      const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
      svg.setAttribute("viewBox","0 0 "+w+" 198");
      function add(tag,attrs,txt=""){
        const item=document.createElementNS(svg.namespaceURI,tag);
        for(const [a,v] of Object.entries(attrs))item.setAttribute(a,v);
        item.textContent=txt;svg.append(item);
      }
      for(const k of seq(5)){
        const v=ceiling*k/4;
        add("path",{d:"M"+left+","+y(v)+"H"+x(23),stroke:"var(--line)","stroke-dasharray":"3 3"});
        add("text",{x:left-7,y:y(v)+4,"text-anchor":"end"},fmt(v,ceiling<1?4:2));
      }
      for(const k of (w<500?[0,6,12,18,23]:[0,3,6,9,12,15,18,21,23]))
        add("text",{x:x(k),y:188,"text-anchor":"middle"},time(k));
      const line=a=>"M"+a.map((v,i)=>x(i)+","+y(v)).join("L");
      add("path",{d:line(series)+"V164H"+left+"Z",fill:"#d5834521"});
      if(baseline)add("path",{d:line(baseline),stroke:"#428b8a",fill:"none","stroke-width":2,"stroke-dasharray":"5 4"});
      add("path",{d:line(series),fill:"none",stroke:"var(--action-deep)","stroke-width":2.6,"stroke-linejoin":"round"});
      add("path",{d:"M"+x(h)+",10V164",stroke:"var(--action-deep)","stroke-dasharray":"4 3"});
      add("circle",{cx:x(h),cy:y(series[h]),r:5,fill:"var(--action-deep)",stroke:"var(--sheet)","stroke-width":2});
      plot.setAttribute("aria-valuenow",h);plot.setAttribute("aria-valuetext",time(h));
      plot.replaceChildren(svg);
    }
    function scrub(e){
      const k=Math.round(23*(e.clientX-plot.getBoundingClientRect().left-left)/(plot.clientWidth-left-right));
      seek(Math.max(0,Math.min(23,k)));
    }
    plot.onpointerdown=e=>{plot.setPointerCapture(e.pointerId);scrub(e);};
    plot.onpointermove=e=>{if(plot.hasPointerCapture(e.pointerId))scrub(e);};
    plot.onkeydown=e=>{
      const k={ArrowLeft:h-1,ArrowRight:h+1,Home:0,End:23}[e.key];
      if(k!=null){e.preventDefault();seek(Math.max(0,Math.min(23,k)));}
    };
    new ResizeObserver(draw).observe(plot);
    refresh();
  }
  return {detail,thumbnail};
})();


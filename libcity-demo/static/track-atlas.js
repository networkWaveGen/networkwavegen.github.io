"use strict";

// Each city has its own tile grid, date range and request cache.
function createTrackAtlas(beijing) {
  const root = beijing ? "./static/beijing-tracks/" : "./static/chengdu-tracks/";
  const [ox,oy,rows,coreTop,coreHeight,metres] = beijing
    ? [3364,1544,16,5,6,7505] : [3224,1676,12,3,5,8410];
  const zhCity=beijing?"北京":"成都",enCity=beijing?"Beijing":"Chengdu";
  const say = (zh,en) => document.documentElement.lang === "en" ? en : zh;
  const fmt = n=>n.toLocaleString("en-US");
  const pad = n=>String(n).padStart(2,"0");
  const clock = (n,short=false)=>pad(Math.floor(n/3600))+":"+pad(Math.floor(n/60)%60)+(short?"":":"+pad(Math.floor(n)%60));
  const elapsed = n=>Math.floor(n/60)+":"+pad(Math.floor(n%60));
  const date = d=>(beijing?"2013-10-":"2014-08-")+pad(d);
  const limit = (n,a,b)=>Math.min(b,Math.max(a,n));
  const box = (cls,...nodes)=>{
    const div=el("div",cls); div.append(...nodes); return div;
  };
  const button = (label,fn,cls="")=>{
    const b=el("button","metr-btn ui-press "+cls,label);
    b.type="button"; b.onclick=fn; return b;
  };
  function menu(name){
    const s=el("select","metr-select");
    s.setAttribute("aria-label",name);
    return s;
  }
  const cache=new Map();
  function asset(file){
    if(!cache.has(file)){
      if(file.endsWith(".bin")){
        const keys=Array.from(cache.keys()).filter(k=>k.endsWith(".bin"));
        if(keys.length>=3)cache.delete(keys[0]);
      }
      const url=root+file;
      let task;
      if(file.endsWith(".webp")){
        const pic=new Image();
        pic.src=url;
        task=pic.decode().then(()=>pic);
      }else if(file.endsWith(".bin")){
        task=fetch(url).then(r=>{if(!r.ok)throw Error();return r.arrayBuffer();}).then(unpack);
      }else task=json(url);
      cache.set(file,task.catch(err=>{cache.delete(file);throw err;}));
    }
    return cache.get(file);
  }
  function credit(){
    const c=box("metr-credit");
    for(const [name,url] of [["OpenFreeMap","https://openfreemap.org/"],["© OpenMapTiles","https://openmaptiles.org/"],["© OpenStreetMap","https://www.openstreetmap.org/copyright"]]){
      const a=el("a","",name); a.href=url; a.target="_blank";a.rel="noopener";c.append(a);
    }
    return c;
  }
  // Local z12 Mercator tile coordinates. The plate is registered to the observations.
  function point(t,x,y,d){
    return {t,x:(x/1e6+180)*4096/360-ox,y:2048*(1-Math.asinh(Math.tan(y*Math.PI/180e6))/Math.PI)-oy,d:d/1e6};
  }
  function trip(id,p){
    // The four speeds in the source are not a single vehicle reading.
    // The value at index j describes the interval ending at point j.
    const speeds=beijing ? p.map((q,j)=>j ? 3600*(q.d-p[j-1].d)/(q.t-p[j-1].t) : 0) : null;
    return {id,p,start:p[0].t,end:p.at(-1).t,length:p.at(-1).d,speeds};
  }
  function unpack(buffer){
    const data=new DataView(buffer),trips=[];
    let i=0;
    const read=()=>{const v=data.getUint32(i,true);i+=4;return v;};
    while(i<buffer.byteLength){
      const id=read(),n=read(),p=[];
      if(n<2 || n>1000)throw Error("Invalid trajectory");
      for(let j=0;j<n;j++)p.push(point(read(),read(),read(),read()));
      trips.push(trip(id,p));
    }
    return trips;
  }
  function position({p},t){
    let i=1;
    while(i<p.length-1 && p[i].t<=t)i++;
    const a=p[i-1],b=p[i],f=limit((t-a.t)/Math.max(1,b.t-a.t),0,1);
    return {x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f,d:a.d+(b.d-a.d)*f,t,i,
      angle:Math.atan2(b.y-a.y,b.x-a.x)};
  }
  function fit(p,minWidth=.42){
    const x=p.map(q=>q.x),y=p.map(q=>q.y);
    const a=Math.min(...x),b=Math.max(...x),c=Math.min(...y),d=Math.max(...y);
    return {x:(a+b)/2,y:(c+d)/2,w:Math.max(minWidth,1.37*(b-a),2.45*(d-c))};
  }
  function view(cam,width){
    const k=width/cam.w;
    return {k,x:a=>width/2+(a-cam.x)*k,y:b=>width*9/32+(b-cam.y)*k};
  }
  function canvasContext(canvas,w,h){
    const ratio=Math.min(2,window.devicePixelRatio||1);
    if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
      canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
    }
    const c=canvas.getContext("2d");
    c.setTransform(ratio,0,0,ratio,0,0);
    c.clearRect(0,0,w,h);
    c.lineJoin=c.lineCap="round";
    return c;
  }
  function stroke(c,color,width){
    c.lineWidth=width;c.strokeStyle=color;c.stroke();
  }
  function dot(c,x,y,r,color,border=1.5){
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill();
    if(border)stroke(c,"#fffefa",border);
  }
  function taxi(c,x,y,angle,size){
    c.save();c.translate(x,y);c.rotate(angle);c.scale(size,size);
    const rect=(a,b,w,h,r,fill,outline)=>{
      c.beginPath();c.roundRect(a,b,w,h,r);c.fillStyle=fill;c.fill();
      if(outline)stroke(c,outline,1.5);
    };
    c.shadowColor="#13292870";c.shadowBlur=5;c.shadowOffsetY=2;
    rect(-16,-9,32,18,6,"#fdbd49","#fff");
    c.shadowColor="transparent";
    rect(-14,-7,28,14,4,"#fab83b","#85542a");
    rect(-10,-6,18,12,3,"#203e44");
    rect(-6,-5,9,10,2,"#ffc24c");
    rect(-3,-4,3,8,1,"white");
    rect(11,-5,2,3,1,"#ffffd8");rect(11,2,2,3,1,"#ffffd8");
    rect(-14,-5,2,3,1,"#c54c30");rect(-14,2,2,3,1,"#c54c30");
    c.restore();
  }
  function drawTrip(c,v,tr,now,points,small){
    const {x,y}=v, p=tr.p, first=p[0],last=p.at(-1);
    const s=small ? .79 : 1;
    c.beginPath();
    for(const a of p)c.lineTo(x(a.x),y(a.y));
    stroke(c,"#fffdf8",8*s);
    c.setLineDash([7*s,6*s]);stroke(c,"#667678",3.6*s);c.setLineDash([]);
    c.beginPath();
    for(let i=0;i<now.i;i++)c.lineTo(x(p[i].x),y(p[i].y));
    c.lineTo(x(now.x),y(now.y));stroke(c,"#106961",5*s);
    if(points)for(const a of p)dot(c,x(a.x),y(a.y),3.6,a.t<=now.t?"#165b58":"#728285");
    for(const [a,color,name] of [[first,"#218056",say("起","A")],[last,"#ba4d30",say("终","B")]]){
      const u=x(a.x),w=y(a.y);
      dot(c,u,w,12*s,color,2.4*s);
      c.fillStyle="white";c.textAlign="center";c.textBaseline="middle";
      c.font="bold "+(13*s)+"px sans-serif";c.fillText(name,u,w+0.6);
    }
    if(now.t>tr.start && now.t<tr.end)taxi(c,x(now.x),y(now.y),now.angle,s);
  }
  function thumbnail(){
    const canvas=el("canvas"),frame=box("cd-map",canvas),wrap=box("metr-mini cd-mini",frame,credit());
    Promise.all([asset("preview.json"),asset("mini.webp")]).then(([meta,bg])=>{
      const tr=trip(meta.id,meta.points.map(p=>point(...p))),cam=fit(tr.p);
      const [x,y,w,h]=meta.crop;
      function paint(f=.56){
        const c=canvasContext(canvas,400,225),v=view(cam,400);
        c.drawImage(bg,v.x(x),v.y(y),v.k*w,v.k*h);
        drawTrip(c,v,tr,position(tr,tr.start+(tr.end-tr.start)*f),false,true);
      }
      paint();
      frame.append(el("span",beijing?"metr-stamp bj-stamp":"metr-stamp",tr.length.toFixed(2)+" km · "+elapsed(tr.end-tr.start)));
      if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;
      let frameId;
      wrap.onmouseenter=()=>{
        const start=performance.now();
        function loop(t){
          if(!wrap.isConnected)return;
          const f=limit((t-start)/4200,0,1);
          paint(f);if(f<1)frameId=requestAnimationFrame(loop);
        }
        frameId=requestAnimationFrame(loop);
      };
      wrap.onmouseleave=()=>{cancelAnimationFrame(frameId);paint();};
    }).catch(()=>frame.replaceChildren(el("span","muted",say("预览暂不可用","Preview unavailable"))));
    return wrap;
  }
  function detail(source,info){
    const panel=el("section","sheet metr-panel cd-panel"),chart=el("section","sheet cd-chart");
    const guide=box("metr-note cd-guide");info.append(guide);
    chart.hidden=true;
    async function start(){
      panel.replaceChildren(el("p","muted",say("正在加载"+zhCity+"轨迹…","Loading "+enCity+" trips…")));
      try{
        const meta=await asset("preview.json");
        const [city,outer,names,day]=await Promise.all(["city12.webp","city10.webp","names.json",meta.day+".bin"].map(asset));
        if(!panel.isConnected)return;
        chart.hidden=false;
        init(panel,chart,guide,meta,city,outer,names,day);
      }catch(error){
        console.error(error);
        panel.replaceChildren(button(say("加载失败，点击重试","Loading failed · Retry"),start));
      }
    }
    start();
    return {panel,chart};
  }

  function init(panel,chart,guide,meta,city,outer,names,trips){
    let mode=0,day=meta.day,tr=trips.find(t=>t.id===meta.id),time=0,from=0,to=0;
    let cam,dailyPeak,active=[],playing=false,raf,epoch=0,period=0,density,counts,peaks;
    const cityView=beijing?{x:8.03,y:8.25,w:7.55}:{x:8.01,y:5.24,w:3.95};
    const canvas=el("canvas"),base=el("canvas"),frame=box("cd-map",base,canvas);
    canvas.setAttribute("aria-label",say(zhCity+"出租车轨迹地图",enCity+" taxi map"));
    const stamp=el("span","muted");
    const expand=button(say("放大地图","Enlarge"),enlarge,"metr-enlarge");
    expand.append(icon("external"));
    const header=box("metr-head",box("",el("h2","",say(zhCity+"出租车轨迹",enCity+" taxi trips")),stamp),expand);
    const tabs=say(["单条轨迹","多车回放","轨迹密度"],["Single trip","Fleet","Density"]).map((s,i)=>button(s,()=>switchMode(i)));
    const dates=menu(say("记录日期","Recording date"));
    for(const [d] of meta.days)dates.add(new Option(date(d),d));
    dates.value=day;
    const options=box("metr-presets",box("metr-choices",...tabs),dates);
    const status=el("p","muted");status.hidden=true;status.setAttribute("role","status");
    const zoomIn=button("+",()=>zoom(.6)),zoomOut=button("−",()=>zoom(1/.6));
    zoomIn.setAttribute("aria-label",say("放大","Zoom in"));
    zoomOut.setAttribute("aria-label",say("缩小","Zoom out"));
    const tools=box("metr-tools",zoomIn,zoomOut,button(say("复位","Fit"),reset));
    const scale=el("span","cd-scale");
    frame.append(tools,scale);
    const play=button("",()=>playing?stop():run(),"metr-play");
    const rate=menu(say("回放倍速","Playback speed"));
    for(const r of [30,60,120])rate.add(new Option(r+"×",r));
    rate.value=60;
    const slider=el("input","metr-range");slider.type="range";slider.step=1;
    slider.setAttribute("aria-label",say("回放时间","Playback time"));
    const startAt=el("span"),endAt=el("span");
    const rewind=button("↶",()=>seek(from),"cd-rewind");
    rewind.title=say("回到起点","Back to start");
    rewind.setAttribute("aria-label",rewind.title);
    const timeline=box("metr-timeline",play,rewind,box("metr-track",slider,box("metr-ruler",startAt,endAt)),rate);
    const stats=box("cd-stats"),items=Array.from({length:4},()=>box("",el("span"),el("strong")));
    stats.append(...items);
    const select=menu(say("选择轨迹","Choose trip"));
    const gps=el("input");gps.type="checkbox";gps.onchange=draw;
    const gpsLabel=el("label","cd-gps"),gpsText=el("span");gpsLabel.append(gps,gpsText);
    const next=button(say("换一条 ↻","Next ↻"),()=>{
      select.selectedIndex=(select.selectedIndex+1)%trips.length;select.onchange();
    });
    const controls=box("metr-foot");
    const chartTitle=el("h2"),chartValue=el("strong"),plot=el("canvas","cd-plot");
    plot.tabIndex=0;plot.setAttribute("role","slider");
    const chartHead=box("metr-head",chartTitle,chartValue);
    chart.replaceChildren(chartHead,plot);
    let speed=false;
    const metrics=box("metr-choices bj-metrics");
    const method=el("p","muted bj-method",say(
      "区间平均速度由相邻 GPS 点的累计距离差和时间差计算，不代表瞬时车速。",
      "Average speed between consecutive GPS fixes, calculated from changes in distance and time. Not instantaneous speed."));
    if(beijing){
      for(const [i,name] of say(["行驶距离","区间速度"],["Distance","Speed"]).entries()){
        metrics.append(button(name,()=>{
          speed=i===1;
          syncChart();
          draw();
        }));
      }
      chartHead.insertBefore(metrics,chartValue);
      chart.append(method);
    }
    function syncChart(){
      metrics.hidden=mode!==0;
      method.hidden=mode!==0||!speed;
      Array.from(metrics.children).forEach((b,i)=>b.setAttribute("aria-pressed",i===Number(speed)));
      if(!mode)chartTitle.textContent=(speed?say("区间平均速度","Average segment speed"):say("累计行驶距离","Cumulative distance"))+" · #"+tr.id;
      plot.setAttribute("aria-label",chartTitle.textContent);
    }
    panel.replaceChildren(header,options,status,frame,stats,timeline,controls,credit());
    function setDay(){
      select.replaceChildren();
      const deltas=new Int32Array(86401);
      for(const a of trips){
        select.add(new Option(say("轨迹 #","Trip #")+a.id+" · "+clock(a.start,true)+" · "+a.length.toFixed(2)+" km",a.id));
        deltas[a.start]++;deltas[a.end+1]--;
      }
      for(let i=1;i<86400;i++)deltas[i]+=deltas[i-1];
      counts=deltas;dailyPeak=deltas.reduce((a,b)=>Math.max(a,b),0);
      peaks=[7,11,17].map(h=>{
        let best=h*3600;
        for(let s=best;s<(h+3)*3600;s++)if(counts[s]>counts[best])best=s;
        return best;
      });
      select.value=tr.id;
    }
    async function load(change){
      stop();
      const seq=++epoch;status.hidden=false;status.textContent=say("正在读取…","Loading…");
      try{
        const apply=await change();
        if(seq!==epoch)return;
        status.hidden=true;apply();
      }catch(err){
        if(seq!==epoch)return;
        dates.value=day;status.textContent=say("数据未能加载，请重试。","Unable to load. Try again.");
      }
    }
    dates.onchange=()=>load(async()=>{
      const d=+dates.value,rows=await asset(d+".bin");
      return ()=>{day=d;trips=rows;tr=rows.find(v=>v.id===meta.id)||rows[0];setDay();switchMode(mode);};
    });
    select.onchange=()=>{tr=trips[select.selectedIndex];switchMode(0);};
    function setPeriod(i){
      load(async()=>{
        const pic=await asset("density"+i+".webp");
        return ()=>{period=i;density=pic;switchMode(2,true);};
      });
    }
    function switchMode(i,ready=false){
      if(i===2&&!ready&&!density){setPeriod(0);return;}
      ++epoch;stop();status.hidden=true;dates.value=day;
      const retain=ready&&mode===2;
      mode=i;
      tabs.forEach((b,j)=>b.setAttribute("aria-pressed",j===mode));
      stamp.textContent=mode===2?meta.days.length+say(" 天汇总"," recorded days"):say("历史回放","Replay");
      dates.hidden=timeline.hidden=mode===2;
      controls.classList.toggle("metr-choices",mode!==0);
      const legends=[
        [say("轨迹图例","Trip key"),say("已行驶","Travelled"),say("剩余轨迹","Remaining"),say("起点","Start"),say("终点","End")],
        [say("在途车辆","Active taxis"),say("当前位置","Current position"),say("近 3 分钟轨迹","3 min trail")],
        [say("经过轨迹数","Trips per cell"),say("少","Low"),say("多","High")]
      ][i];
      guide.replaceChildren(el("strong","",legends[0]));
      const key=box("cd-key cd-key"+mode);
      for(const text of legends.slice(1))key.append(el("span","",text));
      if(mode===2)key.insertBefore(el("i","cd-gradient"),key.lastChild);
      guide.append(key,el("small","",[
        beijing ? say("出发时间按 15 分钟时段还原。采样点间为直线插值，未做道路匹配。拖动下方曲线可定位行程。","Starts use 15-minute bins. GPS fixes are interpolated, not road matched. Drag the chart to seek.") : say("按原始时间戳回放，采样点间为直线插值，未做道路匹配。拖动下方曲线可定位行程。","Interpolated between GPS fixes, not road matched. Drag the chart to seek."),
        beijing ? say("按数据集的 15 分钟出发时段和采样时间差回放。点击车辆查看行程，时段按钮定位到在途样本最多的时刻。","Replayed using 15-minute departure bins and recorded offsets. Select a vehicle to inspect a trip. Presets jump to sample peaks.") : say("仅展示当天样本。点击车辆查看单条轨迹。时段按钮定位至该时段在途样本最多的时刻。","Daily sample only. Select a taxi to inspect its trip. Presets jump to the busiest moment of each period."),
        say("按出发时间筛选。每个约 "+Math.round(metres/128)+" 米的网格内，同一轨迹只计一次。颜色表示相对密度。","Filtered by departure. Each trip counts once per ~"+Math.round(metres/128)+" m cell. Colours show relative density.")
      ][mode]));
      const titles=[
        say(["当前时间","已用时间","已行驶","全程"],["Time","Elapsed","Travelled","Total"]),
        say(["当前时间","在途样本","当日轨迹","当日峰值"],["Time","Active","Day trips","Peak"]),
        say(["出发时段","轨迹数","记录天数","单格峰值"],["Departures","Trips","Days","Cell peak"])
      ][mode];
      items.forEach((n,j)=>n.firstChild.textContent=titles[j]);
      chartTitle.textContent=[
        "",
        say("当日在途车辆数","Active taxis by time")+" · "+date(day),
        say("各时段出发轨迹数 · ","Trip departures · ")+meta.days.length+say(" 天"," days")
      ][mode];
      syncChart();
      if(!mode){
        gpsText.textContent=say("采样点","GPS points")+" · "+tr.p.length;
        controls.replaceChildren(select,next,gpsLabel);
        from=tr.start;to=tr.end;time=from+(to-from)*.56;
      }else if(mode===1){
        const presets=say(["早间","午间","晚间"],["Morning","Midday","Evening"]).map((label,j)=>{
          const b=button(label+" · "+clock(peaks[j],true),()=>seek(peaks[j]));
          b.title=clock(peaks[j]);return b;
        });
        controls.replaceChildren(...presets);
        from=Math.min(...trips.map(v=>v.start));to=Math.max(...trips.map(v=>v.end));
        time=peaks.reduce((a,b)=>counts[b]>counts[a]?b:a);
      }else{
        controls.replaceChildren(...say(["全天","早间","午间","晚间"],["All day","Morning","Midday","Evening"]).map((s,j)=>{
          const b=button(s,()=>setPeriod(j));b.setAttribute("aria-pressed",j===period);return b;
        }));
        from=0;to=24;time=period;
      }
      slider.min=from;slider.max=to;
      startAt.textContent=clock(from);endAt.textContent=clock(to);
      plot.setAttribute("aria-valuemin",mode===2?0:from);
      plot.setAttribute("aria-valuemax",mode===2?3:to);
      if(retain){mapBase();draw();}else reset();
    }

    function reset(){cam=mode?{...cityView}:fit(tr.p);mapBase();draw();}
    function zoom(f){cam.w=limit(cam.w*f,.26,15.99);mapBase();draw();}
    function mapBase(){
      paintPlate({frame,base,cam,tr,city,outer,names,zoomIn,zoomOut,scale,mode,density});
    }

    function draw(){
      if(!cam)return;
      const w=frame.clientWidth;
      if(!w)return;
      const c=canvasContext(canvas,w,w*9/16),v=view(cam,w);
      let values;
      if(!mode){
        const now=position(tr,time);
        drawTrip(c,v,tr,now,gps.checked,w<450);
        values=[clock(time),elapsed(time-from),now.d.toFixed(2)+" km",tr.length.toFixed(2)+" km"];
        chartValue.textContent=clock(time)+" · "+(speed?tr.speeds[now.i].toFixed(1)+" km/h":now.d.toFixed(2)+" km");
      }else if(mode===1){
        active=[];
        for(const a of trips){
          if(a.start>time||a.end<Math.floor(time))continue;
          const now=position(a,Math.min(a.end,time)),u=v.x(now.x),b=v.y(now.y);
          const tail=position(a,time-180);
          c.beginPath();c.moveTo(v.x(tail.x),v.y(tail.y));
          for(let i=tail.i;i<now.i;i++)c.lineTo(v.x(a.p[i].x),v.y(a.p[i].y));
          c.lineTo(u,b);stroke(c,"#08756cc5",2.4);
          active.push({a,u,b});
        }
        for(const {u,b} of active)dot(c,u,b,w<450?3.8:5.4,"#ca5c2e");
        values=[clock(time),active.length,fmt(trips.length),dailyPeak];
        chartValue.textContent=clock(time)+" · "+active.length+say(" 辆"," taxis");
        Array.from(controls.children).forEach((b,i)=>b.setAttribute("aria-pressed",Math.floor(time)===peaks[i]));
      }else{
        const [lo,hi]=meta.periods[period];
        const total=meta.hourly.slice(lo,hi).reduce((a,b)=>a+b);
        values=[period?pad(lo)+":00–"+hi+":00":say("全天","All day"),fmt(total),meta.days.length,fmt(meta.peaks[period])];
        chartValue.textContent=values[0]+" · "+fmt(total)+say(" 条"," trips");
      }
      items.forEach((item,i)=>{const val=String(values[i]);if(item.lastChild.textContent!==val)item.lastChild.textContent=val;});
      slider.value=Math.floor(time);slider.setAttribute("aria-valuetext",values[0]);
      plot.setAttribute("aria-valuenow",Math.floor(time));plot.setAttribute("aria-valuetext",values[0]);
      const caption=playing?say("暂停","Pause"):time>=to?say("重播","Replay"):say("播放","Play");
      if(play.textContent!==caption)play.textContent=caption;
      drawChart();
    }
    function area(){
      const w=plot.clientWidth,h=plot.clientHeight;
      return {w,h,left:w<500?34:46,right:w-(w<500?26:34),top:12,bottom:h-29};
    }
    function drawChart(){
      const {w,h,left,right,top,bottom}=area();
      if(w<100||!h)return;
      const c=canvasContext(plot,w,h);
      const showSpeed=mode===0&&speed;
      const max=showSpeed?Math.max(10,Math.ceil(Math.max(...tr.speeds)/10)*10):mode===0?Math.ceil(tr.length)||1:mode===1?Math.ceil(dailyPeak/5)*5:Math.ceil(Math.max(...meta.hourly)/100)*100;
      const x=t=>left+(right-left)*(t-from)/(to-from);
      const y=n=>bottom-(bottom-top)*n/max;
      const text=getComputedStyle(chart).color;
      c.font=(w<520?10:12)+"px sans-serif";c.textBaseline="middle";
      const divs=max%4===0?4:max%3===0?3:2;
      for(let i=0;i<=divs;i++){
        const val=i*max/divs;
        c.beginPath();c.moveTo(left,y(val));c.lineTo(right,y(val));c.globalAlpha=.14;stroke(c,text,1);
        c.globalAlpha=.8;c.fillStyle=text;c.textAlign="right";c.fillText(fmt(val),left-8,y(val));
      }
      c.textAlign="center";
      const n=w<500?3:6;
      for(let i=0;i<=n;i++){
        const val=from+(to-from)*i/n;
        c.fillText(mode===2?pad(val)+":00":clock(val,mode===1),x(val),h-10);
      }
      c.globalAlpha=1;
      const teal=document.documentElement.dataset.theme==="dark"?"#80cfbf":"#176d68";
      if(mode===2){
        const [lo,hi]=meta.periods[period];
        meta.hourly.forEach((num,i)=>{
          c.fillStyle=teal;c.globalAlpha=i>=lo&&i<hi ? .9 : .22;
          c.fillRect(x(i)+1,y(num),x(i+1)-x(i)-2,bottom-y(num));
        });
        return;
      }
      c.beginPath();
      if(showSpeed){
        for(let i=1;i<tr.p.length;i++){
          const level=y(tr.speeds[i]);
          c.lineTo(x(tr.p[i-1].t),level);
          c.lineTo(x(tr.p[i].t),level);
        }
      }else if(!mode){for(const q of tr.p)c.lineTo(x(q.t),y(q.d));}
      else {
        // Preserve short occupancy peaks even when the day spans few screen pixels.
        const step=Math.max(1,Math.floor((to-from)/(right-left)/2));
        for(let s=from;s<to;s+=step){
          let high=s;
          for(let j=s+1;j<Math.min(to+1,s+step);j++)if(counts[j]>counts[high])high=j;
          c.lineTo(x(high),y(counts[high]));
        }
        c.lineTo(right,y(counts[to]));
      }
      stroke(c,teal,2.6);
      c.lineTo(right,bottom);c.lineTo(left,bottom);c.closePath();
      const fill=c.createLinearGradient(0,top,0,bottom);
      fill.addColorStop(0,teal+"38");fill.addColorStop(1,teal+"04");
      c.fillStyle=fill;c.fill();
      const pos=x(time),val=mode?active.length:showSpeed?tr.speeds[position(tr,time).i]:position(tr,time).d;
      c.beginPath();c.moveTo(pos,top);c.lineTo(pos,bottom);stroke(c,"#bb6339",1.6);
      dot(c,pos,y(val),5.5,"#bb6339",2);
    }
    function stop(){
      cancelAnimationFrame(raf);playing=false;play.textContent=say("播放","Play");
    }
    function run(){
      if(time>=to)time=from;
      let last=performance.now();
      playing=true;
      function step(t){
        if(!panel.isConnected||document.hidden||byId("visualization").hidden){stop();return;}
        if(t-last>=32){
          time=Math.min(to,time+(t-last)*Number(rate.value)/1000);
          if(time>=to)stop();
          last=t;draw();
        }
        if(playing)raf=requestAnimationFrame(step);
      }
      raf=requestAnimationFrame(step);
    }
    function seek(t){stop();time=limit(t,from,to);draw();}
    slider.oninput=()=>seek(+slider.value);
    function scrub(e){
      const {left,right}=area();
      const f=limit((e.clientX-plot.getBoundingClientRect().left-left)/(right-left),0,1);
      if(mode===2){
        const h=f*24;
        setPeriod(Math.max(0,meta.periods.findIndex(([a,b],i)=>i>0&&h>=a&&h<b)));
      }else seek(Math.round(from+f*(to-from)));
    }
    plot.onpointerdown=e=>{plot.setPointerCapture(e.pointerId);scrub(e);};
    plot.onpointermove=e=>{if(mode!==2&&plot.hasPointerCapture(e.pointerId))scrub(e);};
    plot.onkeydown=e=>{
      const dir={ArrowLeft:-1,ArrowRight:1,Home:-Infinity,End:Infinity}[e.key];
      if(!dir)return;
      e.preventDefault();
      if(mode===2)setPeriod(limit(period+dir,0,3));else seek(time+dir*(mode?60:1));
    };
    let drag;
    canvas.onpointerdown=e=>{
      if(e.button!==0)return;
      canvas.setPointerCapture(e.pointerId);
      drag={x:cam.x,y:cam.y,u:e.clientX,b:e.clientY,moved:false};
    };
    canvas.onpointermove=e=>{
      if(!drag)return;
      const dx=e.clientX-drag.u,dy=e.clientY-drag.b;
      if(Math.hypot(dx,dy)>4)drag.moved=true;
      if(!drag.moved)return;
      cam.x=drag.x-dx*cam.w/frame.clientWidth;cam.y=drag.y-dy*cam.w/frame.clientWidth;
      mapBase();draw();
    };
    canvas.onpointercancel=()=>{drag=null;};
    canvas.onpointerup=e=>{
      if(!drag)return;
      const click=!drag.moved;drag=null;
      if(!click||mode===2)return;
      const rect=canvas.getBoundingClientRect(),v=view(cam,frame.clientWidth);
      const dist=(x,y)=>Math.hypot(e.clientX-rect.left-x,e.clientY-rect.top-y);
      if(mode===1){
        const item=active.find(a=>dist(a.u,a.b)<13);
        if(item){
          const t=time;tr=item.a;select.value=tr.id;switchMode(0);seek(t);
        }
      }else{
        let min=18,hit;
        for(const p of tr.p){
          const d=dist(v.x(p.x),v.y(p.y));
          if(d<min){min=d;hit=p;}
        }
        if(hit)seek(hit.t);
      }
    };
    function enlarge(){
      const opened=panel.closest("dialog");
      if(opened)return opened.close();
      const modal=el("dialog","metr-modal cd-modal"),marker=document.createComment("trip-map");
      modal.setAttribute("aria-label",say(zhCity+"出租车轨迹",enCity+" taxi trips"));
      panel.before(marker);byId("visualization").append(modal);modal.append(panel);
      expand.textContent=say("关闭","Close");
      const close=()=>modal.close();
      window.addEventListener("popstate",close);
      modal.onclose=()=>{
        window.removeEventListener("popstate",close);
        marker.replaceWith(panel);modal.remove();
        expand.replaceChildren(say("放大地图","Enlarge"),icon("external"));expand.focus({preventScroll:true});
      };
      modal.showModal();
    }
    const resize=new ResizeObserver(()=>{if(cam&&panel.isConnected){mapBase();draw();}});
    resize.observe(frame);resize.observe(plot);
    const theme=new MutationObserver(drawChart);
    theme.observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});
    const cleanup=new MutationObserver(()=>{
      if(!panel.isConnected){stop();resize.disconnect();theme.disconnect();cleanup.disconnect();}
    });
    cleanup.observe(byId("visualization"),{childList:true,subtree:true});
    setDay();switchMode(0);
  }
  function paintPlate({frame,base,cam,tr,city,outer,names,zoomIn,zoomOut,scale,mode,density,minWidth=.26}){
    const w=frame.clientWidth,h=w*9/16;
    if(!w)return;
    cam.x=limit(cam.x,cam.w/2,16-cam.w/2);
    cam.y=limit(cam.y,cam.w*9/32,rows-cam.w*9/32);
    const v=view(cam,w),c=canvasContext(base,w,h);
    zoomIn.disabled=cam.w<=minWidth;zoomOut.disabled=cam.w>=15.99;
    c.drawImage(outer,v.x(0),v.y(0),16*v.k,rows*v.k);
    if(cam.w<(beijing?6:8))c.drawImage(city,v.x(5),v.y(coreTop),6*v.k,coreHeight*v.k);
    if(mode===2)c.drawImage(density,v.x(0),v.y(0),16*v.k,rows*v.k);
    const blocks=[],used=new Set();
    c.textAlign="center";c.textBaseline="middle";
    for(const [rank,x,y,name] of names){
      const u=v.x(x),b=v.y(y);
      if(u<32||b<18||u>w-36||u>w-52&&b<148||mode!==0&&rank>1&&cam.w>=3||b>h-18||used.has(name)||rank===3&&cam.w>1.6||rank>1&&cam.w>5)continue;
      const size=(rank===0?16:rank<3?14:12)*(w<500 ? .85 : 1);
      const width=name.length*size/2;
      if(u<width+5||u>w-width-5||blocks.some(([a,d,r])=>Math.abs(a-u)<r+width+26&&Math.abs(d-b)<36))continue;
      if(!mode&&tr.p.some(q=>Math.abs(v.x(q.x)-u)<width+8&&Math.abs(v.y(q.y)-b)<15))continue;
      blocks.push([u,b,width]);used.add(name);
      c.font=(rank===0?700:500)+" "+size+"px sans-serif";
      c.strokeStyle="#faf8efed";c.lineWidth=3;c.strokeText(name,u,b);
      c.fillStyle=rank===0?"#465553":"#66726c";c.fillText(name,u,b);
    }
    const m=cam.w*metres/w;
    const scaleM=[20,50,100,200,500,1000,2000,5000,10000,20000].filter(n=>n/m<Math.min(98,w*.24)).pop()||20;
    scale.style.width=scaleM/m+"px";scale.textContent=scaleM>=1000?scaleM/1000+" km":scaleM+" m";
  }

  const tools={say,fmt,pad,elapsed,limit,box,button,menu,asset,credit,point,position,
    fit,view,canvasContext,stroke,dot,paintPlate,taxi};
  return {thumbnail,detail,tools};
}
const trackAtlas=createTrackAtlas(false);
const beijingTrackAtlas=createTrackAtlas(true);



"use strict";

// Porto: START road segments, not the UCI grid-flow layer.
const portoTrackAtlas=(()=>{
  const {say,pad,elapsed,limit,box,button,menu,credit,fit,view,canvasContext,stroke,dot,taxi}=beijingTrackAtlas.tools;
  const inks=["#006b66","#bc4831","#db960b"];
  const distance=r=>r.length.toFixed(2)+" km";
  const speed=r=>(r.length*3600/r.end).toFixed(1)+" km/h";
  const letter=r=>r.index?"B":"A";
  const color=r=>inks[+!!r.index];
  const project=([lon,lat])=>({x:(lon+180)*4096/360-1949,y:2048*(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)-1533});
  const tripName=r=>[say("原始轨迹","Original"),say("相似轨迹","Similar"),say("绕行样本","Detour")][r.index];

  // Use the full road geometry. Treat first/last fixes as endpoint anchors;
  // intermediate timestamps denote the middle of each segment for replay.
  function trip(row,roads,index){
    const p=[],anchors=[],segments=[];
    let length=0;
    row.path.forEach((id,i)=>{
      const [metres,line]=roads[id];
      const seg=line.map(([x,y])=>project([x/1e6,y/1e6]));
      const arc=[0];
      for(let j=1;j<seg.length;j++)
        arc.push(arc[j-1]+Math.hypot(seg[j].x-seg[j-1].x,seg[j].y-seg[j-1].y));
      const d=length+(i===0?0:i===row.path.length-1?metres/1000:metres/2000);
      const t=row.times[i];
      // Multiple short roads may carry the same whole-second timestamp.
      if(anchors.at(-1)?.t!==t)anchors.push({d,t});
      else if(t>0)anchors.at(-1).d=d;
      for(let j=0;j<seg.length;j++){
        if((i>0 && j===0)||(j>0 && arc[j]===arc[j-1]))continue;
        seg[j].d=length+arc[j]/arc.at(-1)*metres/1000;
        p.push(seg[j]);
      }
      segments.push({id,points:seg});
      length+=metres/1000;
    });
    let k=1;
    for(const q of p){
      while(k<anchors.length-1 && q.d>anchors[k].d)k++;
      const a=anchors[k-1],b=anchors[k];
      q.t=a.t+(b.t-a.t)*(q.d-a.d)/(b.d-a.d);
    }
    return {...row,index,anchors,segments,p,length,end:row.times.at(-1)};
  }
  function locate(tr,t){
    let i=1;
    while(i<tr.anchors.length-1 && tr.anchors[i].t<t)i++;
    const a=tr.anchors[i-1],b=tr.anchors[i];
    const d=a.d+(b.d-a.d)*(t-a.t)/(b.t-a.t);
    let j=1;
    while(j<tr.p.length-1 && tr.p[j].d<d)j++;
    const u=tr.p[j-1],v=tr.p[j],f=(d-u.d)/(v.d-u.d);
    return {x:u.x+f*(v.x-u.x),y:u.y+f*(v.y-u.y),angle:Math.atan2(v.y-u.y,v.x-u.x),d,j};
  }

  let request;
  function load(){
    if(!request)request=Promise.all([json("./static/porto-tracks.json?v=pt64b"),json("./static/porto-streets.json")])
      .then(([data,map])=>{
        const paths={};
        for(const [key,d] of Object.entries(map))if(/^\d/.test(key))paths[key]=new Path2D(d);
        return [data.groups.map(g=>g.map((row,i)=>trip(row,data.roads,i))),{...map,paths}];
      }).catch(error=>{request=null;throw error;});
    return request;
  }

  // Offline OpenFreeMap z12 tiles (1949–1950,1533) with screen-space road widths.
  function plate(c,v,map,w,shown,mini){
    const h=w*9/16,k=v.k/map.extent;
    c.fillStyle="#eae7dd";c.fillRect(0,0,w,h);
    const weight=limit(v.k/1380,.76,1.8);
    for(const col of [0,1]){
      c.save();c.translate(v.x(col),v.y(0));c.scale(k,k);
      c.beginPath();c.rect(0,0,map.extent,map.extent);c.clip();
      const layer=(name,ink,width)=>{
        const path=map.paths[col+name];
        if(!path)return;
        if(width){
          c.strokeStyle=ink;c.lineWidth=width*weight/k;c.stroke(path);
        }else{c.fillStyle=ink;c.fill(path,"nonzero");}
      };
      layer("urban","#dfdcd0");layer("green","#cddfc5");layer("water","#a7ced9");
      layer("canal","#a7ced9",2);layer("rail","#d3cab9",1);
      for(const prefix of ["","b"]){
        for(const [kind,size] of [["service",.75],["minor",1.3],["tertiary",1.9],["secondary",2.3],["primary",3.1],["trunk",3.8],["motorway",4.3]]){
          if(size>1.5||prefix)layer(prefix+kind,"#d3cbb9",size+1.4);
          layer(prefix+kind,size>3.6?"#fff1c6":"#fffef8",size);
        }
      }
      c.restore();
    }
    if(mini)return;
    const labels=[
      [-8.60934,41.13991,"路易一世大桥","Ponte Luís I"],
      [-8.64034,41.14756,"阿拉比达大桥","Ponte da Arrábida"],
      [-8.57944,41.14194,"弗雷舒大桥","Ponte do Freixo"],
      [-8.621,41.1404,"杜 罗 河","Douro"],[-8.6002,41.1387,"杜 罗 河","Douro"],
      [-8.609,41.1515,"波尔图","Porto"],[-8.616,41.131,"加亚新城","Vila Nova de Gaia"]
    ].map(([x,y,zh,en],i)=>{const p=project([x,y]);return [i<3?-2:i<5?-1:0,p.x,p.y,say(zh,en)];});
    const blocks=[],used=new Set();
    for(const [rank,x,y,name] of [...labels,...map.labels.filter(a=>a[3]!=="Porto"&&a[3]!=="Vila Nova de Gaia")]){
      if(used.has(name)||rank>1&&v.k<1250)continue;
      const u=v.x(x),b=v.y(y);
      const font=(rank===0?16:rank<0?13:12)*(w<500 ? .84 : 1);
      c.font=(rank<=0?650:500)+" "+font+"px sans-serif";
      const half=c.measureText(name).width/2;
      if(u<half+8||u>w-half-8||b<15||b>h-17||u+half>w-58&&b<145)continue;
      if(blocks.some(([a,d,r])=>Math.abs(a-u)<r+half+18&&Math.abs(d-b)<31))continue;
      if(shown.some(r=>r.p.some(q=>Math.abs(v.x(q.x)-u)<half+10&&Math.abs(v.y(q.y)-b)<18)))continue;
      c.textAlign="center";c.textBaseline="middle";c.lineWidth=3;
      c.strokeStyle=rank===-1?"#c7e4ec":"#fffcf3ec";c.strokeText(name,u,b);
      c.fillStyle=rank===-1?"#346679":rank===0?"#364e4d":"#596965";c.fillText(name,u,b);
      used.add(name);blocks.push([u,b,half]);
    }
  }
  function common(shown){
    const b=new Set(shown[1]?.path);
    return new Set(shown[0].path.filter(id=>b.has(id)));
  }
  function routes(c,v,shown,tr,time,shared,small){
    const s=small ? .76 : 1,now=locate(tr,time);
    function line(points){
      c.beginPath();
      for(const q of points)c.lineTo(v.x(q.x),v.y(q.y));
    }
    for(const r of shown){line(r.p);stroke(c,"#fffdf5",9*s);}
    if(shown.length===1){
      line(tr.p);c.setLineDash([6*s,5*s]);stroke(c,"#637477",3.5*s);c.setLineDash([]);
      line(tr.p.slice(0,now.j));c.lineTo(v.x(now.x),v.y(now.y));stroke(c,inks[0],5*s);
    }else{
      for(const r of shown){
        line(r.p);stroke(c,color(r),s*(r===tr?6:4.5));
      }
      for(const seg of shown[0].segments){
        if(shared.has(seg.id)){line(seg.points);stroke(c,inks[2],5.8*s);}
      }
      const segs=shown[0].segments;
      for(let i=1;i<segs.length;i++)if(shared.has(segs[i-1].id)!==shared.has(segs[i].id)){
        const q=segs[i].points[0];
        dot(c,v.x(q.x),v.y(q.y),6*s,"#344d48",1.6*s);
        dot(c,v.x(q.x),v.y(q.y),3*s,"#fffaf0",0);
      }
    }
    const same=shown[1]?.index===2;
    const pins=[];
    // Nearby trips can end metres apart. Keep the exact endpoint under a leader.
    const width=c.canvas.width/c.getTransform().a;
    for(const r of same?[shown[0]]:shown){
      for(const [q,start] of [[r.p[0],true],[r.p.at(-1),false]]){
        const multiple=shown.length>1&&!same;
        const u=v.x(q.x),b=v.y(q.y);
        let x=u,y=b;
        if(multiple && u>=0 && u<=width && b>=0 && b<=width*9/16){
          for(let i=0;i<8 && pins.some(p=>Math.hypot(x-p.x,y-p.y)<31*s);i++){
            const angle=Math.PI*(i/4-.5);
            x=limit(u+Math.cos(angle)*34*s,16*s,width-16*s);
            y=limit(b+Math.sin(angle)*34*s,16*s,width*9/16-16*s);
          }
          if(x!==u||y!==b){
            c.beginPath();c.moveTo(u,b);c.lineTo(x,y);stroke(c,color(r),1.5);
            dot(c,u,b,3*s,color(r));
          }
          pins.push({x,y});
        }
        const name=(multiple?letter(r):"")+(start?say("起","S"):say("终","E"));
        dot(c,x,y,(multiple?14:12)*s,multiple?color(r):start?"#1f7959":"#b5462d",2.2*s);
        c.fillStyle="white";c.textAlign="center";c.textBaseline="middle";
        c.font="bold "+((multiple?11:13)*s)+"px sans-serif";c.fillText(name,x,y+.5);
      }
    }
    if(time>0&&time<tr.end)taxi(c,v.x(now.x),v.y(now.y),now.angle,s);
    return now;
  }


  function bound(cam){
    cam.w=limit(cam.w,.07,1.76);
    cam.x=limit(cam.x,cam.w/2,2-cam.w/2);
    cam.y=limit(cam.y,cam.w*9/32,1-cam.w*9/32);
    return cam;
  }
  function thumbnail(){
    const canvas=el("canvas"),frame=box("cd-map",canvas),wrap=box("metr-mini cd-mini",frame,credit());
    load().then(([groups,map])=>{
      const [a,,b]=groups[0],shown=[a,b],shared=common(shown);
      const v=view(bound(fit(shown.flatMap(r=>r.p),.16)),400);
      const bg=el("canvas");
      plate(canvasContext(bg,400,225),v,map,400,shown,true);
      function paint(f=.48){
        const c=canvasContext(canvas,400,225);
        c.drawImage(bg,0,0,400,225);
        routes(c,v,shown,a,a.end*f,shared,true);
      }
      paint();
      frame.append(el("span","metr-stamp",say("波尔图 · 绕行对比","Porto · Detour")));
      if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;
      let raf;
      wrap.onmouseenter=()=>{
        const start=performance.now();
        function tick(t){
          if(!wrap.isConnected)return;
          const f=limit((t-start)/4600,0,1);
          paint(f);if(f<1)raf=requestAnimationFrame(tick);
        }
        raf=requestAnimationFrame(tick);
      };
      wrap.onmouseleave=()=>{cancelAnimationFrame(raf);paint();};
    }).catch(()=>frame.replaceChildren(el("span","muted",say("预览暂不可用","Preview unavailable"))));
    return wrap;
  }

  function detail(config,info){
    const panel=el("section","sheet metr-panel cd-panel bjt-panel ptt-panel");
    const chart=el("section","sheet cd-chart bjt-chart ptt-chart");
    const guide=box("metr-note cd-guide");
    info.append(guide);chart.hidden=true;
    async function start(){
      panel.replaceChildren(box("ptt-loading",el("p","",say("正在加载波尔图轨迹…","Loading Porto tracks…"))));
      try{
        const data=await load();
        if(!panel.isConnected)return;
        chart.hidden=false;
        init(panel,chart,guide,...data);
      }catch(e){
        console.error(e);
        panel.replaceChildren(button(say("加载失败，点击重试","Loading failed · Retry"),start));
      }
    }
    start();
    return {panel,chart};
  }

  function init(panel,chart,guide,groups,map){
    let tr,cam,shared,time=0,to=0,playing=false,raf,mode=2,group=0,shown=[],chartEnd=0;
    const canvas=el("canvas"),base=el("canvas"),frame=box("cd-map",base,canvas);
    const title=say("波尔图出租车轨迹","Porto taxi routes");
    canvas.setAttribute("aria-label",title);
    const stamp=el("span","muted");
    const expand=button(say("放大地图","Enlarge"),enlarge,"metr-enlarge");
    expand.append(icon("external"));
    const header=box("metr-head",box("",el("h2","",title),stamp),expand);

    const tabs=box("metr-choices bjt-tabs");
    const select=menu(say("选择样本组","Choose sample set"));
    groups.forEach((g,i)=>select.add(new Option(say("样本组 ","Set ")+pad(i+1),i)));
    select.onchange=()=>{group=+select.value;choose(0);};
    const controls=box("bjt-controls",tabs,box("bjt-options",select));
    for(const [i,text] of say(["单条轨迹","相似轨迹","绕行对比"],["Single","Similar","Detour"]).entries()){
      tabs.append(button(text,()=>{mode=i;choose(0);}));
    }
    const zoomIn=button("+",()=>zoom(.63)),zoomOut=button("−",()=>zoom(1/.63));
    zoomIn.setAttribute("aria-label",say("放大","Zoom in"));
    zoomOut.setAttribute("aria-label",say("缩小","Zoom out"));
    const scale=el("span","cd-scale");
    frame.append(box("metr-tools",zoomIn,zoomOut,button(say("复位","Fit"),reset)),scale);
    const play=button("",()=>playing?stop():run(),"metr-play");
    const rate=menu(say("回放倍速","Playback speed"));
    for(const r of [1,10,30,60,120])rate.add(new Option(r+"×",r));
    rate.value=30;
    const slider=el("input","metr-range");slider.type="range";slider.min=0;slider.step=1;
    slider.setAttribute("aria-label",say("轨迹回放时间","Elapsed time"));
    const endAt=el("span");
    const rewind=button("↶",()=>seek(0),"cd-rewind");
    rewind.title=say("回到起点","Back to start");
    rewind.setAttribute("aria-label",rewind.title);
    const timeline=box("metr-timeline",play,rewind,box("metr-track",slider,
      box("metr-ruler",el("span","","00:00"),endAt)),rate);

    const items=say(["已用时间","已行距离","全程距离","平均速度"],["Elapsed","Covered","Distance","Avg. speed"])
      .map(n=>box("",el("span","",n),el("strong")));
    const pick=box("ptt-pick");
    const next=button(say("换一组 ↻","Next set ↻"),()=>{
      group=(group+1)%groups.length;select.value=group;choose(0);
    });
    panel.replaceChildren(header,controls,frame,timeline,box("cd-stats",...items),
      box("metr-foot",pick,next),credit());
    const summary=el("strong"),note=el("small"),key=box("bjt-key ptt-key");
    guide.append(summary,key,note);
    const value=el("strong"),plot=el("canvas","cd-plot");
    plot.tabIndex=0;plot.setAttribute("role","slider");plot.setAttribute("aria-valuemin",0);
    const heading=el("h2"),caption=el("p","muted bj-method");
    const table=el("table","ptt-table");
    chart.replaceChildren(box("metr-head",heading,value),table,plot,caption);

    function compare(){
      table.hidden=!mode;
      if(!mode)return;
      table.replaceChildren();
      const head=table.createTHead().insertRow(),body=table.createTBody();
      head.append(el("th","",say("行程指标","Trip metrics")));
      for(const r of shown){
        const th=el("th","",letter(r)+" · "+tripName(r));
        th.scope="col";head.append(th);
      }
      for(const [name,get] of [
        [say("行驶距离","Distance"),distance],
        [say("行驶时间（分:秒）","Time (mm:ss)"),r=>elapsed(r.end)],
        [say("经过路段数","Segments"),r=>String(r.path.length)],
        [say("平均速度","Avg. speed"),speed]
      ]){
        const row=body.insertRow(),th=el("th","",name);
        th.scope="row";row.append(th);
        for(const r of shown)row.insertCell().textContent=get(r);
      }
    }
    function configure(){
      Array.from(tabs.children).forEach((b,i)=>b.setAttribute("aria-pressed",i===mode));
      pick.replaceChildren();key.replaceChildren();
      key.dataset.mode=mode?2:0;
      if(!mode){
        pick.append(el("span","muted",tr.path.length+say(" 个路段"," road segments")));
        key.append(...say(["已行驶","未行驶"],["Travelled","Remaining"]).map(s=>el("span","",s)));
        summary.textContent=say("波尔图路网 · 12 条原始轨迹","Porto · 12 original trips");
        note.textContent=say("按路段时间插值回放，并非连续 GPS 定位。点击路径可以跳转到对应位置。",
          "Positions are interpolated from road timestamps, not continuous GPS. Click the route to seek.");
      }else{
        const union=new Set(shown.flatMap(r=>r.path)).size;
        const fraction=(100*shared.size/union).toFixed(1)+"%";
        summary.textContent=say("路段重合率 ","Road overlap ")+fraction+"  ·  "+shared.size+" / "+union;
        for(const [i,r] of shown.entries()){
          const b=button(letter(r)+" · "+tripName(r),()=>choose(i,false));
          b.setAttribute("aria-pressed",r===tr);pick.append(b);
        }
        for(const [i,name] of [say("A 原始","A Original"),mode===2?say("B 绕行","B Detour"):say("B 相似","B Similar"),say("重合路段","Shared")].entries()){
          const mark=el("span","",name);
          mark.style.setProperty("--route",inks[i]);key.append(mark);
        }
        note.textContent=say("共同有向路段数 ÷ 两条轨迹的去重路段总数。","Shared directed segments divided by all distinct segments. ")+
          (mode===2?say("B 为增强生成的绕行样本，非实测行程。空心圆标出分离与汇合处。",
            "B is an augmented detour, not a recorded trip. Rings mark where paths split or rejoin."):
          say("按路段重合筛选另一条行程，不代表模型相似度。","Trips are paired by road overlap, not model similarity."));
      }
      heading.textContent=mode?say("轨迹对比","Trip comparison"):say("累计行驶距离","Distance travelled");
      plot.setAttribute("aria-label",say("累计行驶距离","Distance travelled"));
      caption.textContent=say("横轴为出发后的时间（分:秒），纵轴为累计里程（km）。按路段时间插值，拖动图表可定位所选轨迹。",
        "Elapsed time (mm:ss) vs. cumulative distance (km), interpolated from road timestamps. Drag the chart to seek.");
      chartEnd=Math.max(...shown.map(r=>r.end));
      compare();
    }
    function choose(index,refit=true){
      stop();
      const set=groups[group];
      shown=mode?[set[0],set[mode]]:[set[0]];
      tr=shown[index];shared=common(shown);
      to=tr.end;time=Math.round(to*.48);
      stamp.textContent=tr.date+" · "+(tr.index===2?say("增强样本","Augmented"):say("历史回放","Replay"));
      configure();
      panel.style.setProperty("--route",color(tr));
      slider.max=to;endAt.textContent=elapsed(to);plot.setAttribute("aria-valuemax",to);
      items[2].lastChild.textContent=distance(tr);
      items[3].lastChild.textContent=speed(tr);
      if(refit)reset();else draw();
    }
    function reset(){cam=fit(shown.flatMap(r=>r.p),.16);mapBase();draw();}
    function zoom(f){cam.w*=f;mapBase();draw();}
    function mapBase(){
      const w=frame.clientWidth;
      if(!w)return;
      const v=view(bound(cam),w);
      plate(canvasContext(base,w,w*9/16),v,map,w,shown,false);
      zoomIn.disabled=cam.w<=.07;zoomOut.disabled=cam.w>=1.76;
      const m=7370/v.k;
      const dist=[10,20,50,100,200,500,1000,2000,5000].filter(n=>n/m<Math.min(98,w*.24)).pop()||10;
      scale.style.width=dist/m+"px";scale.textContent=dist>=1000?dist/1000+" km":dist+" m";
    }
    function draw(){
      if(!cam||!frame.clientWidth)return;
      const w=frame.clientWidth;
      const now=routes(canvasContext(canvas,w,w*9/16),view(cam,w),shown,tr,time,shared,w<500);
      const caption=playing?say("暂停","Pause"):time>=to?say("重播","Replay"):say("播放","Play");
      if(play.textContent!==caption)play.textContent=caption;
      const t=elapsed(time);
      items[0].lastChild.textContent=t;
      items[1].lastChild.textContent=now.d.toFixed(2)+" km";
      slider.value=Math.floor(time);slider.setAttribute("aria-valuetext",t);
      plot.setAttribute("aria-valuenow",Math.floor(time));plot.setAttribute("aria-valuetext",t);
      drawChart();
    }
    function area(){
      const w=plot.clientWidth,h=plot.clientHeight;
      return {w,h,left:w<500?33:42,right:w-26,top:12,bottom:h-28};
    }

    function drawChart(){
      const {w,h,left,right,top,bottom}=area();
      if(w<100||!h)return;
      const step=Math.max(1,Math.ceil(Math.max(...shown.map(r=>r.length))/4));
      const x=t=>left+(right-left)*t/chartEnd;
      const y=n=>bottom-(bottom-top)*n/(step*4);
      const c=canvasContext(plot,w,h),text=getComputedStyle(chart).color;
      c.font=(w<520?10:12)+"px sans-serif";c.textBaseline="middle";
      for(let i=0;i<=4;i++){
        const n=i*step;
        c.beginPath();c.moveTo(left,y(n));c.lineTo(right,y(n));c.globalAlpha=.14;stroke(c,text,1);
        c.globalAlpha=.8;c.fillStyle=text;c.textAlign="right";c.fillText(n,left-8,y(n));
      }
      c.textAlign="center";
      const n=w<500?4:8;
      for(let i=0;i<=n;i++)c.fillText(elapsed(chartEnd*i/n),x(chartEnd*i/n),h-10);
      const dark=document.documentElement.dataset.theme==="dark";
      for(const r of [...shown.filter(o=>o!==tr),tr]){
        const ink=dark?(r.index?"#ff986f":"#68d8c4"):color(r);
        c.globalAlpha=r===tr?1:.75;
        c.beginPath();
        for(const p of r.anchors)c.lineTo(x(p.t),y(p.d));
        stroke(c,ink,r===tr?2.8:1.8);
        if(!mode){
          c.lineTo(right,bottom);c.lineTo(left,bottom);c.closePath();
          const fill=c.createLinearGradient(0,top,0,bottom);
          fill.addColorStop(0,ink+"40");fill.addColorStop(1,ink+"06");
          c.fillStyle=fill;c.fill();
        }
      }
      const now=locate(tr,time);
      c.globalAlpha=1;c.beginPath();c.moveTo(x(time),top);c.lineTo(x(time),bottom);stroke(c,"#b75532",1.6);
      dot(c,x(time),y(now.d),5.5,"#b75532",2);
      value.textContent=(mode?letter(tr)+" · ":"")+elapsed(time)+" · "+now.d.toFixed(2)+" km";
    }
    function stop(){
      cancelAnimationFrame(raf);playing=false;play.textContent=say("播放","Play");
    }
    function run(){
      if(time>=to)time=0;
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
    function seek(t){stop();time=limit(t,0,to);draw();}
    slider.oninput=()=>seek(+slider.value);

    function scrub(e){
      const {left,right}=area();
      seek(Math.round((e.clientX-plot.getBoundingClientRect().left-left)*chartEnd/(right-left)));
    }
    plot.onpointerdown=e=>{plot.setPointerCapture(e.pointerId);scrub(e);};
    plot.onpointermove=e=>{if(plot.hasPointerCapture(e.pointerId))scrub(e);};
    plot.onkeydown=e=>{
      const dir={ArrowLeft:-1,ArrowRight:1,Home:-Infinity,End:Infinity}[e.key];
      if(!dir)return;
      e.preventDefault();seek(time+dir);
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
      if(!click)return;
      const rect=canvas.getBoundingClientRect(),v=view(cam,frame.clientWidth);
      const px=e.clientX-rect.left,py=e.clientY-rect.top;
      let min=15,hit;
      for(const r of [tr,...shown.filter(o=>o!==tr)]){
        for(let j=1;j<r.p.length;j++){
          const a=r.p[j-1],b=r.p[j],x=v.x(a.x),y=v.y(a.y);
          const dx=v.x(b.x)-x,dy=v.y(b.y)-y;
          const f=limit(((px-x)*dx+(py-y)*dy)/(dx*dx+dy*dy||1),0,1);
          const gap=Math.hypot(px-x-dx*f,py-y-dy*f);
          if(gap<min){min=gap;hit={r,t:a.t+f*(b.t-a.t)};}
        }
      }
      if(hit){
        if(hit.r!==tr)choose(shown.indexOf(hit.r),false);
        seek(hit.t);
      }
    };
    function enlarge(){
      const opened=panel.closest("dialog");
      if(opened)return opened.close();
      const modal=el("dialog","metr-modal cd-modal"),marker=document.createComment("trip-map");
      modal.setAttribute("aria-label",title);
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

    choose(0);
  }
  return {thumbnail,detail};
})();


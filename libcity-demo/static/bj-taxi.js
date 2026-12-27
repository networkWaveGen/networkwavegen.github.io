"use strict";

const bjTaxiAtlas=(()=>{
  const {say,pad,elapsed,limit,box,button,menu,asset,credit,point,
    fit,view,canvasContext,stroke,dot,paintPlate,taxi}=beijingTrackAtlas.tools;
  const colors=["#096e68","#c55b2c","#5957a3"];
  const letter=tr=>"ABC"[tr.index];
  const distance=tr=>tr.length.toFixed(2)+" km";
  const speed=tr=>(3600*tr.length/tr.end).toFixed(1)+" km/h";
  const number=tr=>pad(tr.id+1);

  // Use true directed segment geometry and length. Anchor the first and last
  // timestamp at the trip ends, intermediate times at segment midpoints.
  function trip(row,roads,group,index){
    const p=[],anchors=[];
    let length=0;
    row.path.forEach((id,i)=>{
      const [metres,line]=roads[id];
      const seg=line.map(([x,y])=>point(0,x,y,0));
      const arc=[0];
      for(let j=1;j<seg.length;j++){
        arc.push(arc[j-1]+Math.hypot(seg[j].x-seg[j-1].x,seg[j].y-seg[j-1].y));
      }
      anchors.push({d:length+(i===0?0:i===row.path.length-1?metres/1000:metres/2000),t:row.times[i]});
      for(let j=0;j<seg.length;j++){
        if((i>0 && j===0) || (j>0 && arc[j]===arc[j-1]))continue;
        seg[j].d=length+arc[j]/arc.at(-1)*metres/1000;
        p.push(seg[j]);
      }
      length+=metres/1000;
    });
    let k=1;
    for(const q of p){
      while(k<anchors.length-1 && q.d>anchors[k].d)k++;
      const a=anchors[k-1],b=anchors[k];
      q.t=a.t+(b.t-a.t)*(q.d-a.d)/(b.d-a.d);
    }
    return {...row,id:3*group+index,group,index,anchors,p,length,end:row.times.at(-1)};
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
    if(!request)request=json("./static/bj-taxi.json").then(({groups,roads})=>
      groups.map(({gaps,trips},i)=>({gaps,trips:trips.map((r,j)=>trip(r,roads,i,j))}))
    ).catch(error=>{request=null;throw error;});
    return request;
  }
  function path(c,v,tr,end){
    c.beginPath();
    for(let i=0;i<(end?end.j:tr.p.length);i++)c.lineTo(v.x(tr.p[i].x),v.y(tr.p[i].y));
    if(end)c.lineTo(v.x(end.x),v.y(end.y));
  }
  function paintRoutes(c,v,list,tr,time,mode,small){
    const s=small ? .78 : 1,now=locate(tr,time),ink=mode===2?colors[tr.index]:mode===1?"#b54b26":colors[0];
    for(const other of list){
      if(other===tr)continue;
      path(c,v,other);
      if(mode===2){
        stroke(c,"#fffaf3",7*s);
        stroke(c,colors[other.index],4.3*s);
      }else stroke(c,"#126e8368",3.4*s);
    }
    path(c,v,tr);
    stroke(c,"#fffff8",8.4*s);
    if(!mode){
      c.setLineDash([7*s,5*s]);stroke(c,"#5c7175",3.6*s);c.setLineDash([]);
    }else stroke(c,ink+"c0",4.6*s);
    path(c,v,tr,now);
    stroke(c,ink,5.5*s);
    for(const [a,color,name] of [[tr.p[0],"#217853",say("起","S")],[tr.p.at(-1),"#b34329",say("终","E")]]){
      const x=v.x(a.x),y=v.y(a.y);
      dot(c,x,y,12*s,color,2*s);
      c.fillStyle="#fff";c.textAlign="center";c.textBaseline="middle";
      c.font="bold "+(13*s)+"px sans-serif";c.fillText(name,x,y+.5);
    }
    if(time>0 && time<tr.end)taxi(c,v.x(now.x),v.y(now.y),now.angle,s);
    return now;
  }

  function thumbnail(){
    const canvas=el("canvas"),frame=box("cd-map",canvas),wrap=box("metr-mini cd-mini",frame,credit());
    const mini=new Image();
    mini.src="./static/bj-taxi-mini.webp";
    Promise.all([load(),mini.decode().then(()=>mini)]).then(([groups,bg])=>{
      const trips=groups[0].trips,tr=trips[0],cam=fit(trips.flatMap(r=>r.p));
      function paint(f=.56){
        const c=canvasContext(canvas,400,225),v=view(cam,400);
        c.drawImage(bg,0,0,400,225);
        paintRoutes(c,v,trips,tr,tr.end*f,2,true);
      }
      paint();
      frame.append(el("span","metr-stamp",say("相近起终点 · 3 条路径","Similar endpoints · 3 routes")));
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
    const panel=el("section","sheet metr-panel cd-panel bjt-panel");
    const chart=el("section","sheet cd-chart bjt-chart");
    const guide=box("metr-note cd-guide");
    info.append(guide);chart.hidden=true;
    async function start(){
      panel.replaceChildren(box("bjt-loading",el("p","",say("正在加载北京轨迹…","Loading Beijing tracks…"))));
      try{
        const data=await Promise.all([load(),asset("city12.webp"),asset("city10.webp"),asset("names.json")]);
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

  function init(panel,chart,guide,groups,city,outer,names){
    const trips=groups.flatMap(g=>g.trips);
    let tr=trips[0],cam,time=0,to=0,playing=false,raf,mode=2,count=10,shown=[];
    let overlayStart=0,chartEnd=0;
    const canvas=el("canvas"),base=el("canvas"),frame=box("cd-map",base,canvas);
    const title=say("北京出租车轨迹","Beijing taxi routes");
    canvas.setAttribute("aria-label",title);
    const stamp=el("span","muted");
    const expand=button(say("放大地图","Enlarge"),enlarge,"metr-enlarge");
    expand.append(icon("external"));
    const header=box("metr-head",box("",el("h2","",title),stamp),expand);

    const tabs=box("metr-choices bjt-tabs"),settings=box("bjt-options");
    const controls=box("bjt-controls",tabs,settings);
    for(const [i,text] of say(["单条轨迹","多条叠加","相近起终点"],["Single","Overlay","Similar endpoints"]).entries()){
      tabs.append(button(text,()=>{mode=i;overlayStart=tr.id;choose(tr);}));
    }
    const zoomIn=button("+",()=>zoom(.63)),zoomOut=button("−",()=>zoom(1/.63));
    zoomIn.setAttribute("aria-label",say("放大","Zoom in"));
    zoomOut.setAttribute("aria-label",say("缩小","Zoom out"));
    const scale=el("span","cd-scale");
    frame.append(box("metr-tools",zoomIn,zoomOut,button(say("复位","Fit"),reset)),scale);
    const play=button("",()=>playing?stop():run(),"metr-play");
    const rate=menu(say("回放倍速","Playback speed"));
    for(const r of [1,10,30,60,120])rate.add(new Option(r+"×",r));
    rate.value=60;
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
    const select=menu(say("选择轨迹","Choose trip"));
    select.onchange=()=>choose(trips[+select.value],mode===0);
    const next=button("",()=>{
      if(mode===2)choose(groups[(tr.group+1)%groups.length].trips[0]);
      else if(mode===1){overlayStart=(overlayStart+count)%trips.length;choose(trips[overlayStart]);}
      else choose(trips[(tr.id+1)%trips.length]);
    });
    const extra=el("span","muted bjt-extra");
    const compare=box("bjt-compare");
    panel.replaceChildren(header,controls,frame,timeline,box("cd-stats",...items),
      box("metr-foot",select,next,extra),credit());
    const summary=el("strong"),note=el("small"),key=box("bjt-key");
    guide.append(summary,key,note,el("small","muted",say("START 北京版 · 仅限科研","START Beijing · Research use only")));
    const value=el("strong"),plot=el("canvas","cd-plot");
    plot.tabIndex=0;plot.setAttribute("role","slider");plot.setAttribute("aria-valuemin",0);
    const heading=el("h2"),caption=el("p","muted bj-method");
    chart.replaceChildren(box("metr-head",heading,value),compare,plot,caption);
    const color=r=>mode===2?colors[r.index]:mode===1?"#b54b26":colors[0];
    function tag(r){
      const node=el("span","",say("路径 ","Route ")+letter(r));
      node.style.setProperty("--route",color(r));
      return node;
    }
    function configure(){
      for(const [i,b] of Array.from(tabs.children).entries())b.setAttribute("aria-pressed",i===mode);
      settings.replaceChildren();key.replaceChildren();compare.replaceChildren();
      compare.hidden=mode!==2;
      if(mode===0){
        shown=[tr];
        settings.append(el("span","muted",tr.path.length+say(" 个路段"," road segments")));
        summary.textContent=say("北京路网 · 36 条样本轨迹","Beijing · 36 trips");
        key.append(...say(["已行驶","未行驶"],["Travelled","Remaining"]).map(s=>el("span","",s)));
        note.textContent=say("按原始路段时间沿路网插值回放，不是连续 GPS 定位。点击路径可跳转至对应位置。",
          "Replay interpolates between road timestamps, not continuous GPS fixes. Click the path to seek.");
      }else if(mode===1){
        shown=Array.from({length:count},(_,i)=>trips[(overlayStart+i)%trips.length]);
        for(const n of [5,10,20]){
          const b=button(n+say(" 条",""),()=>{
            count=n;
            if(!shown.slice(0,n).includes(tr))overlayStart=tr.id;
            choose(tr);
          });
          b.setAttribute("aria-pressed",n===count);settings.append(b);
        }
        summary.textContent=say("轨迹叠加 · "+count+" 条","Overlay · "+count+" trips");
        key.append(...say(["选中轨迹","其他轨迹"],["Selected","Others"]).map(s=>el("span","",s)));
        note.textContent=say("颜色越深，经过该路段的样本越多。点击路径可切换高亮。行程发生在不同时刻，只回放选中轨迹。",
          "Darker segments indicate more sample trips. Select a path to replay it. Trips are not simultaneous.");
      }else{
        const group=groups[tr.group];
        shown=group.trips;
        const menuGroup=menu(say("选择对比组","Compare routes"));
        groups.forEach((g,i)=>menuGroup.add(new Option(say("对比组 ","Group ")+pad(i+1),i)));
        menuGroup.value=tr.group;
        menuGroup.onchange=()=>choose(groups[+menuGroup.value].trips[0]);
        settings.append(menuGroup);
        summary.textContent=say("相近起终点 · 3 条路径","Similar endpoints · 3 paths");
        const [a,b]=group.gaps;
        const startGap=a?say("起点最远相距 "+a+" 米","Starts within "+a+" m"):say("起点相同","Same start");
        const endGap=b?say("终点最远相距 "+b+" 米","ends within "+b+" m"):say("终点相同","same destination");
        note.textContent=startGap+say("，",", ")+endGap+say("。点击地图上的不同路径，对比里程和耗时。",". Select a path to compare distance and duration.");
        for(const r of shown){
          key.append(tag(r));
          const b=button("",()=>choose(r,false));
          b.style.setProperty("--route",color(r));
          b.setAttribute("aria-pressed",tr===r);
          b.append(tag(r),el("strong","",distance(r)),el("span","",elapsed(r.end)),
            el("span","muted",speed(r)),el("span","muted",r.date+" · "+r.clock));
          compare.append(b);
        }
      }
      key.dataset.mode=mode;
      select.replaceChildren(...(mode?shown:trips).map(r=>new Option(
        (mode===2?say("路径 ","Route ")+letter(r):say("轨迹 ","Trip ")+number(r))+
        " · "+distance(r)+" · "+elapsed(r.end),r.id)));
      select.value=tr.id;
      next.textContent=mode?say("换一组 ↻","Next set ↻"):say("下一条 ↻","Next ↻");
      extra.textContent=mode?tr.path.length+say(" 个路段"," segments"):say("北京时 "+tr.clock,tr.clock+" CST");
      heading.textContent=mode?say("行程距离对比","Distance comparison"):say("累计行驶距离","Distance travelled");
      plot.setAttribute("aria-label",heading.textContent);
      caption.textContent=say("横轴为出发后的时间（分:秒），纵轴为累计里程（km）。按路段时间插值，拖动图表可定位选中行程。",
        "Elapsed time (mm:ss) vs. cumulative distance (km), interpolated from road timestamps. Drag to seek the selected trip.");
      chartEnd=Math.max(...shown.map(r=>r.end));
    }

    function choose(next,refit=true){
      stop();
      tr=next;to=tr.end;time=Math.round(to*.59);
      stamp.textContent=tr.date+" · "+say("历史回放","Replay");
      configure();
      panel.style.setProperty("--route",color(tr));
      slider.max=to;endAt.textContent=elapsed(to);plot.setAttribute("aria-valuemax",to);
      items[2].lastChild.textContent=distance(tr);
      items[3].lastChild.textContent=speed(tr);
      if(refit)reset();else{mapBase();draw();}
    }
    function reset(){cam=fit(shown.flatMap(r=>r.p));mapBase();draw();}
    function zoom(f){cam.w=limit(cam.w*f,.15,15.99);mapBase();draw();}
    function mapBase(){
      paintPlate({frame,base,cam,tr,city,outer,names,zoomIn,zoomOut,scale,mode:0,minWidth:.15});
    }
    function draw(){
      if(!cam||!frame.clientWidth)return;
      const w=frame.clientWidth;
      const now=paintRoutes(canvasContext(canvas,w,w*9/16),view(cam,w),shown,tr,time,mode,w<500);
      const playText=playing?say("暂停","Pause"):time>=to?say("重播","Replay"):say("播放","Play");
      if(play.textContent!==playText)play.textContent=playText;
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
        const ink=mode===1 && r!==tr ? (dark?"#75c3d6":"#126e83") : dark?(mode===2?["#68d8c4","#ffab76","#b6afff"][r.index]:mode===1?"#ffad7a":"#86d3cb"):color(r);
        c.globalAlpha=r===tr?1:mode===2 ? .75 : .23;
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
      value.textContent=(mode===2?letter(tr)+" · ":"")+elapsed(time)+" · "+now.d.toFixed(2)+" km";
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
      for(const r of shown){
        for(let j=1;j<r.p.length;j++){
          const a=r.p[j-1],b=r.p[j],x=v.x(a.x),y=v.y(a.y);
          const dx=v.x(b.x)-x,dy=v.y(b.y)-y;
          const f=limit(((px-x)*dx+(py-y)*dy)/(dx*dx+dy*dy||1),0,1);
          const gap=Math.hypot(px-x-dx*f,py-y-dy*f);
          if(gap<min){min=gap;hit={r,t:a.t+f*(b.t-a.t)};}
        }
      }
      if(hit){
        if(hit.r!==tr)choose(hit.r,false);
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

    choose(trips[0]);
  }
  return {thumbnail,detail};
})();


"use strict";

// GeoLife uses the same registered Beijing map as the taxi atlas. No user
// identifier or absolute clock is needed to explore the selected excerpts.
const geoLifeAtlas=(()=>{
  const {say,fmt,pad,elapsed,limit,box,button,menu,asset,credit,point,position,
    fit,view,canvasContext,stroke,dot,paintPlate}=beijingTrackAtlas.tools;
  const modes={
    bike:["骑行","Cycling","#146ba1"],walk:["步行","Walking","#147d63"],
    bus:["公交","Bus","#c76c0d"],car:["汽车","Car","#b34332"],
    subway:["地铁","Subway","#785299"],Missing:["未标注","Unlabelled","#526471"]
  };
  const label=key=>say(...modes[key]);
  const distance=tr=>tr.length.toFixed(2)+" km";
  let source;
  function load(){
    if(!source)source=json("./static/geolife.json").then(data=>data.map(({date,mode,points},id)=>{
      const p=points.map(([t,x,y,d,h])=>({...point(t,x,y,d),h}));
      const last=p.at(-1);
      // Use two recorded fixes surrounding the local 20 s window; shorten at ends.
      let a=0,b=0;
      for(const q of p){
        while(a<p.length-1 && p[a+1].t<=q.t-10)a++;
        while(b<p.length-1 && p[b].t<q.t+10)b++;
        q.speed=(p[b].d-p[a].d)*3600/(p[b].t-p[a].t);
      }
      return {date,mode,id,p,end:last.t,length:last.d,color:modes[mode][2]};
    })).catch(error=>{source=null;throw error;});
    return source;
  }
  function camera(tr){
    return fit(tr.p,.19);
  }
  function route(c,v,tr,now,gps,small){
    const {p,color}=tr;
    const size=small ? .78 : 1;
    const xy=q=>[v.x(q.x),v.y(q.y)];
    c.beginPath();
    for(const q of p)c.lineTo(...xy(q));
    stroke(c,"#fffef8",8*size);
    c.globalAlpha=.38;stroke(c,color,5*size);c.globalAlpha=1;
    c.beginPath();
    for(let i=0;i<now.i;i++)c.lineTo(...xy(p[i]));
    c.lineTo(...xy(now));stroke(c,color,5*size);
    if(gps)for(const q of p)dot(c,...xy(q),2.35,q.t<=now.t?color:"#6f817e",1);
    // Two distinct endpoint symbols remain legible even without colour.
    function pin(q,finish){
      const [x,y]=xy(q);
      c.save();c.translate(x,y);c.scale(size,size);
      dot(c,0,0,5,finish?"#9e442d":"#1c775e",2);
      c.beginPath();c.moveTo(0,-4);c.lineTo(0,-13);stroke(c,"#fffdf8",4);
      dot(c,0,-21,11,finish?"#9e442d":"#1c775e",2);
      if(finish){
        c.fillStyle="#fff";c.fillRect(-4,-26,1.5,11);
        for(let j=0;j<3;j++)for(let i=0;i<4;i++)
          if((i+j)%2===0)c.fillRect(-3+i*2,-26+j*2,2,2);
      }else{
        c.beginPath();c.moveTo(-2.7,-26);c.lineTo(5,-21);c.lineTo(-2.7,-16);c.closePath();
        c.fillStyle="#fff";c.fill();
      }
      c.restore();
    }
    pin(p[0],false);pin(p.at(-1),true);
    const [x,y]=xy(now);
    dot(c,x,y,16*size,color+"32",0);
    dot(c,x,y,8*size,color,2.5);
    dot(c,x,y,2.5*size,"#fff",0);
  }

  function thumbnail(){
    const canvas=el("canvas"),frame=box("cd-map",canvas),wrap=box("metr-mini cd-mini",frame,credit());
    const mini=new Image();
    mini.src="./static/geolife-mini.webp";
    Promise.all([load(),mini.decode().then(()=>mini)]).then(([trips,bg])=>{
      const tr=trips[0],cam=camera(tr);
      function paint(f=.6){
        const c=canvasContext(canvas,400,225),v=view(cam,400);
        c.drawImage(bg,0,0,400,225);
        route(c,v,tr,position(tr,tr.end*f),false,true);
      }
      paint();
      frame.append(el("span","metr-stamp",label(tr.mode)+" · "+distance(tr)));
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
    const panel=el("section","sheet metr-panel cd-panel geo-panel");
    const chart=el("section","sheet cd-chart geo-chart");
    const guide=box("metr-note cd-guide");
    info.append(guide);chart.hidden=true;
    async function start(){
      panel.replaceChildren(box("geo-loading",el("p","",say("正在加载北京轨迹…","Loading Beijing tracks…"))));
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

  function init(panel,chart,guide,trips,city,outer,names){
    let tr,cam,time=0,to=0,metric="speed",playing=false,raf;
    const canvas=el("canvas"),base=el("canvas"),frame=box("cd-map",base,canvas);
    const title=say("北京出行轨迹","Beijing journeys");
    canvas.setAttribute("aria-label",title);
    const stamp=el("span","muted");
    const expand=button(say("放大地图","Enlarge"),enlarge,"metr-enlarge");
    expand.append(icon("external"));
    const header=box("metr-head",box("",el("h2","",title),stamp),expand);
    const tabs=box("geo-modes");
    tabs.setAttribute("role","group");
    tabs.setAttribute("aria-label",say("交通方式","Travel mode"));
    for(const [key,[,,color]] of Object.entries(modes)){
      const b=button(label(key),()=>choose(trips.find(r=>r.mode===key)));
      b.dataset.mode=key;
      b.style.setProperty("--geo",color);
      tabs.append(b);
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
    slider.setAttribute("aria-label",say("片段回放时间","Elapsed time"));
    const endAt=el("span");
    const rewind=button("↶",()=>seek(0),"cd-rewind");
    rewind.title=say("回到起点","Back to start");
    rewind.setAttribute("aria-label",rewind.title);
    const timeline=box("metr-timeline",play,rewind,box("metr-track",slider,
      box("metr-ruler",el("span","","00:00"),endAt)),rate);
    const items=say(["已用时间","已行距离","片段全长","平均速度"],
      ["Elapsed","Covered","Length","Avg. speed"]).map(n=>box("",el("span","",n),el("strong")));
    const select=menu(say("选择轨迹片段","Select excerpt"));
    select.onchange=()=>choose(trips[+select.value]);
    const next=button(say("随机切换 ↻","Shuffle ↻"),()=>{
      const pool=trips.filter(r=>r!==tr && r.mode===tr.mode);
      choose(pool[Math.floor(Math.random()*pool.length)]);
    });
    const gps=el("input");gps.type="checkbox";gps.onchange=draw;
    const gpsLabel=el("label","cd-gps");
    gpsLabel.append(gps,el("span","",say("采样点","GPS points")));
    panel.replaceChildren(header,tabs,frame,timeline,box("cd-stats",...items),
      box("metr-foot",select,next,gpsLabel),credit());
    const note=el("small","",say(
      "仅展示北京轨迹片段，已裁去行程首尾。交通方式来自原始标注，未标注的片段不推断出行方式。",
      "Beijing excerpts with trip ends removed. Modes follow source labels; missing labels are not inferred."));
    const summary=el("strong");
    guide.append(summary,box("geo-key",...say(["起点","当前位置","终点"],["Start","Current","End"]).map(s=>el("span","",s))),note);
    const value=el("strong"),plot=el("canvas","cd-plot");
    plot.tabIndex=0;plot.setAttribute("role","slider");plot.setAttribute("aria-valuemin",0);
    const metrics=box("metr-choices bj-metrics");
    const method=el("p","muted bj-method");
    for(const [key,name] of [["speed",say("速度","Speed")],["h",say("海拔","Elevation")]]){
      const b=button(name,()=>{metric=key;draw();});
      b.dataset.metric=key;metrics.append(b);
    }
    chart.replaceChildren(box("metr-head",el("h2","",say("沿途变化","Track profile")),metrics,value),plot,method);

    function choose(next){
      stop();
      tr=next;
      to=tr.end;
      time=Math.round(to*.60);
      stamp.textContent=tr.date+" · "+say("历史回放","Replay");
      summary.textContent=say("北京样本 · "+trips.length+" 个片段","Beijing · "+trips.length+" excerpts");
      guide.style.setProperty("--geo",tr.color);
      panel.style.setProperty("--geo",tr.color);
      const group=trips.filter(r=>r.mode===tr.mode);
      select.replaceChildren(...group.map((r,i)=>new Option(
        label(r.mode)+" "+pad(i+1)+" · "+distance(r)+" · "+elapsed(r.end),r.id)));
      select.value=tr.id;
      for(const b of tabs.children)b.setAttribute("aria-pressed",b.dataset.mode===tr.mode);
      slider.max=to;endAt.textContent=elapsed(to);plot.setAttribute("aria-valuemax",to);
      items[2].lastChild.textContent=distance(tr);
      items[3].lastChild.textContent=(3600*tr.length/to).toFixed(1)+" km/h";
      reset();
    }
    function reset(){cam=camera(tr);mapBase();draw();}
    function zoom(f){cam.w=limit(cam.w*f,.10,15.99);mapBase();draw();}
    function mapBase(){
      paintPlate({frame,base,cam,tr,city,outer,names,zoomIn,zoomOut,scale,mode:0,minWidth:.10});

    }
    function draw(){
      if(!cam||!frame.clientWidth)return;
      const w=frame.clientWidth,now=position(tr,time);
      route(canvasContext(canvas,w,w*9/16),view(cam,w),tr,now,gps.checked,w<500);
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
      const speed=metric==="speed";
      if(plot.dataset.metric!==metric){
        for(const b of metrics.children)b.setAttribute("aria-pressed",b.dataset.metric===metric);
        plot.dataset.metric=metric;
        plot.setAttribute("aria-label",speed?say("速度曲线","Speed profile"):say("海拔曲线","Elevation profile"));
        method.textContent=speed?say("速度按约 20 秒内相邻 GPS 点间的累计距离估算。拖动曲线可同步查看地图位置。",
          "Speed estimated over a moving window of about 20 seconds. Drag along the chart to locate a point."):
          say("海拔由原始 GPS 记录从英尺换算为米，可能存在定位误差。","GPS altitude converted from feet to metres. Readings may contain positioning errors.");
      }
      const series=tr.p.map(p=>p[metric]),max=Math.max(...series);
      const low=speed?0:Math.floor(Math.min(...series)/5)*5;
      const step=Math.max(1,Math.ceil((max-low)/4));
      const x=t=>left+(right-left)*t/to;
      const y=n=>bottom-(bottom-top)*(n-low)/(4*step);
      const c=canvasContext(plot,w,h);
      const text=getComputedStyle(chart).color;
      c.font=(w<520?10:12)+"px sans-serif";c.textBaseline="middle";
      for(let i=0;i<=4;i++){
        const n=low+i*step;
        c.beginPath();c.moveTo(left,y(n));c.lineTo(right,y(n));c.globalAlpha=.14;stroke(c,text,1);
        c.globalAlpha=.8;c.fillStyle=text;c.textAlign="right";c.fillText(n,left-8,y(n));
      }
      c.textAlign="center";
      const n=w<500?4:8;
      for(let i=0;i<=n;i++)c.fillText(elapsed(to*i/n),x(to*i/n),h-10);
      c.globalAlpha=1;
      const ink=document.documentElement.dataset.theme==="dark"?"#86d3cb":tr.color;
      c.beginPath();
      for(const p of tr.p)c.lineTo(x(p.t),y(p[metric]));
      stroke(c,ink,2.1);
      c.lineTo(right,bottom);c.lineTo(left,bottom);c.closePath();
      const fill=c.createLinearGradient(0,top,0,bottom);
      fill.addColorStop(0,ink+"40");fill.addColorStop(1,ink+"06");
      c.fillStyle=fill;c.fill();
      const i=position(tr,time).i,a=tr.p[i-1],b=tr.p[i];
      const current=a[metric]+(b[metric]-a[metric])*(time-a.t)/(b.t-a.t);
      const pos=x(time);
      c.beginPath();c.moveTo(pos,top);c.lineTo(pos,bottom);stroke(c,"#b75532",1.6);
      dot(c,pos,y(current),5.5,"#b75532",2);
      value.textContent=elapsed(time)+" · "+current.toFixed(1)+(speed?" km/h":" m");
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
      seek(Math.round((e.clientX-plot.getBoundingClientRect().left-left)*to/(right-left)));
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
      const dist=(x,y)=>Math.hypot(e.clientX-rect.left-x,e.clientY-rect.top-y);

      let min=18,hit;
      for(const p of tr.p){
        const d=dist(v.x(p.x),v.y(p.y));
        if(d<min){min=d;hit=p;}
      }
      if(hit)seek(hit.t);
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


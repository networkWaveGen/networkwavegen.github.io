"use strict";

// A reference polyline and a time-stamped GPS trace, not one match per fix.
const mapMatchAtlas = (() => {
  const say = (zh,en) => document.documentElement.lang==="en" ? en : zh;
  const fmt = n=>n.toLocaleString("en-US");
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const clock=t=>[Math.floor(t/3600),Math.floor(t/60)%60,Math.floor(t)%60]
    .map(v=>String(v).padStart(2,"0")).join(":");
  const box=(cls,...nodes)=>{const node=el("div",cls); node.append(...nodes); return node;};
  const button=(title,fn,cls="")=>{
    const b=el("button","metr-btn ui-press "+cls,title);
    b.type="button"; b.onclick=fn;
    return b;
  };
  const requests=new Map();
  function load(source,root,ready) {
    const path="./static/"+source.folder+"/";
    if (!requests.has(path)) {
      const base=new Image();
      base.src="./static/assets/dataset-atlas/"+source.basemap;
      requests.set(path,Promise.all([json(path+"trip.json"),base.decode().then(()=>base),
        fetch(path+"roads.bin").then(res=>{
          if(!res.ok)throw Error(res.status);
          return res.arrayBuffer();
        }).then(data=>new Int16Array(data))]));
    }
    root.replaceChildren(el("p","muted",say("正在加载路网…","Loading map…")));
    requests.get(path).then(([data,base,roads])=>ready(data,base,roads)).catch(err=>{
      console.error(err);
      requests.delete(path);
      root.replaceChildren(button(say("加载失败，点击重试","Retry loading"),()=>load(source,root,ready)));
    });
  }

  function credits(small) {
    const row=box("metr-credit");
    for(const [name,url] of [["OpenFreeMap","https://openfreemap.org/"],["© OpenMapTiles","https://openmaptiles.org/"],["© OpenStreetMap","https://www.openstreetmap.org/copyright"]]) {
      const n=el(small?"span":"a","",name);
      if(!small){n.href=url;n.target="_blank";n.rel="noopener";}
      row.append(n);
    }
    return row;
  }
  function context(canvas,w,h) {
    const ratio=clamp(window.devicePixelRatio||1,1.5,2);
    if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
      canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
    }
    const c=canvas.getContext("2d");
    c.setTransform(ratio,0,0,ratio,0,0); c.clearRect(0,0,w,h);
    return c;
  }
  function dot(c,x,y,r,fill,stroke="#fff",border=1.3) {
    c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fillStyle=fill;c.fill();
    if(border){c.lineWidth=border;c.strokeStyle=stroke;c.stroke();}
  }

  function mapView(source,data,base,roads,small,state,select,manual) {
    const {points,route,projection:[lon,y0,R]}=data;
    const back=el("canvas"), front=el("canvas");
    const view=box("sm-map",back,front);
    const scale=el("span","sm-scale");
    const tip=el("span","sm-tip");
    tip.hidden=true;
    const [tx,ty,span]=source.crop;
    const left=(tx/2048*360-180-lon)*Math.PI/180*R;
    const top=R*(y0-Math.PI*(1-ty/1024));
    const size=span*2*Math.PI*R/2048;
    const [homeX,homeY,extent]=source.viewport;
    const [west,north,east,south]=source.bounds;
    const units=source.unitsPerMetre, maxZoom=source.maxZoom||128;
    let cx=homeX,cy=homeY,zoom=1,w,h,k,drag;
    const X=x=>(x-cx)*k+w/2, Y=y=>(y-cy)*k+h/2;
    const near=(x,y,m=12)=>x>=-m&&x<=w+m&&y>=-m&&y<=h+m;
    const plus=button("+",()=>magnify(2)),minus=button("−",()=>magnify(.5));
    plus.setAttribute("aria-label",say("放大","Zoom in"));
    minus.setAttribute("aria-label",say("缩小","Zoom out"));
    function home(){
      cx=homeX;cy=homeY;zoom=1;manual(true);draw();
    }
    function magnify(factor,x=w/2,y=h/2){
      const next=clamp(zoom*factor,1,maxZoom);
      if(next===1){home();return;}
      if(!state.follow)manual();
      if(state.follow) [cx,cy]=points[state.i];
      else {
        cx+=(x-w/2)/k*(1-zoom/next);
        cy+=(y-h/2)/k*(1-zoom/next);
      }
      zoom=next;draw();
    }
    function focus(level){
      [cx,cy]=points[state.i];zoom=level;draw();
    }
    function baseLayer(c){
      c.fillStyle="#eeeae0";c.fillRect(0,0,w,h);
      c.globalAlpha=clamp(1.15-zoom*.053,.12,1);
      c.drawImage(base,X(left),Y(top),size*k,size*k*base.height/base.width);
      c.globalAlpha=1;
      if(state.roads&&!small){
        c.beginPath();
        const minX=(cx-w/(2*k))*units,maxX=(cx+w/(2*k))*units;
        const minY=(cy-h/(2*k))*units,maxY=(cy+h/(2*k))*units;
        // Road geometry is stored in local units, separate from the GPS trace.
        for(let j=0;j<roads.length;j+=4){
          const a=roads[j],b=roads[j+1],u=roads[j+2],v=roads[j+3];
          if(u<minX||a>maxX||(b<minY&&v<minY)||(b>maxY&&v>maxY))continue;
          c.moveTo(X(a/units),Y(b/units));c.lineTo(X(u/units),Y(v/units));
        }
        c.lineCap="round";
        if(zoom<4){
          c.lineWidth=.62;c.strokeStyle="rgba(80,91,90,"+(.18+zoom*.044)+")";c.stroke();
        }else{
          c.lineWidth=clamp(k*8,2,32)+1.6;c.strokeStyle="#c0beb3";c.stroke();
          c.lineWidth-=1.6;c.strokeStyle="#fffef9";c.stroke();
        }
      }
      if(zoom<=2) {
        c.textAlign="center";c.lineJoin="round";
        for(const [name,x,y,water,landmark,minWidth=0] of source.places){
          if(w<minWidth)continue;
          const a=X(x),b=Y(y);
          if(w<520 && (water||name==="Redmond"||name.length>11))continue;
          const fs=small?10:clamp(w/54,10,17);
          c.font=(water?"italic 500 ":"650 ")+fs+"px Arial,sans-serif";
          if(landmark){
            if(!near(a,b,0))continue;
            const length=c.measureText(name).width;
            const direction=a+length+20<w ? 1 : -1;
            c.save();c.translate(a,b);
            c.beginPath();c.moveTo(0,0);c.lineTo(direction*10,-9);c.lineTo(direction*(length+16),-9);
            c.strokeStyle="#63513f";c.lineWidth=1.1;c.stroke();
            c.fillStyle="#63513f";c.fillRect(-2.5,-2.5,5,5);
            c.strokeStyle="#fffaf1";c.lineWidth=3;
            c.strokeText(name,direction*(13+length/2),-13);c.fillText(name,direction*(13+length/2),-13);
            c.restore();
            continue;
          }
          if(a<c.measureText(name).width/2+3||a>w-c.measureText(name).width/2-3||b<fs||b>h-8)continue;
          c.lineWidth=3;c.strokeStyle=water?"#d6e7e6":"#f9f7ef";
          c.save();c.translate(a,b);
          if(water)c.rotate(-1.36);
          c.strokeText(name,0,0);c.fillStyle=water?"#34687a":"#485556";c.fillText(name,0,0);
          c.restore();
        }
      }
      if(state.mode!==1){
        c.beginPath();c.lineJoin="round";c.lineCap="round";
        for(const [,x,y,a,b] of route) {c.moveTo(X(x),Y(y));c.lineTo(X(a),Y(b));}
        c.strokeStyle="#fff9ef";c.lineWidth=small?4.6:zoom<5?6.4:8;c.stroke();
        c.strokeStyle="#cf5427";c.lineWidth=small?2.8:zoom<5?3.9:5;c.stroke();
      }
      const dist=[5000,2000,1000,500,200,100,50,20,10,5].find(n=>n*k<=w*.14)||5;
      scale.style.width=dist*k+"px";
      scale.textContent=dist>=1000?dist/1000+" km":dist+" m";
    }
    function draw(){
      w=front.clientWidth;h=front.clientHeight;
      if(!w||!h)return;
      k=h/extent*zoom;
      cx=clamp(cx,west+w/(2*k),east-w/(2*k));
      cy=clamp(cy,north+h/(2*k),south-h/(2*k));
      plus.disabled=zoom>=maxZoom;minus.disabled=zoom<=1;
      baseLayer(context(back,w,h));paint();
    }
    function paint(){
      if(!w||!h)return;
      const c=context(front,w,h);
      const [px,py,,distance,ax,ay]=points[state.i];
      const sx=X(px),sy=Y(py);
      const first=state.mode===2?route[0].slice(1,3):points[0];
      const last=state.mode===2?route.at(-1).slice(3):points.at(-1);
      if(state.mode!==2){
        // Decimate only on screen. Every original point remains seekable.
        const gap=zoom<6?(small?7:10):zoom<25?4:2;
        const r=small?1.45:zoom<5?2.2:zoom<20?2.8:3.6;
        let prevX=-100,prevY=-100;
        if(state.mode===0&&zoom>=20){
          c.setLineDash([3,3]);c.strokeStyle="#394d597d";c.lineWidth=1;
          c.beginPath();
          for(let j=0;j<=(state.trail?state.i:points.length-1);j++){
            const [x,y,,d,a,b]=points[j];
            if(d*k<7||!near(X(x),Y(y)))continue;
            c.moveTo(X(x),Y(y));c.lineTo(X(a),Y(b));
          }
          c.stroke();c.setLineDash([]);
        }
        c.beginPath();
        const end=state.trail?state.i:points.length-1;
        for(let i=0;i<=end;i++){
          const x=X(points[i][0]),y=Y(points[i][1]);
          if(!near(x,y)||(x-prevX)**2+(y-prevY)**2<gap*gap)continue;
          c.moveTo(x+r,y);c.arc(x,y,r,0,Math.PI*2);
          prevX=x;prevY=y;
        }
        c.fillStyle="#1769a9";c.fill();c.strokeStyle="white";c.lineWidth=small?.65:1;c.stroke();
      }
      for(const [p,color] of [[first,"#158568"],[last,"#b23532"]]){
        dot(c,X(p[0]),Y(p[1]),small?4.2:6,color,"#fff",1.8);
      }
      if(small)return;
      const x=state.mode===2?X(ax):sx, y=state.mode===2?Y(ay):sy;
      if(state.mode===0&&distance*k>8){
        c.setLineDash([4,3]);c.strokeStyle="#243e4a";c.lineWidth=2;
        c.beginPath();c.moveTo(x,y);c.lineTo(X(ax),Y(ay));c.stroke();c.setLineDash([]);
        dot(c,X(ax),Y(ay),4,"#cf5427");
      }
      if(state.i||state.playing){
        dot(c,x,y,13,state.mode===2?"#cc54283a":"#0662a533",null,0);
        dot(c,x,y,6,state.mode===2?"#c3481e":"#065b9d","#fff",2.2);
      }
      tip.hidden=zoom<8||!near(x,y,-4)||state.playing;
      if(!tip.hidden){
        tip.textContent=state.mode===2?say("参考路段 ","Segment ")+route[points[state.i][6]][0]:
          clock(data.start+points[state.i][2])+" · "+distance.toFixed(1)+" m";
        tip.style.left=clamp(x-tip.offsetWidth/2,5,w-tip.offsetWidth-5)+"px";
        const below=y<=54||(state.mode===0&&Y(ay)<y&&y+tip.offsetHeight+16<h);
        tip.style.top=(below?y+16:y-tip.offsetHeight-16)+"px";
      }
    }
    function update(recenter=false){
      const [x,y]=points[state.i];
      if((state.follow && (Math.abs(X(x)-w/2)>w*.23||Math.abs(Y(y)-h/2)>h*.23))||
          (recenter&&zoom>1&&!near(X(x),Y(y),-10))) focus(zoom);
      else paint();
    }
    if(!small){
      view.append(scale,tip,box("metr-tools",plus,minus,button(say("复位","Reset"),home)));
      front.onpointerdown=e=>{
        if(e.button!==0||drag)return;
        drag={x:e.clientX,y:e.clientY,cx,cy,id:e.pointerId};
        front.setPointerCapture(e.pointerId);
      };
      front.onpointermove=e=>{
        if(drag?.id!==e.pointerId)return;
        const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
        if(!drag.moved&&Math.hypot(dx,dy)<4)return;
        drag.moved=true;manual();cx=drag.cx-dx/k;cy=drag.cy-dy/k;draw();
      };
      front.onpointercancel=()=>drag=null;
      front.onpointerup=e=>{
        if(drag?.id!==e.pointerId)return;
        if(!drag.moved){
          const rect=front.getBoundingClientRect();
          let best=Infinity,index=0;
          points.forEach((p,i)=>{
            const j=state.mode===2?4:0;
            const d=(X(p[j])+rect.left-e.clientX)**2+(Y(p[j+1])+rect.top-e.clientY)**2;
            if(d<best){best=d;index=i;}
          });
          if(best<25*25)select(index);
        }
        drag=null;
      };
      front.ondblclick=e=>magnify(2,e.offsetX,e.offsetY);
      front.onwheel=e=>{
        if(!e.ctrlKey&&!e.metaKey)return;
        e.preventDefault();magnify(e.deltaY<0?1.5:1/1.5,e.offsetX,e.offsetY);
      };
    }
    const observer=new ResizeObserver(draw);
    observer.observe(view);
    return {view,home,draw,update,focus};
  }



  function offsetChart(root,data,seek,nearest,maxInterval=1){
    const {points,start}=data,last=points.at(-1)[2];
    const title=el("h2","",say("GPS 点到参考路径的距离","Distance from GPS to reference path"));
    const current=el("strong","sm-readout");
    const summary=box("sm-summary",
      el("span","",say("中位数 ","Median ")+data.median.toFixed(2)+" m"),
      el("span","",say("最大值 ","Maximum ")+points[data.peak][3].toFixed(2)+" m"),current);
    const plot=el("canvas","sm-plot"),cursor=el("i","sm-cursor");
    const wrap=box("sm-plot-wrap",plot,cursor);
    plot.tabIndex=0;plot.setAttribute("role","slider");
    plot.setAttribute("aria-label",title.textContent);
    plot.setAttribute("aria-valuemin",0);plot.setAttribute("aria-valuemax",points.length-1);
    root.replaceChildren(box("metr-head",title,summary),wrap);
    let index=0, width, height;
    const peak=points[data.peak][3];
    const step=peak<=25 ? 5 : Math.ceil(peak/20)*5;
    const ceiling=step*Math.ceil(peak/step);
    const x=t=>38+(width-54)*t/last, y=d=>height-27-(height-37)*d/ceiling;
    function mark(i){
      index=i;
      const [,,t,d]=points[i],time=clock(start+t);
      current.textContent=time+" · "+d.toFixed(2)+" m";
      plot.setAttribute("aria-valuenow",i);plot.setAttribute("aria-valuetext",current.textContent);
      if(!width)return;
      cursor.style.left=x(t)+"px";
      cursor.style.setProperty("--offset",y(d)-10+"px");
    }
    function redraw(){
      width=plot.clientWidth;height=plot.clientHeight;
      if(!width||!height)return;
      const c=context(plot,width,height);
      const css=getComputedStyle(root);
      c.font="12px system-ui,sans-serif";c.fillStyle=css.getPropertyValue("--muted");
      c.textAlign="right";c.setLineDash([4,4]);
      for(let d=0;d<=ceiling;d+=step){
        c.fillText(String(d),30,y(d)+4);
        c.strokeStyle=css.getPropertyValue("--line");c.beginPath();
        c.moveTo(x(0),y(d));c.lineTo(x(last),y(d));c.stroke();
      }
      c.setLineDash([]);
      const n=width<550?2:6;
      for(let j=0;j<=n;j++){
        const t=Math.round(j*last/n);
        c.textAlign=j===0?"left":j===n?"right":"center";
        c.fillText(clock(start+t),x(t),height-5);
      }
      // Split on long gaps before pixel binning. Irregular tracks may have
      // normal sampling intervals longer than 1 s. Never insert synthetic fixes.
      const sections=[];
      let lastTime=-Infinity;
      for(const [,,t,d] of points){
        if(t-lastTime>maxInterval)sections.push(new Map());
        const pos=Math.round(x(t)), bins=sections.at(-1);
        bins.set(pos,Math.max(bins.get(pos)||0,d));
        lastTime=t;
      }
      const gradient=c.createLinearGradient(0,0,0,y(0));
      gradient.addColorStop(0,"#2b8a94ad");gradient.addColorStop(1,"#2b8a941c");
      c.fillStyle=gradient;c.lineWidth=1.45;c.lineJoin="round";
      c.strokeStyle=document.documentElement.dataset.theme==="dark"?"#85cbc9":"#316e77";
      for(const bins of sections){
        if(maxInterval>1 && bins.size===1){
          const [pos,d]=bins.entries().next().value;
          c.save();dot(c,pos,y(d),1.2,c.strokeStyle,null,0);c.restore();
          continue;
        }
        const path=new Path2D();
        let first,final;
        for(const [pos,d] of bins){
          if(first==null){first=pos;path.moveTo(pos,y(d));}
          else path.lineTo(pos,y(d));
          final=pos;
        }
        c.stroke(path);
        path.lineTo(final,y(0));path.lineTo(first,y(0));path.closePath();
        c.fill(path);
      }
      dot(c,x(points[data.peak][2]),y(points[data.peak][3]),4,"#cc5427");
      mark(index);
    }
    function move(e){
      const rect=plot.getBoundingClientRect(),px=e.clientX-rect.left;
      const t=clamp((px-38)/(width-54),0,1)*last;
      // Clicking a spike should select its peak even when several fixes
      // share one pixel. Dragging and keyboard input keep the exact time.
      let i=nearest(t);
      if(e.type==="pointerdown"&&px>39&&px<width-17){
        let best=Infinity;
        for(let j=nearest(t-4*last/width);j<=nearest(t+4*last/width);j++){
          const delta=(x(points[j][2])-px)**2+(y(points[j][3])-e.clientY+rect.top)**2;
          if(delta<best){best=delta;i=j;}
        }
      }
      seek(i);
    }
    plot.onpointerdown=e=>{plot.setPointerCapture(e.pointerId);move(e);};
    plot.onpointermove=e=>{if(plot.hasPointerCapture(e.pointerId))move(e);};
    plot.onkeydown=e=>{
      const positions={ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:points.length-1};
      if(Object.hasOwn(positions,e.key)){e.preventDefault();seek(clamp(positions[e.key],0,points.length-1));}
    };
    new ResizeObserver(redraw).observe(plot);
    return mark;
  }

  function render(source,panel,chart,info,data,base,roads){
    // Shift the display clock only; keep the cached UTC trace intact.
    if(source.displayOffsetSeconds) data={...data,start:data.start+source.displayOffsetSeconds};
    const {points,start,route}=data;
    const last=points.length-1,duration=points[last][2];
    const state={mode:0,i:0,roads:true,playing:false,follow:false,trail:false,overview:true};
    function nearest(t){
      let a=0,b=last;
      while(a<b){
        const m=(a+b)>>1;
        if(points[m][2]<t)a=m+1;else b=m;
      }
      return a&&t-points[a-1][2]<points[a][2]-t?a-1:a;
    }
    const map=mapView(source,data,base,roads,false,state,i=>seek(i),home=>{setFollow(false);state.overview=!!home;updatePresets();});
    const title=el("h2","",say(...source.title));
    const expand=button("",openMap,"metr-enlarge");
    function expandLabel(){expand.replaceChildren(say("放大地图","Enlarge"),icon("external"));}
    expandLabel();
    const heading=box("metr-head",box("",title,el("span","muted",data.date+(source.utc?" · UTC":""))),expand);
    const time=el("strong","metr-time"),distance=el("span","metr-mean");
    const presets=box("metr-choices");
    const overview=button(say("全程概览","Overview"),()=>{stop();state.trail=false;map.home();show();});
    presets.append(overview,
      button(say("连续偏移","Sustained offset"),()=>seek(data.sustained,source.focus[0])),
      button(say("最大偏移","Peak offset"),()=>seek(data.peak,source.focus[1])));
    const status=box("metr-presets",box("metr-hour",time,distance),presets);
    const modes=box("metro-modes");
    modes.setAttribute("role","group");modes.setAttribute("aria-label",say("地图图层","Map layers"));
    const tabs=[say("叠加对比","Overlay"),say("原始 GPS","GPS only"),say("匹配路径","Reference")];
    tabs.forEach((name,j)=>modes.append(button(name,()=>{state.mode=j;show();map.draw();})));
    const roadCheck=el("input");
    roadCheck.type="checkbox";roadCheck.checked=true;
    roadCheck.onchange=()=>{state.roads=roadCheck.checked;map.draw();};
    const roadLabel=el("label","sm-road");
    roadLabel.append(roadCheck,say("道路网络","Road network"));
    const follow=button(say("局部跟随","Follow"),()=>{setFollow(!state.follow);if(state.follow)map.focus(source.focus[2]);});
    function setFollow(value){
      state.follow=value;state.overview=false;updatePresets();follow.setAttribute("aria-pressed",String(value));
    }
    follow.setAttribute("aria-pressed","false");
    const toolbar=box("sm-toolbar",modes,box("sm-controls",roadLabel,follow));
    const slider=el("input","metr-range");
    slider.type="range";slider.min=0;slider.max=duration;slider.step=1;
    slider.setAttribute("aria-label",say("轨迹回放时间","Replay time"));
    slider.oninput=()=>seek(nearest(+slider.value));
    slider.onkeydown=e=>{
      if(e.key==="ArrowLeft"||e.key==="ArrowRight"||e.key==="ArrowUp"||e.key==="ArrowDown"){
        e.preventDefault();seek(clamp(state.i+((e.key==="ArrowLeft"||e.key==="ArrowDown")?-1:1),0,last));
      }
    };
    const ruler=box("metr-ruler");
    for(const t of [0,duration/4,duration/2,3*duration/4,duration])ruler.append(el("span","",clock(start+t)));
    const play=button("",toggle,"metr-play");
    const speed=el("select","metr-select");
    speed.setAttribute("aria-label",say("播放速度","Speed"));
    for(const n of [1,10,50,100])speed.add(new Option(n+"×",n));
    speed.value="50";
    const timeline=box("metr-timeline",play,box("metr-track",slider,ruler),speed);
    const counter=el("span","sm-counter");
    const foot=box("metr-foot",counter,credits(false));
    panel.replaceChildren(heading,status,toolbar,map.view,timeline,foot);
    const mark=offsetChart(chart,data,i=>seek(i),nearest,source.chartGapSeconds);
    const key=box("sm-key");
    for(const [cls,label] of [["gps",say("GPS 采样点","GPS fix")],["ref",say("匹配真值路径","Reference route")],
      ["start",say("起点","Start")],["end",say("终点","End")]]){
      key.append(el("span","sm-"+cls,label));
    }
    info.append(box("metr-note sm-guide",key,
      el("p","",say("点击蓝点或拖动下方曲线定位。放大后，虚线连接 GPS 点和参考路径上的最近位置。",
        "Select a fix or scrub the chart. Zoom in to see dashed lines to the nearest positions on the reference route.")),
      el("small","",say("偏移指点到路径的最短距离，不代表算法误差。","Offset is distance to the path, not algorithm error."))));
    let timer;
    function updatePresets(){
      overview.setAttribute("aria-pressed",String(state.overview));
      presets.children[1].setAttribute("aria-pressed",String(state.follow&&state.i===data.sustained));
      presets.children[2].setAttribute("aria-pressed",String(state.follow&&state.i===data.peak));
    }
    function show(recenter=false){
      const i=state.i,[,,t,d,,,segment]=points[i];
      time.textContent=clock(start+t);
      distance.textContent=say("偏移 ","Offset ")+d.toFixed(2)+" m";
      counter.textContent="GPS "+fmt(i+1)+" / "+fmt(points.length)+"  ·  "+say("最近路段 #","Nearest #")+route[segment][0];
      slider.value=t;slider.setAttribute("aria-valuetext",time.textContent);
      [...modes.children].forEach((b,j)=>b.setAttribute("aria-pressed",String(j===state.mode)));
      updatePresets();
      play.textContent=state.playing?say("暂停","Pause"):say("播放","Play");
      mark(i);map.update(recenter);
    }
    function stop(){
      clearInterval(timer);state.playing=false;
    }
    function seek(i,level){
      stop();state.i=i;state.trail=false;
      if(level){setFollow(true);map.focus(level);}
      show(true);
    }
    function toggle(){
      if(state.playing){stop();show();return;}
      if(state.i===last)state.i=0;
      let t=points[state.i][2],before=performance.now();
      state.trail=true;state.playing=true;show(true);
      timer=setInterval(()=>{
        if(!panel.isConnected||byId("visualization").hidden||document.hidden){stop();show();return;}
        const now=performance.now();
        t+=(now-before)*Number(speed.value)/1000;before=now;
        // A lost signal is not a synthetic sample: hold the previous fix.
        while(state.i<last&&points[state.i+1][2]<=t)state.i++;
        if(state.i===last)stop();
        show();
      },50);
    }
    function openMap(){
      const open=panel.closest("dialog");
      if(open){open.close();return;}
      const modal=el("dialog","metr-modal sm-modal");
      modal.setAttribute("aria-label",title.textContent);
      const placeholder=document.createComment(source.folder);
      panel.before(placeholder);byId("visualization").append(modal);modal.append(panel);
      expand.textContent=say("关闭","Close");
      const close=()=>modal.close();
      window.addEventListener("popstate",close);
      modal.onclose=()=>{
        window.removeEventListener("popstate",close);placeholder.replaceWith(panel);
        modal.remove();expandLabel();expand.focus({preventScroll:true});
      };
      modal.showModal();
    }
    show();
  }

  function detail(source,info){
    const panel=el("section","sheet metr-panel sm-panel"),chart=el("section","sheet sm-chart");
    chart.hidden=true;
    load(source,panel,(data,base,roads)=>{
      chart.hidden=false;render(source,panel,chart,info,data,base,roads);
    });
    return {panel,chart};
  }

  function thumbnail(source){
    const root=box("metr-mini sm-mini");
    load(source,root,(data,base,roads)=>{
      const map=mapView(source,data,base,roads,true,{mode:0,i:0});
      root.replaceChildren(map.view,credits(true));
    });
    return root;
  }
  return {thumbnail,detail};
})();


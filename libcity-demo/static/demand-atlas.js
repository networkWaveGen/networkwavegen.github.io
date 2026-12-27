"use strict";

// Canonical index = zero-based demand column. The point association is an assumption.
const demandAtlas=(()=>{
  const say=(zh,en)=>document.documentElement.lang==="en"?en:zh;
  const fmt=n=>n.toLocaleString("en-US",{maximumFractionDigits:1});
  const path="./static/multigraph_demand/",sample="2017-01-04",start=8*12+3;
  const raster=new Image(),days=new Map();
  const ticks=Array.from({length:288},(_,t)=>String(Math.floor(t/12)).padStart(2,"0")+":"+String(t%12*5).padStart(2,"0"));
  const keys=["","connection","distance","similarity"];
  const colors=["#a0a8ae","#f2d3ae","#e8aa65","#d67443","#a53f2b"];
  const band=n=>n===0?0:n<50?1:n<150?2:n<300?3:4;
  const project=(lon,lat)=>[(lon+180)*1024/360,(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*512];
  const mid=[168.14,396.39],span=4.46;
  const places=[
    [-121.29,37.96,"斯托克顿","Stockton",-1],[-120.997,37.64,"莫德斯托","Modesto",0],
    [-120.483,37.302,"默塞德","Merced",1],[-121.89,37.337,"圣何塞","San Jose",0],
    [-121.78,37.685,"利弗莫尔","Livermore",0],[-120.85,37.493,"特洛克","Turlock",0],
    [-120.849,37.058,"洛斯巴诺斯","Los Banos",0],[-120.38,37.985,"索诺拉","Sonora",0],
    [-121.56,37.006,"吉尔罗伊","Gilroy",0]
  ];
  let metadata;
  function load(date){
    if(!metadata)metadata=json(path+"metadata.json").catch(e=>{metadata=null;throw e;});
    if(!days.has(date))days.set(date,metadata.then(async meta=>{
      if(!meta.days.includes(date))throw Error("Unknown date");
      const response=await fetch(path+date+".bin");
      if(!response.ok)throw Error(response.status);
      const raw=new DataView(await response.arrayBuffer());
      if(raw.byteLength!==288*30*2)throw Error("Incomplete day");
      const flows=meta.slotSums.map((row,t)=>row.map((sum,i)=>
        [raw.getUint16((30*t+i)*2,true),Math.round(10*sum/meta.days.length)/10]));
      const totals=flows.map((frame,t)=>[frame.reduce((v,p)=>v+p[0],0),
        Math.round(10*meta.slotSums[t].reduce((a,b)=>a+b,0)/meta.days.length)/10]);
      return {meta,date,flows,totals,ticks};
    }).catch(e=>{days.delete(date);throw e;}));
    return days.get(date);
  }
  function button(label,action,cls=""){
    const b=el("button","metr-btn ui-press "+cls,label);
    b.type="button";b.onclick=action;return b;
  }
  function top(row,id){
    return row.map((n,i)=>({i,n})).filter(p=>p.i!==id&&p.n>0).sort((a,b)=>b.n-a.n||a.i-b.i);
  }
  const area=id=>id<0?say("全部 30 个区域","All 30 areas"):say("区域 ","Area ")+id;
  const ranking=frame=>top(frame.map(p=>p[0]),-1).slice(0,3);

  function map(view,meta,mini=false){
    const canvas=el("canvas","taxi-map demand-map");
    const tip=el("div","metr-tip metro-tip");
    tip.hidden=true;
    view.append(canvas,tip);
    const coords=meta.points.map(p=>project(p.lon,p.lat));
    const state={t:start,mode:0,selected:-1,hover:-1,zoom:1,cx:mid[0],cy:mid[1]};
    let data,positions=[],unit,drag,labels=[];
    if(!raster.src)raster.src="./static/assets/dataset-atlas/california-demand.webp";
    if(!raster.complete)raster.addEventListener("load",draw,{once:true});
    function links(id){
      const row=meta.graphs[keys[state.mode]]?.[id];
      if(!row)return [];
      if(state.mode===1){
        // Show both incoming and outgoing links, also for sink nodes.
        return row.map((n,i)=>({i,n,back:meta.graphs.connection[i][id]}))
          .filter(p=>p.i!==id&&(p.n||p.back));
      }
      const list=top(row,id);
      return state.mode===3?list.slice(0,5):list;
    }

    // The detail map uses the same projected coordinates, with its own scale.
    const inset=el("div","demand-inset"),detail=el("canvas","demand-local");
    let folded=null,compact,localPoints=[],overLocal=false;
    const toggle=button("",()=>{folded=toggle.getAttribute("aria-expanded")==="true";draw();},"demand-toggle");
    const title=el("span"),sign=el("span");
    toggle.append(title,sign);
    detail.setAttribute("aria-label",say("斯托克顿局部流量","Stockton flow detail"));
    inset.append(toggle,detail);
    if(!mini)view.append(inset);
    function draw(){
      if(!data)return;
      const w=view.clientWidth,h=view.clientHeight;
      if(!w||!h)return;
      const dpr=Math.min(3,Math.max(2,window.devicePixelRatio||1));
      if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
        canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
      }
      const ctx=canvas.getContext("2d");
      ctx.setTransform(dpr,0,0,dpr,0,0);
      const {zoom,cx,cy,selected,hover,t,mode}=state;
      const narrow=w<570;
      if(compact!==narrow){compact=narrow;folded=null;}
      const showInset=!mini&&zoom===1&&!(folded??narrow);
      if(!mini){
        inset.hidden=zoom!==1;
        detail.hidden=!showInset;
        if(!showInset)overLocal=false;
        toggle.setAttribute("aria-expanded",String(showInset));
        title.textContent=showInset&&!narrow?say("斯托克顿 · 局部放大","Stockton · Detail"):say("局部放大","Detail");
        sign.textContent=showInset?"−":"+";
      }
      localPoints=[];
      const scale=mini?Math.min(.7,w/620):Math.min(1.35,Math.max(.7,w/780));
      ctx.clearRect(0,0,w,h);
      ctx.textBaseline="middle";ctx.lineJoin="round";
      unit=Math.min(h/span,w/3.86)*zoom;
      const xy=([x,y])=>[w/2+(x-cx)*unit,h/2+(y-cy)*unit];
      const frame=data.flows[t];
      positions=coords.map((coord,id)=>{
        const [x,y]=xy(coord),n=frame[id][0];
        return {x,y,n,id,r:(3.8+Math.sqrt(n)*.36)*scale};
      });
      const focus=selected>=0?selected:hover;
      const visible=new Set(),edges=[];
      const graph=meta.graphs[keys[mode]];
      if(graph){
        const sources=focus>=0?[focus]:positions.map(p=>p.id);
        for(const id of sources)for(const {i,n,back} of links(id)){
          if(focus<0&&i<id)continue;
          visible.add(id);visible.add(i);
          edges.push({id,i,n,back});
        }
      }

      const ink="#295462";
      const highlighted=p=>p.id===selected||p.id===hover;
      const priority=p=>highlighted(p)?3:visible.has(p.id)?2:0;
      function paint(ctx,list,local){
        const weight=local ? .78:scale;
        ctx.lineJoin="round";ctx.textBaseline="middle";
        for(const {id,i,n,back} of edges){
          const a=list[id],b=list[i];
          const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
          const bend=.025;
          const mx=(a.x+b.x)/2-dy*bend,my=(a.y+b.y)/2+dx*bend;
          ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo(mx,my,b.x,b.y);
          ctx.strokeStyle=ink;
          ctx.globalAlpha=focus<0 ? .49:.87;
          ctx.lineWidth=(focus<0?1.9:2.7)*weight;
          if(mode===3)ctx.setLineDash([4,4]);
          ctx.stroke();ctx.setLineDash([]);
          if(mode===1&&len>a.r+b.r+11*weight&&(!back||!n)){
            const p=n?b:a;
            ctx.save();ctx.translate(p.x,p.y);ctx.rotate(Math.atan2(p.y-my,p.x-mx));
            ctx.fillStyle=ink;ctx.beginPath();ctx.moveTo(-p.r-1,0);
            ctx.lineTo(-p.r-8*weight,-4*weight);ctx.lineTo(-p.r-8*weight,4*weight);ctx.fill();ctx.restore();
          }
        }

        ctx.textAlign="center";
        for(const p of [...list].sort((a,b)=>priority(a)-priority(b)||b.n-a.n)){
          if(local&&!p.inside)continue;
          const dim=!priority(p)&&(focus>=0||mode===2);
          ctx.globalAlpha=dim ? .29:1;
          const ring=(color,r,line)=>{
            ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);
            ctx.lineWidth=line;ctx.strokeStyle=color;ctx.stroke();
          };
          if(highlighted(p))ring(ink,p.r+4,2.5);
          else if(visible.has(p.id)&&(focus>=0||mode===2))ring(ink,p.r+2,1.5);

          ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);
          ctx.shadowColor="rgba(36,42,45,.23)";ctx.shadowBlur=2*dpr;
          ctx.fillStyle=colors[band(p.n)];ctx.fill();ctx.shadowBlur=0;
          ctx.lineWidth=mini?1:local?1.25:1.7;ctx.strokeStyle="white";ctx.stroke();
          if(!local&&!mini&&zoom>=4&&p.r>=8){
            ctx.font="bold 11px Arial,sans-serif";
            ctx.fillStyle=p.n>=300?"#fff":"#382417";
            ctx.fillText(p.id,p.x,p.y+.5);
          }
        }
        ctx.globalAlpha=1;
      }
      function background(context,projected,k,width,height){
        context.fillStyle="#eeeae1";context.fillRect(0,0,width,height);
        if(raster.naturalWidth)context.drawImage(raster,...projected([164,394]),9*k,5*k);
      }
      background(ctx,xy,unit,w,h);
      for(const [lon,lat,zh,en,side] of places){
        if(mini&&!side&&zh!=="莫德斯托")continue;
        if((showInset||narrow)&&zh==="索诺拉")continue;
        if(narrow&&!mini&&zh==="洛斯巴诺斯"&&zoom===1)continue;
        const [x,y]=xy(project(lon,lat)),name=say(zh,en);
        const tx=x+side*(mini?22:48)*scale;
        ctx.font="600 "+Math.max(mini?9:11,(side||zh==="莫德斯托"?15:13)*scale)+"px sans-serif";
        ctx.textAlign=side<0?"right":side>0?"left":"center";
        const width=ctx.measureText(name).width;
        if(tx-(side<0?width:side?0:width/2)<3||tx+(side>0?width:side?0:width/2)>w-3||y<12||y>h-12)continue;
        ctx.strokeStyle="#ffffffed";ctx.lineWidth=4;ctx.fillStyle="#566471";
        ctx.strokeText(name,tx,y);ctx.fillText(name,tx,y);
      }
      if(showInset){
        const iw=detail.clientWidth,ih=detail.clientHeight;
        const k=Math.min(iw/.397,ih/.38);
        const ox=166.993,oy=395.163;
        const localXY=([x,y])=>[iw/2+(x-ox)*k,ih/2+(y-oy)*k];
        const ratio=unit/k;
        const [a,b]=xy([ox,oy]);
        if(!narrow){
          ctx.save();ctx.strokeStyle="#395159b0";ctx.lineWidth=1.3;ctx.setLineDash([4,3]);
          ctx.strokeRect(a-iw*ratio/2,b-ih*ratio/2,iw*ratio,ih*ratio);
          ctx.beginPath();ctx.moveTo(a+iw*ratio/2,b);ctx.lineTo(inset.offsetLeft,inset.offsetTop+inset.offsetHeight/2);
          ctx.stroke();ctx.restore();
        }
        if(detail.width!==Math.round(iw*dpr)||detail.height!==Math.round(ih*dpr)){
          detail.width=Math.round(iw*dpr);detail.height=Math.round(ih*dpr);
        }
        const magnified=detail.getContext("2d");
        magnified.setTransform(dpr,0,0,dpr,0,0);
        background(magnified,localXY,k,iw,ih);
        localPoints=coords.map((coord,id)=>{
          const [x,y]=localXY(coord),n=frame[id][0];
          return {x,y,n,id,r:3.5+Math.sqrt(n)*.195,inside:x>=0&&x<=iw&&y>=0&&y<=ih};
        });
        paint(magnified,localPoints,true);
        // Fixed label offsets keep each ID legible without moving any site.
        const offsets={1:[-17,-7],27:[-7,16],2:[0,15],18:[-3,-16],28:[-10,-14],3:[15,-3],10:[14,10]};
        for(const point of localPoints){
          if(!point.inside)continue;
          const [dx,dy]=iw<181&&point.id===28?[-16,-6]:
            iw<181&&point.id===2?[-13,5]:offsets[point.id]||[0,-14];
          magnified.font="600 11px Arial,sans-serif";magnified.lineWidth=3.5;
          magnified.strokeStyle="#fffdf6";magnified.fillStyle="#344449";
          magnified.strokeText(point.id,point.x+dx,Math.max(7,Math.min(ih-7,point.y+dy)));
          magnified.fillText(point.id,point.x+dx,Math.max(7,Math.min(ih-7,point.y+dy)));
        }
      }
      paint(ctx,positions,false);
      labels=[];
      if(!mini&&selected>=0){
        const ids=[selected,...(mode===2?links(selected).map(e=>e.i):[])];
        for(const id of ids){
          const point=positions[id],label=area(id)+" · "+fmt(point.n);
          ctx.font="600 "+(narrow?11:13)+"px Arial,sans-serif";
          const half=ctx.measureText(label).width/2+8,pad=13;
          const x=Math.max(half+5,Math.min(w-half-5,point.x));
          for(const dir of [1,-1,2,-2]){
            const y=point.y+dir*(point.r+21);
            if(y<18||y>h-18||x+half>w-58&&y<160||x-half<174&&y<68)continue;
            if(showInset&&x+half>inset.offsetLeft&&y<inset.offsetTop+inset.offsetHeight+14)continue;
            if(labels.some(q=>Math.abs(q.x-x)<half+q.half+3&&Math.abs(q.y-y)<30))continue;
            if(positions.some(q=>Math.hypot(Math.max(0,Math.abs(q.x-x)-half),Math.max(0,Math.abs(q.y-y)-pad))<q.r+1))continue;
            ctx.fillStyle="#203842";ctx.beginPath();ctx.roundRect(x-half,y-pad,2*half,2*pad,5);ctx.fill();
            ctx.fillStyle="white";ctx.fillText(label,x,y+.5);
            labels.push({x,y,half,pad,id});break;
          }
        }
      }
      tip.hidden=true;
      if(hover>=0){
        const pt=meta.points[hover],local=overLocal&&localPoints[hover]?.inside;
        const p=local?localPoints[hover]:positions[hover];
        const x=local?inset.offsetLeft+detail.offsetLeft+p.x:p.x;
        const y=local?inset.offsetTop+detail.offsetTop+p.y:p.y;
        tip.replaceChildren(el("strong","",area(hover)+" · "+ticks[t]),
          el("span","",say("5 分钟流量 ","5-min flow ")+fmt(p.n)));
        tip.append(el("span","",pt.lat.toFixed(4)+"°N · "+(-pt.lon).toFixed(4)+"°W"));
        if(mode&&selected>=0&&hover!==selected){
          const link=links(selected).find(q=>q.i===hover);
          if(link)tip.append(el("span","",edgeLabel(mode,selected,link,meta.points)));
        }
        tip.hidden=false;
        tip.style.left=Math.max(3,Math.min(w-tip.offsetWidth-3,x-tip.offsetWidth/2))+"px";
        tip.style.top=Math.max(3,Math.min(h-tip.offsetHeight-3,y>tip.offsetHeight+30?y-tip.offsetHeight-p.r-6:y+p.r+6))+"px";
      }
    }
    new ResizeObserver(draw).observe(view);
    const api={state,links,draw,show:day=>{data=day;draw();}};
    if(mini)return api;
    const tools=el("div","metr-tools");
    const plus=button("+",()=>zoom(2)),minus=button("−",()=>zoom(.5));
    plus.setAttribute("aria-label",say("放大","Zoom in"));minus.setAttribute("aria-label",say("缩小","Zoom out"));
    function center(x,y){
      const clamp=(n,origin,range)=>origin+Math.min(range,Math.max(-range,n-origin));
      state.cx=clamp(x,mid[0],3.85*(1-1/state.zoom));
      state.cy=clamp(y,mid[1],2.18*(1-1/state.zoom));
      state.hover=-1;
      plus.disabled=state.zoom>=32;minus.disabled=state.zoom===1;
      canvas.classList.toggle("zoomed",state.zoom>1);
      draw();
    }
    function zoom(by){
      state.zoom=Math.max(1,Math.min(32,state.zoom*by));
      center(...(coords[state.selected]||[state.cx,state.cy]));
    }
    // Nearby distance pairs can be less than two screen pixels apart at city scale.
    // Keep their precise coordinates and frame the local group rather than jittering.
    api.focus=(id,reset=false)=>{
      if(state.mode===2&&id>=0&&links(id).length){
        const group=[coords[id],...links(id).map(p=>coords[p.i])];
        const xs=group.map(p=>p[0]),ys=group.map(p=>p[1]);
        const dx=Math.max(...xs)-Math.min(...xs),dy=Math.max(...ys)-Math.min(...ys);
        const scale=Math.min(view.clientHeight/span,view.clientWidth/3.86);
        const fit=.54*Math.min(view.clientWidth/dx,view.clientHeight/dy)/scale;
        state.zoom=Math.max(1,Math.min(32,2**Math.floor(Math.log2(fit))));
        center(Math.min(...xs)+dx/2,Math.min(...ys)+dy/2);
      }else if(reset||state.mode===2||id<0){
        state.zoom=1;center(...mid);
      }else if(state.zoom>1)center(...coords[id]);
      else draw();
    };
    tools.append(plus,minus,button(say("复位","Reset"),()=>{zoom(1/32);api.select(-1);}));
    minus.disabled=true;view.append(tools);
    function hit(e){
      const r=canvas.getBoundingClientRect();
      const tag=labels.find(q=>Math.abs(e.clientX-r.left-q.x)<=q.half&&Math.abs(e.clientY-r.top-q.y)<=q.pad);
      if(tag)return tag.id;
      let nearest=-1,d=Infinity;
      for(const p of positions){
        const dist=Math.hypot(p.x-e.clientX+r.left,p.y-e.clientY+r.top);
        if(dist<Math.max(10,p.r+3)&&dist<d){nearest=p.id;d=dist;}
      }
      return nearest;
    }

    function localHit(e){
      const r=detail.getBoundingClientRect();
      let nearest=-1,dist=13;
      for(const q of localPoints){
        if(!q.inside)continue;
        const d=Math.hypot(e.clientX-r.left-q.x,e.clientY-r.top-q.y);
        if(d<dist){nearest=q.id;dist=d;}
      }
      return nearest;
    }
    detail.onpointermove=e=>{
      if(e.pointerType!=="mouse")return;
      const id=localHit(e);
      detail.style.cursor=id>=0?"pointer":"default";
      if(id!==state.hover){overLocal=true;state.hover=id;draw();}
    };
    detail.onpointerleave=()=>{overLocal=false;state.hover=-1;draw();};
    detail.onclick=e=>{
      const id=localHit(e);overLocal=false;
      if(id>=0)api.select(id===state.selected?-1:id);
    };
    canvas.tabIndex=0;
    canvas.setAttribute("aria-label",say("点击区域，方向键切换，Esc 清除","Select an area, arrow keys to switch, Esc to clear"));
    canvas.onpointerdown=e=>{
      if(e.button!==0)return;
      canvas.setPointerCapture(e.pointerId);
      drag={id:hit(e),x:e.clientX,y:e.clientY,cx:state.cx,cy:state.cy};
    };
    canvas.onpointermove=e=>{
      if(drag){
        const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
        if(Math.hypot(dx,dy)>5)drag.moved=true;
        if(drag.moved&&state.zoom>1)center(drag.cx-dx/unit,drag.cy-dy/unit);
      }else if(e.pointerType==="mouse"){
        const id=hit(e);
        canvas.style.cursor=id>=0?"pointer":state.zoom>1?"grab":"default";
        if(id!==state.hover){state.hover=id;draw();}
      }
    };
    canvas.onpointerup=()=>{if(drag&&!drag.moved)api.select(drag.id===state.selected?-1:drag.id);drag=null;};
    canvas.onpointercancel=()=>{drag=null;};
    canvas.onpointerleave=()=>{state.hover=-1;draw();};
    canvas.onkeydown=e=>{
      if(e.key==="Escape")return api.select(-1);
      const delta={ArrowRight:1,ArrowDown:1,ArrowUp:-1,ArrowLeft:-1}[e.key];
      if(!delta)return;
      e.preventDefault();
      api.select(state.selected<0?0:(state.selected+delta+30)%30);
    };
    return api;
  }


  function thumbnail(){
    const root=el("div","taxi-mini metr-mini"),view=el("div","taxi-view");
    root.append(view,taxiAtlas.credit(true));
    load(sample).then(data=>{
      const player=map(view,data.meta,true);
      player.show(data);
      view.append(el("span","metr-stamp",sample+" · "+ticks[start]+" · "+say("流量","Flow")));
    }).catch(()=>root.replaceChildren(el("p","muted",say("预览暂不可用","Preview unavailable"))));
    return root;
  }
  function edgeLabel(mode,id,{i,n,back},points){
    if(mode===1)return id+(n&&back?" ↔ ":n?" → ":" ← ")+i;
    if(mode===2){
      const a=points[id],b=points[i],rad=Math.PI/180;
      const hav=Math.sin((a.lat-b.lat)*rad/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((a.lon-b.lon)*rad/2)**2;
      const metres=Math.round(2*6378137*Math.asin(Math.sqrt(hav)));
      return fmt(metres)+" m · "+say("权重 ","Weight ")+n.toFixed(3);
    }
    return say("相似度 ","Similarity ")+n.toFixed(3);
  }

  // Add the area underneath the unmodified 288-sample trace on this page only.
  function flowFill(chart){
    const plot=chart.querySelector(".metro-plot");
    const create=name=>document.createElementNS("http://www.w3.org/2000/svg",name);
    function decorate(){
      if(plot.querySelector(".demand-fill"))return;
      const curve=plot.querySelector(".metro-line.in"),cursor=plot.querySelector(".metro-cursor");
      if(!curve||!cursor)return;
      const gradient=create("linearGradient");
      gradient.id="multi-demand-gradient";
      gradient.setAttribute("x2","0%");gradient.setAttribute("y2","100%");
      for(const [at,opacity] of [[0,.26],[1,.025]]){
        const stop=create("stop");
        stop.setAttribute("offset",at);stop.setAttribute("stop-color","var(--entry)");
        stop.setAttribute("stop-opacity",opacity);gradient.append(stop);
      }
      const base=cursor.getAttribute("y2");
      const path=curve.getAttribute("d"),first=path.slice(1).split(" ")[0],last=path.slice(path.lastIndexOf("L")+1).split(" ")[0];
      const area=create("path");
      area.setAttribute("class","demand-fill");
      area.setAttribute("d",path+"L"+last+" "+base+"H"+first+"Z");
      area.setAttribute("fill","url(#multi-demand-gradient)");
      plot.prepend(gradient,area);
    }
    new ResizeObserver(decorate).observe(plot);
    return decorate;
  }

  function detail(source,info){
    const panel=el("section","sheet metr-panel metro-panel taxi-panel demand-panel");
    const chart=el("section","sheet metro-chart demand-chart");
    chart.hidden=true;
    const guide=el("div","metr-note metro-guide demand-guide");
    const summary=el("div","demand-summary");
    const explain=el("small");
    const fullNote=info.querySelector(".metr-remark dd");
    if(fullNote)fullNote.textContent=say("交通流量观测，非网约车订单量。","Traffic flow, not ride-hailing orders.");
    guide.append(summary,explain);
    info.append(guide);
    async function init(){
      panel.replaceChildren(el("p","muted",say("正在加载区域流量…","Loading flows…")));
      try{
        const data=await load(sample);
        chart.hidden=false;
        render(panel,chart,summary,explain,data);
      }catch(e){
        console.error(e);
        panel.replaceChildren(button(say("重新加载","Retry"),init));
      }
    }
    init();
    return {panel,chart};
  }


  function render(panel,chart,summary,explain,data){
    const {meta}=data;
    const view=el("div","taxi-view");
    const player=map(view,meta),s=player.state;
    const head=el("div","metr-head"),title=el("div"),dates=el("select","metr-select taxi-days");
    dates.setAttribute("aria-label",say("回放日期","Replay date"));
    meta.days.forEach(day=>dates.add(new Option(day,day)));
    dates.value=data.date;
    title.append(el("h2","",say("加州交通流量","California traffic flow")),dates);
    const expandName=()=>say("放大地图","Enlarge map");
    const expand=button("",toggleSize,"metr-enlarge");
    function resetExpand(){
      expand.replaceChildren(icon("external"));
      expand.setAttribute("aria-label",expandName());expand.title=expandName();
    }
    resetExpand();head.append(title,expand);
    const alert=el("p","muted");
    alert.hidden=true;alert.setAttribute("role","status");
    dates.onchange=async()=>{
      stop();dates.disabled=true;alert.hidden=true;
      try{data=await load(dates.value);update();}
      catch{dates.value=data.date;alert.textContent=say("日期加载失败，请重试。","Could not load the date. Retry.");alert.hidden=false;}
      finally{dates.disabled=false;}
    };
    const presets=el("div","metr-presets"),hour=el("div","metr-hour"),choices=el("div","metr-choices");
    const clock=el("strong","metr-time"),total=el("span","metro-in"),maximum=el("span","metro-out");
    hour.append(clock,total,maximum);
    const peaks=[96,144,204];
    const jumps=[say("早高峰","Morning"),say("午间","Midday"),say("晚高峰","Evening")].map((v,i)=>button(v,()=>seek(peaks[i])));
    choices.append(...jumps);presets.append(hour);
    const toolbar=el("div","metro-toolbar"),modes=el("div","metro-modes"),picker=el("select","metr-select demand-picker");
    picker.setAttribute("aria-label",say("选择区域","Choose an area"));
    picker.add(new Option(area(-1),"-1"));
    meta.points.forEach((p,id)=>picker.add(new Option(area(id),id)));
    picker.onchange=()=>select(+picker.value);

    const names=[say("流量分布","Flow"),say("连接图","Links"),say("距离图","Distance"),say("POI 相似图","POI similarity")];
    const descriptions=[
      say("圆越大、颜色越深，流量越高。点击点位或排名查看全天流量。","Larger, darker circles indicate higher flow during the interval."),
      say("66 条有向连接合并显示为 35 对。箭头表示单向连接，无箭头表示双向连接。连线不代表行驶轨迹。","66 directed links form 35 pairs. Arrows mark one-way links; plain lines are bidirectional. These are not trips."),
      say("8 对区域的距离权重非零。权重越大，地理距离越近。选择点位可查看相邻距离。","Eight pairs have positive weights. Larger weights mean closer locations. Select a site to inspect distances."),
      say("虚线连接 POI 类别最相似的 5 个区域。区域 4、9、23 的 POI 为空，脚本将空向量之间的相似度记为 1。","Dashed lines show up to five POI matches. Areas 4, 9 and 23 lack POIs; two empty vectors score 1 by convention.")
    ];
    const buttons=names.map((name,i)=>button(name,()=>{
      s.mode=i;s.hover=-1;
      if(i===3&&s.selected<0)s.selected=busiest();
      player.focus(s.selected,true);update();
    }));
    modes.append(...buttons);

    toolbar.append(modes);presets.append(toolbar);
    const stage=el("div","metro-stage"),legend=el("div","demand-legend");
    legend.append(el("strong","",say("5 分钟流量","5-min flow")));
    const key=el("div","demand-key");
    ["0","1–49","50–149","150–299","300+"].forEach((v,i)=>{
      const span=el("span","",v),dot=el("i");dot.style.background=colors[i];span.prepend(dot);key.append(span);
    });
    legend.append(key);
    view.append(picker,legend);
    const foot=el("div","metr-foot"),mapNote=el("span","demand-status");
    foot.append(mapNote,taxiAtlas.credit(false));
    stage.append(view);
    let timer;
    const play=button("",()=>{
      if(timer)return stop();
      play.textContent=say("暂停","Pause");
      timer=setInterval(()=>{
        if(!panel.isConnected||byId("visualization").hidden||document.hidden)return stop();
        s.t=(s.t+1)%288;update();
      },250);
    },"metr-play");
    const timeline=el("div","metr-timeline"),track=el("div","metr-track"),ruler=el("div","metr-ruler");
    const slider=el("input","metr-range");
    slider.type="range";slider.min=0;slider.max=287;slider.step=1;
    slider.setAttribute("aria-label",say("回放时间","Replay time"));
    slider.oninput=()=>seek(+slider.value);

    ruler.append(el("span","","00:00"),choices,el("span","","23:55"));
    jumps.forEach((b,i)=>{
      b.style.left=peaks[i]*100/287+"%";
      b.title=ticks[peaks[i]];
      b.setAttribute("aria-label",b.textContent+" "+b.title);
    });
    track.append(slider,ruler);timeline.append(play,track);
    panel.replaceChildren(head,alert,presets,stage,timeline,foot);
    const plot=metroAtlas.trends(chart,data,seek,()=>select(-1),{
      back:area(-1),name:area,suffix:say(" · 全天流量变化"," · Daily flow"),
      incoming:say("当日 ","Day "),outgoing:say("40 天同时刻均值 ","40-day mean "),seek:say("拖动选择时间","Choose time")
    });

    const decorate=flowFill(chart);
    function busiest(){
      const row=data.flows[s.t];
      return row.reduce((best,v,i)=>v[0]>row[best][0]?i:best,0);
    }
    function stop(){clearInterval(timer);timer=null;play.textContent=say("播放","Play");}
    function seek(t){stop();s.t=t;update();}
    function select(id){
      if(id<0&&s.mode===3)s.mode=1;
      s.hover=-1;s.selected=id;
      player.focus(id);update();
    }
    player.select=select;
    const strongest=el("div","demand-list"),related=el("div","demand-related");
    const rankingTitle=el("strong","demand-ranking-title",say("当前流量 TOP 3","Top 3 by flow"));
    const rankTime=el("span");rankingTitle.append(rankTime);
    summary.append(rankingTitle,strongest,related);
    const ranks=[1,2,3].map(rank=>{
      const line=button("",()=>select(+line.dataset.area),"demand-row");
      line.append(el("span"),el("b"));line.dataset.rank="0"+rank;
      const hover=active=>{
        s.hover=active?+line.dataset.area:-1;
        player.draw();
      };
      line.onpointerenter=()=>hover(true);line.onpointerleave=()=>hover(false);
      strongest.append(line);
      return line;
    });
    const empty=el("span","muted",say("此时各区域流量均为 0","All values are zero at this time"));
    strongest.append(empty);
    function showLinks(id,mode){
      related.hidden=id<0||!mode;
      if(related.hidden||related.dataset.pair===id+"-"+mode)return;
      related.dataset.pair=id+"-"+mode;
      const rel=player.links(id);
      related.replaceChildren(el("strong","",area(id)+" · "+names[mode]));
      if(!rel.length)related.append(el("span","",say("无非零关联","No nonzero links")));
      for(const item of rel){
        const link=button((mode===1?"":area(item.i)+" · ")+edgeLabel(mode,id,item,meta.points),()=>select(item.i));
        related.append(link);
      }
    }
    function update(){
      const {t,selected:id,mode}=s,frame=data.flows[t],pt=meta.points[id],high=busiest();
      clock.textContent=rankTime.textContent=ticks[t];
      slider.value=t;slider.setAttribute("aria-valuetext",ticks[t]);
      total.textContent=say("总流量 ","Total ")+fmt(data.totals[t][0]);
      maximum.textContent=(pt?area(id)+" · ":say("最高 ","Max "))+fmt(frame[pt?id:high][0]);
      jumps.forEach((b,i)=>b.setAttribute("aria-pressed",String(peaks[i]===t)));
      buttons.forEach((b,i)=>b.setAttribute("aria-pressed",String(i===mode)));
      picker.value=String(id);
      explain.textContent=descriptions[mode];
      mapNote.textContent=pt?"ID "+pt.point_id+" · "+pt.lat.toFixed(4)+"°N · "+(-pt.lon).toFixed(4)+"°W":say("每 5 分钟 · 30 个点位","5 min · 30 sites");
      const best=ranking(frame);
      empty.hidden=best.length>0;
      ranks.forEach((line,i)=>{
        const item=best[i];line.hidden=!item;
        if(!item)return;
        line.dataset.area=item.i;
        line.firstChild.textContent=area(item.i);
        line.lastChild.textContent=fmt(item.n);
        line.style.setProperty("--amount",item.n/best[0].n*100+"%");
        line.style.setProperty("--tone",colors[band(item.n)]);
        line.setAttribute("aria-pressed",String(id===item.i));
      });
      const hovered=ranks.find(line=>!line.hidden&&line.matches(":hover"));
      if(hovered)s.hover=+hovered.dataset.area;
      showLinks(id,mode);
      player.show(data);plot(t,id,data);decorate();
    }
    function toggleSize(){
      const modal=panel.closest("dialog");
      if(modal){modal.close();return;}
      const dialog=el("dialog","metr-modal taxi-modal"),marker=document.createComment("demand");
      panel.replaceWith(marker);
      byId("visualization").append(dialog);dialog.append(panel);
      expand.textContent=say("关闭","Close");expand.title=expand.textContent;expand.setAttribute("aria-label",expand.title);
      const close=()=>dialog.close();
      window.addEventListener("popstate",close);
      dialog.onclose=()=>{
        window.removeEventListener("popstate",close);
        marker.replaceWith(panel);dialog.remove();
        resetExpand();
        expand.focus({preventScroll:true});player.draw();
      };
      dialog.showModal();
    }
    stop();update();
  }
  return {thumbnail,detail};
})();


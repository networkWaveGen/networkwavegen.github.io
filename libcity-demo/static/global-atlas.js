"use strict";
// Global (54) uses the same Natural Earth plate as the check-in atlases.
// Track IDs are zero-based: 00 on the chart is 00000000 in Global.zip.
const globalTrackAtlas=(()=>{
  const say=(zh,en)=>document.documentElement.lang==="en"?en:zh;
  const name=t=>say(...t.country);
  const id=(i,size=8)=>String(i).padStart(size,"0");
  const fmt=n=>n.toLocaleString("en-US");
  const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
  const rad=Math.PI/180;
  const project=lat=>-Math.asinh(Math.tan(clamp(lat,-85,85)*rad))/rad;
  const home={x:0,y:-25,span:364};
  const root="./static/global-tracks/";
  const cache=new Map();
  function get(key,load){
    if(!cache.has(key))cache.set(key,load().catch(err=>{cache.delete(key);throw err;}));
    return cache.get(key);
  }
  async function unzip(url){
    const res=await fetch(url);
    if(!res.ok)throw Error(url+" "+res.status);
    return new Response(res.body.pipeThrough(new DecompressionStream("gzip")));
  }
  function overview(){
    return get("global",async()=>{
      const [tracks,layers]=await Promise.all([json(root+"index.json"),
        unzip("./static/gowalla/land.bin").then(r=>r.json())]);
      const land=layers.slice(0,2).map(layer=>layer.map(([[w,s,e,n],rings])=>{
        const path=new Path2D();
        for(const ring of rings){
          for(let j=0;j<ring.length;j+=2){
            const x=ring[j]/1e4,y=project(ring[j+1]/1e4);
            if(j)path.lineTo(x,y);else path.moveTo(x,y);
          }
          path.closePath();
        }
        return {left:w/1e4,right:e/1e4,top:project(n/1e4),bottom:project(s/1e4),path};
      }));
      tracks.forEach((t,i)=>Object.assign(t,{i,x:t.center[0],y:project(t.center[1])}));
      return {tracks,land};
    });
  }
  function geometry(t){
    // Keep only a few expanded networks when browsing all 100 tracks.
    if(cache.size>6)cache.delete([...cache.keys()].find(k=>typeof k==="number"));
    return get(t.i,async()=>{
      const url=root+id(t.i,2);
      const plate=new Image();
      plate.src=url+".webp";
      const [bytes,background,labels]=await Promise.all([
        unzip(url+".bin").then(r=>r.arrayBuffer()),
        plate.decode().then(()=>plate).catch(()=>null),
        json(url+".json").catch(()=>[])
      ]);
      const raw=new Int32Array(bytes);
      const nodes=raw[0],count=nodes+t.n,xy=new Float64Array(count*2);
      for(let i=0;i<count*2;i+=2){
        xy[i]=raw[1+i]/1e6;xy[i+1]=project(raw[2+i]/1e6);
      }
      const cut=1+count*2+t.segments*2;
      return {xy,background,labels,route:raw.subarray(1+count*2,cut),roads:raw.subarray(cut)};
    });
  }
  function box(cls,...kids){const node=el("div",cls);node.append(...kids);return node;}
  function btn(label,fn,cls=""){
    const b=el("button","metr-btn ui-press "+cls,label);b.type="button";b.onclick=fn;return b;
  }
  const total=rows=>rows.reduce((s,t)=>s+t.n,0);
  const caption=t=>"#"+id(t.i)+" · "+name(t)+" · "+fmt(t.n)+say(" 个点"," points");
  function fit(x1,y1,x2,y2,pad=1.32){
    return {x:(x1+x2)/2,y:(y1+y2)/2,span:clamp(Math.max(x2-x1,(y2-y1)*16/9)*pad,.0005,home.span)};
  }
  function group(tracks,mini,w){
    const unit=mini ? .74:clamp(w/730,.85,1.2);
    function radius(rows){
      return unit*(rows.length>1?10+Math.sqrt(total(rows)/1000):4+Math.sqrt(rows[0].n/300));
    }
    // Agglomerate the closest colliding pair. Keep every original ID on its marker.
    const result=tracks.map(p=>({...p,rows:[p.t],r:radius([p.t])}));
    for(;;){
      let best=Infinity,p=-1,q;
      for(let i=0;i<result.length;i++)for(let j=0;j<i;j++){
        const a=result[i],b=result[j],d=(a.x-b.x)**2+(a.y-b.y)**2;
        if(d<best&&d<(a.r+b.r+5*unit)**2){best=d;p=i;q=j;}
      }
      if(p<0)return result;
      const a=result[p],b=result[q],rows=a.rows.concat(b.rows),k=a.rows.length/rows.length;
      result[q]={rows,x:a.x*k+b.x*(1-k),y:a.y*k+b.y*(1-k),r:radius(rows)};
      result.splice(p,1);
    }
  }
  function dot(c,x,y,r,fill,border=0){
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=fill;c.fill();
    if(border){c.strokeStyle="#fffdf5";c.lineWidth=border;c.stroke();}
  }
  function map(data,host,mini,onSelect){
    const canvas=el("canvas","gt-canvas");
    const tip=el("span","gt-tip"),scale=el("span","sm-scale"),notice=box("gt-notice");
    tip.hidden=scale.hidden=notice.hidden=true;
    host.append(canvas,tip,scale,notice);
    const ctx=canvas.getContext("2d");
    let v=home,w,h,k,markers=[],selected,geo,hover=-1,drag,frame,serial=0;
    const X=x=>w/2+(x-v.x)*k,Y=y=>h/2+(y-v.y)*k;
    const plus=btn("+",()=>zoom(2)),minus=btn("−",()=>zoom(.5)),reset=btn(say("复位","Fit"),()=>fly(selected?viewFor(selected):home));
    plus.setAttribute("aria-label",say("放大","Zoom in"));minus.setAttribute("aria-label",say("缩小","Zoom out"));
    if(!mini)host.append(box("metr-tools",plus,minus,reset));
    function base(c){
      const ocean="#c4dce2",paper="#f6efda";
      c.fillStyle=selected&&v.span<2?paper:ocean;c.fillRect(0,0,w,h);
      if(!selected||v.span>2){
        c.save();c.translate(w/2,h/2);c.scale(k,k);c.translate(-v.x,-v.y);
        data.land.forEach((layer,i)=>{
          c.fillStyle=i?ocean:paper;c.strokeStyle="#b8b6a5";c.lineWidth=(mini ? .43:.72)/k;
          for(const b of layer){
            if(X(b.right)<0||X(b.left)>w||Y(b.top)>h||Y(b.bottom)<0)continue;
            c.fill(b.path,"evenodd");if(!i)c.stroke(b.path);
          }
        });
        c.restore();
      }
      const step=10**Math.floor(Math.log10(v.span/6));
      const grid=step*(v.span/step>30?5:v.span/step>14?2:1);
      c.strokeStyle=selected?"#b8af981f":"#67878e2b";c.lineWidth=.7;c.beginPath();
      for(let x=(w/2-v.x*k)%(grid*k);x<w;x+=grid*k){c.moveTo(x,0);c.lineTo(x,h);}
      for(let y=(h/2-v.y*k)%(grid*k);y<h;y+=grid*k){c.moveTo(0,y);c.lineTo(w,y);}
      c.stroke();
      if(!selected&&v.span>250&&!mini&&w>430){
        c.textAlign="center";c.textBaseline="middle";
        c.font="italic "+clamp(w/63,11,16)+"px Georgia,serif";c.fillStyle="#487786";
        for(const [x,y,text] of [[-145,2,"Pacific Ocean"],[-37,12,"Atlantic Ocean"],[80,-18,"Indian Ocean"]])
          c.fillText(text,X(x),Y(project(y)));
        c.font="600 "+clamp(w/70,10,14)+"px system-ui";c.fillStyle="#867959";
        for(const [x,y,label] of [[19,9,say("非 洲","AFRICA")],[102,47,say("亚 洲","ASIA")],[135,-25,say("大洋洲","OCEANIA")],[-112,59,say("北美洲","N. AMERICA")],[-57,-11,say("南美洲","S. AMERICA")]])
          c.fillText(label,X(x),Y(project(y)));
      }
    }
    function localSheet(){
      const dest=viewFor(selected),width=dest.span*1.42*k;
      const left=X(dest.x)-width/2,top=Y(dest.y)-width*9/32;
      if(geo.background){
        ctx.globalAlpha=clamp((3*dest.span-v.span)/(1.6*dest.span),.12,1);
        ctx.drawImage(geo.background,left,top,width,width*9/16);
        ctx.globalAlpha=1;
      }
      const boxes=[];
      const font=clamp(w/56,10,16);
      ctx.save();ctx.font="600 "+font+"px system-ui";
      for(const [,a,b,label] of geo.labels){
        const x=left+a*width,y=top+b*width,L=ctx.measureText(label).width/2;
        if(L>w*.13||x<L+6||x>w-L-6||y<font||y>h-font||(x+L>w-62&&y<142)||(x-L<100&&y>h-40))continue;
        if(boxes.some(([px,py,l])=>Math.abs(px-x)<l+L+18&&Math.abs(py-y)<font*2.4))continue;
        let overlap=false;
        for(let i=0;i<selected.n*2;i+=2){
          if(Math.abs(X(geo.xy[i])-x)<L+8&&Math.abs(Y(geo.xy[i+1])-y)<font+4){overlap=true;break;}
        }
        if(!overlap)boxes.push([x,y,L,label]);
        if(boxes.length>=(w<500?5:10))break;
      }
      ctx.restore();
      return ()=>{
        ctx.save();ctx.font="600 "+font+"px system-ui";ctx.textBaseline="middle";ctx.textAlign="center";
        ctx.fillStyle="#455557";ctx.lineWidth=3;ctx.lineJoin="round";ctx.strokeStyle="#fffdf1dc";
        for(const [x,y,,label] of boxes){ctx.strokeText(label,x,y);ctx.fillText(label,x,y);}
        ctx.restore();
      };
    }
    function draw(){
      if(!w||!h)return;
      k=w/v.span;
      plus.disabled=v.span<=.0005;minus.disabled=!selected&&v.span>=home.span;
      base(ctx);markers=[];scale.hidden=!selected;
      if(selected){
        const metres=111319/Math.cosh(v.y*rad)/k;
        const unit=10**Math.floor(Math.log10(metres*w*.15));
        const m=unit*[5,2,1].find(f=>unit*f<=metres*w*.15);
        scale.textContent=m>=1000?m/1000+" km":m+" m";scale.style.width=m/metres+"px";
        if(!geo||v.span>viewFor(selected).span*3){scale.hidden=true;return;}
        const labels=localSheet();
        const c=ctx,xy=geo.xy;
        // Clip before drawing, especially in dense urban networks. Do not
        // stroke tens of thousands of overlapping round caps while flying in.
        function lines(edges){
          c.beginPath();
          for(let i=0;i<edges.length;i+=2){
            const a=2*(edges[i]+selected.n),b=2*(edges[i+1]+selected.n);
            const x1=X(xy[a]),x2=X(xy[b]),y1=Y(xy[a+1]),y2=Y(xy[b+1]);
            if(Math.max(x1,x2)<-15||Math.min(x1,x2)>w+15||Math.max(y1,y2)<-15||Math.min(y1,y2)>h+15)continue;
            c.moveTo(x1,y1);c.lineTo(x2,y2);
          }
        }
        const stroke=(color,size)=>{c.strokeStyle=color;c.lineWidth=size;c.stroke();};
        c.save();
        c.lineCap="butt";lines(geo.roads);
        if(metres>6)stroke("#505e5f50",.65);
        else {
          const sw=clamp(6/metres,1.6,25);
          stroke("#cec7b2",sw+1.2);stroke("#fffdf5",sw);
        }
        labels();c.lineCap="round";lines(geo.route);
        stroke("#fffdf8",6.7);stroke("#ca542b",4);c.restore();
        let px=-100,py=-100;
        for(let j=0;j<selected.n*2;j+=2){
          const x=X(xy[j]),y=Y(xy[j+1]);
          if(x<0||x>w||y<0||y>h||(px-x)**2+(py-y)**2<54)continue;
          dot(c,x,y,2.4,"#166b9f",1);px=x;py=y;
        }
        const end=(selected.n-1)*2;
        dot(c,X(xy[0]),Y(xy[1]),6,"#168462",2);dot(c,X(xy[end]),Y(xy[end+1]),6,"#b43a2a",2);
        return;
      }
      markers=group(data.tracks.map(t=>({t,x:X(t.x),y:Y(t.y)}))
        .filter(a=>a.x>=0&&a.y>=0&&a.x<=w&&a.y<=h),mini,w);
      ctx.textAlign="center";ctx.textBaseline="middle";
      for(const m of markers){
        const many=m.rows.length>1,hot=m.rows.some(t=>t.i===hover);
        const color=hot?"#b64022":many?"#a74a2c":"#196671";
        dot(ctx,m.x,m.y,m.r+(hot?6:3),color+"38");
        dot(ctx,m.x,m.y,m.r,color,mini?1:1.7);
        if(!many&&v.span<5&&!mini){
          ctx.font="600 12px system-ui";ctx.lineWidth=3;ctx.strokeStyle="#fffdf5";ctx.fillStyle="#264e54";
          const text="#"+id(m.rows[0].i,2);
          ctx.strokeText(text,m.x,m.y+m.r+13);ctx.fillText(text,m.x,m.y+m.r+13);
        }
        if(many){
          ctx.font="bold "+(mini?10:clamp(m.r*.91,11,16))+"px system-ui";
          ctx.fillStyle="white";ctx.fillText(m.rows.length,m.x,m.y+.4);
        }
      }
    }
    const observer=new ResizeObserver(()=>{
      w=canvas.clientWidth;h=canvas.clientHeight;
      const ratio=clamp(window.devicePixelRatio,1.5,2);
      canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
      ctx.setTransform(ratio,0,0,ratio,0,0);draw();
    });
    observer.observe(canvas);
    if(mini)return;


    function zoom(factor,x=w/2,y=h/2){
      const span=clamp(v.span/factor,.0005,home.span);
      if(selected&&v.span>=viewFor(selected).span&&factor<1){onSelect(-1);return;}
      if(selected&&span>=viewFor(selected).span){fly(viewFor(selected),180);return;}
      fly(span===home.span?home:{span,x:v.x+(x-w/2)*(v.span-span)/w,y:v.y+(y-h/2)*(v.span-span)/w},180);
    }
    function fly(to,duration=540){
      cancelAnimationFrame(frame);tip.hidden=true;
      const from=v,start=performance.now();
      if(matchMedia("(prefers-reduced-motion: reduce)").matches)duration=0;
      function step(now){
        if(!canvas.isConnected)return;
        const r=duration?clamp((now-start)/duration,0,1):1;
        if(r===1){v=to;draw();return;}
        const t=r*r*(3-2*r),span=from.span*(to.span/from.span)**t;
        const p=Math.abs(to.span-from.span)<1e-8?t:(span-from.span)/(to.span-from.span);
        v={span,x:from.x+(to.x-from.x)*p,y:from.y+(to.y-from.y)*p};
        draw();frame=requestAnimationFrame(step);
      }
      frame=requestAnimationFrame(step);
    }
    function viewFor(t){
      const [x1,y1,x2,y2]=t.bounds;
      return fit(x1,project(y2),x2,project(y1),1.37);
    }
    function choose(t){
      const request=++serial;
      selected=t;geo=null;notice.hidden=true;tip.hidden=true;
      if(!t){fly(home);return;}
      notice.hidden=false;notice.textContent=say("正在加载轨迹…","Loading track…");
      const dest=viewFor(t);
      if(v.span<2&&Math.abs(v.x-dest.x)+Math.abs(v.y-dest.y)>v.span)v=home;
      fly(dest);
      geometry(t).then(result=>{
        if(request!==serial)return;
        geo=result;notice.hidden=true;draw();
      }).catch(()=>{
        if(request===serial)notice.replaceChildren(btn(say("加载失败，点击重试","Retry loading"),()=>choose(t)));
      });
    }
    function locate(x,y){
      return markers.find(m=>(m.x-x)**2+(m.y-y)**2<Math.max(10,m.r+3)**2);
    }
    function inspect(x,y){
      const m=locate(x,y);
      let text="";
      if(m){
        text=m.rows.length===1?caption(m.rows[0]):m.rows.length+say(" 条轨迹 · "," tracks · ")+fmt(total(m.rows))+say(" 个点"," points");
        x=m.x;y=m.y-m.r;
      }else if(selected&&geo){
        let dist=144,index=-1;
        for(let j=0;j<selected.n;j++){
          const d=(X(geo.xy[2*j])-x)**2+(Y(geo.xy[2*j+1])-y)**2;
          if(d<dist){dist=d;index=j;}
        }
        if(index!==-1)text="GPS "+fmt(index+1)+" / "+fmt(selected.n);
      }
      canvas.style.cursor=m?"pointer":text?"crosshair":"grab";
      tip.hidden=!text;
      if(!text)return;
      tip.textContent=text;
      tip.style.left=clamp(x-tip.offsetWidth/2,4,w-tip.offsetWidth-4)+"px";
      tip.style.top=(y<40?y+28:y-tip.offsetHeight-9)+"px";
    }
    canvas.onpointerdown=e=>{
      cancelAnimationFrame(frame);canvas.setPointerCapture(e.pointerId);
      drag={x:e.offsetX,y:e.offsetY,view:v,id:e.pointerId};tip.hidden=true;
    };
    canvas.onpointermove=e=>{
      if(!drag){inspect(e.offsetX,e.offsetY);return;}
      if(drag.id!==e.pointerId)return;
      const dx=e.offsetX-drag.x,dy=e.offsetY-drag.y;
      if(dx*dx+dy*dy>16)drag.moved=true;
      if(!drag.moved||v.span>=home.span)return;
      const dest=selected&&viewFor(selected);
      const limit=dest?Math.max(0,(dest.span*1.42-v.span)/2):180;
      const x=dest?dest.x:0,y=dest?dest.y:0;
      v={...v,x:clamp(drag.view.x-dx/k,x-limit,x+limit),y:clamp(drag.view.y-dy/k,y-limit*.5625,y+limit*.5625)};
      draw();
    };
    canvas.onpointerup=e=>{
      if(!drag||drag.id!==e.pointerId)return;
      const moved=drag.moved;drag=null;
      if(moved)return;
      const m=locate(e.offsetX,e.offsetY);
      if(!m){inspect(e.offsetX,e.offsetY);return;}
      if(m.rows.length===1){onSelect(m.rows[0].i);return;}
      const xs=m.rows.map(t=>t.x),ys=m.rows.map(t=>t.y);
      const next=fit(Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys),1.8);
      if(v.span<=.00051){onSelect(m.rows[0].i);return;}
      next.span=Math.min(next.span,v.span*.55);
      fly(next);
    };
    canvas.onpointercancel=()=>{drag=null;};
    canvas.onpointerleave=()=>{tip.hidden=true;};
    canvas.addEventListener("wheel",e=>{
      if(!e.deltaY)return;
      e.preventDefault();zoom(e.deltaY>0 ? .6:1.67,e.offsetX,e.offsetY);
    },{passive:false});
    return {choose,highlight(i){hover=i;if(!selected)draw();}};
  }

  function chartFor(chart,tracks,select,highlight){
    const title=el("h2","",say("各轨迹 GPS 采样点数量","GPS samples per track"));
    const read=el("strong","gt-read");
    const hint=el("span","muted",say("点击柱条定位轨迹","Select a bar to locate a track"));
    const header=box("metr-head",title,box("",hint,read));
    const plot=box("gt-plot"),bars=box("gt-bars");
    const max=Math.ceil(Math.max(...tracks.map(t=>t.n))/4000)*4000;
    for(let j=0;j<=4;j++){
      const tick=el("span","gt-tick",fmt(max*j/4));
      tick.style.bottom=j*25+"%";plot.append(tick);
    }
    let active=-1;
    function show(i){
      hint.hidden=i>=0;read.hidden=i<0;
      read.textContent=i<0?"":caption(tracks[i]);
    }
    const buttons=tracks.map((t,i)=>{
      const button=el("button","gt-bar"),stick=el("i");
      button.type="button";button.setAttribute("aria-label",caption(t));
      stick.style.height=(t.n/max*100)+"%";button.append(stick);
      button.onpointerenter=button.onfocus=()=>{show(i);highlight(i);};
      button.onblur=()=>{show(active);highlight(-1);};
      button.onclick=()=>select(i,true);
      button.onkeydown=e=>{
        const target={ArrowRight:i+1,ArrowLeft:i-1,Home:0,End:tracks.length-1}[e.key];
        if(target!=null){e.preventDefault();buttons[clamp(target,0,tracks.length-1)].focus();}
      };
      if(i%10===0||i===tracks.length-1)button.append(el("span","",id(i,2)));
      bars.append(button);return button;
    });
    bars.onpointerleave=()=>{show(active);highlight(-1);};
    plot.append(bars);chart.replaceChildren(header,plot);
    return i=>{
      active=i;show(i);highlight(-1);
      buttons.forEach((b,j)=>{b.setAttribute("aria-pressed",i===j);b.tabIndex=j===Math.max(0,i)?0:-1;});
    };
  }

  function credit(mini){
    const a=el(mini?"span":"a","", "Natural Earth");
    if(!mini){a.href="https://www.naturalearthdata.com/";a.target="_blank";a.rel="noopener noreferrer";}
    const row=box("metr-credit",a);
    if(mini){row.append(el("span","","Global · Zenodo"));return row;}
    for(const [text,url] of [["OpenFreeMap","https://openfreemap.org/"],["© OpenMapTiles","https://openmaptiles.org/"],["© OpenStreetMap","https://www.openstreetmap.org/copyright"]]){
      const link=el("a","",text);link.href=url;link.target="_blank";link.rel="noopener noreferrer";row.append(link);
    }
    return row;
  }
  function render(data,panel,chart,info){
    const {tracks}=data;
    const title=el("h2","",say("全球 GPS 轨迹","Global GPS tracks"));
    const expand=btn("",open,"metr-enlarge");
    const label=()=>expand.replaceChildren(say("放大地图","Enlarge"),icon("external"));
    label();
    const head=box("metr-head",title,expand);
    const host=box("gt-map");
    const count=el("strong","gt-count"),sub=el("span","gt-sub");
    const status=box("gt-status",count,sub);
    status.setAttribute("aria-live","polite");
    const world=btn(say("全球视图","World view"),()=>select(-1),"gt-world");
    const prev=btn("‹",()=>select(active<=0?tracks.length-1:active-1));
    const next=btn("›",()=>select((active+1)%tracks.length));
    prev.setAttribute("aria-label",say("上一条轨迹","Previous track"));next.setAttribute("aria-label",say("下一条轨迹","Next track"));
    const menu=el("select","metr-select");
    menu.setAttribute("aria-label",say("选择轨迹","Choose track"));
    menu.add(new Option(say("选择轨迹","Choose track"),-1));
    for(const t of tracks)menu.add(new Option("#"+id(t.i)+" · "+name(t),t.i));
    menu.onchange=()=>select(+menu.value);
    const controls=box("gt-controls",world,box("gt-pick",prev,menu,next));
    const meta=el("span","gt-meta");
    panel.replaceChildren(head,status,host,controls,box("metr-foot",meta,credit(false)));
    const guide=box("metr-note sm-guide gt-guide");
    info.append(guide);
    let active=-1;
    const atlas=map(data,host,false,select);
    const mark=chartFor(chart,tracks,select,atlas.highlight);
    function select(i,scroll=false){
      active=i;menu.value=i;world.setAttribute("aria-pressed",i<0);
      panel.dataset.track=i<0?"world":id(i);
      const t=tracks[i];
      mark(i);atlas.choose(t);
      if(!t){
        count.textContent=tracks.length+say(" 条轨迹"," tracks");
        sub.textContent=fmt(total(tracks))+say(" 个 GPS 点"," GPS points");
        meta.textContent=say("点击聚合圆点放大，点击单条轨迹查看路网。","Zoom into clusters or choose a track to view its road network.");
        guide.replaceChildren(box("gt-legend",el("span","gt-one",say("单条轨迹","Single track")),el("span","gt-many",say("聚合轨迹","Cluster"))),
          el("p","",say("圆点越大，GPS 采样点越多。圆内数字表示聚合的轨迹条数。","Larger circles represent more GPS fixes. Numbers indicate the tracks in a cluster.")));
      }else{
        count.textContent="#"+id(i);
        sub.textContent=name(t)+"  ·  "+fmt(t.n)+say(" 个 GPS 点"," GPS points");
        meta.textContent=fmt(t.segments)+say(" 条真值路段记录"," reference segments");
        const key=box("sm-key");
        for(const [cls,zh,en] of [["gps","GPS 采样点","GPS fix"],["ref","匹配真值路径","Reference route"],["start","起点","Start"],["end","终点","End"]])key.append(el("span","sm-"+cls,say(zh,en)));
        const [lon,lat]=t.center;
        const coord=(n,a,b)=>Math.abs(n).toFixed(4)+"° "+(n<0?b:a);
        guide.replaceChildren(key,el("p","",say("轨迹中心：","Track centre: ")+coord(lat,"N","S")+" · "+coord(lon,"E","W")));
      }
      if(scroll&&host.getBoundingClientRect().top<0)
        panel.scrollIntoView({block:"center",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
    }
    function open(){
      const current=panel.closest("dialog");
      if(current){current.close();return;}
      const modal=el("dialog","metr-modal gt-modal"),holder=document.createComment("global");
      modal.setAttribute("aria-label",title.textContent);
      panel.before(holder);byId("visualization").append(modal);modal.append(panel);
      expand.textContent=say("关闭","Close");
      const close=()=>modal.close();
      window.addEventListener("popstate",close);
      modal.onclose=()=>{
        window.removeEventListener("popstate",close);holder.replaceWith(panel);
        modal.remove();label();expand.focus({preventScroll:true});
      };
      modal.showModal();
    }
    select(-1);
  }
  function init(root,ready){
    const load=()=>{
      root.replaceChildren(el("p","muted",say("正在加载地图…","Loading map…")));
      overview().then(d=>{if(root.isConnected)ready(d);}).catch(err=>{
        console.error(err);root.replaceChildren(btn(say("加载失败，点击重试","Retry"),load));
      });
    };
    load();
  }
  function thumbnail(){
    const node=box("metr-mini gt-mini");
    init(node,data=>{
      const host=box("gt-map");
      node.replaceChildren(host,credit(true));map(data,host,true);
    });
    return node;
  }
  function detail(source,info){
    const panel=el("section","sheet metr-panel gt-panel"),chart=el("section","sheet gt-chart");
    chart.hidden=true;
    init(panel,data=>{chart.hidden=false;render(data,panel,chart,info);});
    return {panel,chart};
  }
  return {thumbnail,detail};
})();


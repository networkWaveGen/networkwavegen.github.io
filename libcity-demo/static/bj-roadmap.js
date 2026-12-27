"use strict";
// BJ_roadmap: static network, no implied traffic or observation time.
const beijingRoadAtlas=(()=>{
  const say=(zh,en)=>document.documentElement.lang==="en"?en:zh;
  const fmt=n=>n.toLocaleString("en-US");
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const box=(cls,...kids)=>{const d=el("div",cls);d.append(...kids);return d;};
  function button(label,fn,cls=""){
    const b=el("button","metr-btn ui-press "+cls,label);
    b.type="button";b.onclick=fn;return b;
  }
  // Draw low-order roads first. Include each ramp with its parent class.
  const groups=[
    ["其他道路","Other","#b5b3ac",.49],
    ["居住区道路","Residential","#a5aba9",.52],
    ["支路","Tertiary","#71928a",.71],
    ["次干道","Secondary","#21666a",1.08],
    ["主干道","Primary / trunk","#b78131",1.5],
    ["高速公路","Motorway","#9f3825",2.15]
  ];
  const rank={living_street:1,residential:1,tertiary:2,secondary:3,primary:4,trunk:4,motorway:5};
  const types={living_street:"生活街道",residential:"居住区道路",tertiary:"支路",secondary:"次干道",
    primary:"主干道",trunk:"快速干道",motorway:"高速公路",road:"其他道路",unclassified:"未分级道路"};
  function roadType(code){
    const base=code.replace(/_link$/,"");
    return say(types[base]+(base===code?"":"匝道"),code.replaceAll("_"," "));
  }
  const bins=["< 50","50–100","100–200","200–500","500–1,000","≥ 1,000"];
  const cuts=[50,100,200,500,1000,Infinity];
  let request;
  function load(source){
    if(!request){
      const bg=new Image();
      bg.src="./static/assets/dataset-atlas/"+source.basemap;
      request=Promise.all([
        fetch("./static/bj-roadmap.bin").then(r=>{
          if(!r.ok)throw Error(r.status);
          return new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).json();
        }),bg.decode().then(()=>bg).catch(()=>null)
      ]).then(([raw,image])=>{
        const ids=new Map(),node=raw.nodes.map(([id,x,y],i)=>{
          ids.set(id,i);return {id,x,y,ins:[],outs:[]};
        });
        const classes=groups.map(()=>[]),lengths=bins.map(()=>0);
        const road=raw.roads.map(([a,b,h,m,xy],i)=>{
          const code=raw.types[h],level=rank[code.replace(/_link$/,"")]||0;
          const bin=cuts.findIndex(n=>m<n);
          const xs=[],ys=[];
          for(let j=0;j<xy.length;j+=2){xs.push(xy[j]);ys.push(xy[j+1]);}
          const r={id:i,a,b,m,xy,level,bin,code,left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...ys),bottom:Math.max(...ys)};
          node[a].outs.push(i);node[b].ins.push(i);
          classes[level].push(r);lengths[bin]++;
          return r;
        });
        return {node,road,ids,classes,lengths,bg:image,links:raw.links};
      }).catch(e=>{request=null;throw e;});
    }
    return request;
  }
  function init(source,panel,ready){
    const start=()=>{
      panel.replaceChildren(el("p","muted",say("正在加载北京路网…","Loading Beijing network…")));
      load(source).then(d=>{if(panel.isConnected)ready(d);}).catch(e=>{
        console.error(e);
        panel.replaceChildren(button(say("加载失败，点击重试","Retry"),start));
      });
    };
    start();
  }
  function credit(mini){
    const d=box("metr-credit");
    for(const [text,url] of [["OpenFreeMap","https://openfreemap.org/"],["© OpenMapTiles","https://openmaptiles.org/"],["© OpenStreetMap","https://www.openstreetmap.org/copyright"]]){
      const a=el(mini?"span":"a","",text);
      if(!mini){a.href=url;a.rel="noopener";a.target="_blank";}
      d.append(a);
    }
    return d;
  }
  function circle(c,x,y,r,color,border=0){
    c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
    if(border){c.strokeStyle="#fffefa";c.lineWidth=border;c.stroke();}
  }
  // WGS84 landmarks in the road layer's local z11 Mercator tile units.
  function landmark(lon,lat,layers){
    return {
      x:((lon+180)/360*2048-1686)*1e6,
      y:((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*1024-776)*1e6,
      layers:layers.map(([color,path])=>[color,new Path2D(path)])
    };
  }
  const landmarks=[
    // Tiananmen: double eaves and the five gateways.
    landmark(116.39139,39.90722,[
      ["#803829","M-17 0L-16-8H-11V-11L-16-14Q-11-13-9-16L-14-19Q-9-18-7-23H7Q9-18 14-19L9-16Q11-13 16-14L11-11V-8H16L17 0Z"],
      ["#d89735","M-14-19Q-9-18-7-23H7Q9-18 14-19L10-17H-10Z M-16-14Q-11-13-9-16H9Q11-13 16-14L11-12H-11Z"],
      ["#ffe4a3","M-8-23H8V-22H-8Z M-16-8H16V-7H-16Z M-9-11H-8V-8H-9Z M-5-11H-4V-8H-5Z M4-11H5V-8H4Z M8-11H9V-8H8Z"],
      ["#c34c31","M-15-7H15L16-1H-16Z"],
      ["#fff2cd","M-2 0V-3A2 2 0 0 1 2-3V0Z M-8 0V-2.5A1.5 1.5 0 0 1-5-2.5V0Z M5 0V-2.5A1.5 1.5 0 0 1 8-2.5V0Z M-13 0V-2A1 1 0 0 1-11-2V0Z M11 0V-2A1 1 0 0 1 13-2V0Z"]
    ]),
    // Temple of Heaven: Hall of Prayer for Good Harvests.
    landmark(116.40662,39.88225,[
      ["#847664","M-13 0V-2H-10V-5H-8V-10L-13-12L-7-16L-11-17L-5-21L-9-22L0-30L9-22L5-21L11-17L7-16L13-12L8-10V-5H10V-2H13V0Z"],
      ["#fff1ce","M-12-2H12V-1H-12Z M-9-5H9V-3H-9Z"],
      ["#b6452e","M-8-11H8V-5H-8Z"],
      ["#ffd998","M-6-10H-5V-5H-6Z M-2-10H2V-5H-2Z M5-10H6V-5H5Z M-6-22H6V-19H-6Z M-8-17H8V-14H-8Z"],
      ["#215572","M0-29Q3-24 9-22Q0-20-9-22Q-3-24 0-29Z M-5-21Q-7-18-11-17Q0-15 11-17Q7-18 5-21Z M-7-16Q-9-13-13-12Q0-9 13-12Q9-13 7-16Z M-1-9H1V-5H-1Z"],
      ["#e2a429","M-1.7-29A1.7 1.7 0 1 1 1.7-29A1.7 1.7 0 1 1-1.7-29Z"]
    ])
  ];
  function drawLandmark(c,mark,x,y,size){
    c.save();
    c.translate(x,y);c.scale(size,size);
    c.lineJoin="round";c.strokeStyle="#fffdf5";c.lineWidth=3.6;
    c.stroke(mark.layers[0][1]);
    for(const [color,path] of mark.layers){c.fillStyle=color;c.fill(path);}
    c.restore();
  }
  function network(d,source,state,small,pick,reset){
    const canvas=el("canvas"),overlay=el("canvas");
    const map=box("bj-map",canvas,overlay);
    const scale=el("span","sm-scale"),tip=el("span","bj-tip");
    tip.hidden=true;
    const plus=button("+",()=>magnify(2)),minus=button("−",()=>magnify(.5));
    plus.setAttribute("aria-label",say("放大","Zoom in"));minus.setAttribute("aria-label",say("缩小","Zoom out"));
    if(!small)map.append(scale,tip,box("metr-tools",plus,minus,button(say("复位","Reset"),reset)));
    const c=canvas.getContext("2d"),f=overlay.getContext("2d");
    const [tx,ty,span]=source.crop;
    const center=[44444,71660];
    let [cx,cy]=center,zoom=1,k,w,h,drag,frame,pending,hot=null,visible=[],visibleNodes=[];
    const X=x=>(x-cx)*k+w/2,Y=y=>(y-cy)*k+h/2;
    const matches=r=>!state.filter||r[state.filter.by]===state.filter.value;
    function append(ctx,r){
      const xy=r.xy;
      ctx.moveTo(X(xy[0]),Y(xy[1]));
      for(let i=2;i<xy.length;i+=2)ctx.lineTo(X(xy[i]),Y(xy[i+1]));
    }
    function stroke(ctx,color,width){
      ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
    }
    function line(r,color,size,arrow){
      f.beginPath();append(f,r);stroke(f,"#fffdf1",size+2.4);stroke(f,color,size);
      if(!arrow)return;
      const xy=r.xy;
      let best=0,x,y,angle;
      for(let j=2;j<xy.length;j+=2){
        const dx=xy[j]-xy[j-2],dy=xy[j+1]-xy[j-1],len=Math.hypot(dx,dy)*k;
        if(len<=best)continue;
        best=len;x=X(xy[j-2]+.66*dx);y=Y(xy[j-1]+.66*dy);angle=Math.atan2(dy,dx);
      }
      if(best<17)return;
      f.save();f.translate(x,y);f.rotate(angle);f.beginPath();f.moveTo(-4,-4);f.lineTo(2,0);f.lineTo(-4,4);
      stroke(f,color,4);stroke(f,"white",1.7);f.restore();
    }
    function paint(){
      if(!w||small)return;
      f.clearRect(0,0,w,h);f.lineCap="round";f.lineJoin="round";
      const t=state.item;
      if(t){
        if(state.mode===2){
          for(const i of new Set([...t.ins,...t.outs])){
            const r=d.road[i],n=d.node[d.node[r.a]===t?r.b:r.a];
            line(r,"#196da2",3.8,true);circle(f,X(n.x),Y(n.y),4,"#196da2",1.4);
          }
          circle(f,X(t.x),Y(t.y),7,"#c14a27",2.4);
        }else{
          if(state.mode===1)for(const i of neighbors(d,t))line(d.road[i],"#d07824",4,true);
          line(t,"#056ada",5,true);
          for(const n of [d.node[t.a],d.node[t.b]])circle(f,X(n.x),Y(n.y),4.6,"#056ada",1.5);
        }
      }
      if(hot&&hot!==t){
        if(state.mode===2)circle(f,X(hot.x),Y(hot.y),5,"#1272c6",1.6);
        else line(hot,"#1272c6",3,false);
      }
    }
    function draw(){
      if(!w||!h)return;
      const fit=Math.min(w/1595000,h/1605000);
      k=fit*zoom;
      cx=clamp(cx,center[0]-730000,center[0]+730000);
      cy=clamp(cy,center[1]-760000,center[1]+760000);
      if(zoom===1)[cx,cy]=center;
      const l=cx-w/(2*k),r=cx+w/(2*k),t=cy-h/(2*k),b=cy+h/(2*k);
      plus.disabled=zoom>=128;minus.disabled=zoom<=1;
      c.fillStyle="#f5f1e6";c.fillRect(0,0,w,h);
      if(d.bg){
        c.globalAlpha=clamp(.75-zoom*.055,.12,.7);
        c.drawImage(d.bg,X((tx-1686)*1e6),Y((ty-776)*1e6),span*1e6*k,span*1e6*k*9/16);
        c.globalAlpha=1;
      }
      visible=[];visibleNodes=[];
      const nodes=state.mode===2,fade=state.mode===1&&state.item;
      const width=clamp(Math.min(w,h)/580,.76,1.2)*clamp(Math.sqrt(zoom),1,3.8);
      c.lineCap="butt";c.lineJoin="round";
      d.classes.forEach((list,index)=>{
        const group=groups[index];
        c.beginPath();
        for(const road of list){
          if(road.right<l||road.left>r||road.bottom<t||road.top>b||!matches(road))continue;
          visible.push(road);append(c,road);
        }
        const color=nodes?"#568285":state.mode===1?"#486e74":group[2];
        const size=(nodes? .68:state.mode===1? .87:group[3]);
        c.globalAlpha=fade? .47:1;
        stroke(c,color,Math.max(state.filter?1.25:small? .44:.5,size*width));
        c.globalAlpha=1;
      });
      if(nodes){
        c.beginPath();
        const radius=clamp(.85*Math.sqrt(zoom),.9,3.8);
        for(const n of d.node){
          if(n.x<l||n.x>r||n.y<t||n.y>b)continue;
          if(state.filter&&!n.ins.some(i=>matches(d.road[i]))&&!n.outs.some(i=>matches(d.road[i])))continue;
          visibleNodes.push(n);
          const x=X(n.x),y=Y(n.y);
          c.moveTo(x+radius,y);c.arc(x,y,radius,0,Math.PI*2);
        }
        c.fillStyle="#153e54";c.fill();
        if(zoom>=4)stroke(c,"#fffef3",1);
      }
      const shown=[];
      if(state.mode===0&&zoom<=8){
        const size=small? .52:clamp(Math.min(w,h)/560,.65,1)*Math.min(1.28,Math.sqrt(zoom));
        for(const mark of landmarks){
          const x=X(mark.x),y=Y(mark.y);
          if(x<-18||x>w+18||y<0||y>h+42)continue;
          drawLandmark(c,mark,x,y,size);
          shown.push([x,y-13*size,17*size]);
        }
      }
      if(!small&&state.mode===0&&zoom<=4){
        // Labels use the same 1000-unit coordinate system as the Beijing basemap.
        c.save();c.textAlign="center";c.textBaseline="middle";c.lineJoin="round";
        c.font="600 "+clamp(w/55,11,16)+"px system-ui";
        c.fillStyle="#414f4e";c.lineWidth=3.5;c.strokeStyle="#fffdf3ef";
        for(const [names,px,py,dx,dy] of source.places){
          if(names[0]==="北京"||zoom<1.6&&["东城","西城","中关村","三里屯","双井","东直门"].includes(names[0]))continue;
          const x=X((tx-1686+px*span/1000)*1e6)+dx,y=Y((ty-776+py*span/1000)*1e6)+dy;
          const label=say(...names),rw=c.measureText(label).width/2;
          if(x-rw<8||x+rw>w-8||y<18||y>h-22||(x+rw>w-65&&y<160))continue;
          if(shown.some(([a,b,l])=>Math.abs(a-x)<rw+l+20&&Math.abs(b-y)<44))continue;
          c.strokeText(label,x,y);c.fillText(label,x,y);
          shown.push([x,y,rw]);
        }
        c.restore();
      }
      if(!small){
        const metres=.01501/k;
        const unit=[5000,2000,1000,500,200,100,50,20,10,5].find(m=>m/metres<w*.155)||5;
        scale.style.width=unit/metres+"px";scale.textContent=unit>=1000?unit/1000+" km":unit+" m";
        paint();
      }
    }
    new ResizeObserver(()=>{
      w=canvas.clientWidth;h=canvas.clientHeight;
      const ratio=clamp(window.devicePixelRatio,1.5,2);
      for(const ctx of [c,f]){
        ctx.canvas.width=Math.round(w*ratio);ctx.canvas.height=Math.round(h*ratio);
        ctx.setTransform(ratio,0,0,ratio,0,0);
      }
      draw();
    }).observe(canvas);
    if(small)return {map};
    function nearest(x,y){
      let hit=null,dist=11**2;
      const u=cx+(x-w/2)/k,v=cy+(y-h/2)/k,pad=11/k;
      if(state.mode===2){
        for(const n of visibleNodes){
          const dd=((n.x-u)**2+(n.y-v)**2)*k*k;
          if(dd<dist){dist=dd;hit=n;}
        }
      }else for(const road of visible){
        if(road.right<u-pad||road.left>u+pad||road.bottom<v-pad||road.top>v+pad)continue;
        const xy=road.xy;
        for(let j=2;j<xy.length;j+=2){
          const a=xy[j-2],b=xy[j-1],dx=xy[j]-a,dy=xy[j+1]-b;
          const s=clamp(((u-a)*dx+(v-b)*dy)/(dx*dx+dy*dy||1),0,1);
          const dd=((u-a-s*dx)**2+(v-b-s*dy)**2)*k*k;
          if(dd<dist){dist=dd;hit=road;}
        }
      }
      return hit;
    }
    function unhover(){
      cancelAnimationFrame(pending);hot=null;tip.hidden=true;overlay.style.cursor="grab";
    }
    function redraw(){
      cancelAnimationFrame(frame);unhover();draw();
    }
    function home(){
      zoom=1;redraw();
    }
    function focus(item){
      const isNode=state.mode===2;
      const x=isNode?item.x:(item.left+item.right)/2;
      const y=isNode?item.y:(item.top+item.bottom)/2;
      const extent=isNode?70000:Math.max(46000,(item.right-item.left)*2,(item.bottom-item.top)*2);
      const to=clamp(1560000/extent,3,24);
      const start=performance.now(),sx=cx,sy=cy,z=zoom;
      cancelAnimationFrame(frame);unhover();
      const animate=now=>{
        if(!canvas.isConnected)return;
        const t=matchMedia("(prefers-reduced-motion: reduce)").matches?1:clamp((now-start)/330,0,1);
        const p=1-(1-t)**3;
        zoom=z*(to/z)**p;cx=sx+(x-sx)*p;cy=sy+(y-sy)*p;draw();
        if(t<1)frame=requestAnimationFrame(animate);
      };
      frame=requestAnimationFrame(animate);
    }
    function magnify(factor,x=w/2,y=h/2){
      const next=clamp(zoom*factor,1,128);
      cx+=(x-w/2)/k*(1-zoom/next);cy+=(y-h/2)/k*(1-zoom/next);
      zoom=next;redraw();
    }
    function inspect(x,y){
      const hit=nearest(x,y);
      if(hot!==hit){hot=hit;paint();}
      overlay.style.cursor=hit?"pointer":"grab";
      tip.hidden=!hit;
      if(!hit)return;
      tip.textContent="#"+hit.id+" · "+(state.mode===2?
        say("入度 ","In ")+hit.ins.length+say(" / 出度 "," / Out ")+hit.outs.length:
        roadType(hit.code)+" · "+hit.m.toFixed(1)+" m");
      tip.style.left=clamp(x-tip.offsetWidth/2,5,w-tip.offsetWidth-5)+"px";
      tip.style.top=(y<48?y+14:y-tip.offsetHeight-12)+"px";
    }
    overlay.onpointerdown=e=>{
      if(drag)return;
      overlay.setPointerCapture(e.pointerId);cancelAnimationFrame(frame);unhover();
      drag={x:e.offsetX,y:e.offsetY,cx,cy,id:e.pointerId};
    };
    overlay.onpointermove=e=>{
      if(drag&&e.pointerId!==drag.id)return;
      cancelAnimationFrame(pending);
      if(!drag){pending=requestAnimationFrame(()=>inspect(e.offsetX,e.offsetY));return;}
      const dx=e.offsetX-drag.x,dy=e.offsetY-drag.y;
      if(dx*dx+dy*dy>16)drag.moved=true;
      if(!drag.moved||zoom<=1)return;
      cx=drag.cx-dx/k;cy=drag.cy-dy/k;
      frame=requestAnimationFrame(draw);
    };
    overlay.onpointerup=e=>{
      if(!drag||drag.id!==e.pointerId)return;
      const moved=drag.moved;drag=null;
      if(moved)return;
      const item=nearest(e.offsetX,e.offsetY);
      pick(item,zoom<4);
    };
    overlay.onpointercancel=()=>{drag=null;};
    overlay.onpointerleave=()=>{unhover();paint();};
    overlay.addEventListener("wheel",e=>{
      if((zoom===1&&e.deltaY>0)||(zoom===128&&e.deltaY<0))return;
      e.preventDefault();magnify(e.deltaY<0?1.55:1/1.55,e.offsetX,e.offsetY);
    },{passive:false});
    return {map,home,focus,redraw};
  }

  function neighbors(d,r){
    const other=new Set([...d.node[r.a].ins,...d.node[r.b].outs]);
    other.delete(r.id);
    return other;
  }
  function charts(d,chart,filter){
    const rows=[];
    function distribution(by,title,labels,values,colors){
      const group=el("section","sheet bj-dist");
      group.append(el("h2","",title));
      const max=Math.max(...values);
      labels.forEach((label,j)=>{
        const value=by==="level"?labels.length-j-1:j;
        const b=button("",()=>filter(by,value),"bj-row");
        b.setAttribute("aria-pressed","false");
        const fill=el("i");
        fill.style.width=(100*values[j]/max)+"%";
        fill.style.background=colors[j];
        b.append(el("span","",label),box("bj-bar",fill),el("strong","",fmt(values[j])));
        b.title=label+" · "+fmt(values[j])+say(" 条路段"," segments")+" · "+(100*values[j]/d.road.length).toFixed(1)+"%";
        group.append(b);rows.push({b,by,value});
      });
      chart.append(group);
    }
    const reversed=groups.slice().reverse();
    distribution("level",say("道路类型分布","Road classes"),reversed.map(g=>say(g[0],g[1])),
      d.classes.map(a=>a.length).reverse(),reversed.map(g=>g[2]));
    distribution("bin",say("路段长度分布","Segment lengths"),bins.map(x=>x+" m"),d.lengths,bins.map(()=>"#36747a"));
    return active=>rows.forEach(({b,by,value})=>b.setAttribute("aria-pressed",!!active&&active.by===by&&active.value===value));
  }

  function render(d,source,panel,info,chart){
    const state={mode:0,item:null,filter:null};
    const title=el("h2","",say("北京城市路网","Beijing road network"));
    const expand=button("",open,"metr-enlarge");
    const expandLabel=()=>expand.replaceChildren(say("放大地图","Enlarge"),icon("external"));
    expandLabel();
    const modes=box("metro-modes");
    [say("道路分级","Road classes"),say("边图","Edge graph"),say("点图","Node graph")].forEach((label,i)=>{
      modes.append(button(label,()=>{
        if(i===state.mode)return;
        if(state.mode===2||i===2){state.item=null;input.value="";}
        state.mode=i;update();view.redraw();
      }));
    });
    const input=el("input","bj-id");
    input.spellcheck=false;
    input.inputMode="numeric";input.autocomplete="off";
    const search=el("form","bj-search");
    const locate=button(say("定位","Find"),null);
    locate.type="submit";search.append(input,locate);
    input.oninput=()=>input.setCustomValidity("");
    search.onsubmit=e=>{
      e.preventDefault();
      const key=input.value.trim();
      const item=/^\d+$/.test(key)?(state.mode===2?d.node[d.ids.get(+key)]:d.road[+key]):null;
      if(!item){
        input.setCustomValidity(state.mode===2?say("未找到该路口 ID","Unknown junction ID"):say("请输入 0–38026 的路段 ID","Enter a segment ID from 0 to 38026"));
        input.reportValidity();return;
      }
      state.filter=null;pick(item,true);
    };
    const toolbar=box("bj-tools sm-toolbar",modes,search);
    const legend=box("bj-legend"),inspection=box("bj-inspect"),hint=el("span","bj-hint");
    const filterChip=button("",()=>filter(),"bj-chip");
    const view=network(d,source,state,false,pick,reset);
    const selectChart=charts(d,chart,filter);
    panel.replaceChildren(box("metr-head",title,expand),toolbar,view.map,legend,
      box("metr-foot",box("bj-line",hint,filterChip),credit(false)));
    info.classList.add("bj-info");
    info.append(inspection);
    function reset(){
      state.filter=null;state.item=null;input.value="";
      update();view.home();
    }
    function pick(item,focus){
      state.item=item;input.value=item?item.id:"";
      update();
      if(item&&focus)view.focus(item);else view.redraw();
    }
    function filter(by,value){
      const same=state.filter&&state.filter.by===by&&state.filter.value===value;
      state.filter=by&&!same?{by,value}:null;
      state.item=null;input.value="";update();view.home();
      if(by&&panel.getBoundingClientRect().top<0)panel.scrollIntoView({block:"center",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
    }
    function update(){
      const {mode,item:t,filter:active}=state;
      const nodes=mode===2;
      input.setCustomValidity("");
      input.classList.toggle("bj-segment-id",!nodes);
      input.placeholder=nodes?say("路口 ID","Junction ID"):say("路段ID（0-38026）","Segment ID (0-38026)");
      input.setAttribute("aria-label",input.placeholder);
      [...modes.children].forEach((b,i)=>b.setAttribute("aria-pressed",mode===i));
      legend.replaceChildren();
      const key=(color,text,point=false)=>{
        const swatch=el("i",point?"bj-dot":"");
        swatch.style.background=color;legend.append(box("bj-key",swatch,el("span","",text)));
      };
      if(!mode){
        for(const [zh,en,color] of groups.slice().reverse())key(color,say(zh,en));
        if(t)key("#056ada",say("选中路段","Selected"));
      }
      if(mode===1){
        key("#486e74",say("路段","Road"));key("#056ada",say("选中路段","Selected"));
        key("#d07824",say("相邻路段","Adjacent"));
      }
      if(nodes){
        key("#153e54",say("路口","Junction"),true);key("#c14a27",say("选中路口","Selected"),true);
        key("#196da2",say("相连有向路段","Connected roads"));
      }
      selectChart(active);
      filterChip.hidden=!active;
      if(active){
        const {by,value}=active;
        filterChip.textContent=(by==="level"?say(...groups[value]):bins[value]+" m")+" ×";
      }
      hint.textContent=t?"#"+t.id+" · "+(nodes?say("入度 / 出度：","In / out: ")+t.ins.length+" / "+t.outs.length:
          roadType(t.code)+" · "+fmt(t.m)+" m"+(mode===1?" · "+neighbors(d,t).size+say(" 条相邻路段"," adjacent"):"")):
        nodes?say("点击路口查看进出方向","Select a junction to see directions"):
        mode===1?say("点击路段查看相邻路段","Select a road to see adjacent segments"):say("点击路段查看详情","Select a road for details");
      inspection.replaceChildren();
      const label=nodes?say("路口","junction"):say("路段","segment");
      if(!t){
        const example=nodes?d.node[d.ids.get(90235913)]:d.road[751];
        const action=button(say("查看示例"+label,"Explore a "+label),()=>{state.filter=null;pick(example,true);},"bj-example");
        action.append(icon("arrow-right"));
        inspection.append(el("strong","",nodes?say("路口详情","Junction details"):say("路段详情","Segment details")),action);
        return;
      }
      const details=el("dl","bj-details");
      const field=(label,value)=>details.append(box("",el("dt","",label),el("dd","",value)));
      if(nodes){
        field(say("路口 ID","Junction ID"),t.id);
        field(say("入度","In-degree"),t.ins.length);
        field(say("出度","Out-degree"),t.outs.length);
        field(say("相连路段","Connected segments"),new Set([...t.ins,...t.outs]).size);
      }else{
        field(say("路段 ID","Segment ID"),t.id);
        field(say("道路类型","Class"),roadType(t.code));
        field(say("路段长度","Length"),fmt(t.m)+" m");
        field(say("相邻路段","Adjacent segments"),neighbors(d,t).size);
      }
      inspection.append(details);
      // Coincident opposite directions cannot always be picked separately on the map.
      if(!nodes&&t.a!==t.b){
        const reverse=d.node[t.b].outs.map(j=>d.road[j]).find(r=>r.b===t.a);
        if(reverse){
          const swap=button(say("查看反向路段","Reverse direction")+" #"+reverse.id,()=>{
            state.filter=null;pick(reverse,true);
          },"bj-example");
          swap.append(icon("arrow-right"));inspection.append(swap);
        }
      }
    }
    function open(){
      const current=panel.closest("dialog");
      if(current){current.close();return;}
      const modal=el("dialog","metr-modal bj-modal"),holder=document.createComment("bj-roadmap");
      modal.setAttribute("aria-label",title.textContent);
      panel.before(holder);byId("visualization").append(modal);modal.append(panel);
      expand.textContent=say("关闭","Close");
      const close=()=>modal.close();
      window.addEventListener("popstate",close);
      modal.onclose=()=>{
        window.removeEventListener("popstate",close);holder.replaceWith(panel);
        modal.remove();expandLabel();expand.focus({preventScroll:true});
      };
      modal.showModal();
    }
    update();
  }
  function thumbnail(source){
    const tile=box("metr-mini bj-mini");
    init(source,tile,d=>tile.replaceChildren(network(d,source,{mode:0},true).map,credit(true)));
    return tile;
  }
  function detail(source,info){
    const panel=el("section","sheet metr-panel bj-panel"),chart=box("bj-charts");
    init(source,panel,d=>render(d,source,panel,info,chart));
    return {panel,chart};
  }
  return {thumbnail,detail};
})();

"use strict";

// NYCTAXI_DYNA and NYCTAXI_OD share OBJECTID = archive zone ID + 1, not a
// lookup by zone name (which is not unique).
const nycZones=(()=>{
  const url="./static/assets/dataset-atlas/nyc-grid-10.webp",image=new Image();
  const root="./static/nyctaxi_dyna/";
  const tile=65536,detail=new Image();
  function loadDetail(render){
    if(!detail.src)detail.src="./static/assets/dataset-atlas/nyc-stdn.webp";
    if(!detail.complete)detail.addEventListener("load",render,{once:true});
  }
  const project=(lon,lat)=>[
    ((lon+180)*1024/360-299)*tile,
    ((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*512-382)*tile
  ];
  const [cx,cy]=project(-73.978,40.706);
  const span=1.64*tile;
  const position=([x,y])=>[(x-cx)/span,(y-cy)/span];
  const manhattan=position(project(-73.976,40.766));
  const surface=document.createElement("canvas").getContext("2d");
  const boroughs={"Manhattan":"曼哈顿","Brooklyn":"布鲁克林","Queens":"皇后区",
    "Bronx":"布朗克斯","Staten Island":"斯塔滕岛","EWR":"纽瓦克机场"};
  const borough=(b,say)=>say(boroughs[b]||b,b);
  const places=[
    [-74.107,40.78,"新泽西州","New Jersey"],[-73.85,40.868,"布朗克斯","Bronx"],
    [-73.819,40.735,"皇后区","Queens"],[-73.951,40.641,"布鲁克林","Brooklyn"],
    [-74.146,40.574,"斯塔滕岛","Staten Island"],[-74.013,40.547,"下纽约湾","Lower Bay"],
    [-73.756,40.84,"长岛海峡","Long Island Sound"],[-73.966,40.793,"中央公园","Central Park"]
  ];
  const ramp={cuts:[1,3,6,10,20,40,75],
    colors:["#c9ebe3","#80d5ce","#44b4ac","#178c95","#106b80","#154568","#0e2946"]};

  function prepare(records){
    if(records.length!==263) throw Error("Incomplete zone geometry");
    return records.map(({name,borough,path,anchor},id)=>{
      const points=path.match(/\d+/g);
      let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
      for(let k=0;k<points.length;k+=2){
        const x=+points[k],y=+points[k+1];
        x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
      }
      const polygon=new Path2D(path);
      return {id,name,borough,polygon,center:position(anchor),x0,x1,y0,y1};
    });
  }
  let shapes;
  async function load(source,day,preview){
    if(!shapes) shapes=json(root+"zones.json").then(prepare).catch(err=>{shapes=null;throw err;});
    const [data,zones]=await Promise.all([nycTaxi.load(source,day,263),shapes]);
    data.zones=zones;
    if(day===source.end && source.lastDaySlots){
      for(const field of [data.ticks,data.flows,data.totals])field.length=source.lastDaySlots;
    }
    if(preview && !source.odPrimary) return data;
    const res=await fetch("./static/"+source.folder+"/"+day+".od.bin");
    if(!res.ok) throw Error("Zone trips: "+res.status);
    const bytes=new DataView(await res.arrayBuffer());
    const idx=Array.from({length:25},(_,i)=>bytes.getUint32(i*4,true));
    if(idx[0]!==0 || idx[24]*6+100!==bytes.byteLength || idx.some((n,i)=>i && n<idx[i-1]))
      throw Error("Invalid trip index");
    // DYNA stores two uint8 counts (pickup vs drop-off hour).
    // OD has one uint16 flow for both directions of lookup.
    data.od=(t,anchor,reverse)=>{
      const frame=Array.from({length:263},()=>[0,0]);
      let total=0;
      for(let p=100+idx[t]*6;p<100+idx[t+1]*6;p+=6){
        const from=bytes.getUint16(p,true),to=bytes.getUint16(p+2,true);
        if((reverse?to:from)!==anchor) continue;
        const n=source.odPrimary?bytes.getUint16(p+4,true):bytes.getUint8(p+(reverse?5:4));
        frame[reverse?from:to][0]=n;
        total+=n;
      }
      return {frame,total};
    };
    return data;
  }
  function hit(zones,u,v){
    const x=cx+u*span,y=cy+v*span;
    for(const z of zones){
      if(x>=z.x0&&x<=z.x1&&y>=z.y0&&y<=z.y1&&surface.isPointInPath(z.polygon,x,y,"evenodd")) return z.id;
    }
    return -1;
  }
  function draw(canvas,frame,state,measure,say){
    const {zones,mode,zoom,map,selected,hover,opacity}=state;
    const ctx=canvas.getContext("2d"),w=canvas.width,h=canvas.height;
    const side=.954*Math.min(w,h),scale=side*zoom/span;
    const ox=w/2+side*state.x,oy=h/2+side*state.y;
    const {cuts,colors}=state.ramps[mode];
    ctx.fillStyle="#f7f4ea";ctx.fillRect(0,0,w,h);
    ctx.save();ctx.translate(ox,oy);
    ctx.save();ctx.scale(scale,scale);ctx.translate(-cx,-cy);
    if(map&&image.naturalWidth)ctx.drawImage(image,0,0,6*tile,5*tile);
    ctx.lineJoin="round";
    // Existing z12 street layer covers the Manhattan focus area.
    if(map && zoom>=2 && detail.naturalWidth)
      ctx.drawImage(detail,2*tile,2.25*tile,1.25*tile,tile);
    const visible=[];
    for(const z of zones){
      if(ox+(z.x1-cx)*scale<0||ox+(z.x0-cx)*scale>w||oy+(z.y1-cy)*scale<0||oy+(z.y0-cy)*scale>h)continue;
      visible.push(z);
      const [a,b]=frame[z.id],value=measure(a,b,mode);
      let k=cuts.length-1;
      while(k>0&&value<cuts[k]) k--;
      ctx.fillStyle=value?colors[k]:"#d9d8cb";
      ctx.globalAlpha=opacity*(value?(mode===3?1:[.63,.74,.86,.94,1,1,1][k]):map ? .32 : .86);
      ctx.fill(z.polygon,"evenodd");
    }
    ctx.globalAlpha=1;
    ctx.lineWidth=1.65/scale;ctx.strokeStyle="#fffef1c9";
    for(const z of visible)ctx.stroke(z.polygon);
    for(const id of [selected,hover])if(id>=0){
      ctx.lineWidth=8/scale;ctx.strokeStyle="#fff";ctx.stroke(zones[id].polygon);
      ctx.lineWidth=4.4/scale;ctx.strokeStyle="#122f3b";ctx.stroke(zones[id].polygon);
    }
    ctx.restore();
    if(map){
      ctx.textAlign="center";ctx.textBaseline="middle";ctx.lineJoin="round";
      ctx.font="600 28px sans-serif";ctx.lineWidth=7;ctx.strokeStyle="#fffdf3e8";
      for(const [lon,lat,zh,en] of places){
        if(zh==="中央公园"&&(zoom<2||mode===4))continue;
        const [u,v]=position(project(lon,lat)),x=u*side*zoom,y=v*side*zoom;
        ctx.fillStyle=/湾|海峡/.test(zh)?"#416d80":"#394a4e";
        ctx.strokeText(say(zh,en),x,y);ctx.fillText(say(zh,en),x,y);
      }
    }
    if(mode===4){
      ctx.save();
      ctx.scale(zoom,zoom);ctx.translate(-side/2,-side/2);
      stdnTaxi.routes(ctx,side,state,frame);
      ctx.restore();
      if(state.odPrimary && zoom>=3 && canvas.clientHeight>240)
        labelLinks(ctx,frame,state,side*zoom,ox,oy);
    }
    ctx.restore();
  }
  // Match the side list to the arrow endpoints. Keep the anchor and other
  // endpoints clear, and omit labels rather than letting them overlap.
  function labelLinks(ctx,frame,state,size,ox,oy){
    const {zones,selected}=state,{width:w,height:h,clientHeight}=ctx.canvas;
    const top=stdnTaxi.leading(frame,selected);
    const xy=id=>zones[id].center.map(c=>c*size);
    const [cx]=xy(selected);
    const used=[selected,...top.map(p=>p.id)].map(id=>{
      const [x,y]=xy(id);
      return [x-14,y-14,x+14,y+14];
    });
    const font=Math.min(38,Math.max(25,12*h/clientHeight));
    ctx.font="600 "+font+"px sans-serif";
    ctx.textBaseline="middle";
    ctx.lineJoin="round";ctx.lineWidth=8;
    ctx.fillStyle="#173c46";ctx.strokeStyle="#fffdf6f5";
    for(const {id} of top){
      const [x,y]=xy(id),right=x>=cx;
      const name=String(id+1)+(ctx.canvas.clientWidth>540?" · "+zones[id].name:"");
      const width=ctx.measureText(name).width;
      const left=right?x+20:x-20-width;
      const topY=y-font*.72;
      const rect=[left,topY,left+width,y+font*.72];
      if(left+ox<12 || rect[2]+ox>w-12 || topY+oy<10 || rect[3]+oy>h-10)continue;
      if(used.some(([a,b,c,d])=>a<rect[2] && c>left && b<rect[3] && d>topY))continue;
      used.push(rect);
      ctx.textAlign="left";
      ctx.strokeText(name,left,y);ctx.fillText(name,left,y);
    }
  }
  function picker(zones,say,select){
    const node=el("select","metr-select zone-picker");
    node.setAttribute("aria-label",say("选择出租车分区","Choose a taxi zone"));
    node.add(new Option(say("全部 263 个分区","All 263 zones"),"-1"));
    for(const b of new Set([...Object.keys(boroughs),...zones.map(z=>z.borough)])){
      const group=el("optgroup");
      group.label=borough(b,say);
      for(const z of zones)if(z.borough===b) group.append(new Option((z.id+1)+" · "+z.name,z.id));
      if(group.children.length)node.append(group);
    }
    node.onchange=()=>select(+node.value);
    return node;
  }
  function ranking(root,say,cellName,choose,preview){
    let key;
    return (state,data,t,frame)=>{
      const {mode,selected,reverse,zones}=state;
      root.hidden=mode!==4;
      if(root.hidden)return;
      const next=[data.date,t,selected,!!reverse].join("/");
      if(next===key)return;
      if(!zones && root.querySelector("button:hover"))state.hover=-1;
      key=next;
      const heading=el("strong","",zones ? (reverse?say("主要来源","Top origins"):say("主要去向","Top destinations")) : (reverse?say("主要来源网格","Top origins"):say("主要去向网格","Top destinations")));
      heading.append(el("span","",data.ticks[t]+say(" · 次"," · trips")));
      root.replaceChildren(heading);
      const top=stdnTaxi.leading(frame,selected);
      if(!top.length)root.append(el("small","",zones?say("该时段无对应行程","No matching trips at this hour"):say("该时段无跨格行程","No trips between cells in this interval")));
      for(const {id,n} of top){
        const row=el(zones?"div":"button","od-pair");
        if(!zones){
          row.type="button";
          row.onmouseenter=()=>preview(id);
          row.onmouseleave=()=>preview(-1);
          row.onclick=()=>choose(id);
        }
        const name=el("span","",cellName(id));
        name.title=name.textContent;
        row.style.setProperty("--share",100*n/top[0].n+"%");
        row.append(name,el("b","",String(n)));
        root.append(row);
      }
      if(!zones){
        const local=el("small","",say("同格行程 ","Within cell ")+frame[selected][0]+say(" 次"," trips"));
        root.append(local);
      }
    };
  }
  return {ranking,url,image,loadDetail,load,ramp,hit,draw,manhattan,borough,picker};
})();

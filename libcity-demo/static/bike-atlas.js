"use strict";

// The converted file preserves source channel order. April 2014 Citi Bike
// starts match end_flow and stops match new_flow (see scripts/nycbike20140409.md).
const bikeAtlas=(()=>{
  const say=(zh,en)=>document.documentElement.lang==="en"?en:zh;
  const totals=["#97d9c8","#60c5ad","#2bad98","#0c9188","#057477","#0a515e","#0b3346"];
  const ramps=[
    {cuts:[1,10,25,50,90,150,220],colors:totals},
    {cuts:[1,5,12,25,45,75,110],colors:totals},
    {cuts:[1,5,12,25,45,75,110],colors:["#ffdb9a","#ffbf6b","#f69b47","#e77632","#c85724","#a03919","#722419"]},
    {cuts:[-Infinity,-49,-14,0,1,15,50],colors:["#aa3e1b","#e37a31","#f8bd71","#f7f3dd","#78cabb","#148f88","#064e62"]}
  ];
  const odRamps=[
    {cuts:[1,5,15,30,60,100,160],colors:totals},
    {cuts:[1,3,8,15,30,50,80],colors:totals},
    {cuts:[1,3,8,15,30,50,80],colors:ramps[2].colors},
    {cuts:[-Infinity,-24,-7,0,1,8,25],colors:ramps[3].colors},
    {cuts:[1,2,3,5,8,12,18],colors:totals}
  ];
  const profiles=new Map();
  async function load(source,day,preview){
    const current=source.od?stdnTaxi.load(source,day,preview):nycTaxi.load(source,day,128);
    if(preview)return current;
    const key=source.folder;
    if(!profiles.has(key)){
      profiles.set(key,json("./static/"+key+"/profiles.json").then(groups=>{
        const mean=(n,d)=>Math.round(10*n/d)/10;
        const flows=groups[0].sums.map((row,h)=>row.map((_,id)=>groups.map(g=>{
          const [a,b]=g.sums[h][id];
          return mean(a+b,g.days);
        })));
        const totals=flows.map((_,h)=>groups.map(g=>mean(g.sums[h].reduce((s,[a,b])=>s+a+b,0),g.days)));
        return {totals,flows,days:groups.map(g=>g.days)};
      }).catch(err=>{profiles.delete(key);throw err;}));
    }
    const [data,profile]=await Promise.all([current,profiles.get(key)]);
    data.profile={...profile,kind:source.od};
    return data;
  }

  // Both regional rasters use Web Mercator z12, 512 pixels per tile.
  const chiMap={image:new Image(),url:"./static/assets/dataset-atlas/chi-grid.webp"};
  const dcMap={image:new Image(),url:"./static/assets/dataset-atlas/dc-grid.webp"};
  function regionalGeometry({lon,lat},chi){
    const [x0,y0,zoom,focusX,focusY]=chi ? [1045,1519,3.08,-87.644,41.901] : [1166,1563,2.15,-77.032,38.908];
    const east=l=>((l+180)/360*4096-x0)*512;
    const south=l=>((1-Math.asinh(Math.tan(l*Math.PI/180))/Math.PI)*2048-y0)*512;
    const left=east(lon[0]),right=east(lon.at(-1)),top=south(lat.at(-1)),bottom=south(lat[0]);
    const w=right-left,h=bottom-top,cx=(left+right)/2,cy=(top+bottom)/2;
    const xs=lon.map(l=>(east(l)-left)/w),ys=lat.map(l=>(south(l)-top)/h).reverse();
    const axis=a=>a.map((_,i)=>(i+.5)/a.length);
    function backdrop(ctx,size){
      const img=(chi?chiMap:dcMap).image,f=size/h;
      if(img.naturalWidth)ctx.drawImage(img,-cx*f,-cy*f,img.naturalWidth*f,img.naturalHeight*f);
    }
    const places=chi?[
      [-87.695,41.859,"芝加哥","Chicago"],
      [-87.578,41.925,"密歇根湖","Lake Michigan"],
      [-87.687,42.045,"埃文斯顿","Evanston"],
      [-87.785,41.889,"奥克帕克","Oak Park"],
      [-87.748,41.981,"杰斐逊公园","Jefferson Park"],
      [-87.594,41.795,"海德公园","Hyde Park"]
    ]:[
      [-77.014,38.861,"华盛顿特区","Washington, DC"],
      [-77.116,38.882,"阿灵顿","Arlington"],
      [-77.046,38.805,"亚历山德里亚","Alexandria"],
      [-77.098,38.985,"贝塞斯达","Bethesda"],
      [-76.925,38.991,"大学公园市","College Park"],
      [-77.158,39.083,"罗克维尔","Rockville"],
      [-77.337,38.958,"雷斯顿","Reston"]
    ];
    function labels(ctx,size,zoom,say){
      ctx.lineJoin="round";ctx.textAlign="center";ctx.textBaseline="middle";
      ctx.strokeStyle="#fffdf2ed";ctx.lineWidth=7/zoom;ctx.fillStyle="#364d4f";
      const m=ctx.getTransform();
      for(const [lng,la,zh,en] of places){
        const main=zh==="华盛顿特区" || zh==="芝加哥";
        if(chi)ctx.fillStyle=zh==="密歇根湖"?"#37637a":"#364d4f";
        const name=say(zh,en),x=(east(lng)-cx)*size/h,y=(south(la)-cy)*size/h;
        ctx.font="600 "+(main?34:28)/zoom+"px sans-serif";
        const px=x*m.a+m.e,py=y*m.d+m.f,pad=ctx.measureText(name).width*zoom/2+8;
        if(px<pad||px>ctx.canvas.width-pad||py<22||py>ctx.canvas.height-22)continue;
        ctx.strokeText(name,x,y);ctx.fillText(name,x,y);
      }
    }
    return {city:{zoom,x:zoom*(cx-east(focusX))/w,y:zoom*(cy-south(focusY))/h},
      map:{ratio:w/h,xs,ys,angle:0,backdrop,labels,flipRows:true},
      plain:{ratio:lon.length/lat.length,xs:axis(lon),ys:axis(lat)}};
  }

  function geometry(source,grid){
    if(source.od==="bike38" || source.od==="bike39")return regionalGeometry(grid,source.od==="bike39");
    if(source.od==="bike37")return stdnTaxi.geometry(source.od,grid);
    if(source.od==="bike36"){
      const layout=stdnTaxi.geometry(source.od);
      layout.city={zoom:1.32,x:.025,y:-.13};
      return layout;
    }
    if(source.od){
      const layout=stdnTaxi.geometry("bike");
      // Focus on the busiest southern bands; "Full extent" keeps all 200 cells.
      layout.city={zoom:1.85,x:.09,y:-.475};
      return layout;
    }
    const east=lon=>((lon+180)/360*4096-1204)*800;
    const south=lat=>((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*2048-1538)*800;
    const west=-74.01713445,right=-73.95004798,north=40.771522,bottom=40.68034242;
    const cx=(east(west)+east(right))/2,cy=(south(north)+south(bottom))/2;
    const span=(south(bottom)-south(north))*1.085;
    const edges=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n));
    const xs=edges(8,t=>.5+(east(west+(right-west)*t)-cx)/span);
    const ys=edges(16,t=>.5+(south(north+(bottom-north)*t)-cy)/span);
    const places=[
      [-74.042,40.720,"泽西市","Jersey City"],[-74.031,40.754,"霍博肯","Hoboken"],
      [-73.925,40.74,"皇后区","Queens"],[-73.929,40.697,"布鲁克林","Brooklyn"],
      [-73.984,40.775,"曼哈顿","Manhattan"]
    ];
    function backdrop(ctx,size){
      const img=nycTaxi.image;
      if(img.naturalWidth)ctx.drawImage(img,-cx*size/span,-cy*size/span,img.naturalWidth*size/span,img.naturalHeight*size/span);
    }
    function labels(ctx,size,zoom,say){
      ctx.lineJoin="round";ctx.textAlign="center";ctx.textBaseline="middle";
      ctx.strokeStyle="#fffcf2ee";ctx.lineWidth=7/zoom;
      for(const [lon,lat,zh,en] of places){
        const secondary=zh==="霍博肯";
        const name=say(zh,en),x=(east(lon)-cx)*size/span,y=(south(lat)-cy)*size/span;
        ctx.font="600 "+(secondary?27:32)/zoom+"px sans-serif";
        ctx.fillStyle="#3c4c4f";
        ctx.strokeText(name,x,y);ctx.fillText(name,x,y);
      }
    }
    return {map:{ratio:1,angle:0,xs,ys,backdrop,labels},
      plain:{ratio:9/17,xs:edges(8,t=>(.5+8*t)/9),ys:edges(16,t=>(.5+16*t)/17)}};
  }
  function guide(info,box,source){
    info.classList.add("bike-info");
    const rank=el("div","metr-note od-ranking bike-ranking");
    info.append(rank);
    if(source.od==="bike39"){
      box.append(el("small","",say("仅统计跨网格骑行。去向按出发时段统计，来源按到达时段统计，均为芝加哥当地时间。箭头表示流向，不代表骑行路线。","Cross-cell rides only. Destinations use departure times and origins use arrival times, in Chicago local time. Arrows show flows, not routes.")));
      return rank;
    }
    if(source.od==="bike38"){
      box.append(el("small","",say("仅统计跨网格骑行。去向按出发小时统计，来源按到达小时统计，均为华盛顿当地时间。箭头表示起终点之间的流向，不代表骑行路线。","Cross-cell rides only. Destinations use departure hours; origins use arrival hours, in DC local time. Arrows show flows, not routes.")));
      return rank;
    }
    if(source.od==="bike37"){
      box.append(el("small","",say("同一辆车的相邻记录跨越网格时，按后一条记录的时间计一次流出和一次流入。箭头表示主要流向，不代表实际路线。","A bike changing cells counts as one outflow and one inflow in the hour of the later record. Arrows show major flows, not routes.")));
      return rank;
    }
    if(source.od==="bike36"){
      box.append(el("small","",say("仅统计跨格骑行。借还量来自转换后的网格；OD 按出发时段统计本时段或下一时段还车的行程。","Cross-cell trips only. Counts use the converted grid. DSAN OD covers trips ending in the departure slot or the next.")));
      return rank;
    }
    if(source.od){
      box.hidden=true;
      return rank;
    }
    box.append(el("strong","",say("借还潮汐","Bike flows")),
      el("small","",say("总量为借车与还车次数之和。净流入为还车减借车，青色表示净流入，橙色表示净流出，不代表车辆库存。",
        "Activity counts rentals and returns. Net flow is returns minus rentals: teal for gains, orange for losses. It is not inventory.")),
      el("small","",say("原始网格没有经纬度。底图按 2014 年 4 月 Citi Bike 站点位置近似对齐，纯网格保留原始行列。",
        "Cell boundaries are estimated using April 2014 Citi Bike station locations. Grid view keeps original indices.")));
    return rank;
  }
  function ranking(root,say,name,choose,preview){
    const title=el("strong"),rows=[];
    const headings=[say("骑行热点","Activity"),say("还车热点","Returns"),say("借车热点","Rentals"),say("借还差额","Net flows")];
    root.replaceChildren(title);
    for(let k=0;k<5;k++){
      const row=el("button","od-pair"),label=el("span"),value=el("b");
      row.type="button";
      row.append(label,value);root.append(row);
      row.onmouseenter=()=>preview(+row.dataset.id);
      row.onmouseleave=()=>preview(-1);
      row.onclick=()=>choose(+row.dataset.id);
      rows.push({row,label,value});
    }
    const local=el("small","muted");
    local.hidden=true;
    root.append(local);
    let key;
    return (state,data,t,frame)=>{
      const m=state.mode,od=m===4,next=[data.date,data.ticks.length,t,m,state.selected,state.reverse].join("/");
      if(key!==next){
        key=next;
        const geoBike=state.od==="bike37" || state.od==="bike38" || state.od==="bike39";
        const heading=od?(state.reverse?say("主要来源","Top origins"):say("主要去向","Top destinations")):geoBike?
          [say("流量热点","Activity"),say("流入热点","Inflows"),say("流出热点","Outflows"),say("净流入","Net flows")][m]:headings[m];
        title.replaceChildren(heading,el("span","",data.ticks[t]+say(" · 次",od?" · trips":" · events")));
        local.hidden=!od || state.od==="bike36" || geoBike;
        if(od)local.textContent=say("同格骑行 ","Within cell ")+frame[state.selected][0]+say(" 次"," trips");
        const items=od?stdnTaxi.leading(frame,state.selected):frame.map(([a,b],id)=>({id,n:[a+b,a,b,a-b][m]}))
          .filter(p=>p.n!==0).sort((a,b)=>Math.abs(b.n)-Math.abs(a.n)||a.id-b.id);
        const top=items.slice(0,5);
        if(m===3 && top.length && top.every(p=>p.n*top[0].n>0)){
          const other=items.find(p=>p.n*top[0].n<0);
          if(other)top[top.length-1]=other;
        }
        rows.forEach(({row,label,value},k)=>{
          const item=top[k];
          row.hidden=!item;
          if(!item){row.removeAttribute("data-id");return;}
          const {id,n}=item;
          row.dataset.id=id;
          label.textContent=name(id);
          value.textContent=(m===3&&n>0?"+":"")+n;
          row.style.setProperty("--share",Math.abs(n/top[0].n)*100+"%");
          row.classList.toggle("negative",m===2||n<0);
          if(row.matches(":hover") && !od)state.hover=id;
        });
        if(!top.length)title.append(el("span","",od && geoBike?say("暂无跨格流量","No cross-cell flows"):od?say("暂无跨格骑行","No inter-cell trips"):say("暂无流量","No activity")));
      }
      for(const {row} of rows)row.setAttribute("aria-pressed",String(+row.dataset.id===state.selected));
    };
  }

  function trends(root,data,seek,clear,labels){
    const tabs=el("div","metro-modes bike-tabs");
    const views=[el("div","bike-series"),el("div","bike-series")];
    const profile={...data.profile,ticks:data.ticks};
    const [weekdays,weekends]=profile.days;
    const hourlyGrid=profile.kind==="bike37" || profile.kind==="bike38" || profile.kind==="bike39";
    const daily=metroAtlas.trends(views[0],data,seek,clear,{...labels,suffix:hourlyGrid?say(" · 全天流量变化"," · Daily flows"):say(" · 全天借还变化"," · Daily bike flows")});
    const avg=metroAtlas.trends(views[1],profile,seek,clear,{...labels,
      suffix:hourlyGrid?say(" · 平均进出总量"," · Mean activity"):say(" · 平均借还总量"," · Mean activity"),
      incoming:say("工作日 ","Weekdays "),outgoing:say("周末 ","Weekends ")});
    const period=profile.kind==="bike39" && data.ticks.length===48?
      say("按 7–9 月每天同一半小时的流入与流出之和计算均值。","Half-hourly mean of inflow plus outflow, July–September. "):
      hourlyGrid?say("按 7–9 月每天同一小时的流入与流出之和计算均值。","Hourly mean of inflow plus outflow, July–September. "):
      profile.kind==="bike36"?say("按 8 月 1 日至 9 月 29 日每天同一半小时的借还总量计算均值。","Half-hourly mean rentals plus returns, August 1–September 29. "):
      data.ticks.length===48?say("按 7 月 1 日至 8 月 29 日每天同一半小时的借还总量计算均值。","Half-hourly mean rentals plus returns, July 1–August 29. "):
      say("按 4–9 月每天同一小时的借还总量计算均值。","Hourly average rentals plus returns, April–September. ");
    views[1].append(el("small","muted",period+say("工作日为周一至周五（"+weekdays+" 天），周末为周六、周日（"+weekends+" 天）。",
      "Mon–Fri: "+weekdays+" days; Sat–Sun: "+weekends+" days.")));
    const switches=[say("当日流量","Daily flows"),say("工作日与周末","Weekdays vs weekends")].map((name,i)=>{
      const b=el("button","metr-btn ui-press",name);
      b.type="button";b.onclick=()=>show(i);tabs.append(b);return b;
    });
    root.classList.add("bike-chart");
    root.append(tabs,...views);
    function show(i){
      views.forEach((box,k)=>{
        box.hidden=k!==i;
        switches[k].setAttribute("aria-pressed",String(k===i));
      });
    }
    show(0);
    return (t,id,sample)=>{
      daily(t,id,sample);
      avg(t,id,profile);
    };
  }
  return {chiMap,dcMap,load,geometry,ramps,odRamps,guide,ranking,trends};
})();


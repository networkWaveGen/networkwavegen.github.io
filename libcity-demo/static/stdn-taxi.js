"use strict";

// Shared NYC OD renderer: STDN indexes east, north; DSAN indexes south, east.
const stdnTaxi=(()=>{
  const image=new Image(),url="./static/assets/dataset-atlas/nyc-stdn.webp";
  // Fitted with historical trip locations, NOT source-supplied coordinates.
  const grids={
    // Fitted to Citi Bike July 2016 stations; unlike 2014, axes are east and north.
    // August 2016 Citi Bike fit. DSAN row zero faces north; columns run east.
    bike36:{rows:14,cols:8,west:-74.022,south:40.6990081,dx:.011785,dy:.008540665,rotated:false},
    bike:{rows:10,cols:20,west:-74.0215174,south:40.69992,dx:.0111720847,dy:.0086273,rotated:true},
    stdn:{rows:10,cols:20,west:-74.0214,south:40.7,dx:.01115,dy:.00859,rotated:true},
    dsan:{rows:16,cols:12,west:-74.0223,south:40.6987,dx:.01233,dy:.00944,rotated:false}
  };
  const ramp={cuts:[1,3,5,10,15,25,40],
    colors:["#addfdb","#79c9c4","#43b2ae","#208d95","#106b80","#154568","#0e2946"]};

  async function load(source,day,preview){
    const tlc=source.od==="tlc",tod=source.od==="tod",bike37=source.od==="bike37",dc=source.od==="bike38",chi=source.od==="bike39";
    const {rows,cols}=chi ? {rows:15,cols:18} : dc ? {rows:16,cols:8} : tod ? {rows:15,cols:5} : tlc || bike37 ? {rows:10,cols:20} : grids[source.od];
    const cells=rows*cols;
    const data=await nycTaxi.load(source,day,cells);
    if(tlc) data.grid=await nycGrid.grid();
    if(bike37 || dc || chi) data.grid=await json("./static/"+source.folder+"/grid.json");
    if(preview && !tod && !source.bike) return data;
    const response=await fetch("./static/"+source.folder+"/"+day+".od.bin");
    if(!response.ok) throw Error("OD: "+response.status);
    const buf=await response.arrayBuffer(), header=new DataView(buf);
    const slots=data.ticks.length;
    // DC and Chicago have distinct departure and arrival frames, even for overnight trips.
    const frames=dc || chi ? slots*2 : slots;
    const index=Array.from({length:frames+1},(_,i)=>header.getUint32(i*4,true));
    // Chicago has 270 cells, so each field (including both endpoints) is uint16 LE.
    const stride=chi?6:4;
    const pairs=new DataView(buf,(frames+1)*4);
    if(index[0]!==0 || index[frames]*stride!==pairs.byteLength || index.some((n,i)=>i && n<index[i-1])) throw Error("Invalid OD index");
    data.od=(t,anchor,reverse)=>{
      const frame=Array.from({length:cells},()=>[0,0]);
      let total=0;
      const hour=(dc || chi) && reverse ? t+slots : t;
      for(let p=index[hour]*stride;p<index[hour+1]*stride;p+=stride){
        const from=chi?pairs.getUint16(p,true):pairs.getUint8(p);
        const to=chi?pairs.getUint16(p+2,true):pairs.getUint8(p+1);
        if((reverse?to:from)!==anchor) continue;
        // TLC and CSTN store one LE count; STDN and DSAN have two channels.
        const n=chi ? pairs.getUint16(p+4,true) : tlc || tod || bike37 || dc ?
          pairs.getUint16(p+2,true) : pairs.getUint8(p+2)+pairs.getUint8(p+3);
        frame[reverse?from:to][0]+=n;
        total+=n;
      }
      return {frame,total};
    };
    return data;
  }

  // No coordinates in the supplied .geo. Approximate extent estimated by
  // matching each grid’s volume histograms against historical NYC trip samples
  // (kaggle.com/datasets/yasserh/uber-fares-dataset), checked against 2014.
  // z12 OpenFreeMap, tiles 1204..1208 by 1537..1540, 800 px/tile.
  function project(lon,lat){
    return [((lon+180)/360*4096-1204)*800,
      ((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*2048-1537)*800];
  }
  const places=[
    [-74.046,40.779,"新泽西州","New Jersey"],
    [-74.045,40.727,"泽西市","Jersey City"],
    [-73.963,40.807,"曼哈顿","Manhattan"],
    [-73.876,40.843,"布朗克斯","The Bronx"],
    [-73.866,40.742,"皇后区","Queens"],
    [-73.957,40.711,"布鲁克林","Brooklyn"],
    [-73.967,40.846,"哈德逊河","Hudson River"]
  ];
  function backdrop(ctx,size,{span,cx,cy}){
    if(!image.naturalWidth)return;
    const f=size/span;
    ctx.drawImage(image,-cx*f,-cy*f,image.naturalWidth*f,image.naturalHeight*f);
  }
  function labels(ctx,size,zoom,say,{span,cx,cy,bike}){
    if(!image.naturalWidth)return;
    ctx.textAlign="center";ctx.textBaseline="middle";ctx.lineJoin="round";
    ctx.strokeStyle="#fffcf1ee";ctx.lineWidth=7/zoom;
    ctx.font="600 "+30/zoom+"px sans-serif";
    for(const [lon,lat,zh,en] of places){
      if(bike && (zh==="布鲁克林" || zh==="哈德逊河"))continue;
      const [u,v]=bike&&zh==="曼哈顿"?project(-73.982,40.783):project(lon,lat),x=(u-cx)*size/span,y=(v-cy)*size/span;
      ctx.fillStyle=zh.endsWith("河")?"#426f80":"#34464a";
      if(bike){
        const m=ctx.getTransform(),px=m.a*x+m.c*y+m.e,py=m.b*x+m.d*y+m.f;
        const margin=ctx.measureText(say(zh,en)).width*zoom/2+8;
        if(px<margin||px>ctx.canvas.width-margin||py<22||py>ctx.canvas.height-22)continue;
      }
      ctx.strokeText(say(zh,en),x,y);ctx.fillText(say(zh,en),x,y);
    }
  }
  function geometry(kind,grid){
    if(kind==="bike37"){
      // Project each rounded .geo edge. Source row zero is the southernmost.
      const {lon,lat}=grid;
      const [left,bottom]=project(lon[0],lat[0]);
      const [right,top]=project(lon.at(-1),lat.at(-1));
      const span=bottom-top,cx=(left+right)/2,cy=(top+bottom)/2;
      const extent={span,cx,cy,bike:true};
      const xs=lon.map(v=>.5+(project(v,lat[0])[0]-cx)/span);
      const ys=lat.map(v=>(project(lon[0],v)[1]-top)/span).reverse();
      const plainAxis=a=>a.map((_,i)=>(i+.5)/a.length);
      return {
        city:{zoom:1.85,x:.015,y:-.18},
        map:{ratio:1,xs,ys,angle:0,flipRows:true,
          backdrop:(ctx,size)=>backdrop(ctx,size,extent),
          labels:(ctx,size,zoom,say)=>labels(ctx,size,zoom,say,extent)},
        plain:{ratio:lon.length/lat.length,xs:plainAxis(lon),ys:plainAxis(lat)}
      };
    }
    if(kind==="tod"){
      // The CSTN cells have no geographic bounds. Reuse the Manhattan fit,
      // reversing rows only on the map. Annual cell totals vs. ATFM correlate
      // at 0.975 in this orientation, 0.831 without reversal.
      const layout=nycTaxi.geometry();
      layout.map.flipRows=true;
      return layout;
    }
    const {rows,cols,west,south,dx,dy,rotated}=grids[kind];
    const [left,bottom]=project(west,south);
    const [right,top]=project(west+(rotated?rows:cols)*dx,south+(rotated?cols:rows)*dy);
    const span=bottom-top, cx=(left+right)/2, cy=(top+bottom)/2;
    const extent={span,cx,cy,bike:kind==="bike" || kind==="bike36"};
    const edges=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i));
    const east=i=>.5+(project(west+i*dx,south)[0]-cx)/span;
    const north=i=>(bottom-project(west,south+i*dy)[1])/span;
    const xs=edges(cols,rotated?north:east);
    const ys=edges(rows,rotated?east:i=>1-north(rows-i));
    return {
      map:{ratio:1,xs,ys,angle:rotated?-Math.PI/2:0,
        backdrop:(ctx,size)=>backdrop(ctx,size,extent),
        labels:(ctx,size,zoom,say)=>labels(ctx,size,zoom,say,extent)},
      plain:{ratio:(cols+1)/(rows+1),xs:edges(cols,i=>(i+.5)/(cols+1)),ys:edges(rows,i=>(i+.5)/(rows+1))}
    };
  }
  function matrix(ctx,width,frame,mode,opacity,cuts,measure,cols){
    const rows=frame.length/cols;
    const u=width/(cols+1);
    ctx.save();
    ctx.textAlign="center";ctx.textBaseline="middle";
    ctx.fillStyle="#625f55";ctx.font="500 "+u*.34+"px sans-serif";
    for(let r=0;r<rows;r++) ctx.fillText(r,u*.2,(r+1)*u);
    for(let c=0;c<cols;c++) ctx.fillText(c,(c+1)*u,u*.2);
    ctx.font="600 "+u*.37+"px sans-serif";
    frame.forEach(([a,b],i)=>{
      const n=measure(a,b,mode);
      const dark=mode===3?n<cuts[1]||n>=cuts[5]:n>=cuts[mode===1||mode===4?3:4];
      ctx.fillStyle=!n?"#9a978b":opacity>.68&&dark?"#fff":"#162932";
      ctx.fillText(n,(i%cols+1)*u,(Math.floor(i/cols)+1)*u,u*.91);
    });
    ctx.restore();
  }

  function leading(frame,selected){
    return frame.map(([n],id)=>({n,id})).filter(p=>p.n>0 && p.id!==selected)
      .sort((a,b)=>b.n-a.n).slice(0,5);
  }

  // Draw only the leading inter-cell pairs. All cell counts remain inspectable.
  function routes(ctx,size,view,frame){
    const {selected,reverse,zoom,zones}=view;
    const point=id=>{
      if(zones) return zones[id].center.map(v=>(v+.5)*size);
      const {xs,ys,flipRows,ratio}=view.layout.map;
      const cols=xs.length-1;
      const c=id%cols,row=Math.floor(id/cols),r=flipRows?ys.length-2-row:row;
      return [(xs[c]+xs[c+1])*size*ratio/2,(ys[r]+ys[r+1])*size/2];
    };
    let top=leading(frame,selected);
    // Inspect a single nonzero OD pair, even outside the top five.
    const focus=(view.od==="tod" || view.bike) && view.hover>=0 && view.hover!==selected && frame[view.hover][0]>0;
    if(focus)top=[{id:view.hover,n:frame[view.hover][0]}];
    const home=point(selected);
    ctx.save();
    ctx.lineCap="round";ctx.lineJoin="round";
    for(const {id,n} of top){
      const other=point(id);
      const [[x,y],[u,v]]=reverse?[other,home]:[home,other];
      const mx=(u+x)/2-(v-y)*.18,my=(v+y)/2+(u-x)*.18;
      const theta=Math.atan2(v-my,u-mx),r=(view.bike?16:11)/zoom;
      // In NYCBIKE two adjacent cells can be just 35 canvas units apart.
      const distance=Math.hypot(u-x,v-y);
      const gap=view.od==="bike37" || view.od==="bike39" ? Math.min(reverse?r+12/zoom:r,distance*.23) :
        view.bike && reverse ? r+12/zoom : r;
      const endX=u-gap*Math.cos(theta),endY=v-gap*Math.sin(theta);
      ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(mx,my,endX,endY);
      const weight=(view.bike?5+6*n/top[0].n:(view.od==="tod"?4:3)+4*n/top[0].n)/zoom;
      ctx.strokeStyle="#fffdf4e8";ctx.lineWidth=weight+4/zoom;ctx.stroke();
      ctx.strokeStyle=focus?"#ce5220":view.bike?"#07565a":"#80381e";ctx.lineWidth=weight;ctx.stroke();
      ctx.save();
      if(view.bike && reverse){
        // Place incoming arrows along the curves, not on top of one another at the hub.
        const q=(view.od==="bike37" || view.od==="bike39") && distance*zoom<85 ? .3 : .48,p=1-q;
        ctx.translate(p*p*x+2*p*q*mx+q*q*endX,p*p*y+2*p*q*my+q*q*endY);
        ctx.rotate(Math.atan2(p*(my-y)+q*(endY-my),p*(mx-x)+q*(endX-mx)));
      }else{
        ctx.translate(endX,endY);ctx.rotate(theta);
      }
      ctx.beginPath();ctx.moveTo(r*.45,0);ctx.lineTo(-r*.9,r*.7);ctx.lineTo(-r*.9,-r*.7);
      ctx.closePath();ctx.fillStyle=ctx.strokeStyle;
      if(view.bike){ctx.strokeStyle="#fffdf4";ctx.lineWidth=4/zoom;ctx.stroke();}
      ctx.fill();ctx.restore();
    }
    ctx.beginPath();ctx.arc(...home,(view.bike?13:10)/zoom,0,2*Math.PI);
    ctx.fillStyle=view.bike?"#be4e20":"#943e20";ctx.fill();ctx.strokeStyle="#fffdf3";ctx.lineWidth=4/zoom;ctx.stroke();
    ctx.restore();
  }

  function controls(state,paint,say){
    const root=el("div","stdn-od"),modes=el("div","metro-modes"),text=el("span");
    const buttons=[say("去向","To"),say("来源","From")].map((name,i)=>{
      const btn=el("button","metr-btn ui-press",name);
      btn.type="button";btn.onclick=()=>{state.reverse=!!i;paint();};
      modes.append(btn);
      return btn;
    });
    root.hidden=true;root.append(modes,text);
    function update(data,t,name){
      root.hidden=state.mode!==4;
      if(root.hidden)return data.flows[t];
      const {frame,total}=data.od(t,state.selected,state.reverse);
      buttons.forEach((b,i)=>b.setAttribute("aria-pressed",String(!!i===!!state.reverse)));
      const id=name(state.selected);
      const detail=state.reverse?say("到达 "+id,"To "+id):say("从"+id+" 出发","From "+id);
      text.textContent=detail+" · "+total.toLocaleString("en-US")+say(" 次"," trips");
      return frame;
    }
    return {root,update};
  }
  return {image,url,geometry,matrix,load,ramp,leading,routes,controls};
})();


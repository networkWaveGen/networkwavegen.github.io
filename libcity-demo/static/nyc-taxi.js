"use strict";

// NYCTaxi20140112: keep ATFM's 15 rows × 5 columns, including zero counts.
const nycTaxi = (() => {
  const months=new Map();
  const rows=15, cols=5;
  function timeLabels(slots){
    return Array.from({length:slots},(_,i)=>{
      const minutes=i*1440/slots;
      return String(Math.floor(minutes/60)).padStart(2,"0")+":"+String(minutes%60).padStart(2,"0");
    });
  }

  async function load(source,date,cells=rows*cols,available=null) {
    const slots=source.slots||48, ticks=timeLabels(slots), stride=cells*slots*4;
    const month=date.slice(0,7), day=available?available.indexOf(date)+1:Number(date.slice(8));
    const url="./static/"+source.folder+"/"+month+".bin";
    if(!months.has(url)) {
      months.set(url,fetch(url).then(async response=>{
        if(!response.ok) throw Error("Taxi data: "+response.status);
        const buffer=await response.arrayBuffer();
        const days=available?available.length:source.end?.startsWith(month) ? Number(source.end.slice(8)) :
          new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),0)).getUTCDate();
        if(buffer.byteLength!==days*stride) throw Error("Incomplete taxi data: "+month);
        return buffer;
      }).catch(err=>{months.delete(url);throw err;}));
    }
    // LE pairs of unsigned counts; decode just the requested day.
    const bytes=new DataView(await months.get(url),(day-1)*stride,stride);
    const totals=[];
    const flows=ticks.map((_,t)=>{
      let a=0,b=0;
      const frame=Array.from({length:cells},(_,i)=>{
        const pos=(t*cells+i)*4;
        const pickup=bytes.getUint16(pos,true),dropoff=bytes.getUint16(pos+2,true);
        a+=pickup; b+=dropoff;
        return [pickup,dropoff];
      });
      totals.push([a,b]);
      return frame;
    });
    return {ticks,date,flows,totals};
  }

  // OpenFreeMap z12 tiles x=1204..1208, y=1538..1540, 800 px per tile.
  function project(lon,lat) {
    return [((lon+180)/360*4096-1204)*800,
      ((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*2048-1538)*800];
  }
  const image=new Image();
  const url="./static/assets/dataset-atlas/nyc-roads.webp?v=2";
  // Approximate visual registration, NOT measured ATFM cell coordinates.
  // Reference: Liu et al., Contextualized Spatial-Temporal Network, Fig. 1(a).
  // Fit a square grid to normalized annual pickup/drop-off histograms using
  // NYC trip coordinates from 2014 (kaggle.com/datasets/yasserh/uber-fares-dataset).
  // Minimize squared Hellinger distance for both channels; compare with 2013.
  // Reference samples inform only the transform, never displayed counts.
  const origin=project(-73.97846,40.75429);
  const angle=27.24*Math.PI/180;
  const span=rows*Math.cos(angle)+cols*Math.sin(angle);
  const cellPx=889*4096*800/(40075016.686*Math.cos(40.75429*Math.PI/180));
  const matrixSpan=rows+.65;
  const places=[
    [-74.033,40.762,"新泽西州","New Jersey"],
    [-74.037,40.728,"泽西市","Jersey City"],
    [-74.006,40.772,"哈德逊河","Hudson River"],
    [-73.920,40.752,"皇后区","Queens"],
    [-73.953,40.717,"布鲁克林","Brooklyn"],
    [-73.971,40.729,"东河","East River"],
    [-73.968,40.783,"中央公园","Central Park"]
  ];
  function backdrop(ctx,size) {
    if(!image.naturalWidth) return;
    const f=size/(cellPx*span);
    ctx.drawImage(image,-origin[0]*f,-origin[1]*f,image.naturalWidth*f,image.naturalHeight*f);
  }
  function labels(ctx,size,zoom,say,clearGrid=false) {
    if(!image.naturalWidth) return;
    const f=size/(cellPx*span);
    ctx.save();
    ctx.lineJoin="round";ctx.textAlign="center";ctx.textBaseline="middle";
    ctx.strokeStyle="#fffdf2ec";ctx.lineWidth=7/zoom;
    for(const [lon,lat,zh,en] of places){
      if(clearGrid && zh==="中央公园")continue;
      const [u,v]=project(lon,lat);
      const x=(u-origin[0])*f,y=(v-origin[1])*f;
      const water=zh.endsWith("河");
      const name=say(zh,en);
      ctx.fillStyle=water?"#426f80":"#3c4c4f";
      ctx.font="600 "+((water?26:31)/zoom)+"px sans-serif";
      ctx.strokeText(name,x,y);ctx.fillText(name,x,y);
    }
    ctx.restore();
  }
  function geometry() {
    const edges=(n,side)=>Array.from({length:n+1},(_,i)=>.5+(i-n/2)/side);
    return {
      map:{ratio:1,xs:edges(cols,span),ys:edges(rows,span),angle,backdrop,labels},
      plain:{ratio:1,xs:edges(cols,matrixSpan),ys:edges(rows,matrixSpan)}
    };
  }
  function matrix(ctx,size,frame,mode,opacity,cuts,measure){
    const unit=size/matrixSpan,x0=(size-cols*unit)/2;
    ctx.save();
    ctx.translate(0,(size-rows*unit)/2);
    ctx.textAlign="center";ctx.textBaseline="middle";
    ctx.fillStyle="#625f55";ctx.font="500 "+unit*.34+"px sans-serif";
    for(let r=0;r<rows;r++) ctx.fillText(r,x0-unit*.55,(r+.5)*unit);
    for(let c=0;c<cols;c++) ctx.fillText(c,x0+(c+.5)*unit,-unit*.32);
    ctx.font="600 "+unit*.36+"px sans-serif";
    frame.forEach(([a,b],i)=>{
      const n=measure(a,b,mode);
      const dark=mode===3 ? n<cuts[1]||n>=cuts[5] : n>=cuts[mode===1?3:4];
      ctx.fillStyle=!n?"#999485":opacity>.68&&dark?"#fff":"#162932";
      ctx.fillText(n,x0+(i%cols+.5)*unit,(Math.floor(i/cols)+.5)*unit,unit*.88);
    });
    ctx.restore();
  }
  return {load,geometry,image,url,matrix};
})();


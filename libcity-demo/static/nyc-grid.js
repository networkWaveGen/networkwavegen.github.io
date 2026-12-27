"use strict";

// NYCTAXI_GRID covers much more than the city. Project its actual .geo edges,
// retaining the source's south-to-north row IDs in the unprojected matrix.
const nycGrid=(()=>{
  const image=new Image(),detail=new Image();
  const url="./static/assets/dataset-atlas/nyc-grid-8.webp";
  const detailURL="./static/assets/dataset-atlas/nyc-grid-10.webp";
  let metadata;
  function grid(){
    if(!metadata) metadata=json("./static/nyctaxi_grid/grid.json").catch(e=>{
      metadata=null;throw e;
    });
    return metadata;
  }
  function loadDetail(render){
    if(!detail.src) detail.src=detailURL;
    if(!detail.complete) detail.addEventListener("load",render,{once:true});
  }
  // OpenFreeMap, z8 (73..78,94..97) and z10 (299..304,382..386).
  const x=lon=>(lon+180)*256/360;
  const y=lat=>(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*128;
  const regional=[
    [-74.00,40.72,"纽约","New York"],[-75.16,39.95,"费城","Philadelphia"],
    [-72.68,41.76,"哈特福德","Hartford"],[-71.06,42.35,"波士顿","Boston"],
    [-74.01,41.93,"金斯顿","Kingston"],[-72.52,40.21,"大西洋","Atlantic Ocean"]
  ];
  const local=[
    [-74.00,40.758,"纽约","New York"],[-74.48,40.797,"莫里斯敦","Morristown"],
    [-73.76,41.034,"怀特普莱恩斯","White Plains"],[-74.17,40.916,"帕特森","Paterson"],
    [-73.45,40.70,"法明代尔","Farmingdale"],[-73.54,40.951,"长岛海峡","Long Island Sound"],
    [-73.96,40.52,"下纽约湾","Lower Bay"]
  ];
  function geometry({lon,lat}){
    const west=x(lon[0]),east=x(lon.at(-1)),north=y(lat.at(-1)),south=y(lat[0]);
    const cx=(west+east)/2,cy=(north+south)/2,w=east-west,h=south-north;
    const cols=lon.length-1,rows=lat.length-1;
    const xs=lon.map(a=>(x(a)-west)/w),ys=lat.map(a=>(y(a)-north)/h).reverse();
    const axis=n=>Array.from({length:n+1},(_,i)=>(i+.5)/(n+1));
    const cityZoom=3;
    const city={zoom:cityZoom,x:cityZoom*(cx-x(-73.88))/w,y:cityZoom*(cy-y(40.837))/h};
    function backdrop(ctx,size,zoom){
      const f=size/h;
      if(image.naturalWidth)ctx.drawImage(image,(73-cx)*f,(94-cy)*f,6*f,4*f);
      if(zoom>=3 && detail.naturalWidth){
        ctx.drawImage(detail,(299/4-cx)*f,(382/4-cy)*f,6*f/4,5*f/4);
      }
    }
    function labels(ctx,size,zoom,say){
      ctx.textAlign="center";ctx.textBaseline="middle";ctx.lineJoin="round";
      ctx.strokeStyle="#fffef4ee";ctx.lineWidth=7/zoom;
      const places=zoom>=3 ? regional.slice(1).concat(local) : regional;
      for(const [lng,lat,zh,en] of places){
        const px=(x(lng)-cx)*size/h,py=(y(lat)-cy)*size/h;
        ctx.fillStyle=/洋|峡|湾/.test(zh)?"#406e81":"#34464a";
        ctx.font="600 "+((zh==="纽约"?36:28)/zoom)+"px sans-serif";
        const name=say(zh,en);
        if(zh==="纽约" && zoom<3){
          // At full extent the label would cover the three busiest cells.
          const anchor=px-87/zoom;
          ctx.save();ctx.beginPath();ctx.moveTo(anchor+8/zoom,py);ctx.lineTo(px-8/zoom,py);
          ctx.stroke();ctx.strokeStyle="#425353";ctx.lineWidth=2/zoom;ctx.stroke();
          ctx.restore();
          const textX=anchor-ctx.measureText(name).width/2;
          ctx.strokeText(name,textX,py);ctx.fillText(name,textX,py);
        }else{
          ctx.strokeText(name,px,py);ctx.fillText(name,px,py);
        }
      }
    }
    return {city,map:{ratio:w/h,xs,ys,angle:0,backdrop,labels,flipRows:true},
      plain:{ratio:(cols+1)/(rows+1),xs:axis(cols),ys:axis(rows)}};
  }

  function numbers(ctx,gw,gh,view,frame,measure){
    if(view.zoom<(view.flowGrid?1.7:3) || view.opacity<.1 || view.mode===4) return;
    const {xs,ys}=view.layout.map,cols=xs.length-1;
    ctx.save();
    ctx.textAlign="center";ctx.textBaseline="middle";ctx.lineJoin="round";
    ctx.font="700 "+((view.flowGrid?31:37)/view.zoom)+"px sans-serif";

    frame.forEach(([a,b],id)=>{
      const n=measure(a,b,view.mode);
      if(!n)return;
      if(view.flowGrid && Math.abs(n)<(view.mode===0?500:250))return;
      const c=id%cols,row=Math.floor(id/cols),r=view.flowGrid?row:ys.length-2-row;
      const px=(xs[c]+xs[c+1])*gw/2,py=(ys[r]+ys[r+1])*gh/2;
      const text=(n>0 && view.mode===3 ? "+" : "")+(view.flowGrid?n.toLocaleString("en-US"):String(n));
      const w=ctx.measureText(text).width+28/view.zoom,h=53/view.zoom;
      ctx.fillStyle="#182e39e6";
      ctx.beginPath();ctx.roundRect(px-w/2,py-h/2,w,h,13/view.zoom);ctx.fill();
      ctx.fillStyle="#fffdf7";ctx.fillText(text,px,py);
    });
    ctx.restore();
  }
  return {image,url,grid,loadDetail,geometry,numbers};
})();

"use strict";

// Shared city and full-extent grids. Each city has its own maps and data cache keys.
const portoAtlas=(()=>{
  const rasters=new Map();
  function mapsFor(city){
    if(!rasters.has(city))rasters.set(city,[12,6].map(z=>({
      image:new Image(),url:"./static/assets/dataset-atlas/"+city+"-"+z+".webp"
    })));
    return rasters.get(city);
  }
  const grids=new Map();
  async function layer(source,day,original){
    const folder=source.folder+(original?"/original":"/city");
    if(!grids.has(folder))grids.set(folder,json("./static/"+folder+"/grid.json")
      .catch(err=>{grids.delete(folder);throw err;}));
    const grid=await grids.get(folder);
    const cells=(grid.lon.length-1)*(grid.lat.length-1);
    const data=await nycTaxi.load({...source,folder},day,cells);
    return {...data,grid,original,city:source.regrid||"porto"};
  }
  async function load(source,day,preview){
    if(preview)return layer(source,day,false);
    const layers=await Promise.all([layer(source,day,false),layer(source,day,true)]);
    return {...layers[0],layers};
  }
  function prepare(city,render,preview){
    const maps=mapsFor(city);
    if(!preview){
      const {image,url}=maps[1];
      if(!image.src)image.src=url;
      if(!image.complete)image.addEventListener("load",render,{once:true});
    }
    return maps[0];
  }

  // OpenFreeMap tile bounds, Web Mercator. .geo rows increase northward.
  function geometry({grid:{lon,lat},original,city}){
    const {image}=mapsFor(city)[+original];
    const austin=city==="austin";
    const [z,x0,y0,width,height]=austin?(original?[6,13,23,6,6]:[12,934,1685,4,3]):original?[6,27,21,8,4]:[12,1948,1532,4,3];
    const x=v=>(v+180)*2**z/360;
    const y=v=>(1-Math.asinh(Math.tan(v*Math.PI/180))/Math.PI)*2**(z-1);
    const west=x(lon[0]),east=x(lon.at(-1)),north=y(lat.at(-1)),south=y(lat[0]);
    const cx=(west+east)/2,cy=(north+south)/2,w=east-west,h=south-north;
    const xs=lon.map(a=>(x(a)-west)/w),ys=lat.map(a=>(y(a)-north)/h).reverse();
    const axis=n=>Array.from({length:n+1},(_,i)=>(i+.5)/(n+1));
    function backdrop(ctx,size){
      const f=size/h;
      if(image.naturalWidth)ctx.drawImage(image,(x0-cx)*f,(y0-cy)*f,width*f,height*f);
    }
    const places=austin?(original?[
      [-97.743,30.267,"奥斯汀","Austin"],[-96.797,32.777,"达拉斯","Dallas"],
      [-95.37,29.76,"休斯敦","Houston"],[-97.52,35.47,"俄克拉何马城","Oklahoma City"],
      [-90.05,35.15,"孟菲斯","Memphis"],[-90.07,29.95,"新奥尔良","New Orleans"],
      [-84.39,33.75,"亚特兰大","Atlanta"],[-86.78,36.17,"纳什维尔","Nashville"],
      [-80.84,35.23,"夏洛特","Charlotte"],[-91.8,27.4,"墨西哥湾","Gulf of Mexico"]
    ]:[
      [-97.743,30.267,"奥斯汀","Austin"],[-97.737,30.285,"德州大学","UT Austin"],
      [-97.777,30.268,"齐尔克公园","Zilker Park"],[-97.701,30.298,"穆勒区","Mueller"],
      [-97.666,30.2,"奥斯汀机场","Austin Airport"],[-97.726,30.247,"伯德夫人湖","Lady Bird Lake"],
      [-97.8068,30.2877,"西湖山","West Lake Hills"],[-97.811,30.337,"科罗拉多河","Colorado River"]
    ]):original?[
      [-8.61,41.15,"波尔图","Porto"],[-9.14,38.72,"里斯本","Lisbon"],
      [-3.7,40.42,"马德里","Madrid"],[-8.41,43.36,"拉科鲁尼亚","A Coruña"],
      [-.58,44.84,"波尔多","Bordeaux"],[-1.55,47.22,"南特","Nantes"],
      [-12.3,45.4,"大西洋","Atlantic Ocean"]
    ]:[
      [-8.69,41.18,"马托西纽什","Matosinhos"],[-8.623,41.185,"帕拉纽什","Paranhos"],
      [-8.574,41.16,"坎帕尼扬","Campanhã"],[-8.612,41.15,"波尔图","Porto"],
      [-8.661,41.144,"杜罗河","Douro"],[-8.616,41.127,"加亚新城","Vila Nova de Gaia"],
      [-8.708,41.146,"大西洋","Atlantic"]
    ];
    function labels(ctx,size,zoom,say){
      ctx.textAlign="center";ctx.textBaseline="middle";ctx.lineJoin="round";
      ctx.strokeStyle="#fffdf2ee";ctx.lineWidth=7/zoom;
      const m=ctx.getTransform();
      for(const [lon,lat,zh,en] of places){
        const name=say(zh,en),py=(y(lat)-cy)*size/h;
        const anchor=(x(lon)-cx)*size/h;
        let px=anchor;
        const active=zh==="波尔图"||zh==="奥斯汀";
        ctx.font="600 "+(active?36:28)/zoom+"px sans-serif";
        if(original && active){
          const end=anchor-63/zoom;
          px=end-(ctx.measureText(name).width/2+9/zoom);
          ctx.save();ctx.beginPath();ctx.moveTo(anchor,py);ctx.lineTo(end,py);
          ctx.stroke();ctx.strokeStyle="#38474c";ctx.lineWidth=2.4/zoom;ctx.stroke();
          ctx.restore();
        }
        const pad=ctx.measureText(name).width*m.a/2+10;
        const xx=m.a*px+m.e,yy=m.d*py+m.f;
        if(xx<pad||xx>ctx.canvas.width-pad||yy<24||yy>ctx.canvas.height-24)continue;
        ctx.fillStyle=/河|洋|湖|湾|溪/.test(zh)?"#346883":"#233943";
        ctx.strokeText(name,px,py);ctx.fillText(name,px,py);
      }
    }
    return {map:{ratio:w/h,xs,ys,angle:0,flipRows:true,backdrop,labels},
      plain:{ratio:lon.length/lat.length,xs:axis(lon.length-1),ys:axis(lat.length-1)}};
  }
  return {load,prepare,geometry};
})();


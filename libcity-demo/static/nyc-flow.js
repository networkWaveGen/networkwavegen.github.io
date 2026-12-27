"use strict";

// NYCTAXI20140112_FLOW: the local converter retains unique timestamps only.
const nycFlow=(()=>{
  let calendar;
  async function load(source,day){
    if(!calendar)calendar=json("./static/"+source.folder+"/dates.json").catch(err=>{
      calendar=null;throw err;
    });
    const days=await calendar;
    const month=days.filter(d=>d.slice(0,7)===day.slice(0,7));
    if(!month.includes(day))throw Error("No flow data for "+day);
    const data=await nycTaxi.load(source,day,128,month);
    return {...data,days};
  }

  function calendarControls(root,select,days,say){
    const title=el("strong","",say("可回放日期","Available dates"));
    const bar=el("div","flow-months");
    const summary=el("span");
    title.append(summary);
    root.replaceChildren(title,bar);
    const buttons=[];
    for(let i=1;i<=12;i++){
      const month="2014-"+String(i).padStart(2,"0");
      const dates=days.filter(day=>day.startsWith(month));
      const name=say(i+" 月",["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][i-1]);
      const btn=el("button","",say(String(i),name));
      btn.type="button";
      btn.title=name+" · "+dates.length+say(" 天"," days");
      btn.setAttribute("aria-label",btn.title);
      btn.disabled=!dates.length;
      btn.style.setProperty("--days",dates.length/new Date(Date.UTC(2014,i,0)).getUTCDate()*100+"%");
      bar.append(btn);
      buttons.push(btn);
      if(!dates.length)continue;
      const group=el("optgroup");
      group.label=btn.title;
      for(const day of dates)group.append(new Option(day,day));
      select.append(group);
      btn.onclick=()=>{
        if(select.disabled)return;
        select.value=dates.find(day=>day.slice(8)===select.value.slice(8))||dates[0];
        select.dispatchEvent(new Event("change"));
      };
    }
    return day=>{
      const i=Number(day.slice(5,7))-1;
      buttons.forEach((b,k)=>b.setAttribute("aria-pressed",String(i===k)));
      summary.textContent=buttons[i].title;
    };
  }

  // Approximation only: fit both channel histograms to NYC trip locations
  // (kaggle.com/datasets/yasserh/uber-fares-dataset), 2014 fit, 2013 check.
  // Original rows run north to south, columns west to east. No .geo vertices.
  const image=new Image(),url="./static/assets/dataset-atlas/nyc-grid-10.webp";
  const x=lon=>(lon+180)*1024/360;
  const y=lat=>(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*512;
  const places=[
    [-73.981,40.764,"曼哈顿","Manhattan"],[-73.778,40.644,"肯尼迪机场","JFK Airport"],
    [-74.126,40.776,"新泽西州","New Jersey"],[-74.07,40.698,"泽西市","Jersey City"],
    [-73.836,40.735,"皇后区","Queens"],[-73.947,40.641,"布鲁克林","Brooklyn"],
    [-73.863,40.856,"布朗克斯","Bronx"],[-74.147,40.58,"斯塔滕岛","Staten Island"],
    [-73.988,40.552,"下纽约湾","Lower Bay"],[-73.763,40.853,"长岛海峡","Long Island Sound"]
  ];
  function geometry(){
    const lng=Array.from({length:9},(_,i)=>x(-74.258+i*.0699));
    const lat=Array.from({length:17},(_,i)=>y(40.9152-i*.0261));
    const w=lng[8]-lng[0],h=lat[16]-lat[0],cx=lng[0]+w/2,cy=lat[0]+h/2;
    const xs=lng.map(v=>(v-lng[0])/w),ys=lat.map(v=>(v-lat[0])/h);
    const axis=n=>Array.from({length:n+1},(_,i)=>(i+.5)/(n+1));
    const z=1.36;
    const city={zoom:z,x:z*(cx-x(-73.97))/w,y:z*(cy-y(40.732))/h};
    function backdrop(ctx,size){
      const f=size/h;
      if(image.naturalWidth)ctx.drawImage(image,(299-cx)*f,(382-cy)*f,6*f,5*f);
    }
    function labels(ctx,size,zoom,say){
      ctx.textAlign="center";ctx.textBaseline="middle";ctx.lineJoin="round";
      ctx.font="600 "+28/zoom+"px sans-serif";ctx.lineWidth=7/zoom;ctx.strokeStyle="#fffdf5ef";
      for(const [lon,lat,zh,en] of places){
        if(zoom<1.2 && zh==="肯尼迪机场")continue;
        const px=(x(lon)-cx)*size/h,py=(y(lat)-cy)*size/h;
        const m=ctx.getTransform(),xx=m.a*px+m.e,yy=m.d*py+m.f;
        const pad=ctx.measureText(say(zh,en)).width*m.a/2+10;
        if(xx<pad || xx+pad>ctx.canvas.width || yy<24 || yy>ctx.canvas.height-24)continue;
        ctx.fillStyle=/湾|峡/.test(zh)?"#406e81":"#34464a";
        ctx.strokeText(say(zh,en),px,py);ctx.fillText(say(zh,en),px,py);
      }
    }
    return {city,map:{ratio:w/h,xs,ys,angle:0,backdrop,labels},
      plain:{ratio:9/17,xs:axis(8),ys:axis(16)}};
  }
  return {load,calendarControls,geometry,image,url};
})();


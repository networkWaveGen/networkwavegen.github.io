"use strict";
// Each dataset has its own data cache; the New York datasets share the city basemap.
const placesAtlas = (() => {
  const cities = {
    tokyo: {
      city:["东京","Tokyo"], size:[11,6], home:[5.92,2.94,4.55], flowView:[5.94,2.8,3.55],
      heatScale:1.39, names:[
    [5.48,2.78,"新宿","Shinjuku"],[5.49,3.23,"涩谷","Shibuya"],[6.23,2.91,"东京站","Tokyo Sta."],
    [5.60,2.23,"池袋","Ikebukuro"],[6.34,2.46,"上野","Ueno"],[5.94,3.63,"品川","Shinagawa"],
    [6.80,3.76,"东京湾","Tokyo Bay"],[3.89,2.61,"吉祥寺","Kichijoji"],[6.31,2.67,"秋叶原","Akihabara"],
    [5.09,2.57,"中野","Nakano"],[6.14,3.12,"新桥","Shimbashi"],[5.71,1.56,"赤羽","Akabane"],
    [6.67,1.96,"北千住","Kita-Senju"],[5.44,5.01,"川崎","Kawasaki"]
  ]
    },
    nyc: {
      city:["纽约","New York"], size:[15,8], home:[7.58,4.83,5.28], flowView:[7.29,4.67,3.24],
      heatScale:1.13, names:[
        [7.21,4.34,"曼哈顿","Manhattan"],[7.62,5.92,"布鲁克林","Brooklyn"],
        [9,5.01,"皇后区","Queens"],[6.50,4.89,"泽西市","Jersey City"],
        [6.93,5.1,"金融区","Financial District"],[7.53,5,"威廉斯堡","Williamsburg"],
        [6.56,5.80,"纽约湾","New York Bay"],[8.43,3.01,"布朗克斯","The Bronx"],
        [7.92,4.23,"阿斯托里亚","Astoria"],[7.66,3.54,"哈莱姆","Harlem"],
        [6.68,4.56,"霍博肯","Hoboken"],[5.08,4.67,"纽瓦克","Newark"],
        [5.34,6.96,"史泰登岛","Staten Island"],[7.16,4.68,"联合广场","Union Square"],
        [7.69,4.55,"长岛市","Long Island City"],[7.22,5.33,"布鲁克林市中心","Downtown Brooklyn"],
        [8.97,4.32,"法拉盛","Flushing"],[9.52,2.03,"新罗谢尔","New Rochelle"]
      ]
    }
  };
  // Ten SERM venues lie south of the original NYC crop, on Staten Island.
  cities.serm={...cities.nyc,basemap:"nyc",size:[15,8.5],heatScale:1.21,
    semantic:true};
  cities.instagram={...cities.nyc,basemap:"nyc",size:[15,8.5],heatScale:1.62,keywords:true};
  const cache = new Map();
  function atlas({key}){
    if(!cache.has(key))cache.set(key,createPlacesAtlas(key,cities[key]));
    return cache.get(key);
  }
  return {
    thumbnail:source=>atlas(source).thumbnail(),
    detail:(source,info)=>atlas(source).detail(info)
  };
})();

// Positions are in z12 Web Mercator tiles relative to the basemap origin in the builder.
function createPlacesAtlas(key,{city,size:[cols,rows],home,flowView,heatScale,names,basemap=key,semantic=false,keywords=false}){
  const [cn,en]=city, stride=cols*4;
  const maxWidth=Math.min(cols,rows/.56)-.03;
  const say=(zh,en)=>document.documentElement.lang==="en"?en:zh;
  const fmt=n=>n.toLocaleString("en-US");
  const hours=Array.from({length:24},(_,i)=>i);
  const time=h=>String(h).padStart(2,"0")+":00";
  const grouped=semantic||keywords;
  const palette=["#596468","#3078a4","#db743a","#8263a4","#c05a78","#936047","#c39126","#3b926d","#7f8d93","#248e97"];
  const groups=()=>semantic?say(
    ["全部类别","交通出行","餐饮美食","购物服务","夜生活","办公及其他","高校","户外活动","住宅","艺术娱乐"],
    ["All types","Travel","Food","Shopping","Nightlife","Work & other","Colleges","Outdoors","Residence","Arts"]):say(["全部类别","交通出行","餐饮美食","购物消费","休闲娱乐","办公商务","教育文化","公园景点","其他"],
    ["All types","Transport","Food","Shopping","Leisure","Work","Education","Outdoors","Other"]);
  const zh={"Train Station":"火车站","Subway":"地铁站","Ramen / Noodle House":"拉面馆","Convenience Store":"便利店","Japanese Restaurant":"日料店","Bar":"酒吧","Food & Drink Shop":"食品饮料店","Electronics Store":"电子产品店","Mall":"购物中心","Café":"咖啡馆","Office":"办公室","Coffee Shop":"咖啡店","Bridge":"桥梁","Bus Station":"公交站","Road":"道路","Bookstore":"书店","Fast Food Restaurant":"快餐店","Park":"公园","Arcade":"游戏厅","College Academic Building":"大学教学楼","Building":"建筑","Government Building":"政府机构","Hobby Shop":"爱好用品店","Chinese Restaurant":"中餐厅","Miscellaneous Shop":"杂货店","Department Store":"百货商店","University":"大学","Gym / Fitness Center":"健身房","Other Great Outdoors":"其他户外场所","Medical Center":"医疗中心","Home (private)":"私人住宅","Italian Restaurant":"意大利餐厅","Light Rail":"轻轨站","Clothing Store":"服装店","Airport":"机场","Restaurant":"餐厅","Hotel":"酒店","Movie Theater":"电影院","Shrine":"神社","Temple":"寺庙","Museum":"博物馆","Library":"图书馆","Casino":"赌场","Music Venue":"音乐场馆","General Entertainment":"综合娱乐","Concert Hall":"音乐厅","Art Museum":"美术馆","Food":"食品","Sushi Restaurant":"寿司店","Tea Room":"茶室","City":"城市","Stadium":"体育场","Neighborhood":"街区","Garden":"花园","Scenic Lookout":"观景台","School":"学校","Art Gallery":"画廊","Castle":"城堡","Housing Development":"住宅区","Pizza Place":"披萨店","Bakery":"面包店","Gift Shop":"礼品店","Student Center":"学生活动中心","Post Office":"邮局","Bank":"银行","College & University":"高等院校","Toy / Game Store":"玩具游戏店","Video Game Store":"电子游戏店","Camera Store":"相机店","Food Truck":"餐车","Ice Cream Shop":"冰淇淋店","Beer Garden":"啤酒花园","Beer Bar":"啤酒吧","Nightlife Spot":"夜生活场所","Bowling Alley":"保龄球馆","Zoo":"动物园","Ferry":"渡轮","Historic Site":"历史遗迹","Beach":"海滩","River":"河流","High School":"高中","Other Nightlife":"其他夜生活","Event Space":"活动场地","Playground":"游乐场","Convention Center":"会议中心","Residential Building (Apartment / Condo)":"住宅楼"};
  Object.assign(zh,{
    "American Restaurant":"美式餐厅","Deli / Bodega":"熟食杂货店","Caffe":"咖啡馆","Drugstore / Pharmacy":"药店",
    "French Restaurant":"法式餐厅","Mexican Restaurant":"墨西哥餐厅","Sandwich Place":"三明治店","Burger Joint":"汉堡店",
    "Performing Arts Venue":"演艺场馆","Theater":"剧院","Diner":"美式小餐馆","Bagel Shop":"贝果店","Harbor / Marina":"港口码头",
    "Athletic & Sport":"运动场馆","Breakfast Spot":"早餐店","Market":"市场","Church":"教堂","Plaza":"广场",
    "Parking":"停车场","Salon / Barbershop":"理发店","Taxi":"出租车","Gas Station / Garage":"加油站与车库",
    "General College & University":"大学校园","General Travel":"旅行场所","Seafood Restaurant":"海鲜餐厅","Steakhouse":"牛排馆",
    "Pool":"游泳池","Dessert Shop":"甜品店","Food Truck":"餐车","Indian Restaurant":"印度餐厅","Thai Restaurant":"泰式餐厅",
    "Donut Shop":"甜甜圈店","Gastropub":"餐酒馆","College Stadium":"大学体育场","Arts & Entertainment":"艺术娱乐",
    "Professional & Other Places":"办公及其他场所","Furniture / Home Store":"家居店","BBQ Joint":"烧烤店","Train":"列车"
  });
  const catName=name=>say(zh[name]||name,name);
  const box=(cls,...kids)=>{const n=el("div",cls);n.append(...kids);return n;};
  const button=(txt,fn,cls="metr-btn")=>{const n=el("button",cls,txt);n.type="button";n.onclick=fn;return n;};
  const select=(name,options,fn)=>{
    const node=el("select","metr-select");node.setAttribute("aria-label",name);
    options.forEach((s,i)=>node.add(new Option(s,i)));node.onchange=()=>fn(+node.value);return node;
  };
  function credits(small){
    const c=box("risk-credit");
    for(const [text,url] of [["OpenFreeMap","https://openfreemap.org/"],["© OpenMapTiles","https://openmaptiles.org/"],["© OpenStreetMap","https://www.openstreetmap.org/copyright"]]){
      const n=el(small?"span":"a","",text);
      if(!small){n.href=url;n.target="_blank";n.rel="noopener noreferrer";}
      c.append(n);
    }
    return c;
  }
  const base=new Image();
  const south=rows===8.5?new Image():null;
  function loadBase(){
    const dir="./static/assets/dataset-atlas/";
    if(!base.src)base.src=dir+basemap+"-checkins.webp";
    if(south&&!south.src)south.src=dir+"serm-south.webp";
    return south?Promise.all([base.decode(),south.decode()]):base.decode();
  }
  let dataset;
  async function fetchData(){
    const res=await fetch(keywords?"./static/instagram-keywords.bin":"./static/"+key+"-checkins.bin?v=2");
    if(!res.ok)throw Error(en+" "+res.status);
    return new Response(res.body.pipeThrough(new DecompressionStream("gzip"))).json();
  }
  const area=i=>[i%stride/4+.125,Math.floor(i/stride)/4+.125];
  function areaName(i){
    const [x,y]=area(i);
    const nearest=names.map(([a,b,c,d])=>[Math.hypot(a-x,b-y),say(c,d)]).sort((a,b)=>a[0]-b[0])[0];
    return nearest[0]<.24?nearest[1]+say("附近"," area"):say("区域 ","Area ")+i;
  }
  const W=1000,H=560;
  function canvas(small){
    const n=el("canvas","poi-map");n.width=small?750:1800;n.height=n.width*H/W;return n;
  }
  function viewport(c,x=home[0],y=home[1],width=home[2]){
    const ctx=c.getContext("2d"),s=W/width;
    ctx.setTransform(c.width/W,0,0,c.height/H,0,0);
    const top=H/2-y*s,left=W/2-x*s,baseHeight=south?rows-.5:rows;
    ctx.drawImage(base,left,top,cols*s,baseHeight*s);
    if(south)ctx.drawImage(south,left,top+baseHeight*s,cols*s,.5*s);
    return {ctx,px:a=>W/2+(a-x)*s,py:b=>H/2+(b-y)*s,s};
  }
  function labels({ctx,px,py},small,obstacles=[],tools=null){
    const boxes=[];
    ctx.save();ctx.lineJoin="round";ctx.textAlign="center";ctx.textBaseline="middle";
    for(const [i,[x,y,cn,en]] of names.entries()){
      if(small&&i>5)break;
      const label=say(cn,en),u=px(x),v=py(y),dy=small?26:19;
      ctx.font="600 "+(small?29:18)+"px sans-serif";
      const r=ctx.measureText(label).width/2+6;
      if(u<5||u>W-5||v<5||v>H-5)continue;
      const candidates=[[u,v-dy]];
      if(obstacles.length){
        // Prefer a small offset to covering a node, arrowhead or route.
        for(const offset of [r+16,r+45,r+78]){
          candidates.push([u+offset,v],[u-offset,v]);
        }
        candidates.push([u,v+dy]);
      }
      const position=candidates.find(([a,b])=>a-r>=0&&a+r<=W&&b>=18&&b<=H-18
        &&(!tools||a+r<tools.x||b-dy>tools.y)
        &&!boxes.some(([x,y,w])=>Math.abs(y-b)<(small?45:30)&&Math.abs(x-a)<r+w)
        &&!obstacles.some(([x,y])=>Math.abs(y-b)<dy+3&&Math.abs(x-a)<r+10));
      if(!position)continue;
      const [a,b]=position;
      if(Math.abs(a-u)>r+18){
        // Keep a displaced label tied to its geographic anchor.
        const to=a-Math.sign(a-u)*r;
        ctx.beginPath();ctx.moveTo(u,v);ctx.lineTo(to,v);
        ctx.strokeStyle="#fffcf1de";ctx.lineWidth=3.5;ctx.stroke();
        ctx.strokeStyle="#334c53";ctx.lineWidth=1.3;ctx.stroke();
        ctx.beginPath();ctx.arc(u,v,2.5,0,2*Math.PI);ctx.fillStyle="#334c53";ctx.fill();
      }
      boxes.push([a,b,r]);
      ctx.lineWidth=small?6:4;ctx.strokeStyle="#fffdf4ef";ctx.fillStyle=i===6?"#40768b":"#344347";
      ctx.strokeText(label,a,b);ctx.fillText(label,a,b);
    }
    ctx.restore();
  }
  const field=document.createElement("canvas");
  field.width=W/2;field.height=H/2;
  const kernel=[];
  for(let y=-16;y<=16;y++)for(let x=-16;x<=16;x++){
    const v=Math.exp(-(x*x+y*y)/(basemap==="nyc"?23:31));
    if(v>.015)kernel.push([x,y,v]);
  }
  // Sum Gaussian contributions before colour mapping. Keep one scale across playback.
  function heat(v,dots){
    const {ctx,px,py}=v,w=field.width,h=field.height;
    const density=new Float32Array(w*h);
    for(let i=0;i<dots.length;i+=3){
      const a=Math.round(px(dots[i])/2),b=Math.round(py(dots[i+1])/2);
      if(a<-16||a>w+16||b<-16||b>h+16)continue;
      const n=dots[i+2];
      for(const [x,y,k] of kernel)if(a+x>=0&&a+x<w&&b+y>=0&&b+y<h)density[(b+y)*w+a+x]+=n*k;
    }
    const off=field.getContext("2d"),pic=off.createImageData(w,h),p=pic.data;
    const ramp=[[255,224,141,0],[255,205,90,56],[250,156,46,124],[235,83,26,187],[184,41,35,221],[117,22,43,245]];
    for(let i=0;i<density.length;i++){
      if(!density[i])continue;
      const t=Math.min(4.999,Math.log1p(density[i])/heatScale),j=Math.floor(t);
      for(let k=0;k<4;k++)p[i*4+k]=ramp[j][k]+(t-j)*(ramp[j+1][k]-ramp[j][k]);
    }
    off.putImageData(pic,0,0);ctx.drawImage(field,0,0,W,H);
  }
  function thumbnail(){
    const c=canvas(true),root=box("poi-mini",c,el("span","poi-stamp",say("18:00 · 签到热度","18:00 · Check-ins")),credits(true));
    Promise.all([loadBase(),json("./static/"+key+"-peak.json")]).then(([,dots])=>{
      const v=viewport(c);heat(v,dots);labels(v,true);c.dataset.ready="true";
    }).catch(()=>root.replaceChildren(el("span","muted",say("暂无预览","Preview unavailable"))));
    return root;
  }
  function detail(info){
    const panel=el("section","sheet metr-panel poi-panel"),chart=box("poi-charts");
    const guide=box("metr-note poi-guide");info.append(guide);
    function load(){
      panel.replaceChildren(el("span","muted",say("正在加载"+cn+"签到地图…","Loading "+en+" check-ins…")));
      if(!dataset)dataset=fetchData();
      Promise.all([loadBase(),dataset]).then(([,data])=>render(panel,chart,guide,data)).catch(e=>{
        console.error(e);dataset=null;panel.replaceChildren(button(say("加载失败，重试","Retry"),load));
      });
    }
    load();return {panel,chart};
  }
  function render(panel,chart,guide,data){
    const {places,cats,frames,users,routes,transfers}=data;
    let h=18,day=0,key=0,metric=0,mode=0,gap=1,timer,series,points,flow;
    let x=home[0],y=home[1],width=home[2],hits=[],drag,origin=-1;
    const family=keywords?[say("全部关键词","All keywords"),...cats.map(([word])=>word)]:groups();
    const venueName=id=>data.names[id].replace(/\b[a-z]/g,s=>s.toUpperCase())
      .replace(/\b(Nyc|Usa|Hq|Mta|Dumbo)\b/g,s=>s.toUpperCase());
    const group=c=>cats[c][1],name=c=>grouped?family[group(c)]:catName(cats[c][0]);
    const categoryKey=c=>grouped?group(c):c+family.length;
    const matches=c=>!key||group(c)===key||categoryKey(c)===key;
    const slots=k=>day===0?[k,k+24]:[k+(day-1)*24];
    const expand=button(say("放大地图","Enlarge"),enlarge,"metr-btn metr-enlarge");
    expand.append(icon("external"));
    const header=box("metr-head",box("",el("h2","",say(cn+"城市签到",en+" check-ins")),el("span","muted",say("当地时间 · 按小时汇总","Local time · Hourly"))),expand);
    const filters=select(say("日期范围","Day group"),say(["全部日期","工作日","周末"],["All days","Weekdays","Weekends"]),i=>{day=i;refresh();});
    const catsel=select(keywords?say("签到关键词","Keyword"):say("地点类别","Venue type"),family,i=>{key=i;refresh();});
    if(!grouped){
      const raw=el("optgroup");raw.label=say("原始类别","Original categories");
      cats.map((_,c)=>c).sort((a,b)=>name(a).localeCompare(name(b))).forEach(c=>raw.append(new Option(name(c),categoryKey(c))));
      catsel.append(raw);
    }else if(semantic){
      for(const [original,id] of cats)catsel.options[id].title=original;
      panel.classList.add("serm-panel");
      chart.classList.add("serm-charts");
    }
    const modes=say(["签到热力",keywords?"兴趣点关键词":"兴趣点分类","移动流向"],["Heatmap",keywords?"POI keywords":"Categories","Flows"]).map((s,i)=>button(s,()=>{
      if(i===2&&mode!==2&&width===home[2]){[x,y,width]=flowView;}
      if(mode===2&&i!==2&&width===flowView[2])reset();
      mode=i;origin=-1;paint();
    }));
    const toolbar=box("poi-bar",box("metr-choices",...modes),box("poi-filters",filters,catsel));
    const metrics=say(["签到次数","活跃用户","活跃地点"],["Check-ins","Users","Venues"]);
    const clock=el("strong","metr-time"),numbers=metrics.map(()=>el("strong"));
    const stats=box("poi-stats",clock,...numbers.map((n,i)=>box("",el("span","",metrics[i]),n)));
    const c=canvas(false),tip=box("poi-tip"),legend=box("poi-legend");
    c.setAttribute("aria-label",say(cn+"签到分布，拖动平移地图",en+" check-ins. Drag to pan."));
    tip.hidden=true;
    const reset=()=>{[x,y,width]=home;origin=-1;draw();};
    const plus=button("+",()=>zoom(.5)),minus=button("−",()=>zoom(2));
    plus.setAttribute("aria-label",say("放大","Zoom in"));minus.setAttribute("aria-label",say("缩小","Zoom out"));
    const tools=box("poi-tools",plus,minus,button(say("全域","All"),()=>{width=maxWidth;x=cols/2;y=rows/2;draw();}),button(say("复位","Reset"),reset));
    const stage=box("poi-stage",c,tools,tip);
    const presets=[8,12,18,22].map((k,i)=>button(say(["早间","午间","傍晚","夜间"],["Morning","Noon","Evening","Night"])[i],()=>seek(k)));
    const slider=el("input","metr-range");
    slider.type="range";slider.min=0;slider.max=23;slider.oninput=()=>seek(+slider.value);
    slider.setAttribute("aria-label",say("签到时段","Check-in hour"));
    const play=button("",()=>{
      if(timer)return stop();
      play.textContent=say("暂停","Pause");
      timer=setInterval(()=>{
        if(!panel.isConnected||byId("visualization").hidden||document.hidden)return stop();
        h=(h+1)%24;paint();
      },1000);
    },"metr-btn metr-play");
    const ruler=box("metr-ruler");
    for(const k of [0,6,12,18,23]){
      const mark=el("span",k&&k!==23?"metr-tick":"",time(k));
      if(mark.className)mark.style.left=100*k/23+"%";
      ruler.append(mark);
    }
    panel.replaceChildren(header,toolbar,stats,stage,box("poi-bar",legend,box("metr-choices",...presets)),
      box("metr-timeline",play,box("metr-track",slider,ruler)),credits(false));

    const plot=box("poi-plot"),bars=box("poi-bars"),rankhead=el("span","muted"),value=el("strong","poi-value");
    const tabs=metrics.map((s,i)=>button(s,()=>{metric=i;trend();}));
    const trendCard=el("section","sheet poi-trend"),top=el("section","sheet poi-top");
    trendCard.append(box("poi-bar",el("h2","",say("全天签到变化","Hourly activity")),value),box("metr-choices",...tabs),plot);
    top.append(box("poi-bar",el("h2","",keywords?say("高频签到关键词 TOP 10","Top 10 keywords"):say("热门地点类别","Top venue types")),rankhead),bars);
    chart.replaceChildren(box("poi-pair",trendCard,top));
    const sankey=el("section","sheet poi-sankey"),ribbons=box("poi-ribbons"),summary=el("span","muted");
    const duration=select(say("相邻签到间隔","Check-in gap"),[1,3,6].map(i=>say(i+" 小时内","Within "+i+" h")),i=>{gap=i;links();});
    duration.value=1;
    const flowTitle=keywords?say("兴趣点之间的签到转移","Check-ins between venues"):say("兴趣点类别转移","Venue transitions");
    const flowNote=keywords?say(
      "按后一次签到的时段和关键词筛选，展示同一用户在不同兴趣点之间最频繁的 10 组相邻签到。带宽表示转移次数，不代表实际路线或预测结果。",
      "Top 10 venue pairs across users' consecutive check-ins, filtered by arrival time and keyword. Width counts transitions, not routes or predictions."):
      say("按后一次签到的时段和类别筛选，同一用户相邻两次签到须为不同地点。色带宽度表示转移次数，不代表预测结果。",
      "Filtered by arrival hour and category. Bands count consecutive visits to different venues, not predictions.");
    sankey.append(box("poi-bar",el("h2","",flowTitle),duration),summary,ribbons,el("small","muted",flowNote));
    chart.append(sankey);
    if(keywords){
      chart.classList.add("ig-charts");
      panel.classList.add("ig-panel");
      top.append(el("small","muted",say(
        "按包含该词的签到条数排名，同一条内重复词只计一次。已过滤常见虚词、泛地名和平台标签。点击关键词联动查看。",
        "Ranked by check-ins mentioning each term, excluding stopwords and generic location and platform tags. Select a term to filter.")));
    }
    function stop(){clearInterval(timer);timer=null;play.textContent=say("播放","Play");}
    function seek(k){stop();h=k;paint();}
    function refresh(){
      stop();origin=-1;catsel.value=key;
      series=hours.map(k=>{
        const set=new Map(),byCat=Array(cats.length).fill(0);
        let sum=0;
        for(const t of slots(k)){
          const f=frames[t];
          // Channel 0 counts each visit once; keyword channels overlap.
          if(keywords){
            for(let j=0;j<f.length;j+=3){
              const id=f[j],word=f[j+1],n=f[j+2];
              if(word)byCat[word-1]+=n;
              if(word!==key)continue;
              set.set(id,(set.get(id)||0)+n);sum+=n;
            }
            continue;
          }
          for(let j=0;j<f.length;j+=2){
            const id=f[j],n=f[j+1],cat=places[id][2];
            if(grouped||key>=family.length||matches(cat))byCat[cat]+=n;
            if(!matches(cat))continue;
            set.set(id,(set.get(id)||0)+n);sum+=n;
          }
        }
        const userSlot=k+[48,0,24][day];
        return {set,byCat,stats:[sum,users[userSlot][key]||0,set.size]};
      });
      paint();
    }
    function paint(){
      const current=series[h];
      slider.value=h;clock.textContent=time(h);slider.setAttribute("aria-valuetext",time(h));
      numbers.forEach((n,i)=>n.textContent=fmt(current.stats[i]));
      modes.forEach((b,i)=>b.setAttribute("aria-pressed",i===mode));
      presets.forEach((b,i)=>b.setAttribute("aria-pressed",h===[8,12,18,22][i]));
      points=[];
      let mapped=0;
      for(const [id,n] of current.set){
        if(!places[id])continue;
        points.push(places[id][0],places[id][1],n);mapped+=n;
      }
      const texts=[
        say("颜色越深，该小时内的签到越密集。","Darker areas have more check-ins in this hour."),
        keywords?say("圆点大小表示当前时段的签到次数。# 标注全期配文中有代表性的词，并非地名。选词后显示匹配的地点名。",
          "Size shows visits this hour. # marks distinctive caption terms across all dates, not place names. Select a term to reveal venue names."):
        say("颜色表示类别，圆圈大小表示签到次数。点选聚合圆圈可放大查看。","Colour shows category and size shows visits. Select a cluster to zoom."),
        say("按约 2 公里网格汇总 3 小时内的连续签到，仅显示至少 3 次的跨区转移。点击起点查看去向，箭头不是实际路线。","Select an origin. Arrows show at least 3 transitions between ~2 km cells within 3 hours, not routes.")
      ];
      guide.replaceChildren(el("strong","",modes[mode].textContent),el("p","",texts[mode]),
        el("small","",keywords?say(
          "按纽约当地时间汇总。坐标取自数据包，可能与实际位置有偏差。本时段底图内有 "+fmt(mapped)+" 条签到。底图外的 519 个地点仅计入统计，不在地图上显示。",
          "New York local time. Dataset coordinates may differ from real locations. "+fmt(mapped)+" check-ins within map bounds this hour. 519 out-of-bounds venues are included in statistics only."):
          semantic?say(
          "按地点 ID 匹配，9,104 条未匹配的签到不参与图表。时间由转换文件的 UTC 时间戳换算为纽约当地时间。住宅仅显示区域汇总。",
          "9,104 unmatched check-ins are excluded. Converted UTC timestamps are shown in New York time. Residential venues are aggregated."):
          say("按"+cn+"当地时间汇总。用户和地点在每个时段内去重，住宅等敏感地点仅显示区域汇总。",en+" local time. Users and venues are unique per hour. Sensitive locations are aggregated.")));
      legend.replaceChildren();
      if(mode===0)legend.append(say("低","Low"),el("i","poi-gradient"),say("高","High"));
      if(mode===1&&keywords){
        legend.append(el("span","muted",key?say("匹配地点 · ","Matching venues · ")+family[key]:say("地点代表词 · 圆点越大，签到越多","Venue keywords · Size shows visits")));
        if(key)legend.append(button(say("清除筛选","Clear"),()=>{key=0;refresh();},"text-link"));
      }
      if(mode===1&&!keywords)family.slice(1).forEach((s,i)=>{
        const b=button(s,()=>{key=key===i+1?0:i+1;refresh();},"poi-family");
        b.style.setProperty("--tone",palette[i+1]);b.setAttribute("aria-pressed",key===i+1);
        legend.append(b);
      });
      if(mode===2){
        flow=new Map();
        for(const t of slots(h)){
          const f=routes[t];
          for(let i=0;i<f.length;i+=4){
            if(keywords?key!==f[i+2]:!matches(f[i+2]))continue;
            const k=f[i]*2048+f[i+1];flow.set(k,(flow.get(k)||0)+f[i+3]);
          }
        }
        legend.append(button(origin<0?say("视野内流向 · 前 18 条","Top 18 in view"):say("← 全部流向","← All flows"),()=>{origin=-1;paint();},"text-link"),
          el("span","muted",origin<0?say("按到达时间","By arrival"):areaName(origin)));
      }
      rankhead.textContent=time(h);
      const ranked=current.byCat.map((n,i)=>[n,i]).filter(([n])=>n).sort((a,b)=>b[0]-a[0]).slice(0,keywords?10:grouped?cats.length:7);

      bars.replaceChildren();
      const largest=Math.max(1,...ranked.map(([n])=>n));
      for(const [n,i] of ranked){
        const id=categoryKey(i);
        const b=button("",()=>{
          key=key===id?0:id;
          if(keywords){
            if(mode===2&&width===flowView[2])reset();
            mode=1;
          }
          refresh();
        },"poi-rank");
        b.title=cats[i][0];b.setAttribute("aria-pressed",key===id);
        const fill=el("i");fill.style.width=Math.max(1,100*n/largest)+"%";fill.style.background=keywords?(key===id?"#af542e":"#32787b"):palette[group(i)];
        b.append(el("span","",name(i)),box("",fill),el("strong","",fmt(n)));bars.append(b);
      }
      if(!ranked.length)bars.append(el("span","muted",say("该时段暂无签到","No visits in this hour")));
      draw();trend();links();
    }
    function dot(ctx,a,b,r,color){
      ctx.beginPath();ctx.arc(a,b,r,0,2*Math.PI);ctx.fillStyle=color;ctx.fill();
      ctx.strokeStyle="#fffdf8";ctx.lineWidth=1.6;ctx.stroke();
    }
    // Keep labels attached to real venue coordinates. A keyword's rank refers to
    // distinct check-ins mentioning it, never to repeated tokens within one post.
    function keywordMap({ctx,px,py}){
      const small=c.clientWidth<490, shown=[],taken=new Set(),hot=[];
      for(const [id,n] of series[h].set){
        if(!places[id])continue;
        const a=px(places[id][0]),b=py(places[id][1]);
        if(a<0||b<0||a>W||b>H)continue;
        hot.push({id,n,a,b});
      }
      hot.sort((a,b)=>b.n-a.n);
      const occupied=new Set(),cell=small?19:11;
      for(const p of hot){
        const k=Math.floor(p.a/cell)*100+Math.floor(p.b/cell);
        if(occupied.has(k))continue;
        occupied.add(k);
        const tags=data.tags[p.id],r=Math.min(14,2+Math.sqrt(p.n)*.3);
        const hit={...p,r,title:venueName(p.id),desc:fmt(p.n)+say(" 条签到"," check-ins")+
          (tags.length?" · "+tags.join(" / "):"")};
        hits.push(hit);
      }
      for(const p of hits.slice().reverse()){
        if(p.r<4){
          ctx.fillStyle="#1e737785";ctx.beginPath();ctx.arc(p.a,p.b,p.r,0,2*Math.PI);ctx.fill();
        }else dot(ctx,p.a,p.b,p.r,key?"#b45332e0":"#226e73df");
      }
      const size=small?27:18,height=size+13;
      ctx.save();ctx.font="600 "+size+"px sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";
      for(const p of hits){
        const word=key?venueName(p.id):data.tags[p.id][0];
        if(!word||taken.has(word))continue;
        const label=(key?"":"#")+(word.length>24?word.slice(0,23)+"…":word);
        const half=ctx.measureText(label).width/2+10;
        const {a,b}=p;
        const choices=[[a,b-p.r-height/2-6],[a+half+p.r+10,b],[a-half-p.r-10,b],[a,b+p.r+height/2+6]];
        const pos=choices.find(([u,v])=>u-half>6&&u+half<W-7&&v>height/2+6&&v<H-height/2-6
          &&!(u+half>W-(small?145:94)&&v<(small?390:280))
          &&!shown.some(q=>Math.abs(q.x-u)<q.half+half+10&&Math.abs(q.y-v)<height+10));
        if(!pos)continue;
        const [u,v]=pos;
        ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(u,v);ctx.strokeStyle="#24595a";ctx.lineWidth=1.8;ctx.stroke();
        ctx.fillStyle=key?"#833921ef":"#113d42f2";ctx.strokeStyle="#fff9ed";ctx.lineWidth=1.5;
        ctx.beginPath();ctx.roundRect(u-half,v-height/2,half*2,height,8);ctx.fill();ctx.stroke();
        ctx.fillStyle="#fffaf0";ctx.fillText(label,u,v+1);
        p.label={x:u,y:v,half,height};shown.push(p.label);taken.add(word);
        if(shown.length===(small?6:14))break;
      }
      ctx.restore();
    }

    function bubbles({ctx,px,py}){
      const bins=new Map(),size=width<.65?12:24;

      for(const [id,n] of series[h].set){
        if(!places[id])continue;
        const [lon,lat,cat]=places[id],a=px(lon),b=py(lat);
        if(a<0||a>W||b<0||b>H)continue;
        const k=Math.floor(a/size)*100+Math.floor(b/size);
        if(!bins.has(k))bins.set(k,{a:0,b:0,total:0,types:Array(family.length).fill(0),count:0,id,cat});
        const m=bins.get(k);m.a+=a*n;m.b+=b*n;m.total+=n;m.count++;
        m.types[group(cat)]+=n;
      }
      for(const m of [...bins.values()].sort((a,b)=>a.total-b.total)){
        const a=m.a/m.total,b=m.b/m.total,r=Math.min(22,3+Math.sqrt(m.total)*.66);
        const type=m.types.indexOf(Math.max(...m.types));
        dot(ctx,a,b,r,palette[type]+"e8");
        const privateCell=cats[m.cat][2];
        const visits=series.map(s=>s.set.get(m.id)||0);
        const peak=visits.indexOf(Math.max(...visits));
        const title=m.count>1?fmt(m.count)+say(" 个地点 · 以"," venues · ")+family[type]+say("为主",""):
          (privateCell?say("区域汇总","Area aggregate"):name(m.cat)+" #"+m.id);
        hits.push({a,b,r,title,desc:say("签到 ","Visits ")+fmt(m.total)+(m.count===1&&!privateCell?say(" · 高峰 "," · Peak ")+time(peak):""),cluster:m.count>1&&!privateCell});
      }
    }
    function arrows({ctx,px,py},obstacles){
      const inside=i=>{
        const [u,v]=area(i),a=px(u),b=py(v);
        return a>9&&a<W-9&&b>9&&b<H-9;
      };
      const order=[...flow].filter(([k,n])=>n>=3&&(origin<0||Math.floor(k/2048)===origin)
        &&inside(Math.floor(k/2048))&&inside(k%2048)).sort((a,b)=>b[1]-a[1]).slice(0,18);
      if(!order.length)return;
      const nodes=new Map();
      for(const [k,n] of order.reverse()){
        const from=Math.floor(k/2048),to=k%2048;
        const [a,b]=area(from),[q,r]=area(to),x1=px(a),y1=py(b),x2=px(q),y2=py(r);
        const dx=x2-x1,dy=y2-y1,cx=(x1+x2)/2-dy*.23,cy=(y1+y2)/2+dx*.23;
        const t=.72,u=1-t,vx=u*u*x1+2*u*t*cx+t*t*x2,vy=u*u*y1+2*u*t*cy+t*t*y2;
        const steps=Math.ceil(Math.hypot(dx,dy)/12);
        for(let j=0;j<=steps;j++){
          const a=j/steps,b=1-a;
          obstacles.push([b*b*x1+2*a*b*cx+a*a*x2,b*b*y1+2*a*b*cy+a*a*y2]);
        }
        const angle=Math.atan2(u*(cy-y1)+t*(y2-cy),u*(cx-x1)+t*(x2-cx));
        const weight=1+5*Math.sqrt(n/order.at(-1)[1]);
        ctx.lineWidth=weight;ctx.strokeStyle="#9e472ed6";ctx.beginPath();ctx.moveTo(x1,y1);
        ctx.quadraticCurveTo(cx,cy,x2,y2);ctx.stroke();
        ctx.save();ctx.translate(vx,vy);ctx.rotate(angle);ctx.fillStyle="#83351f";
        ctx.beginPath();ctx.moveTo(9,0);ctx.lineTo(-6,7);ctx.lineTo(-6,-7);ctx.closePath();ctx.fill();ctx.restore();
        hits.push({a:vx,b:vy,r:11,title:areaName(from)+" → "+areaName(to),desc:fmt(n)+say(" 次转移"," transitions"),from});
        nodes.set(from,[x1,y1]);nodes.set(to,[x2,y2]);
      }
      for(const [from,[a,b]] of nodes){
        const count=[...flow].filter(([k,n])=>Math.floor(k/2048)===from&&n>=3).reduce((s,[,n])=>s+n,0);
        dot(ctx,a,b,from===origin?11:7,count?"#246b73":"#d49350");
        hits.push({a,b,r:10,title:areaName(from),desc:count?say("出发 ","Departures ")+fmt(count):say("到达区域","Destination"),from:count?from:undefined});
      }
    }
    function draw(){
      tip.hidden=true;hits=[];
      const v=viewport(c,x,y,width);
      if(mode===0)heat(v,points);
      if(mode===1)keywords?keywordMap(v):bubbles(v);
      const obstacles=[];
      if(mode===2)arrows(v,obstacles);
      const scale=W/Math.max(c.clientWidth,1);
      if(!keywords||mode!==1)labels(v,c.clientWidth<490,obstacles,{
        x:tools.offsetLeft*scale-5,y:(tools.offsetTop+tools.offsetHeight)*scale+5
      });
      if(!points.length||mode===2&&!hits.length){
        const ctx=v.ctx;ctx.fillStyle="#fffdf5eb";ctx.fillRect(240,244,520,72);ctx.fillStyle="#344347";ctx.font="600 22px sans-serif";ctx.textAlign="center";
        ctx.fillText(mode===2?say("当前视野内没有达到 3 次的跨区转移","No flows of 3 or more in this view"):say("该时段没有签到","No visits in this hour"),500,287);
      }
      plus.disabled=width<=.2;minus.disabled=width>=maxWidth;
    }
    function zoom(by,a=W/2,b=H/2){
      const old=width;
      width=Math.min(maxWidth,Math.max(.2,by*width));
      x+=(a-W/2)*(old-width)/W;y+=(b-H/2)*(old-width)/W;
      x=Math.max(width/2,Math.min(cols-width/2,x));y=Math.max(width*.28,Math.min(rows-width*.28,y));
      draw();
    }
    function inspect(hit){
      tip.hidden=!hit;
      if(!hit)return;
      tip.replaceChildren(el("strong","",hit.title),el("span","",hit.desc));
      tip.style.left=Math.max(2,Math.min(stage.clientWidth-tip.offsetWidth-2,hit.a/W*stage.clientWidth-tip.offsetWidth/2))+"px";
      const top=hit.b/H*stage.clientHeight;
      tip.style.top=(top>tip.offsetHeight+20?top-tip.offsetHeight-15:top+15)+"px";
    }
    function pointer(e){
      const rect=c.getBoundingClientRect(),a=(e.clientX-rect.left)*W/rect.width,b=(e.clientY-rect.top)*H/rect.height;
      let hit=null,best=Infinity;
      for(const p of hits){
        if(p.label&&Math.abs(a-p.label.x)<=p.label.half&&Math.abs(b-p.label.y)<=p.label.height/2)return {a,b,hit:p};
        const dist=Math.hypot(p.a-a,p.b-b);
        if(dist<best&&dist<p.r+8){hit=p;best=dist;}
      }
      return {a,b,hit};
    }
    c.ondblclick=e=>{if(mode!==1){const {a,b}=pointer(e);zoom(.5,a,b);}};
    c.onpointerdown=e=>{
      if(e.button!==0)return;
      drag={...pointer(e),x,y};c.setPointerCapture(e.pointerId);
    };
    c.onpointermove=e=>{
      const {a,b,hit}=pointer(e);
      if(!drag){if(e.pointerType==="mouse")inspect(hit);return;}
      if(Math.hypot(a-drag.a,b-drag.b)>6)drag.moved=true;
      if(drag.moved){x=drag.x-(a-drag.a)*width/W;y=drag.y-(b-drag.b)*width/W;zoom(1);}
    };
    c.onpointerup=()=>{
      if(!drag)return;
      const {hit,moved}=drag;drag=null;
      if(moved)return;
      if(mode===2){origin=hit?.from===origin?-1:hit?.from??-1;paint();}
      if(mode===1&&hit?.cluster&&width>.2){
        x+=(hit.a-W/2)*width/W;y+=(hit.b-H/2)*width/W;zoom(.5);
      }else inspect(hit);
    };
    c.onpointercancel=()=>{drag=null;};c.onpointerleave=()=>inspect(null);
    function enlarge(){
      const open=panel.closest("dialog");
      if(open)return open.close();
      const modal=el("dialog","metr-modal poi-modal"),marker=document.createComment(en);
      modal.setAttribute("aria-label",header.textContent);
      panel.before(marker);byId("visualization").append(modal);modal.append(panel);
      expand.textContent=say("关闭","Close");
      const close=()=>modal.close();
      window.addEventListener("popstate",close);
      modal.onclose=()=>{
        window.removeEventListener("popstate",close);
        marker.replaceWith(panel);modal.remove();expand.replaceChildren(say("放大地图","Enlarge"),icon("external"));
        expand.focus({preventScroll:true});
      };
      modal.showModal();
    }
    function graph(root,w,H){
      const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");
      svg.setAttribute("viewBox","0 0 "+w+" "+H);
      root.replaceChildren(svg);
      return (tag,attrs,txt="",parent=svg)=>{
        const node=document.createElementNS(ns,tag);
        for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
        node.textContent=txt;parent.append(node);return node;
      };
    }
    const left=49,right=20;
    function trend(){
      const w=plot.clientWidth;
      if(!series||!w)return;
      const add=graph(plot,w,213);
      const a=series.map(d=>d.stats[metric]),peak=Math.max(1,...a),unit=10**Math.floor(Math.log10(peak));
      const ceiling=Math.ceil(peak/unit*2)*unit/2;
      const px=k=>left+k*(w-left-right)/23,py=v=>180-160*v/ceiling;
      tabs.forEach((b,i)=>b.setAttribute("aria-pressed",metric===i));
      value.textContent=time(h)+" · "+fmt(a[h]);
      for(let i=0;i<=4;i++){
        const v=ceiling*i/4;
        add("path",{d:"M"+left+" "+py(v)+"H"+px(23),stroke:"var(--line)","stroke-dasharray":"3 3"});
        add("text",{x:left-6,y:py(v)+4,"text-anchor":"end"},fmt(v));
      }
      for(const i of [0,6,12,18,23])add("text",{x:px(i),y:202,"text-anchor":"middle"},time(i));
      const d="M"+a.map((v,i)=>px(i)+","+py(v)).join("L");
      add("path",{d:d+"V180H"+left+"Z",fill:"#cf64291a"});
      add("path",{d,fill:"none",stroke:"var(--action-deep)","stroke-width":2.5,"stroke-linejoin":"round"});
      add("path",{d:"M"+px(h)+",12V180",stroke:"var(--action-deep)","stroke-dasharray":"4 3"});
      add("circle",{cx:px(h),cy:py(a[h]),r:5,stroke:"var(--sheet)","stroke-width":2,fill:"var(--action-deep)"});
      plot.setAttribute("aria-valuenow",h);plot.setAttribute("aria-valuetext",value.textContent);
    }
    plot.tabIndex=0;
    for(const [a,b] of Object.entries({role:"slider","aria-label":say("签到时段","Hour"),"aria-valuemin":0,"aria-valuemax":23}))plot.setAttribute(a,b);
    function scrub(e){
      const v=(e.clientX-plot.getBoundingClientRect().left-left)/(plot.clientWidth-left-right);
      seek(Math.max(0,Math.min(23,Math.round(23*v))));
    }
    plot.onpointerdown=e=>{plot.setPointerCapture(e.pointerId);scrub(e);};
    plot.onpointermove=e=>{if(plot.hasPointerCapture(e.pointerId))scrub(e);};
    plot.onkeydown=e=>{
      const k={ArrowLeft:h-1,ArrowRight:h+1,Home:0,End:23}[e.key];
      if(k!=null){e.preventDefault();seek(Math.max(0,Math.min(23,k)));}
    };
    function venueLinks(w){
      const [total,pairs]=transfers[h+[48,0,24][day]][key]?.[gap]||[0,[]];
      const displayed=pairs.reduce((sum,row)=>sum+row[2],0);
      const caption=time(h)+" · "+(key?family[key]+" · ":"")+
        say("图示 ","Shown ")+fmt(displayed)+" / "+fmt(total)+say(" 次转移"," transitions");
      summary.textContent=caption;
      if(!pairs.length){ribbons.replaceChildren(el("p","muted",say("此时段暂无匹配的转移","No matching transitions")));return;}
      const ids=side=>{
        const totals=new Map();
        for(const row of pairs)totals.set(row[side],(totals.get(row[side])||0)+row[2]);
        return [...totals.keys()].sort((a,b)=>totals.get(b)-totals.get(a));
      };
      const left=ids(0),right=ids(1),small=w<600;
      const maxRows=Math.max(left.length,right.length),H=Math.max(285,48+maxRows*(small?36:38));
      const add=graph(ribbons,w,H),side=Math.min(w*(small ? .31 : .28),270),a=side,b=w-side,mid=w*.5;
      const unit=(H-50-(maxRows-1)*21)/displayed;
      const colour=id=>palette[1+left.indexOf(id)%(palette.length-1)];
      function column(list,first){
        const x=first?a:b,sign=first?-1:1,anchor=first?"end":"start";
        add("text",{x:first?0:w,y:15,"text-anchor":first?"start":"end",class:"poi-axis"},first?say("上一次签到","From"):say("下一次签到","To"));
        const cursor=new Map(),padding=(H-50-displayed*unit)/Math.max(1,list.length-1);
        let y=35;
        for(const id of list){
          const relevant=pairs.filter(p=>p[first?0:1]===id),n=relevant.reduce((v,p)=>v+p[2],0);
          const thick=n*unit,description=venueName(id)+" · "+fmt(n);
          const bar=add("rect",{x:first?x-8:x,y,width:8,height:Math.max(1,thick),fill:first?colour(id):"#44777a",rx:2});
          const text=add("text",{x:x+sign*13,y:y+thick/2+4,"text-anchor":anchor},venueName(id));
          const num=small?null:add("text",{x:first?0:w,y:y+thick/2+4,"text-anchor":first?"start":"end",class:"poi-axis"},fmt(n));
          const available=side-16-(num?num.getComputedTextLength()+9:0);
          while(text.getComputedTextLength()>available&&text.textContent.length>2)
            text.textContent=text.textContent.slice(0,-2)+"…";
          for(const node of [bar,text]){
            add("title",{},description,node);
            node.onpointerenter=node.onclick=()=>summary.textContent=description;
            node.onpointerleave=()=>summary.textContent=caption;
          }
          cursor.set(id,y);y+=thick+padding;
        }
        return cursor;
      }
      const start=column(left,true),end=column(right,false);
      for(const [i,j,n] of pairs){
        const y=start.get(i),z=end.get(j),thick=n*unit;
        const d="M"+a+" "+y+"C"+mid+" "+y+" "+mid+" "+z+" "+b+" "+z+
          "v"+thick+"C"+mid+" "+(z+thick)+" "+mid+" "+(y+thick)+" "+a+" "+(y+thick)+"Z";
        const text=venueName(i)+" → "+venueName(j)+" · "+fmt(n)+say(" 次"," visits");
        const link=add("path",{d,fill:colour(i),class:"poi-link","aria-label":text});
        add("title",{},text,link);
        link.onpointerenter=link.onclick=()=>summary.textContent=text;
        link.onpointerleave=()=>summary.textContent=caption;
        start.set(i,y+thick);end.set(j,z+thick);
      }
    }

    function links(){
      const w=ribbons.clientWidth;
      if(!w||!series)return;
      if(keywords)return venueLinks(w);
      const mat=family.map(()=>family.map(()=>0)),out=family.map(()=>0),into=out.slice();
      let total=0;
      for(const t of slots(h)){
        const f=transfers[t];
        for(let j=0;j<f.length;j+=4){
          const bin=f[j],i=f[j+1],cat=f[j+2],n=f[j+3];
          if(bin>gap||!matches(cat))continue;
          const dest=group(cat);mat[i][dest]+=n;out[i]+=n;into[dest]+=n;total+=n;
        }
      }
      const title=time(h)+" · "+fmt(total)+say(" 次转移"," transitions");
      summary.textContent=title;
      if(!total){ribbons.replaceChildren(el("p","muted",say("暂无符合条件的转移","No matching transitions")));return;}
      const small=w<580,H=small?330:360,side=small?Math.min(grouped?86:74,w*(grouped ? .27 : .23)):grouped?138:123;
      const add=graph(ribbons,w,H),a=side,b=w-side,mid=w/2;
      const scale=(H-47-(family.length-2)*21)/total;
      function column(totals,x,first){
        const cursor=[],pad=(H-47-scale*total)/Math.max(1,totals.filter(Boolean).length-1);
        let top=34;
        add("text",{x:first?0:w,y:14,"text-anchor":first?"start":"end",class:"poi-axis"},first?say("上一次签到","From"):say("下一次签到","To"));
        totals.forEach((v,i)=>{
          if(!v)return;
          const size=v*scale;cursor[i]=top;
          const label=family[i]+(small?"":"  "+fmt(v));
          const mark=add("rect",{x:first?x-8:x,y:top,width:8,height:Math.max(size,1),rx:1.5,fill:palette[i]});
          add("title",{},family[i]+" · "+fmt(v),mark);
          const caption=add("text",{x:first?x-13:x+13,y:top+size/2+4,"text-anchor":first?"end":"start"},label);
          if(grouped){
            while(caption.getComputedTextLength()>side-15&&caption.textContent.length>2)
              caption.textContent=caption.textContent.slice(0,-2)+"…";
            add("title",{},family[i]+" · "+fmt(v),caption);
          }
          top+=size+pad;
        });
        return cursor;
      }
      const from=column(out,a,true),to=column(into,b,false);
      mat.forEach((row,i)=>row.forEach((n,j)=>{
        if(!n)return;
        const t=from[i],u=to[j],size=n*scale;
        const d="M"+a+" "+t+"C"+mid+" "+t+" "+mid+" "+u+" "+b+" "+u+
          "v"+size+"C"+mid+" "+(u+size)+" "+mid+" "+(t+size)+" "+a+" "+(t+size)+"Z";
        const text=family[i]+" → "+family[j]+" · "+fmt(n)+say(" 次"," transitions");
        const node=add("path",{d,fill:palette[i],class:"poi-link",stroke:palette[i],"stroke-width":.45,"aria-label":text});
        add("title",{},text,node);
        node.onpointerenter=node.onclick=()=>summary.textContent=text;
        node.onpointerleave=()=>summary.textContent=title;
        from[i]+=size;to[j]+=size;
      }));
    }
    new ResizeObserver(()=>{
      if(c.clientWidth && points)draw();
    }).observe(c);
    new ResizeObserver(trend).observe(plot);
    new ResizeObserver(links).observe(ribbons);
    refresh();
  }
  return {thumbnail,detail};
}

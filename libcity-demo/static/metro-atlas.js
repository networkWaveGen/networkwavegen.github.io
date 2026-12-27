"use strict";

// The route schematic is derived from the positive links in .rel, not a
// geographic basemap. Each timestamp denotes the start of a counting interval.
const metroAtlas = (() => {
  const cache = new Map();
  const say = (zh,en) => document.documentElement.lang === "en" ? en : zh;
  const fmt = n => n.toLocaleString("en-US");
  const W = 1000, H = 560;
  const svg = (tag, attrs = {}) => {
    const node = document.createElementNS("http://www.w3.org/2000/svg",tag);
    for (const [name,value] of Object.entries(attrs)) node.setAttribute(name,value);
    return node;
  };
  function button(label, action, cls = "") {
    const b = el("button","metr-btn ui-press "+cls,label);
    b.type = "button";
    b.onclick = action;
    return b;
  }
  function load(url, root, ready, small = false) {
    root.replaceChildren(el("p","muted",say("正在加载地铁客流…","Loading metro…")));
    if (!cache.has(url)) cache.set(url,json(url));
    cache.get(url).then(ready).catch(() => {
      cache.delete(url);
      root.replaceChildren(el("p","muted",say("地铁客流加载失败","Metro data unavailable")));
      if (!small) root.append(button(say("重试","Retry"),()=>load(url,root,ready)));
    });
  }

  // Match visual density across intervals, but always display raw counts.
  const useBeijingPlate = source=>source.art==="beijing-subway" && [10,15,30].includes(source.minutes);
  function bubbleRadius(value,mode,source) {
    const {minutes,bubbleScale=useBeijingPlate(source) ? .68 : 1}=source;
    return bubbleScale * Math.sqrt(14 + (mode === 0 ? .043 : .056)*value*(10/minutes));
  }

  // Beijing ends on the last interval start; Hangzhou also samples 23:30.
  // Keep intermediate ticks on the same 18-hour grid for both conventions.
  function tickIndices(count, divisions) {
    const step = Math.floor(count/divisions);
    return Array.from({length:divisions+1}, (_,i)=>i===divisions ? count-1 : i*step);
  }

  function stationLabel(data, id) {
    const name = data.names?.[id];
    return name ? name+" #"+id : say("站点 #","Station #")+id;
  }

  // HZMETRO, January 2019. Station 20 splits toward Linping and Xiasha.
  // Fengqi Road has two distinct observation IDs; join the outline, not the data.
  function hangzhouMap(surface,data,coords,small) {
    const colours={1:"#c83949",2:"#e6891d",4:"#24815e"};
    const members=coords.map(()=>new Set());
    const lineName=line=>say(line+" 号线","Line "+line);
    const text=(x,y,value,cls,anchor="middle")=>{
      const label=svg("text",{x,y,class:cls,"text-anchor":anchor,"dominant-baseline":"central"});
      label.textContent=value;
      surface.append(label);
      return label;
    };
    surface.append(svg("image",{href:"./static/assets/dataset-atlas/hangzhou-water.svg",width:W,height:H}));
    text(232,271,say("西 湖","West Lake"),"hz-water");
    text(336,399,say("钱 塘 江","Qiantang River"),"hz-water").setAttribute("transform","rotate(-13 336 399)");
    if(!small) text(413,538,say("湘 湖","Xiang Lake"),"hz-water hz-lake");

    const tracks=svg("g",{class:"hz-tracks"});
    for(const [line,ids] of data.routes){
      const d=ids.map((id,k)=>{
        members[id].add(line);
        const [x,y]=coords[id];
        const offset=(id===15||id===16) ? (line===4 ? 4 : -4) : 0;
        return (k?"L":"M")+x+" "+(y+offset);
      }).join("");
      tracks.append(svg("path",{d,stroke:colours[line],"data-line":line}));
    }
    surface.append(tracks);

    const hubs=new Set([5,10,15,16,46,51]);
    const rings=svg("g",{class:"hz-rings"});
    for(const id of hubs){
      if(id===51)continue;
      const [x,y]=coords[id];
      const r=small?16:14.8;
      const gap=id===10 ? coords[51][0]-x : 0;
      rings.append(svg("rect",{x:x-r,y:y-r,width:2*r+gap,height:2*r,rx:r,class:"hz-hub","data-hub":id}));
    }
    surface.append(rings);
    if(small)return;

    const original=coords.slice();
    const topology=svg("g",{class:"hz-topology",display:"none"});
    // Separate the two readings slightly in the raw view to reveal the four
    // additional interchange links that overlap in the schematic.
    const rawCoords=coords.slice();
    rawCoords[10]=[313,196];
    rawCoords[51]=[351,221];
    for(const [a,b] of data.edges){
      const [x1,y1]=rawCoords[a],[x2,y2]=rawCoords[b];
      topology.append(svg("line",{x1,y1,x2,y2}));
    }
    surface.append(topology);
    const termini=new Set([0,27,33,34,65,66]);
    const landmarks=new Set([4,7,9,11,13,19,22,24,31,39,45,49,54,58,68,72,75,77]);
    const offsets={
      N:[0,-22,"middle"],S:[0,22,"middle"],E:[18,0,"start"],W:[-18,0,"end"],
      NW:[-15,-25,"end"],NE:[17,-25,"start"],SW:[-17,23,"end"]
    };
    const adjustments={
      7:[6,-23,"middle"],9:[-17,-4,"end"],10:[19,-28,"start"],11:[18,-17,"start"],12:[-18,-36,"end"],13:[-10,-24,"end"],
      15:[-9,-26,"end"],18:[-9,-22,"middle"],19:[-7,-22,"middle"],21:[20,45,"middle"],22:[0,23,"middle"],24:[0,23,"middle"],
      27:[-19,0,"end"],31:[6,37,"start"],32:[0,-16,"middle"],
      49:[-21,23,"middle"],50:[24,-25,"middle"],52:[1,-26,"middle"],53:[-19,21,"end"],54:[-1,-24,"middle"],
      62:[0,-15,"middle"],64:[0,-15,"middle"],71:[-26,-21,"middle"],73:[-18,-10,"end"],75:[-17,8,"end"]
    };
    let fengqi;
    for(const [id,name] of data.names.entries()){
      if(id===51)continue;
      const [x,y]=coords[id];
      const hint=adjustments[id]||data.anchors[id];
      const [dx,dy,anchor]=offsets[hint]||hint;
      const major=hubs.has(id)||termini.has(id)||id===20;
      const group=major?"hz-major":landmarks.has(id)?"hz-place":"hz-detail";
      const label=text(x+dx,y+dy,name,"hz-label "+group,anchor);
      label.setAttribute("data-station",id);
      if(id===10)fengqi=label;
    }

    // Small route numbers beside the termini stay independent of bubble colour.
    const signs=svg("g",{class:"hz-signs","pointer-events":"none"});
    for(const [line,x,y] of [[1,490,517],[1,948,222],[1,912,67],[2,798,522],[2,27,88],[4,157,523]]){
      const sign=svg("g",{"data-line":line,transform:"translate("+x+" "+y+")"});
      sign.append(svg("rect",{x:-15,y:-12,width:30,height:24,rx:6,fill:colours[line]}));
      const number=svg("text",{"text-anchor":"middle","dominant-baseline":"central",fill:line===2?"#382203":"#fff"});
      number.textContent=line;
      sign.append(number);
      signs.append(sign);
    }
    surface.append(signs);

    const legend=el("div","hz-lines");
    legend.setAttribute("role","group");
    legend.setAttribute("aria-label",say("高亮线路","Highlight a line"));
    const caption=el("span","hz-caption");
    caption.setAttribute("aria-live","polite");
    let active=0,raw=false;
    function highlight(line){
      active=line;
      const count=members.filter(ids=>ids.has(line)).length;
      caption.textContent=raw?say("原始拓扑 · "+data.edges.length+" 条连接","Original · "+data.edges.length+" links"):
        line?lineName(line)+say(" · "+count+" 站"," · "+count+" stations"):say("2019 年 1 月 · 线路示意","Jan 2019 · Schematic");
      for(const b of legend.children)b.setAttribute("aria-pressed",String(+b.dataset.line===line));
      for(const group of [tracks,signs]){
        for(const node of group.children)node.classList.toggle("hz-muted",!!line && +node.dataset.line!==line);
      }
      for(const node of rings.children){
        const id=+node.dataset.hub;
        const shared=id===10 && members[51].has(line);
        node.classList.toggle("hz-muted",!!line && !members[id].has(line) && !shared);
      }
      // The shared label must select the active line’s own observation.
      fengqi.dataset.station=line===2?"51":"10";
      for(const node of surface.querySelectorAll("[data-station]")){
        node.classList.toggle("hz-muted",!!line && !members[node.dataset.station].has(line));
      }
      surface.classList.toggle("hz-focused",!!line);
    }
    for(const line of [1,2,4]){
      const b=button(lineName(line),()=>highlight(active===line?0:line),"hz-line");
      b.dataset.line=line;
      b.style.setProperty("--rail",colours[line]);
      b.title=lineName(line)+say(" · 点击高亮"," · Highlight");
      legend.append(b);
    }
    function setRaw(value){
      raw=value;
      highlight(0);
      for(const layer of [tracks,rings,signs])layer.style.display=raw?"none":"";
      topology.setAttribute("display",raw?"inline":"none");
      legend.hidden=raw;
      coords.splice(0,coords.length,...(raw?rawCoords:original));
      for(const dot of surface.querySelectorAll(".metro-dot")){
        const [cx,cy]=coords[dot.dataset.station];
        dot.setAttribute("cx",cx);
        dot.setAttribute("cy",cy);
      }
    }
    highlight(0);
    return {legend,caption,setRaw,reset:()=>highlight(0),
      reveal(id){if(active && id>=0 && !members[id].has(active))highlight(0);}
    };
  }


  // Shanghai: lines encode adjacency, circles always encode the current frame.
  function shanghaiMap(surface, data, coords, small) {
    const colours = {1:"#d63845",2:"#83b535",3:"#efb92a",4:"#68418d",5:"#9756a6",
      6:"#d94e80",7:"#ee812d",8:"#248dc4",9:"#69bada",10:"#b191cf",
      11:"#933d38",12:"#16836e",13:"#e78db0",16:"#62bab0"};
    const members = coords.map(()=>new Set());
    const tracks = svg("g",{class:"sh-tracks"});
    surface.append(svg("image",{href:"./static/assets/dataset-atlas/shanghai-water.svg",width:W,height:H}));
    for (const [a,b] of data.extraEdges) {
      tracks.append(svg("path",{d:"M"+coords[a]+"L"+coords[b],class:"sh-link"}));
    }
    // Parallel rails where two routes share a section; each station is drawn once.
    const shared = new Set([59,60,61,34,62,63,64,65,15,66]);
    for (const [line,ids] of data.routes) {
      const d = ids.map((id,i)=>{
        members[id].add(line);
        let [x,y] = coords[id];
        const dir = line===3 ? -1 : 1;
        if (shared.has(id)) {
          if ([59,60,61,34,62,63].includes(id)) x+=dir*2.8;
          if (![59,60,61,34].includes(id)) y+=dir*2.8;
        }
        if (line===12 || line===13) {
          if (id===37 || id===14) x+=line===12 ? -2.8 : 2.8;
        }
        return (i ? "L" : "M")+x+","+y;
      }).join("");
      tracks.append(svg("path",{d,stroke:colours[line],"data-line":line}));
    }
    surface.append(tracks);
    if (small) return;
    const label = (x,y,value,cls,anchor="middle")=>{
      const node=svg("text",{x,y,class:cls,"text-anchor":anchor,"dominant-baseline":"central"});
      node.textContent=value;
      surface.append(node);
      return node;
    };
    label(900,109,say("长 江","Yangtze"),"sh-water");
    label(127,208,say("苏州河","Suzhou Creek"),"sh-water");
    label(390,504,say("黄浦江","Huangpu"),"sh-water").setAttribute("transform","rotate(-18 390 504)");
    members.forEach((lines,i)=>{
      if (lines.size<2) return;
      const [cx,cy]=coords[i];
      surface.append(svg("circle",{cx,cy,r:7.9,class:"sh-hub","data-station":i}));
    });

    // Leave space for the rush-hour bubbles. Full names are also available
    // in the station dropdown and tooltips without crowding the centre.
    const places = [
      [0,-14,0,"end"],[4,0,38],[7,-14,-20,"end"],[12,0,-17],[15,-13,15,"end"],
      [27,0,21],[34,-15,18,"end"],[39,15,0,"start"],[41,-13,17,"end"],
      [44,15,19,"start"],[55,-8,23,"end"],[68,-15,-15,"end"],[106,15,40,"start"],
      [131,14,0,"start"],[158,14,0,"start"],[183,14,0,"start"],[257,14,-4,"start"],
      [287,0,21,"end"],[105,0,-20,"start"],[270,0,-21,"start"],[123,12,-10,"start"],
      [258,0,-20,"end"],[227,0,21,"end"],[130,15,0,"start"],
      [101,0,-14],[137,0,15],[174,-14,-13,"end"],[217,10,6,"start"],
      [223,12,7,"start"],[238,-12,0,"end"],[240,-12,0,"end"],[250,0,-14],
      [255,0,-15],[261,0,15],[272,0,-14],[283,0,-13],[191,0,-13],
      [193,0,14],[189,10,10,"start"],[187,12,12,"start"],[21,-5,15],
      [17,12,0,"start"],[73,0,15],[47,0,-14],[51,0,-14],[120,0,14],
      [162,0,14],[110,0,-15],[264,0,-14],[112,0,15],[201,3,-13],
      [170,-10,-14,"end"],[167,-10,-14,"end"],[148,10,-14,"start"],
      [146,10,15,"start"],[152,12,-14,"start"],[35,-10,-15,"end"]
    ];
    for (const [i,[id,dx,dy,anchor]] of places.entries()) {
      const [x,y]=coords[id];
      const node=label(x+dx,y+dy,data.names[id],i<18 ? "sh-label" : "sh-label sh-detail",anchor);
      node.setAttribute("data-station",id);
    }

    const legend=el("div","sh-lines");
    legend.setAttribute("role","group");
    legend.setAttribute("aria-label",say("高亮线路","Highlight line"));
    let active=0;
    function highlight(line) {
      active=line;
      for (const b of legend.children) b.setAttribute("aria-pressed",String(+b.dataset.line===line));
      for (const node of tracks.children) node.classList.toggle("sh-muted",!!line && +node.dataset.line!==line);
      for (const node of surface.querySelectorAll("[data-station]")) {
        node.classList.toggle("sh-muted",!!line && !members[node.dataset.station].has(line));
      }
    }
    for (const id of Object.keys(colours).map(Number)) {
      const b=button(String(id),()=>highlight(active===id ? 0 : id),"sh-line");
      b.dataset.line=id;
      b.title=say(id+" 号线 · 点击高亮","Line "+id+" · Highlight");
      b.setAttribute("aria-label",say(id+" 号线","Line "+id));
      b.setAttribute("aria-pressed","false");
      b.style.setProperty("--rail",colours[id]);
      legend.append(b);
    }
    return {legend,reset:()=>highlight(0)};
  }


  // All three Beijing intervals share the same underlay. Keep it in
  // map coordinates so the water and gate follow the station pan and zoom.
  function beijingBackdrop(surface, small) {
    const layer = svg("g",{"class":"bj-landmarks","pointer-events":"none"});
    layer.append(svg("image",{href:"./static/assets/dataset-atlas/beijing-water.svg",width:W,height:H}));
    surface.append(layer);
    if (small) return;
    const names = [
      [171,116,0,"昆明湖","Kunming Lake"],
      [114,299,69,"永定河","Yongding"],
      [924,142,14,"温榆河","Wenyu"],
      [889,303,0,"通惠河","Tonghui"]
    ];
    for (const [x,y,angle,zh,en] of names) {
      const label = svg("text",{x,y,"text-anchor":"middle",fill:"#588189",
        "font-size":15,"letter-spacing":1,transform:"rotate("+angle+" "+x+" "+y+")"});
      label.textContent=say(zh,en);
      layer.append(label);
    }
  }


  // Beijing datasets 15-17 share the same station order and connections. Original IDs are the array indices; coordinates use
  // the same 1000 x 560 plate as the landmark layer. No station names are assumed.
  // Historical reference: https://hisherry.com/yuedu/img/subway-bj.pdf
  const bjPlate = {
    points: [
      [24,258],[52,258],[80,258],[108,258],[139,258],[185,304],[212,304],[239,304],[307,304],[331,304], // 0
      [355,304],[380,304],[446,304],[480,304],[516,304],[546,304],[572,304],[631,304],[663,304],[695,304], // 10
      [751,304],[778,304],[805,304],[825,324],[845,344],[865,364],[885,384],[905,404],[925,424],[945,444], // 20
      [965,464],[965,485],[965,506],[965,527],[380,180],[380,237],[380,270],[380,340],[446,360],[485,360], // 30
      [524,360],[572,360],[611,360],[631,237],[631,208],[609,180],[572,180],[546,180],[520,180],[409,180], // 40
      [151,539],[178,539],[205,539],[232,539],[259,539],[286,539],[313,539],[340,539],[367,539],[394,539], // 50
      [421,539],[446,514],[446,480],[446,455],[446,435],[446,413],[446,390],[446,281],[446,260],[446,237], // 60
      [446,208],[355,180],[307,180],[280,180],[280,151],[280,120],[253,93],[226,66],[195,66],[164,66], // 70
      [133,66],[102,66],[909,539],[881,539],[853,539],[825,539],[797,539],[769,539],[741,539],[713,539], // 80
      [685,539],[657,539],[622,530],[597,505],[572,480],[572,456],[572,435],[572,413],[572,390],[572,270], // 90
      [572,237],[572,218],[572,199],[572,160],[572,140],[572,120],[572,100],[572,80],[572,62],[572,43], // 100
      [572,24],[595,13],[634,13],[673,13],[180,237],[239,237],[273,237],[307,237],[343,237],[483,237], // 110
      [520,237],[663,237],[695,237],[751,237],[775,237],[799,237],[823,237],[847,237],[871,237],[895,237], // 120
      [919,237],[943,237],[967,237],[967,214],[967,191],[967,168],[307,390],[342,390],[377,390],[412,390], // 130
      [478,390],[510,390],[542,390],[617,390],[661,390],[751,390],[779,390],[807,390],[833,416],[859,442], // 140
      [885,468],[911,494],[937,520],[520,209],[520,160],[520,140],[520,120],[520,100],[520,80],[498,80], // 150
      [476,80],[454,80],[432,80],[410,80],[389,58],[363,32],[338,32],[313,32],[288,32],[25,345], // 160
      [25,370],[25,395],[25,420],[25,445],[25,470],[50,495],[75,495],[100,495],[125,495],[150,495], // 170
      [174,495],[198,495],[220,495],[241,495],[250,470],[276,426],[307,412],[307,270],[230,120],[211,139], // 180
      [211,164],[211,209],[239,270],[239,362],[307,457],[330,480],[353,480],[376,480],[399,480],[422,480], // 190
      [478,480],[510,480],[542,480],[601,480],[630,480],[695,435],[695,370],[695,350],[695,327],[695,270], // 200
      [695,214],[695,191],[695,168],[695,145],[670,120],[631,120],[546,120],[474,120],[428,120],[382,120], // 210
      [336,120],[308,120],[255,120],[609,160],[609,142],[669,80],[628,39],[371,58],[353,58],[335,58], // 220
      [335,79],[335,100],[355,155],[97,470],[127,470],[157,470],[187,470],[217,470],[488,435],[530,435], // 230
      [625,435],[723,418],[751,214],[751,191],[751,168],[751,145],[751,122],[751,80],[773,58],[795,36], // 240
      [817,14],[410,100],[438,100],[483,100],[546,80],[620,80],[774,80],[797,80],[820,80],[843,80], // 250
      [866,80],[889,80],[912,80],[935,80],[958,80],[981,80],[309,53],[264,32],[240,32],[216,32], // 260
      [192,32],[168,32],[144,32],[120,32],[96,32],[72,32], // 270
    ],
    routes: [
      ["1","#c6323e",[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22]],
      ["2","#145797",[34,35,36,11,37,38,39,40,41,42,17,43,44,45,46,47,48,49,34]],
      ["4","#008c96",[61,62,63,64,65,66,38,12,67,68,69,70,34,71,72,73,74,75,76,77,78,79,80,81]],
      ["5","#b83a80",[94,95,96,97,98,41,16,99,100,101,102,46,103,104,105,106,107,108,109,110,111,112,113]],
      ["6","#b98a3d",[114,115,116,117,118,35,69,119,120,100,43,121,122,123,124,125,126,127,128,129,130,131,132,133,134,135]],
      ["7","#ef993c",[136,137,138,139,66,140,141,142,98,143,144,145,146,147,148,149,150,151,152]],
      ["8","#008865",[120,153,48,154,155,156,157,158,159,160,161,162,163,164,165,166,167,168]],
      ["9","#84ab32",[179,180,181,182,183,184,185,186,136,8,187,117,72]],
      ["10","#1799be",[222,188,189,190,191,115,192,7,193,185,194,195,196,197,198,199,62,200,201,202,94,203,204,205,206,207,208,19,209,122,210,211,212,213,214,215,105,216,156,217,218,219,220,221,75,222]],
      ["13","#e6ad1e",[34,232,220,231,230,229,228,227,164,110,226,225,215,224,223,45]],
      ["14","#d58386",[233,234,235,236,237,184,194]],
      ["14","#d58386",[64,238,239,96,240,205,241,145,20,123,242,243,244,245,246,247,248,249,250]],
      ["15","#755287",[251,252,253,158,254,107,255,225,247,256,257,258,259,260,261,262,263,264,265]],
      ["BT","#ae2942",[21,22,23,24,25,26,27,28,29,30,31,32,33]],
      ["DX","#008c96",[50,51,52,53,54,55,56,57,58,59,60,61]],
      ["YZ","#da408d",[82,83,84,85,86,87,88,89,90,91,92,93,94]],
      ["FS","#e5742b",[169,170,171,172,173,174,175,176,177,178,179]],
      ["CP","#d56aa3",[229,266,168,267,268,269,270,271,272,273,274,275]],
    ],
    branches: {"BT":["八通","Batong"],"DX":["大兴","Daxing"],"YZ":["亦庄","Yizhuang"],"FS":["房山","Fangshan"],"CP":["昌平","Changping"]},
    bends: {"164-110":[[538,58]],"215-224":[[609,120]],"37-38":[[400,360]],"42-17":[[631,340]],"229-266":[[330,53]],"184-185":[[250,452]],"185-186":[[290,412]],"204-205":[[650,480]],"205-241":[[706,435]],"225-215":[[669,100],[649,120]],"110-226":[[587,39]],"110-111":[[583,13]],"253-158":[[500,100]],"193-185":[[239,389]],"184-194":[[294,470]],"183-184":[[250,486]]},
    // Consecutive schematic pairs not present in the 315 undirected .rel links.
    // Dashed in the historical interpretation, absent in the original view.
    inferred: new Set(["98-41","41-16","16-99","102-46","46-103","118-35","35-69","69-119","120-100","100-43","43-121","139-66","66-140","142-98","98-143"])
  };

  function beijingLines(surface,coords,original,small) {
    const {points,routes,branches,bends,inferred}=bjPlate;
    const base=coords.slice();
    const layer=svg("g",{class:"bj10-lines"});
    const tracks=svg("g",{class:"bj10-rails"});
    const members=points.map(()=>new Set());
    const colours=new Map();
    const lineName=id=>branches[id] ? say(branches[id][0]+"线",branches[id][1]+" Line") : say(id+" 号线","Line "+id);
    original.style.display="none";
    coords.splice(0,coords.length,...points);
    surface.append(layer);
    layer.append(tracks);
    for (const [id,colour,stations] of routes) {
      colours.set(id,colour);
      const line=svg("g",{stroke:colour,"data-line":id});
      // Split only at inferred sections, so normal joins stay continuous.
      const paths=["",""];
      for(let i=0;i<stations.length;i++){
        const a=stations[i],b=stations[i+1];
        members[a].add(id);
        if(b==null) break;
        const pair=a+"-"+b;
        const category=Number(inferred.has(pair));
        const pointsOnEdge=[points[a],...(bends[pair]||[]),points[b]];
        paths[category]+="M"+pointsOnEdge.join("L");
      }
      if(paths[0]) line.append(svg("path",{d:paths[0]}));
      if(paths[1]) line.append(svg("path",{d:paths[1],class:"bj10-inferred"}));
      tracks.append(line);
    }
    const hubs=new Map();
    members.forEach((lines,id)=>{
      if(lines.size<2) return;
      const [cx,cy]=points[id];
      const hub=svg("circle",{cx,cy,r:8.1,class:"bj10-hub","data-station":id});
      layer.append(hub);
      hubs.set(id,hub);
    });
    if(small) return {hubs};
    const legend=el("div","bj10-key");
    legend.setAttribute("role","group");
    legend.setAttribute("aria-label",say("高亮线路","Highlight a line"));
    const caption=el("span","bj10-caption");
    caption.setAttribute("aria-live","polite");
    let active="", raw=false;
    function highlight(line){
      active=line;
      const count=line ? members.filter(ids=>ids.has(line)).length : 0;
      caption.textContent=raw ? say("原始拓扑 · 315 条连接","Original · 315 links") :
        line ? lineName(line)+say(" · "+count+" 站"," · "+count+" stations") :
        say("2016 年 3 月 · 线路示意","Mar 2016 · Schematic");
      for(const b of legend.children) b.setAttribute("aria-pressed",String(b.dataset.line===line));
      for(const track of tracks.children) track.classList.toggle("bj10-muted",!!line && track.dataset.line!==line);
      for(const node of surface.querySelectorAll("[data-station]"))
        node.classList.toggle("bj10-muted",!!line && !members[node.dataset.station].has(line));
    }
    for(const [id,colour] of colours){
      const b=button(branches[id] ? say(branches[id][0],id) : id,()=>highlight(active===id?"":id),"bj10-line");
      b.dataset.line=id;
      b.setAttribute("aria-pressed","false");
      b.setAttribute("aria-label",lineName(id));
      b.title=lineName(id)+say(" · 点击高亮"," · Highlight");
      b.style.setProperty("--rail",colour);
      legend.append(b);
    }
    function setRaw(value) {
      raw=value;
      highlight("");
      original.style.display=raw?"":"none";
      layer.style.display=raw?"none":"";
      legend.hidden=raw;
      coords.splice(0,coords.length,...(raw?base:points));
      for(const dot of surface.querySelectorAll(".metro-dot")){
        const [cx,cy]=coords[dot.dataset.station];
        dot.setAttribute("cx",cx);
        dot.setAttribute("cy",cy);
      }
    }
    highlight("");
    return {legend,setRaw,hubs,caption,reset:()=>highlight(""),
      names:id=>raw?"":[...members[id]].map(lineName).join(" / "),
      reveal(id){ if(active && id>=0 && !members[id].has(active)) highlight(""); }
    };
  }


  function diagram(data, small, source) {
    const view = el("div","metro-view");
    const map = svg("svg",{viewBox:"0 0 1000 560",class:"metro-network","aria-hidden":"true"});
    const surface = svg("g");
    map.append(surface);
    view.append(map);
    const coords = data.positions.map(([x,y])=>[x*20,y*20]);
    let lines;
    if (data.city==="shanghai") {
      map.classList.add("sh-network");
      lines=shanghaiMap(surface,data,coords,small);
    } else if (data.routes) {
      map.classList.add("hz-network");
      lines=hangzhouMap(surface,data,coords,small);
    } else {
      if (source.art==="beijing-subway") beijingBackdrop(surface,small);
      const paths = data.paths.map(path => "M" + path.map(([x,y])=>x*20+","+y*20).join("L")).join("");
      const original=svg("path",{d:paths,class:"metro-rails"});
      surface.append(original);
      if(useBeijingPlate(source)){
        map.classList.add("bj10-network");
        lines=beijingLines(surface,coords,original,small);
      }
    }
    const marks = coords.map(([cx,cy],i) => {
      const dot = svg("circle",{cx,cy,"data-station":i,class:"metro-dot"});
      surface.append(dot);
      return dot;
    });
    let previous = -1;
    const interpolator = (from,to,k) => from.map((v,i)=>Math.round(v+(to[i]-v)*k)).join(",");
    const neutral=[135,150,155], blue=[17,102,177], orange=[220,94,24];
    function paint(t, mode, zoom, selected) {
      if (previous >= 0) marks[previous].removeAttribute("data-selected");
      data.flows[t].forEach(([a,b],i) => {
        const total = a+b, net = a-b;
        const value = [total,a,b,Math.abs(net)][mode];
        const difference = total ? net/total : 0;
        const tint = mode===1 ? 1 : mode===2 ? -1 : mode===3 ? Math.sign(net) : difference;
        const strength = Math.abs(tint)<=.1 ? 0 : .34+.66*Math.abs(tint);
        const color = interpolator(neutral,tint>0 ? blue : orange,strength);
        const dot = marks[i];
        const r = bubbleRadius(value,mode,source);
        const radius=r*(small ? 1.15 : 1)/Math.sqrt(zoom);
        dot.setAttribute("r",radius.toFixed(2));
        lines?.hubs?.get(i)?.setAttribute("r",Math.max(7.6/Math.sqrt(zoom),radius+1.8/Math.sqrt(zoom)).toFixed(2));
        dot.setAttribute("fill",value ? "rgb("+color+")" : "#fffdf9");
        dot.classList.toggle("is-empty",!value);
      });
      if (selected >= 0) {
        marks[selected].setAttribute("data-selected","");
        surface.append(marks[selected]);
      }
      previous = selected;
    }
    return {view,map,surface,coords,paint,lines};
  }

  function thumbnail(source) {
    const root = el("div","metro-mini");
    load(source.url,root,data=>{
      const graph = diagram(data,true,source);
      const t = data.ticks.indexOf("08:00");
      graph.paint(t,0,1,-1);
      const key = el("div","metro-mini-key");
      key.append(el("span","",data.date+" · "+data.ticks[t]),
        el("span","metro-in",say("进站","In")), el("span","metro-out",say("出站","Out")));
      root.replaceChildren(graph.view,key);
    },true);
    return root;
  }

  // A single cursor drives both the chart and the bubbles. Redraw the lines
  // only when the scope or the available width changes.
  function trends(root, data, seek, clear, labels={}) {
    const head=el("div","metro-chart-head");
    const title=el("h2"), scope=button(labels.back || say("返回全网","All stations"),clear,"metro-return");
    const values=el("div","metro-chart-values");
    const time=el("strong"), incoming=el("span","metro-in"), outgoing=el("span","metro-out");
    values.append(time,incoming,outgoing);
    head.append(title,scope,values);
    const plot=svg("svg",{class:"metro-plot",role:"slider",tabindex:0,
      "aria-label":labels.seek || say("拖动选择客流时刻","Choose ridership time"),"aria-valuemin":0,"aria-valuemax":data.ticks.length-1});
    root.replaceChildren(head,plot);
    let station=-2, index=0, width=0, series, labelX, valueY, cursor, circles;
    function build() {
      width=plot.clientWidth || 1000;
      const height=width<520 ? 176 : 200;
      const pad=width<520 ? 48 : 68, right=24, bottom=height-30;
      plot.setAttribute("viewBox","0 0 "+width+" "+height);
      plot.replaceChildren();
      const max=Math.max(...series.flat(),1);
      const magnitude=10**Math.floor(Math.log10(max));
      const top=Math.ceil(max*2/magnitude)*magnitude/2;
      labelX=i=>pad+i*(width-pad-right)/(series.length-1);
      valueY=v=>bottom-v*(bottom-15)/top;
      function label(x,y,word,anchor) {
        const node=svg("text",{x,y,"text-anchor":anchor});
        node.textContent=word;
        plot.append(node);
      }
      for(let i=0;i<=4;i++) {
        const v=top*i/4, y=valueY(v);
        plot.append(svg("path",{d:"M"+pad+" "+y+"H"+(width-right),class:"metro-grid"}));
        label(pad-9,y+4,fmt(Math.round(v)),"end");
      }
      const ticks = tickIndices(data.ticks.length, width<520 ? 3 : 6);
      for (const i of ticks) label(labelX(i),height-7,data.ticks[i],"middle");
      for (const k of [0,1]) {
        const d=series.map((pair,i)=>(i?"L":"M")+labelX(i)+" "+valueY(pair[k])).join("");
        plot.append(svg("path",{d,class:"metro-line "+(k?"out":"in")}));
      }
      cursor=svg("g",{"pointer-events":"none"});
      cursor.append(svg("line",{x1:0,x2:0,y1:9,y2:bottom,class:"metro-cursor"}));
      circles=["in","out"].map(cls=>svg("circle",{cx:0,r:5,class:"metro-handle "+cls}));
      cursor.append(...circles);
      plot.append(cursor);
    }
    function update(t, id, sample=data) {
      if (data!==sample) { data=sample; station=-2; }
      index=t;
      if (station!==id || plot.clientWidth!==width) {
        station=id;
        series=id<0 ? data.totals : data.flows.map(frame=>frame[id]);
        const name=labels.name ? labels.name(id) : id<0 ? say("全网","Network") : stationLabel(data,id);
        title.textContent=name+(labels.suffix || say(" · 全天客流变化"," · Daily ridership"));
        scope.hidden=id<0;
        build();
      }
      const [a,b]=series[t];
      time.textContent=data.ticks[t];
      incoming.textContent=(labels.incoming || say("进站 ","Entries "))+fmt(a);
      outgoing.textContent=(labels.outgoing || say("出站 ","Exits "))+fmt(b);
      plot.setAttribute("aria-valuenow",t);
      plot.setAttribute("aria-valuetext",[time,incoming,outgoing].map(v=>v.textContent).join(", "));
      cursor.setAttribute("transform","translate("+labelX(t)+" 0)");
      circles.forEach((c,i)=>c.setAttribute("cy",valueY(series[t][i])));
    }
    const resize=new ResizeObserver(()=>{
      if (plot.clientWidth && plot.clientWidth!==width && station>=-1) update(index,station);
    });
    resize.observe(plot);
    function drag(e) {
      const px=e.clientX-plot.getBoundingClientRect().left;
      seek(Math.max(0,Math.min(data.ticks.length-1,Math.round((px-labelX(0))/(labelX(1)-labelX(0))))));
    }
    plot.onpointerdown=e=>{ if (e.button===0) { plot.setPointerCapture(e.pointerId); drag(e); } };
    plot.onpointermove=e=>{ if(plot.hasPointerCapture(e.pointerId)) drag(e); };
    plot.onkeydown=e=>{
      const to={ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:data.ticks.length-1}[e.key];
      if(to!==undefined) { e.preventDefault(); seek(Math.min(data.ticks.length-1,Math.max(0,to))); }
    };
    return update;
  }
  function render(panel, chart, legend, data, source) {
    const {minutes, title}=source;
    const graph=diagram(data,false,source);
    const {view,map,surface,coords}=graph;
    let t=data.ticks.indexOf("08:00"), mode=0, station=-1, hover=-1, timer=null;
    let scale=1, x=0, y=0, drag;
    const header=el("div","metr-head"), name=el("div");
    const expand=button(say("放大线网","Enlarge"),toggleSize,"metr-enlarge");
    expand.append(icon("external"));
    name.append(el("h2","",say(...title)),el("span","muted",data.date+say(" · 历史回放"," · Replay")));
    header.append(name,expand);
    const presets=el("div","metr-presets"), hour=el("div","metr-hour");
    const clock=el("strong","metr-time"), incoming=el("span","metro-in"), outgoing=el("span","metro-out");
    hour.append(clock,incoming,outgoing);
    const choices=el("div","metr-choices");
    const times=["08:00","12:00","18:00"];
    const shortcuts=[say("早高峰","Morning"),say("午间","Midday"),say("晚高峰","Evening")].map((label,i)=>{
      const b=button(label,()=>seek(data.ticks.indexOf(times[i])));
      b.title=times[i];
      return b;
    });
    choices.append(...shortcuts);
    presets.append(hour,choices);
    const modes=el("div","metro-modes");
    modes.setAttribute("role","group");
    modes.setAttribute("aria-label",say("客流指标","Ridership metric"));
    const switches=[say("综合客流","Overview"),say("进站","Entries"),say("出站","Exits"),say("净流入","Net flow")].map((label,i)=>
      button(label,()=>{mode=i; describe(); update();}));
    modes.append(...switches);
    const tip=el("div","metr-tip metro-tip");
    tip.hidden=true;
    view.append(tip);
    const controls=el("div","metro-tools");
    const plus=button("+",()=>zoom(2)), minus=button("−",()=>zoom(.5));
    plus.setAttribute("aria-label",say("放大","Zoom in"));
    minus.setAttribute("aria-label",say("缩小","Zoom out"));
    controls.append(plus,minus,button(say("复位","Reset"),()=>choose(-1)));
    const tools=el("div","metro-toolbar");
    tools.append(modes,controls);
    let raw=false;
    if(graph.lines?.setRaw){
      const style=el("div","metro-modes bj10-switch");
      style.setAttribute("role","group");
      style.setAttribute("aria-label",say("线网视图","Network view"));
      const views=[say("分色线路","Lines"),say("原始拓扑","Topology")].map((text,i)=>{
        const b=button(text,()=>{
          if(raw===Boolean(i)) return;
          raw=Boolean(i);
          views.forEach((v,j)=>v.setAttribute("aria-pressed",String(i===j)));
          graph.lines.setRaw(raw);
          scale=1; hover=-1; move(0,0);
          describe(); update();
        });
        b.setAttribute("aria-pressed",String(i===0));
        return b;
      });
      style.append(...views);
      controls.before(style);
    }
    const timeline=el("div","metr-timeline"), track=el("div","metr-track");
    const slider=el("input","metr-range");
    slider.type="range"; slider.min=0; slider.max=data.ticks.length-1;
    slider.setAttribute("aria-label",say("回放时间","Replay time"));
    slider.oninput=()=>seek(+slider.value);
    const ruler=el("div","metr-ruler");
    for (const i of tickIndices(data.ticks.length,4)) {
      const mark=el("span","",data.ticks[i]);
      if (i>0 && i<data.ticks.length-1) {
        mark.className="metr-tick";
        mark.style.left=100*i/(data.ticks.length-1)+"%";
      }
      ruler.append(mark);
    }
    track.append(slider,ruler);
    const play=button("",()=>{
      if (timer) return stop();
      play.textContent=say("暂停","Pause");
      timer=setInterval(()=>{
        if (!panel.isConnected || byId("visualization").hidden || document.hidden) return stop();
        t=(t+1)%data.ticks.length;
        update();
      },480);
    },"metr-play");
    timeline.append(play,track);
    const select=el("select","metr-select");
    select.setAttribute("aria-label",say("选择站点","Select station"));
    select.add(new Option(say("全网 · "+coords.length+" 站","Network · "+coords.length+" stations"),"-1"));
    coords.forEach((_,i)=>select.add(new Option(stationLabel(data,i),i)));
    select.onchange=()=>choose(+select.value);
    const footer=el("div","metr-foot");
    footer.append(select);
    if(graph.lines?.setRaw) footer.classList.add("bj10-foot");
    if (graph.lines) footer.append(graph.lines.legend);
    const scope=el("div","metro-scope");
    const key=el("div","metro-key");
    scope.append(key,el("span","",data.city==="shanghai" ? say("2016 年 7 月 · 线网示意","Jul 2016 · Schematic") : data.routes ? say("2019 年 1 月 · 线网示意","Jan 2019 · Schematic") : say("站点拓扑示意","Network schematic")));
    if(graph.lines?.caption) scope.lastChild.replaceWith(graph.lines.caption);
    const stage=el("div","metro-stage");
    stage.append(view,scope);
    panel.replaceChildren(header,presets,tools,stage,timeline,footer);
    const plot=trends(chart,data,seek,()=>choose(-1));

    function describe() {
      switches.forEach((b,i)=>b.setAttribute("aria-pressed",String(i===mode)));
      const labels=[
        [say("进站为主","More entries"),say("出站为主","More exits"),say("均衡","Balanced")],
        [say("进站人次","Entries"),null,null],
        [null,say("出站人次","Exits"),null],
        [say("净进站","Net entries"),say("净出站","Net exits"),null]
      ][mode];
      key.replaceChildren();
      labels.forEach((label,i)=>{ if (label) key.append(el("span",["metro-in","metro-out","metro-even"][i],label)); });
      const explanations=[
        say("气泡越大，进出站总人次越多。进出站人数之差不超过总量的 10% 时显示为灰色。",
          "Bubble size shows entries plus exits. Gray indicates a difference within 10% of total flow."),
        say("蓝色气泡表示进站人次，气泡越大，进站人数越多。","Larger blue bubbles show more entries."),
        say("橙色气泡表示出站人次，气泡越大，出站人数越多。","Larger orange bubbles show more exits."),
        say("净流入为进站减出站。气泡越大，进出站差额越大。","Net flow is entries minus exits. Size indicates the absolute difference.")
      ];
      const sizes=el("div","metro-sizes");
      const sizeLabel=el("strong","",say("客流量 · 人次 / "+minutes+" 分钟","Passengers per "+minutes+" minutes"));
      for (const count of [100,1000,3000]) {
        const item=el("span"), circle=el("i");
        circle.style.width=(2*bubbleRadius(count,mode,source))+"px";
        item.append(circle,fmt(count));
        sizes.append(item);
      }
      legend.replaceChildren(sizeLabel,sizes,el("p","metro-explain",explanations[mode]),
        el("small","",graph.lines?.setRaw ? (raw ? say(
          "仅显示数据集中的站点连接。切换至分色线路，可按线路高亮。","Only the dataset’s own links are shown. Switch to Lines to highlight a service."
        ) : map.classList.contains("hz-network") ? say(
          "点击线路高亮，放大可查看全部站名。外圈表示换乘站，凤起路的两个编号分别计数。站名按同期站序推定。",
          "Highlight a line or zoom for names. Rings indicate transfers. The two Fengqi Road IDs are counted separately. Names are inferred."
        ) : say(
          "点击下方线路高亮。外圈标记换乘站。线路按同期站序推定，虚线表示原数据中没有的连接。","Select a line to highlight it. Rings mark transfers. Routes are inferred; dashes show links absent from the source."
        )) : data.city==="shanghai" ? say(
          "点击线路编号高亮线路。站名按同期线网推定，虚线表示额外的相邻关系。仅展示数据覆盖范围，非完整运营图。",
          "Select a line to highlight it. Names are inferred; dashed links show additional adjacency. Not a complete service map."
        ) : say("连线表示站点相邻关系，不代表地理位置。点击站点查看全天变化。","Connections show adjacency, not geography. Select a station for its daily profile.")));
    }
    function inspect() {
      const id=hover>=0?hover:station;
      tip.hidden=true;
      if (id<0) return;
      const cx=coords[id][0]*scale+x, cy=coords[id][1]*scale+y;
      if (cx<0 || cy<0 || cx>W || cy>H) return;
      const [a,b]=data.flows[t][id];
      tip.replaceChildren(el("strong","",stationLabel(data,id)+" · "+data.ticks[t]),
        el("span","",say("进站 ","In ")+fmt(a)+say("  ·  出站 ","  ·  Out ")+fmt(b)),
        el("span","",say("净流入 ","Net ")+(a>b?"+":"")+fmt(a-b)));
      if (graph.lines?.names && !raw) {
        tip.firstChild.after(el("span","",graph.lines.names(id)));
      } else if (data.routes) {
        const lines=new Set(data.routes.filter(([,ids])=>ids.includes(id)).map(([line])=>line));
        const routes=[...lines].map(n=>say(n+" 号线","Line "+n)).join(" / ");
        tip.firstChild.after(el("span","",routes));
      }
      tip.hidden=false;
      tip.style.left=Math.max(3,Math.min(view.clientWidth-tip.offsetWidth-3,cx/W*view.clientWidth-tip.offsetWidth/2))+"px";
      const top=cy/H*view.clientHeight;
      tip.style.top=Math.max(2,Math.min(view.clientHeight-tip.offsetHeight-2,top>tip.offsetHeight+18?top-tip.offsetHeight-18:top+18))+"px";
    }
    function move(left,top) {
      x=Math.max(W*(1-scale),Math.min(0,left));
      y=Math.max(H*(1-scale),Math.min(0,top));
      surface.setAttribute("transform","translate("+x+" "+y+") scale("+scale+")");
      map.classList.toggle("is-zoomed",scale>1);
      plus.disabled=scale===4;
      minus.disabled=scale===1;
      inspect();
    }
    function zoom(by) {
      const [cx,cy]=station>=0?coords[station]:[(W/2-x)/scale,(H/2-y)/scale];
      scale=Math.min(4,Math.max(1,scale*by));
      move(W/2-cx*scale,H/2-cy*scale);
      graph.paint(t,mode,scale,station);
    }
    function choose(id,center=true) {
      graph.lines?.reveal?.(id);
      station=id; hover=-1; select.value=String(id);
      if (id<0 && center) { graph.lines?.reset(); scale=1; move(0,0); }
      else if (center && scale>1) move(W/2-coords[id][0]*scale,H/2-coords[id][1]*scale);
      update();
    }
    function pick(e) {
      if (e.target.dataset.station!=null) return +e.target.dataset.station;
      const rect=map.getBoundingClientRect();
      const px=(e.clientX-rect.left)*W/rect.width, py=(e.clientY-rect.top)*H/rect.height;
      let best=(e.pointerType==="touch"?14:6)*W/rect.width, id=-1;
      coords.forEach(([a,b],i)=>{
        const dist=Math.hypot(a*scale+x-px,b*scale+y-py);
        if (dist<best) {best=dist;id=i;}
      });
      return id;
    }
    map.onpointerdown=e=>{
      if(e.button!==0)return;
      drag={id:pick(e),x,y,sx:e.clientX,sy:e.clientY,moved:false};
      map.setPointerCapture(e.pointerId);
    };
    map.onpointermove=e=>{
      if (drag) {
        const dx=e.clientX-drag.sx,dy=e.clientY-drag.sy;
        if(Math.hypot(dx,dy)>5)drag.moved=true;
        if(drag.moved && scale>1)move(drag.x+dx*W/view.clientWidth,drag.y+dy*H/view.clientHeight);
      } else if(e.pointerType==="mouse") {
        const i=pick(e);
        if (i!==hover) {hover=i;inspect();}
      }
    };
    map.onpointerup=()=>{ if(drag && !drag.moved)choose(drag.id,false);drag=null; };
    map.onpointercancel=()=>{drag=null;};
    map.onpointerleave=()=>{hover=-1;inspect();};
    function update() {
      const [a,b]=data.totals[t];
      incoming.textContent=say("进站 ","In ")+fmt(a);
      outgoing.textContent=say("出站 ","Out ")+fmt(b);
      clock.textContent=data.ticks[t];
      slider.value=t;
      slider.setAttribute("aria-valuetext",data.ticks[t]);
      shortcuts.forEach((b,i)=>b.setAttribute("aria-pressed",String(times[i]===data.ticks[t])));
      graph.paint(t,mode,scale,station);
      inspect();
      plot(t,station);
    }
    function stop() {clearInterval(timer); timer=null; play.textContent=say("播放","Play");}
    function seek(i) {stop();t=i;update();}
    function toggleSize() {
      const open=panel.closest("dialog");
      if(open)return open.close();
      const modal=el("dialog","metr-modal metro-modal");
      modal.setAttribute("aria-label",name.firstChild.textContent);
      const marker=document.createComment("metro");
      panel.before(marker);
      byId("visualization").append(modal);
      modal.append(panel);
      expand.textContent=say("关闭","Close");
      const close=()=>modal.close();
      window.addEventListener("popstate",close);
      modal.onclose=()=>{
        window.removeEventListener("popstate",close);
        marker.replaceWith(panel);modal.remove();
        expand.replaceChildren(say("放大线网","Enlarge"),icon("external"));
        expand.focus({preventScroll:true});inspect();
      };
      modal.showModal();inspect();
    }
    new ResizeObserver(inspect).observe(view);
    describe();stop();move(0,0);update();
  }

  function detail(source, info) {
    const panel=el("section","sheet metr-panel metro-panel");
    const chart=el("section","sheet metro-chart");
    const legend=el("div","metr-note metro-guide");
    info.append(legend);
    chart.hidden=true;
    load(source.url,panel,data=>{
      chart.hidden=false;
      render(panel,chart,legend,data,source);
    });
    return {panel,chart};
  }
  return {thumbnail,detail,trends};
})();


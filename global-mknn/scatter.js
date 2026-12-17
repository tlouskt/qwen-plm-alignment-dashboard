'use strict';
const byId = id => document.getElementById(id);
const fmt = x => x.toLocaleString('en-US');
const frame = () => new Promise(resolve=>requestAnimationFrame(resolve));
const charts = [];
let data, people;

async function get(path){
  const res=await fetch(path);
  if(!res.ok)throw new Error(path+' returned HTTP '+res.status);
  return res;
}
async function inflate(path){
  const raw=await (await get(path)).arrayBuffer();
  return pako.ungzip(new Uint8Array(raw));
}
function lowerBound(row,value,upper=false){
  let left=0,right=row.order.length;
  while(left<right){
    const mid=(left+right)>>>1, x=row.x[row.order[mid]];
    if(x<value||(upper&&x===value))left=mid+1;
    else right=mid;
  }
  return left;
}
function setRange(row,a,b){
  if(b-a<.00001){
    const center=(a+b)/2;
    a=center-.000005; b=center+.000005;
  }
  row.low=Math.max(0,a); row.high=Math.min(data.xMax,b);
  row.first=lowerBound(row,row.low);row.end=lowerBound(row,row.high,true);
  row.section.querySelector('small').textContent=fmt(row.end-row.first)+' proteins in view';
  row.section.querySelector('.reset').disabled=row.low===0&&row.high===data.xMax;
  row.section.querySelector('.closer').disabled=row.high-row.low<.000011;
  for(const view of row.views)draw(row,view);
  highlight(row,row.pinned);
}
function draw(row,v){
  const c=v.canvas,w=c.clientWidth,h=c.clientHeight;
  const dpi=Math.min(2,Math.max(1.5,window.devicePixelRatio||1));
  c.width=Math.round(w*dpi);c.height=Math.round(h*dpi);
  const ctx=c.getContext('2d');
  ctx.scale(dpi,dpi);
  const L=w<445?55:64, R=w-18, T=10,B=h-50, width=R-L, height=B-T;
  const span=row.high-row.low;
  const X=x=>L+(x-row.low)/span*width,Y=i=>B-height*v.count[i]/v.k;
  v.box={L,R,T,B,X,Y,width,height,toPPPL:x=>row.low+(x-L)/width*span};
  ctx.strokeStyle='#384857';ctx.lineWidth=.75;ctx.fillStyle='#c1cfdd';
  ctx.font=(w<445?'11':'12')+'px system-ui';ctx.textAlign='right';ctx.textBaseline='middle';
  for(let i=0;i<=5;i++){
    const y=B-height*i/5;
    ctx.beginPath();ctx.moveTo(L,y);ctx.lineTo(R,y);ctx.stroke();
    ctx.fillText((i/5).toFixed(1),L-7,y);
  }
  ctx.textAlign='center';ctx.textBaseline='top';
  const target=width>400?7:4, base=10**Math.floor(Math.log10(span/target));
  const tick=[1,2,2.5,3,4,5,6,7,8,10].find(x=>x>=span/target/base-1e-10)*base;
  const dp=Math.max(0,Math.ceil(-Math.log10(base)))+(Math.abs(tick/base-2.5)<1e-8?1:0);
  for(let t=Math.ceil(row.low/tick-1e-8);t<=Math.floor(row.high/tick+1e-8);t++){
    const x=X(t*tick), label=(t*tick).toFixed(dp);
    ctx.beginPath();ctx.moveTo(x,T);ctx.lineTo(x,B);ctx.stroke();
    ctx.fillText(label,Math.min(x,w-ctx.measureText(label).width/2-1),B+7);
  }
  ctx.fillStyle='#edf3fa';ctx.font='600 '+(w<445?'12':'13')+'px system-ui';
  ctx.fillText('Sequence pseudoperplexity',L+width/2,h-19);
  ctx.save();ctx.translate(4,T+height/2);ctx.rotate(-Math.PI/2);ctx.fillText('mKNN alignment',0,0);ctx.restore();
  const {x,order,first,end}=row;
  const visible=end-first;
  const line=document.createElement('canvas');
  line.width=c.width;line.height=c.height;
  const ink=line.getContext('2d',{willReadFrequently:true});
  ink.scale(dpi,dpi);
  ink.lineWidth=visible>1500?.65:1.35;ink.lineJoin='bevel';ink.strokeStyle=row.color;
  // Both panels use this PLM's permutation. Include each intervening line segment
  // and let the visible plot rectangle clip the two segments crossing its edges.
  const start=Math.max(0,first-1),stop=Math.min(order.length,end+1);
  for(let j=start;j<stop-1;j+=256){
    ink.beginPath();
    ink.moveTo(X(x[order[j]]),Y(order[j]));
    for(let m=j+1;m<Math.min(stop,j+257);m++)ink.lineTo(X(x[order[m]]),Y(order[m]));
    ink.stroke();
  }
  ctx.save();ctx.beginPath();ctx.rect(L,T-2,width,height+4);ctx.clip();
  ctx.globalAlpha=visible>2000?.13:visible>150?.32:.75;
  ctx.drawImage(line,0,0,c.width/dpi,c.height/dpi);
  line.width=line.height=0;
  const radius=visible>5000?.85:visible>1000?1.3:visible>150?2:3;
  ctx.globalAlpha=visible>5000?.30:visible>1000?.47:.88;
  ctx.fillStyle=row.color;
  for(let j=first;j<end;j++){
    const i=order[j],px=X(x[i]),py=Y(i);
    ctx.beginPath();ctx.arc(px,py,radius,0,Math.PI*2);ctx.fill();
  }
  ctx.restore();
  c.dataset.points=visible;
  c.dataset.segments=Math.max(0,stop-start-1);
}
function highlight(row,i){
  const active=i!==null&&row.x[i]>=row.low&&row.x[i]<=row.high;
  for(const v of row.views){
    v.marker.hidden=!active;
    if(active){
      v.marker.style.left=v.box.X(row.x[i])+'px';
      v.marker.style.top=v.box.Y(i)+'px';
    }
  }
  const id=row.section.querySelector('.identity'),values=row.section.querySelector('.values');
  if(!active){
    id.textContent='Hover or tap a dot to compare the same protein at both k values.';
    values.replaceChildren();return;
  }
  const acc=document.createElement('b');acc.textContent=people[i][0];
  id.replaceChildren(acc,document.createTextNode(people[i][1]));
  values.innerHTML='<span>PPPL <b>'+row.x[i].toFixed(5)+'</b></span>'+row.views.map(v=>
    '<span>'+fmt(v.count[i])+' / '+fmt(v.k)+' = <b>'+(v.count[i]/v.k).toFixed(5)+'</b></span>').join('');
}
function attach(row,v){
  const c=v.canvas;
  let down=null;
  function pointer(e){
    const rect=c.getBoundingClientRect();
    return [e.clientX-rect.left,e.clientY-rect.top];
  }
  function nearest(px,py){
    const b=v.box,dist=window.innerWidth<770?18:11;
    const first=Math.max(row.first,lowerBound(row,b.toPPPL(px-dist)));
    const last=Math.min(row.end,lowerBound(row,b.toPPPL(px+dist),true));
    let winner=null,best=dist*dist;
    for(let j=first;j<last;j++){
      const i=row.order[j],delta=(px-b.X(row.x[i]))**2+(py-b.Y(i))**2;
      if(delta<best){best=delta;winner=i}
    }
    return winner;
  }
  c.onpointerdown=e=>{
    if(e.button!==0)return;
    const [px,py]=pointer(e);
    if(px<v.box.L||px>v.box.R||py<v.box.T||py>v.box.B+4)return;
    down=px;c.setPointerCapture(e.pointerId);
  };
  c.onpointermove=e=>{
    const [px,py]=pointer(e);
    if(down!==null){
      const x=Math.min(v.box.R,Math.max(v.box.L,px));
      const shade=v.shade;
      shade.hidden=false;
      Object.assign(shade.style,{top:v.box.T+'px',height:v.box.height+'px',left:Math.min(down,x)+'px',width:Math.abs(down-x)+'px'});
    }else if(e.pointerType!=='touch')highlight(row,nearest(px,py)??row.pinned);
  };
  c.onpointerup=e=>{
    if(down===null)return;
    const [px,py]=pointer(e),x=Math.min(v.box.R,Math.max(v.box.L,px));
    const a=down;down=null;v.shade.hidden=true;
    if(Math.abs(x-a)>7){
      setRange(row,v.box.toPPPL(Math.min(a,x)),v.box.toPPPL(Math.max(a,x)));
    }else{
      row.pinned=nearest(px,py);highlight(row,row.pinned);
    }
  };
  c.onpointercancel=()=>{down=null;v.shade.hidden=true};
  c.onpointerleave=()=>{if(down===null)highlight(row,row.pinned)};
}
async function addRow(j,xx){
  const model=data.keys[j],section=document.createElement('section');
  section.id=model;section.style.setProperty('--model',data.colors[j]);
  const row={section,x:xx,color:data.colors[j],pinned:null,views:[]};
  row.order=Uint32Array.from({length:data.n},(_,i)=>i);
  row.order.sort((a,b)=>xx[a]-xx[b]||a-b);
  section.innerHTML='<div class="row"><h2 class="key"></h2><div class="tools"><small></small><button class="closer">Zoom in</button><button class="reset">Reset</button></div></div><div class="pair"></div><div class="readout"><div class="identity"></div><div class="values"></div></div>';
  section.querySelector('h2').textContent=data.models[j];
  section.querySelector('.closer').onclick=()=>{
    const center=row.pinned!==null&&xx[row.pinned]>=row.low&&xx[row.pinned]<=row.high?xx[row.pinned]:xx[row.order[Math.min(data.n-1,(row.first+row.end)>>>1)]];
    const t=(row.high-row.low)/8;
    const mid=row.first===row.end?(row.low+row.high)/2:center;
    setRange(row,mid-t,mid+t);
  };
  section.querySelector('.reset').onclick=()=>{row.pinned=null;setRange(row,0,data.xMax)};
  row.views=await Promise.all(data.ks.map(async k=>{
    const raw=await inflate('data/k'+k+'/qwen3_14b__'+model+'.bin');
    if(raw.length!==data.n*8)throw Error('Unexpected score count for '+model);
    const count=new Uint16Array(raw.buffer,raw.byteOffset,data.n).slice();
    const stat=data.panels[k+'/'+model];
    let zeros=0,total=0;
    for(const v of count){if(v>k)throw Error('Invalid shared count');if(v===0)zeros++;total+=v}
    if(zeros!==stat.zeros||Math.abs(total/(k*data.n)-stat.mean)>1e-12)throw Error('Scores do not match the verified run');
    const block=document.createElement('div');block.className='chart';
    block.innerHTML='<h3>k = '+fmt(k)+'</h3><div class="surface"><canvas role="img"></canvas><i class="marker" hidden></i><i class="selection" hidden></i></div>';
    const canvas=block.querySelector('canvas');
    canvas.setAttribute('aria-label',data.models[j]+' and Qwen3-14B, k = '+fmt(k)+'. Per-protein mKNN alignment by sequence pseudoperplexity.');
    return {k,count,block,canvas,marker:block.querySelector('.marker'),shade:block.querySelector('.selection')};
  }));
  for(const v of row.views){section.querySelector('.pair').append(v.block);attach(row,v)}
  charts.push(row);byId('charts').append(section);
  setRange(row,0,data.xMax);
  let width=row.views[0].canvas.clientWidth, height=row.views[0].canvas.clientHeight;
  new ResizeObserver(()=>{
    const c=row.views[0].canvas;
    if(c.clientWidth!==width||c.clientHeight!==height){
      width=c.clientWidth;height=c.clientHeight;
      setRange(row,row.low,row.high);
    }
  }).observe(row.views[0].canvas);
}
async function init(){
  data=await (await get('scatter.json')).json();
  const [raw,names]=await Promise.all([inflate('pppl.bin'),inflate('data/k590/roster.bin')]);
  people=JSON.parse(new TextDecoder().decode(names));
  if(data.n!==120715||people.length!==data.n||data.keys.length!==6||raw.length!==data.n*8*6)throw Error('Incomplete input');
  const x=new Float64Array(raw.buffer,raw.byteOffset,6*data.n);
  if(!x.every(t=>Number.isFinite(t)&&t>=1&&t<=data.xMax))throw Error('Invalid pseudoperplexity');
  for(let j=0;j<6;j++){
    byId('status').textContent='Loading '+data.models[j]+'…';
    await addRow(j,x.subarray(j*data.n,(j+1)*data.n));
    await frame();
  }
  byId('status').textContent='';
  document.body.dataset.ready='true';
  if(data.keys.includes(location.hash.slice(1)))byId(location.hash.slice(1)).scrollIntoView();
}
init().catch(e=>{byId('status').textContent='Could not load all plots. '+e.message;console.error(e)});

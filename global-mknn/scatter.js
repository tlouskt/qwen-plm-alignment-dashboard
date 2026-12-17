'use strict';
const byId=id=>document.getElementById(id);
const fmt=x=>x.toLocaleString('en-US');
const charts=[];
const order=new Uint8Array(33312*6);
const scores={};
let data,people,xs,low=0,high=22,pinned=null,active=null;
const cellSize=14;

async function get(path){
  const res=await fetch(path);
  if(!res.ok)throw Error(path+' returned HTTP '+res.status);
  return res;
}
async function inflate(path){
  const raw=await (await get(path)).arrayBuffer();
  return pako.ungzip(new Uint8Array(raw));
}
async function counts(size,key){
  const raw=await inflate('sample347/k'+size+'/'+key+'.bin');
  if(raw.length!==data.n*2)throw Error('Unexpected score count for '+key);
  const count=new Uint16Array(raw.buffer,raw.byteOffset,data.n).slice();
  const stat=data.panels[size+'/'+key];
  let zeros=0,total=0;
  for(const v of count){if(v>size)throw Error('Invalid shared count');if(v===0)zeros++;total+=v}
  if(zeros!==stat.zeros||Math.abs(total/(size*data.n)-stat.mean)>1e-12)throw Error('Scores do not match the verified run');
  return count;
}
function axes(view){
  const {canvas,k}=view;
  const w=canvas.clientWidth,h=canvas.clientHeight;
  const dpi=Math.min(2,Math.max(1.5,window.devicePixelRatio||1));
  canvas.width=Math.round(w*dpi);canvas.height=Math.round(h*dpi);
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.scale(dpi,dpi);
  const L=w<445?50:64,R=w-17,T=13,B=h-52,width=R-L,height=B-T;
  const span=high-low,min=low;
  const X=x=>L+(x-min)/span*width,Y=n=>B-height*n/k;
  view.box={L,R,T,B,X,Y,width,height,w,h,toPPPL:x=>min+(x-L)/width*span};
  ctx.fillStyle='#111d29';ctx.fillRect(L,T,width,height);
  ctx.strokeStyle='#364756';ctx.lineWidth=.75;ctx.fillStyle='#bdcddc';
  ctx.font=(w<445?'11':'12')+'px system-ui';ctx.textAlign='right';ctx.textBaseline='middle';
  const steps=height<260?5:10;
  for(let i=0;i<=steps;i++){
    const y=B-height*i/steps;
    ctx.beginPath();ctx.moveTo(L,y);ctx.lineTo(R,y);ctx.stroke();
    ctx.fillText((i/steps).toFixed(1),L-7,y);
  }
  ctx.textAlign='center';ctx.textBaseline='top';
  const target=width>800?11:width>400?7:4,base=10**Math.floor(Math.log10(span/target));
  const tick=[1,2,2.5,3,4,5,6,7,8,10].find(x=>x>=span/target/base-1e-10)*base;
  const dp=Math.max(0,Math.ceil(-Math.log10(base)))+(Math.abs(tick/base-2.5)<1e-8?1:0);
  for(let t=Math.ceil(low/tick-1e-8);t<=Math.floor(high/tick+1e-8);t++){
    const x=X(t*tick),label=(t*tick).toFixed(dp);
    ctx.beginPath();ctx.moveTo(x,T);ctx.lineTo(x,B);ctx.stroke();
    ctx.fillText(label,Math.min(x,w-ctx.measureText(label).width/2-1),B+8);
  }
  ctx.fillStyle='#edf3fa';ctx.font='600 '+(w<445?'12':'14')+'px system-ui';
  ctx.fillText('Sequence pseudoperplexity',L+width/2,h-20);
  ctx.save();ctx.translate(4,T+height/2);ctx.rotate(-Math.PI/2);ctx.fillText('mKNN alignment',0,0);ctx.restore();
  const rect=view.focus.querySelector('rect');
  view.focus.parentElement.style.clipPath='inset('+(T-6)+'px '+(w-R-1)+'px '+(h-B-6)+'px '+(L-1)+'px)';
  for(const [name,value] of Object.entries({x:L-1,y:T-6,width:width+2,height:height+12}))rect.setAttribute(name,value);
  return ctx;
}
function render(view){
  const {canvas,k,next}=view;
  const ctx=axes(view),ys=scores[k],{L,R,T,B,X,Y,w,h}=view.box;
  const cols=view.cols=Math.ceil(w/cellSize);
  const cells=view.cells=new Int32Array(cols*Math.ceil(h/cellSize)).fill(-1);
  ctx.save();ctx.beginPath();ctx.rect(L-1,T-3,R-L+2,B-T+6);ctx.clip();
  ctx.strokeStyle='#43546a';ctx.lineWidth=.6;ctx.globalAlpha=.055;ctx.lineJoin='bevel';
  let lines=0,segments=0,points=0;
  // Start a new subpath at each protein. Only its model index varies along this line.
  for(let i=0;i<data.n;i++){
    if(i%128===0)ctx.beginPath();
    const start=i*6;
    for(let j=0;j<6;j++){
      const m=order[start+j],x=X(xs[m][i]),y=Y(ys[m][i]);
      if(j===0){ctx.moveTo(x,y);lines++}else{ctx.lineTo(x,y);segments++}
    }
    if(i%128===127||i===data.n-1)ctx.stroke();
  }
  // Interleave models so one model's entire layer never hides the others.
  const span=high-low,r=span>8 ? (w<445 ? .46 : .62) : span>2 ? .95 : span>.1 ? 1.7 : 2.6;
  ctx.globalAlpha=span>8 ? .23 : span>2 ? .40 : .75;
  for(let i=0;i<data.n;i++){
    for(let m=0;m<6;m++){
      const p=xs[m][i];
      if(p<low||p>high)continue;
      const x=X(p),y=Y(ys[m][i]);
      ctx.fillStyle=data.colors[m];ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill();
      const cell=Math.floor(x/cellSize)+Math.floor(y/cellSize)*cols;
      const index=i*6+m;
      next[index]=cells[cell];cells[cell]=index;
      points++;
    }
  }
  ctx.restore();
  Object.assign(canvas.dataset,{lines,segments,points,k});
  canvas.setAttribute('aria-label','Per-protein mKNN alignment with Qwen3-14B by sequence pseudoperplexity, k = '+fmt(k)+'. Each line connects one protein’s six model scores.');
}
function draw(){
  for(const view of charts)render(view);
  byId('reset').disabled=low===0&&high===data.xMax;
  show(pinned);
}
function nearest(view,px,py){
  const {canvas,box,k,cells,cols,next}=view;
  const d=canvas.clientWidth<770?18:11;
  const {X,Y}=box;
  let best=d*d,winner=null;
  for(let y=Math.max(0,Math.floor((py-d)/cellSize));y<=Math.floor((py+d)/cellSize);y++){
    for(let x=Math.max(0,Math.floor((px-d)/cellSize));x<=Math.min(cols-1,Math.floor((px+d)/cellSize));x++){
      for(let z=cells[y*cols+x];z>=0;z=next[z]){
        const i=Math.floor(z/6),m=z%6;
        const delta=(px-X(xs[m][i]))**2+(py-Y(scores[k][m][i]))**2;
        if(delta<best){best=delta;winner=i}
      }
    }
  }
  return winner;
}
function show(i){
  active=i;
  const identity=byId('identity'),values=byId('values');
  byId('clear').disabled=pinned===null&&!byId('accession').value;
  identity.replaceChildren();values.replaceChildren();
  for(const {k,box,focus,markers} of charts){
    focus.setAttribute('visibility',i===null?'hidden':'visible');
    if(i===null)continue;
    const coords=[];
    for(let j=0;j<6;j++){
      const m=order[i*6+j],cx=box.X(xs[m][i]),cy=box.Y(scores[k][m][i]);
      coords.push(cx+','+cy);
      const marker=markers.children[j];
      marker.setAttribute('cx',cx);marker.setAttribute('cy',cy);
      marker.setAttribute('fill',data.colors[m]);marker.dataset.model=m;
    }
    for(const path of focus.querySelectorAll('polyline'))path.setAttribute('points',coords.join(' '));
  }
  if(i===null)return;
  const id=document.createElement('b');id.textContent=people[i][0];
  identity.append(id,document.createTextNode(people[i].slice(1).join(' · ')));
  for(let j=0;j<6;j++){
    const m=order[i*6+j];
    const node=document.createElement('div');
    node.className='score';node.style.setProperty('--model',data.colors[m]);
    node.innerHTML='<b>'+data.models[m]+'</b><span>PPPL <strong>'+xs[m][i].toFixed(5)+'</strong></span>'+
      data.ks.map(k=>'<span title="'+scores[k][m][i]+' shared neighbors">k = '+fmt(k)+' &nbsp;<strong>'+(scores[k][m][i]/k).toFixed(5)+'</strong></span>').join('');
    values.append(node);
  }
}
function pin(i){
  byId('accession').setCustomValidity('');
  pinned=i;byId('accession').value=i===null?'':people[i][0];
  show(i);
}
function attach(view){
  const {canvas,shade}=view;
  let down=null;
  function pointer(e){
    const r=canvas.getBoundingClientRect();
    return [e.clientX-r.left,e.clientY-r.top];
  }
  canvas.onpointerdown=e=>{
    if(e.button!==0)return;
    const [x,y]=pointer(e);
    if(x<view.box.L||x>view.box.R||y<view.box.T-5||y>view.box.B+5)return;
    down=x;canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove=e=>{
    const [px,py]=pointer(e);
    if(down!==null){
      const x=Math.min(view.box.R,Math.max(view.box.L,px));
      shade.hidden=false;
      Object.assign(shade.style,{top:view.box.T+'px',height:view.box.height+'px',left:Math.min(down,x)+'px',width:Math.abs(down-x)+'px'});
    }else if(e.pointerType!=='touch'&&pinned===null){
      const i=nearest(view,px,py);if(active!==i)show(i);
    }
  };
  canvas.onpointerup=e=>{
    if(down===null)return;
    const [px,py]=pointer(e),x=Math.min(view.box.R,Math.max(view.box.L,px));
    const a=down;down=null;shade.hidden=true;
    if(Math.abs(x-a)>7&&high-low>.0001){
      const left=view.box.toPPPL(Math.min(a,x)),right=view.box.toPPPL(Math.max(a,x));
      low=left;high=right;draw();
    }else pin(nearest(view,px,py));
  };
  canvas.onpointercancel=()=>{down=null;shade.hidden=true};
  canvas.onpointerleave=()=>{if(down===null)show(pinned)};
}
function controls(){
  byId('reset').onclick=()=>{low=0;high=data.xMax;draw()};
  byId('clear').onclick=()=>pin(null);
  document.addEventListener('keydown',e=>{if(e.key==='Escape')pin(null)});
  const input=byId('accession');
  input.oninput=()=>{input.setCustomValidity('');byId('clear').disabled=pinned===null&&!input.value};
  byId('find').onsubmit=e=>{
    e.preventDefault();
    const query=input.value.trim().toUpperCase();
    const i=people.findIndex(row=>row[0]===query);
    if(i<0){input.setCustomValidity('Enter a UniProt ID from the 33,312 sampled proteins.');input.reportValidity();return}
    if(low!==0||high!==data.xMax){low=0;high=data.xMax;draw()}
    pin(i);
  };
  let timer;
  new ResizeObserver(()=>{
    if(charts.every(v=>v.canvas.clientWidth===v.box.w&&v.canvas.clientHeight===v.box.h))return;
    clearTimeout(timer);timer=setTimeout(draw,120);
  }).observe(byId('pair'));
}
function addChart(k){
  const block=byId('chart').content.firstElementChild.cloneNode(true);
  block.querySelector('h2').textContent='k = '+fmt(k);
  const download=block.querySelector('.export');
  download.href='sample347/'+(k===590?'scatter.png':'scatter-1179.png');
  download.download='Cohort002-PPPL-mKNN-k'+k+'.png';
  download.setAttribute('aria-label','Download PNG for k = '+fmt(k));
  const markers=block.querySelector('.markers');
  for(let m=0;m<6;m++){
    const marker=document.createElementNS('http://www.w3.org/2000/svg','circle');
    marker.setAttribute('r',5.3);marker.setAttribute('stroke','#0c141e');marker.setAttribute('stroke-width',1.8);
    markers.append(marker);
  }
  const view={k,markers,canvas:block.querySelector('canvas'),focus:block.querySelector('.focus'),
    shade:block.querySelector('.selection'),next:new Int32Array(order.length)};
  charts.push(view);byId('pair').append(block);
  attach(view);
}
async function init(){
  data=await (await get('sample347/scatter.json')).json();
  const [raw,names]=await Promise.all([inflate('sample347/pppl.bin'),inflate('sample347/roster.bin')]);
  people=JSON.parse(new TextDecoder().decode(names));
  if(data.n!==33312||people.length!==data.n||data.keys.length!==6||raw.length!==data.n*8*6)throw Error('Incomplete input');
  const x=new Float64Array(raw.buffer,raw.byteOffset,6*data.n);
  if(!x.every(t=>Number.isFinite(t)&&t>=1&&t<=data.xMax))throw Error('Invalid pseudoperplexity');
  xs=data.keys.map((_,m)=>x.subarray(m*data.n,(m+1)*data.n));
  await Promise.all(data.ks.map(async size=>{
    scores[size]=await Promise.all(data.keys.map(key=>counts(size,key)));
  }));
  for(let i=0;i<data.n;i++){
    const models=[0,1,2,3,4,5].sort((a,b)=>xs[a][i]-xs[b][i]||a-b);
    order.set(models,i*6);
  }
  for(let m=0;m<6;m++){
    const label=document.createElement('span');label.className='key';
    label.style.setProperty('--model',data.colors[m]);label.textContent=data.models[m];byId('legend').append(label);
  }
  for(const k of data.ks)addChart(k);
  byId('status').textContent='';byId('viewer').hidden=false;
  draw();controls();
  document.body.dataset.ready='true';
}
init().catch(e=>{byId('status').textContent='Could not load all scores. '+e.message;console.error(e)});

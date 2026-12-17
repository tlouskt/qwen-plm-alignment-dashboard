'use strict';
const byId=id=>document.getElementById(id);
const select=byId('family'),charts=[];
const fmt=x=>x.toLocaleString('en-US');
let data,low=0,high,active=null,pinned=null;

function draw(v){
  const {canvas,k}=v,w=canvas.clientWidth,h=canvas.clientHeight;
  const dpi=Math.min(3,Math.max(2,window.devicePixelRatio||1));
  canvas.width=Math.round(w*dpi);canvas.height=Math.round(h*dpi);
  const ctx=canvas.getContext('2d');
  ctx.scale(dpi,dpi);
  const L=w<445?51:61,R=w-18,T=13,B=h-49,width=R-L,height=B-T,span=high-low;
  const X=x=>L+(x-low)/span*width,Y=y=>B-height*y/data.yMax;
  v.box={L,R,T,B,X,Y,width,height,w,h};
  ctx.fillStyle='#111d29';ctx.fillRect(L,T,width,height);
  ctx.strokeStyle='#354757';ctx.lineWidth=.8;ctx.fillStyle='#c4d2e0';
  ctx.font=(w<445?'11':'12')+'px system-ui';ctx.textAlign='right';ctx.textBaseline='middle';
  for(let i=0;i<=Math.round(data.yMax*10);i++){
    const y=Y(i/10);
    ctx.beginPath();ctx.moveTo(L,y);ctx.lineTo(R,y);ctx.stroke();
    ctx.fillText((i/10).toFixed(1),L-7,y);
  }
  ctx.textAlign='center';ctx.textBaseline='top';
  const target=width>500?9:width>330?6:4,base=10**Math.floor(Math.log10(span/target));
  const tick=[1,2,2.5,3,4,5,6,7,8,9,10].find(x=>x>=span/target/base-1e-10)*base;
  const dp=Math.max(0,Math.ceil(-Math.log10(base)))+(Math.abs(tick/base-2.5)<1e-8?1:0);
  for(let t=Math.ceil(low/tick-1e-8);t<=Math.floor(high/tick+1e-8);t++){
    const x=X(t*tick),label=(t*tick).toFixed(dp);
    ctx.beginPath();ctx.moveTo(x,T);ctx.lineTo(x,B);ctx.stroke();
    ctx.fillText(label,Math.min(x,w-ctx.measureText(label).width/2-1),B+8);
  }
  ctx.fillStyle='#edf3fa';ctx.font='600 '+(w<445?'12':'14')+'px system-ui';
  ctx.fillText('Median sequence pseudoperplexity',L+width/2,h-19);
  ctx.save();ctx.translate(4,T+height/2);ctx.rotate(-Math.PI/2);ctx.fillText('Mean mKNN alignment',0,0);ctx.restore();
  ctx.save();ctx.beginPath();ctx.rect(L-1,T,width+2,height);ctx.clip();
  v.dots=[];
  function path(f,focus){
    ctx.beginPath();
    f.order.forEach((m,j)=>{
      const x=X(f.pppl[m]),y=Y(f[k][m]);
      if(j===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
    });
    ctx.lineJoin='round';
    if(focus){ctx.strokeStyle='#0d1520';ctx.lineWidth=5;ctx.stroke()}
    ctx.strokeStyle=focus?'#f6fbff':'#9ab6c9';
    ctx.lineWidth=focus?2.4:1.25;
    ctx.globalAlpha=focus?1:active ? .12 : .48;ctx.stroke();
  }
  function dots(f,focus){
    ctx.globalAlpha=focus?1:active ? .17 : .9;
    for(const m of f.order){
      const px=f.pppl[m],py=f[k][m];
      if(px<low||px>high)continue;
      const x=X(px),y=Y(py);
      if(!focus)v.dots.push({x,y,f,m});
      ctx.beginPath();ctx.arc(x,y,focus?5.8:w<445?2.65:3.6,0,2*Math.PI);
      ctx.fillStyle=data.colors[m];ctx.fill();
      ctx.lineWidth=focus?1.65:.6;ctx.strokeStyle='#0c1420';ctx.stroke();
    }
  }
  for(const f of data.families)path(f,false);
  for(const f of data.families)dots(f,false);
  if(active){path(active,true);dots(active,true)}
  ctx.restore();
}
function show(f){
  active=f;
  for(const v of charts)draw(v);
  byId('reset').disabled=low===0&&high===data.xMax;
  byId('clear').disabled=!pinned;
  const identity=byId('identity'),values=byId('values');
  identity.replaceChildren();values.replaceChildren();
  if(!f)return;
  const name=document.createElement('b');name.textContent=f.name;
  identity.append(name,document.createTextNode(f.id+' · '+fmt(data.n)+' of '+fmt(f.original_n)+' sequences'));
  for(const m of f.order){
    const card=document.createElement('div');
    card.className='score';card.style.setProperty('--model',data.colors[m]);
    card.innerHTML='<b>'+data.models[m]+'</b><span>Median PPPL <strong>'+f.pppl[m].toFixed(4)+'</strong></span>'+
      data.ks.map(k=>'<span>k = '+fmt(k)+' &nbsp;<strong>'+f[k][m].toFixed(5)+'</strong></span>').join('');
    values.append(card);
  }
}
function pin(f){
  pinned=f;
  select.value=f?f.id:'';
  show(f);
}
function addChart(k){
  const block=byId('chart').content.firstElementChild.cloneNode(true);
  block.querySelector('h2').textContent='k = '+fmt(k);
  const download=block.querySelector('.export');
  download.href='family-'+k+'.png?v=pf347';
  download.download='Cohort002-families-k'+k+'.png';
  download.setAttribute('aria-label','Download PNG for k = '+fmt(k));
  const canvas=block.querySelector('canvas'),shade=block.querySelector('.selection');
  canvas.setAttribute('aria-label','Median sequence pseudoperplexity versus mean mKNN alignment with Qwen3-14B, k = '+fmt(k)+'. One six-model line per family.');
  const v={k,canvas};
  charts.push(v);byId('pair').append(block);
  let down=null;
  function pointer(e){
    const r=canvas.getBoundingClientRect();
    return [e.clientX-r.left,e.clientY-r.top];
  }
  function nearest(x,y){
    let best=(v.box.w<450?16:10)**2,winner=null;
    for(const d of v.dots){
      const delta=(d.x-x)**2+(d.y-y)**2;
      if(delta<best){best=delta;winner=d.f}
    }
    return winner;
  }
  canvas.onpointerdown=e=>{
    const [x,y]=pointer(e),b=v.box;
    if(e.button!==0||x<b.L||x>b.R||y<b.T||y>b.B)return;
    down=x;canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove=e=>{
    const [px,py]=pointer(e),b=v.box;
    if(down!==null){
      const x=Math.min(b.R,Math.max(b.L,px));
      shade.hidden=false;
      Object.assign(shade.style,{top:b.T+'px',height:b.height+'px',left:Math.min(down,x)+'px',width:Math.abs(down-x)+'px'});
    }else if(e.pointerType!=='touch'&&!pinned){
      const f=nearest(px,py);if(active!==f)show(f);
    }
  };
  canvas.onpointerup=e=>{
    if(down===null)return;
    const [px,py]=pointer(e),b=v.box,x=Math.min(b.R,Math.max(b.L,px));
    const a=down;down=null;shade.hidden=true;
    if(Math.abs(x-a)>7&&high-low>.005){
      const perPixel=(high-low)/b.width;
      high=low+(Math.max(a,x)-b.L)*perPixel;
      low+=(Math.min(a,x)-b.L)*perPixel;
      show(pinned);
    }else pin(nearest(px,py));
  };
  canvas.onpointercancel=()=>{down=null;shade.hidden=true};
  canvas.onpointerleave=()=>{if(down===null&&active!==pinned)show(pinned)};
}
async function init(){
  const response=await fetch('family-paths.json?v=pf347');
  if(!response.ok)throw Error('Missing family scores');
  data=await response.json();
  if(data.pool!==154850||data.n!==347||data.reference!=='Qwen3-14B'||data.ks.join()!=='590,1179'||
     data.models.length!==6||data.colors.length!==6||new Set(data.families.map(f=>f.id)).size!==96||
     data.families.length!==96)throw Error('Unexpected family roster');
  high=data.xMax;
  for(const f of data.families){
    for(const key of ['pppl',...data.ks]){
      if(f[key].length!==6||!f[key].every(z=>Number.isFinite(z)&&z>=0&&z<=(key==='pppl'?data.xMax:data.yMax)))throw Error('Invalid values for '+f.name);
    }
    f.order=[0,1,2,3,4,5].sort((a,b)=>f.pppl[a]-f.pppl[b]||a-b);
    select.add(new Option(f.name,f.id));
  }
  for(let m=0;m<6;m++){
    const label=document.createElement('span');label.className='key';
    label.style.setProperty('--model',data.colors[m]);label.textContent=data.models[m];byId('legend').append(label);
  }
  for(const k of data.ks)addChart(k);
  select.onchange=()=>{
    low=0;high=data.xMax;pin(data.families.find(f=>f.id===select.value)||null);
  };
  byId('reset').onclick=()=>{low=0;high=data.xMax;show(pinned)};
  byId('clear').onclick=()=>pin(null);
  document.addEventListener('keydown',e=>{if(e.key==='Escape')pin(null)});
  byId('status').textContent='';byId('viewer').hidden=false;
  pin(null);
  new ResizeObserver(()=>{
    if(charts.some(v=>v.canvas.clientWidth!==v.box.w||v.canvas.clientHeight!==v.box.h))show(pinned);
  }).observe(byId('pair'));
  document.body.dataset.ready='true';
}
init().catch(e=>{byId('status').textContent='Could not load family scores. '+e.message;console.error(e)});

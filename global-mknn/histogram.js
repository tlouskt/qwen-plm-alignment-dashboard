'use strict';
const $ = id => document.getElementById(id);
const fmt = n => n.toLocaleString('en-US');
const score = k => (k/10).toFixed(1);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const params = new URLSearchParams(location.search);
const validOption = (el, value) => Array.from(el.options).some(o => o.value === value);
const optionList = map => Object.entries(map).map(([id, label]) => new Option(label,id));
const PAGE = 15;
let meta, root, pair, roster, keys, scores, ids, offset, ordered, filtered, page = 0;
let count, lo, hi, same, bucket = -1, zoom = false, generation = 0;
let graphCache = new Map();
const pval = x => x === 0 ? '0' : x.toFixed(x < .0001 ? 6 : 5);
const items = (a,b) => Array.from({length:b-a+1},(_,i)=>a+i);
const label = r => meta.qwen[r.q]+' × '+meta.plm[r.p];
const selected = () => meta.pairs.find(r => r.q === $('q').value && r.p === $('p').value);
function updateUrl() {
  const query = new URLSearchParams({cohort:$('cohort').value,q:pair.q,p:pair.p});
  if(bucket >= 0) query.set('score',score(bucket));
  if(zoom) query.set('zoom','tail');
  history.replaceState(null,'','?'+query+location.hash);
}
async function fetchOK(path){
  const res = await fetch(path);
  if(!res.ok) throw Error('Download failed ('+res.status+').');
  return res;
}
async function unzip(path){
  const raw = new Uint8Array(await (await fetchOK(path)).arrayBuffer());
  return pako.ungzip(raw);
}
function showError(el,e){
  el.textContent='Could not load this view. '+e.message+' ';
  const retry=document.createElement('button');
  retry.textContent='Reload'; retry.onclick=()=>location.reload(); el.append(retry);
}
async function openCohort(initial=false){
  const g=++generation;
  const c=$('cohort').value;
  const q=initial?params.get('q'):$('q').value,p=initial?params.get('p'):$('p').value;
  root='data/'+c+'/';
  $('report').hidden=true; $('status').textContent='Loading the cohort…';
  $('q').disabled=$('p').disabled=true;
  graphCache=new Map(); scores=roster=null;
  try {
    const data=await (await fetchOK(root+'summary.json')).json();
    if(g!==generation)return;
    meta=data;
    $('q').replaceChildren(...optionList(meta.qwen));
    $('p').replaceChildren(...optionList(meta.plm));
    $('q').value=validOption($('q'),q)?q:'qwen3_14b';
    $('p').value=validOption($('p'),p)?p:'prott5';
    $('q').disabled=$('p').disabled=false;
    const first=c==='cohort001';
    const panels=first?58:96;
    $('pool').innerHTML='<b>'+fmt(meta.n)+' unique sequences</b> · '+panels+' Pfam panels + Cohort0 · One global search · '+meta.pairs.length+' model pairs';
    $('methodPool').textContent=meta.cohort+' combines '+(first?'118,751 distinct sequences from 58 panels with 1,964 additional sequences from Cohort0.':'152,899 distinct sequences from 96 panels with 1,951 additional sequences from Cohort0.')+' A protein can have neighbors from any family. The neighborhood can change when the cohort grows.';
    $('download').href=root+'histograms.csv';
    $('figure').href='figures/'+c+'.png';
    $('overviewTitle').textContent='Compare all '+meta.pairs.length+' histograms';
    $('status').textContent=''; $('report').hidden=false;
    if(initial){
      const k=Number(params.get('score'))*10;
      if(params.has('score')&&Number.isInteger(k)&&k>=0&&k<=10)bucket=k;
      zoom=params.get('zoom')==='tail'&&(bucket<0||bucket>=5);
    }
    await openPair();
  } catch(e){if(g===generation)showError($('status'),e)}
}
async function openPair(){
  const g=++generation;
  pair=selected(); scores=null; page=0;
  $('pair').textContent=label(pair);
  $('stats').innerHTML='<strong>Mean mKNN '+pair.mean.toFixed(5)+'</strong> · '+(100*pair.counts[0]/meta.n).toFixed(2)+'% share none · '+fmt(pair.counts[10])+' share all ten';
  $('score').replaceChildren(new Option('All scores','-1'),...items(0,10).map(k=>new Option(score(k)+'  ·  '+fmt(pair.counts[k])+' proteins',k)));
  $('score').value=String(bucket);
  $('csv').disabled=true; $('matches').textContent='Loading proteins…';
  $('proteins').replaceChildren(); $('pages').hidden=$('columns').hidden=true;
  drawChart(); overview(); updateUrl();
  try{
    const [people,raw]=await Promise.all([roster||unzip(root+'roster.bin').then(buf=>JSON.parse(new TextDecoder().decode(buf))),unzip(root+pair.q+'__'+pair.p+'.bin')]);
    if(g!==generation)return;
    const n=meta.n;
    if(people.length!==n||raw.length<4*n)throw Error('Incomplete protein list.');
    if(!roster){
      roster=people; keys=roster.map(([id,name])=>(id+' '+name).toLowerCase());
    }
    count=raw.subarray(0,n); lo=raw.subarray(n,2*n); hi=raw.subarray(2*n,3*n); same=raw.subarray(3*n,4*n);
    ids=new Uint32Array(raw.buffer,raw.byteOffset+4*n,(raw.length-4*n)/4);
    offset=new Uint32Array(n+1);
    let hist=Array(11).fill(0);
    ordered=new Uint32Array(n);
    for(let i=0;i<n;i++){offset[i+1]=offset[i]+count[i];hist[count[i]]++;ordered[i]=i}
    if(offset[n]!==ids.length||hist.some((v,i)=>v!==pair.counts[i]))throw Error('Histogram count mismatch.');
    ordered.sort((a,b)=>count[b]-count[a]||same[b]-same[a]||a-b);
    scores=raw; filter();
  }catch(e){if(g===generation)showError($('matches'),e)}
}
function describe(k){
  if(k===-1){
    $('readout').innerHTML='<strong>All scores</strong><span>'+fmt(meta.n)+' proteins in draw 1</span><span>Select any bar to see its proteins below.</span>';
    return;
  }
  const n=pair.counts[k];
  $('readout').innerHTML='<strong>mKNN '+score(k)+'</strong><span>'+k+' of 10 neighbors shared</span><span><b>'+fmt(n)+'</b> / '+fmt(meta.n)+' = <b>'+pval(n/meta.n)+'</b></span><span>32 draws · '+fmt(pair.low[k])+'–'+fmt(pair.high[k])+' proteins</span>';
}
function selectBucket(k){
  bucket=k; $('score').value=String(k);
  if(k>=0&&k<5)zoom=false;
  drawChart(); updateUrl(); filter();
}
function setZoom(value){
  zoom=value;
  if(zoom&&bucket>=0&&bucket<5)selectBucket(-1);
  else {drawChart();updateUrl()}
}
function drawChart(){
  if(!pair||$('report').hidden)return;
  $('all').setAttribute('aria-pressed',String(!zoom)); $('tail').setAttribute('aria-pressed',String(zoom));
  const w=$('plot').clientWidth;
  if(!w)return;
  const narrow=w<600, h=narrow?300:337;
  const ks=items(zoom?5:0,10);
  const top=26,bottom=h-52,left=zoom?(narrow?65:81):(narrow?47:62),right=w-6;
  const step=(right-left)/ks.length, bw=step*.68;
  const max=Math.max(...ks.map(k=>pair.counts[k]/meta.n));
  const base=zoom?Math.pow(10,Math.floor(Math.log10(max/4))):.1;
  const tick=zoom?Math.ceil(max/4/base)*base:.2;
  const yMax=tick*Math.ceil(max/tick);
  const places=zoom?Math.max(2,Math.ceil(-Math.log10(base))):1;
  const y=v=>bottom-(bottom-top)*v/yMax;
  let s='<svg width="'+w+'" height="'+h+'" role="group" aria-label="mKNN probability histogram. Select a score to filter proteins.">';
  for(let i=0;i<=Math.round(yMax/tick);i++){
    const v=i*tick;
    s+='<line class="'+(i?'gridline':'base')+'" x1="'+left+'" x2="'+right+'" y1="'+y(v)+'" y2="'+y(v)+'"/><text x="'+(left-7)+'" y="'+(y(v)+4)+'" text-anchor="end">'+v.toFixed(places)+'</text>';
  }
  s+='<text class="axis-title" transform="translate(13 '+((top+bottom)/2)+') rotate(-90)" text-anchor="middle">Probability, P(mKNN = x)</text>';
  s+='<text class="axis-title" x="'+((left+right)/2)+'" y="'+(h-5)+'" text-anchor="middle">mKNN score</text>';
  ks.forEach((k,j)=>{
    const x=left+step*(j+.5), n=pair.counts[k], v=n/meta.n;
    s+='<g tabindex="0" role="button" aria-pressed="'+(bucket===k)+'" class="bin'+(bucket===k?' active':'')+'" data-k="'+k+'" aria-label="mKNN '+score(k)+', '+fmt(n)+' proteins, probability '+pval(v)+'">';
    s+='<rect class="area" x="'+(x-step*.48)+'" y="1" width="'+(step*.96)+'" height="'+(bottom+25)+'" rx="4"/>';
    s+='<rect class="bar" x="'+(x-bw/2)+'" y="'+y(v)+'" width="'+bw+'" height="'+(bottom-y(v))+'"/>';
    if(n&&bottom-y(v)<2)s+='<circle class="bar" cx="'+x+'" cy="'+y(v)+'" r="2.5"/>';
    if(step>65)s+='<text class="value" x="'+x+'" y="'+(y(v)-10)+'" text-anchor="middle">'+pval(v)+'</text>';
    s+='<text x="'+x+'" y="'+(bottom+20)+'" text-anchor="middle">'+score(k)+'</text></g>';
  });
  $('plot').innerHTML=s+'</svg>';
  $('plot').querySelectorAll('.bin').forEach(el=>{
    const k=Number(el.dataset.k);
    el.onpointerenter=e=>{if(e.pointerType==='mouse')describe(k)};
    el.onpointerleave=()=>describe(bucket); el.onfocus=()=>describe(k); el.onblur=()=>describe(bucket);
    el.onclick=()=>selectBucket(k);
    el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();selectBucket(k);$('plot').querySelector('[data-k="'+k+'"]').focus()}};
  });
  describe(bucket);
  $('hint').textContent=(zoom?'Zoomed to 0.5–1.0. Probabilities still use all '+fmt(meta.n)+' proteins. ':'')+'Select a score anywhere in its column. Dots mark nonzero bars shorter than two pixels. Draws vary only how exact ties are broken.';
}
function overview(){
  $('grid').replaceChildren();
  const max=Math.ceil(5*Math.max(...meta.pairs.map(x=>Math.max(...x.counts)))/meta.n)/5;
  for(const r of meta.pairs){
    const b=document.createElement('button');
    b.className='mini';b.setAttribute('aria-pressed',String(pair===r));
    b.innerHTML=esc(label(r))+'<span>Mean '+r.mean.toFixed(5)+'</span>';
    let s='<svg viewBox="0 0 250 103" aria-hidden="true"><path d="M27 8 H247 M27 81 H247" stroke="#465965"/><text x="23" y="13" text-anchor="end">'+max.toFixed(1)+'</text><text x="23" y="85" text-anchor="end">0</text>';
    r.counts.forEach((n,k)=>{
      const h=73*n/meta.n/max;
      s+='<rect x="'+(30+20*k)+'" y="'+(81-h)+'" width="14" height="'+h+'" fill="#82c0f5"/>';
      if(k%5===0)s+='<text x="'+(37+20*k)+'" y="98" text-anchor="middle">'+score(k)+'</text>';
    });
    b.insertAdjacentHTML('beforeend',s+'</svg>');
    b.onclick=()=>{$('q').value=r.q;$('p').value=r.p;openPair();$('pair').scrollIntoView({block:'start'})};
    $('grid').append(b);
  }
}

function filter(){
  if(!scores)return;
  const term=$('search').value.toLowerCase().trim();
  const stable=$('stable').checked;
  filtered=ordered.filter(i=>(bucket<0||count[i]===bucket)&&(!stable||same[i]===meta.draws)&&(!term||keys[i].includes(term)));
  page=0;
  $('matches').textContent=fmt(filtered.length)+' of '+fmt(bucket<0?meta.n:pair.counts[bucket])+' proteins'+(bucket<0?' across all scores':' at mKNN '+score(bucket))+' · Highest score first, then most consistent across draws';
  $('csv').disabled=!filtered.length;
  showRows();
}
function link(i){
  return '<a href="https://www.uniprot.org/uniprotkb/'+encodeURIComponent(roster[i][0])+'/entry" target="_blank" rel="noopener noreferrer">'+esc(roster[i][0])+'</a>';
}
function getTop(model){
  if(!graphCache.has(model)){
    if(graphCache.size>=4)graphCache.delete(graphCache.keys().next().value);
    const n=meta.n;
    const file=unzip(root+model+'.bin').then(a=>{
      if(a.byteLength!==40*n)throw Error('Incomplete neighbor list.');
      return new Uint32Array(a.buffer,a.byteOffset,10*n);
    });
    graphCache.set(model,file);
  }
  return graphCache.get(model);
}
async function expand(box,i){
  if(!box.open||box.querySelector('.expand'))return;
  const g=generation;
  const div=document.createElement('div'); div.className='expand';box.append(div);
  const common=new Set(ids.subarray(offset[i],offset[i+1]));
  div.innerHTML='<div class="row"><strong>'+common.size+' shared out of 10 · mKNN '+score(common.size)+'</strong>'+link(i)+'</div>'+
    (common.size?'<p class="highlight">Shared neighbors</p><div>'+[...common].map(j=>esc(roster[j][1])+' · '+link(j)).join('<br>')+'</div>':'<p>The two top 10 lists have no IDs in common.</p>');
  const full=document.createElement('div');full.innerHTML='<p>Loading both top 10 lists…</p>';div.append(full);
  try{
    const [a,b]=await Promise.all([getTop(pair.q),getTop(pair.p)]);
    if(g!==generation||!box.isConnected)return;
    const list=(arr,model)=>'<div><h3>'+esc(model)+' · top 10</h3><ol>'+[...arr.subarray(10*i,10*i+10)].map(j=>'<li class="'+(common.has(j)?'match':'')+'">'+esc(roster[j][1])+'<small>'+link(j)+(common.has(j)?' · Shared':'')+'</small></li>').join('')+'</ol></div>';
    full.className='neighbors'; full.innerHTML=list(a,meta.qwen[pair.q])+list(b,meta.plm[pair.p]);
  }catch(e){if(g===generation)showError(full,e)}
}
function showRows(){
  const start=page*PAGE;
  $('proteins').replaceChildren();
  for(const i of filtered.subarray(start,start+PAGE)){
    const el=document.createElement('details');
    el.className='protein';
    el.innerHTML='<summary><span>'+esc(roster[i][1])+'<small>'+esc(roster[i][0])+'</small></span><strong>'+score(count[i])+'</strong><span>'+score(lo[i])+'–'+score(hi[i])+'</span><span>'+same[i]+'/'+meta.draws+'</span></summary>';
    el.ontoggle=()=>expand(el,i);
    $('proteins').append(el);
  }
  $('columns').hidden=!filtered.length; $('pages').hidden=filtered.length<=PAGE;
  $('page').textContent=fmt(start+1)+'–'+fmt(Math.min(filtered.length,start+PAGE))+' of '+fmt(filtered.length);
  $('prev').disabled=!page; $('next').disabled=start+PAGE>=filtered.length;
  if(!filtered.length)$('proteins').textContent='No proteins match these filters.';
}
function changePage(delta){
  page+=delta; showRows(); $('explorer').scrollIntoView({block:'start'});
}
function csvField(value){
  const v=String(value);
  return '"'+(/^[=+@\-\t\r]/.test(v)?"'":'')+v.replaceAll('"','""')+'"';
}
function saveFiltered(){
  if(!scores||!filtered.length)return;
  const chunks=['cohort,qwen,protein_model,protein_id,protein_name,mknn,shared_count,minimum_mknn,maximum_mknn,draws_same_score,total_draws,shared_ids,shared_names\r\n'];
  const prefix=[meta.cohort,meta.qwen[pair.q],meta.plm[pair.p]].map(csvField).join(',')+',';
  let lines=[];
  for(const i of filtered){
    const shared=[...ids.subarray(offset[i],offset[i+1])];
    lines.push(prefix+[...roster[i],score(count[i]),count[i],score(lo[i]),score(hi[i]),same[i],meta.draws,shared.map(j=>roster[j][0]).join(' | '),shared.map(j=>roster[j][1]).join(' | ')].map(csvField).join(',')+'\r\n');
    if(lines.length===1000){chunks.push(lines.join(''));lines=[]}
  }
  chunks.push(lines.join(''));
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(chunks,{type:'text/csv;charset=utf-8'}));
  a.download=[meta.cohort,pair.q,pair.p,bucket<0?'all':score(bucket),$('stable').checked?'stable':'draw1'].join('_')+'.csv';
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}
$('cohort').onchange=()=>openCohort();
$('q').onchange=$('p').onchange=openPair;
$('score').onchange=()=>selectBucket(Number($('score').value));
$('all').onclick=()=>setZoom(false);
$('tail').onclick=()=>setZoom(true);
$('search').oninput=$('stable').onchange=filter;
$('prev').onclick=()=>changePage(-1); $('next').onclick=()=>changePage(1);
$('csv').onclick=saveFiltered;
new ResizeObserver(drawChart).observe($('plot'));
if(validOption($('cohort'),params.get('cohort')))$('cohort').value=params.get('cohort');
openCohort(true);

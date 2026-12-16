'use strict';
const $ = id => document.getElementById(id);
const fmt = n => n.toLocaleString('en-US');
const score = k => (k/10).toFixed(1);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const params = new URLSearchParams(location.search);
const cohort='cohort001';
const PAGE = 15;
let meta, root, pair, roster, keys, scores, ids, offset, ordered, filtered, page = 0;
let count, lo, hi, same, bucket = -1, generation = 0;
let graphCache = new Map();
const pval = x => x === 0 ? '0' : x.toFixed(x < .0001 ? 7 : 5);
const items = (a,b) => Array.from({length:b-a+1},(_,i)=>a+i);
const label = r => meta.qwen[r.q]+' × '+meta.plm[r.p];
function updateUrl() {
  const query = new URLSearchParams({cohort,q:pair.q,p:pair.p});
  if(bucket >= 0) query.set('score',score(bucket));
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
async function openCohort(){
  const c=cohort;
  root='data/'+c+'/';
  try {
    meta=await (await fetchOK(root+'summary.json')).json();
    const q=params.get('q'),p=params.get('p');
    const requested=meta.pairs.find(r=>r.q===q&&r.p===p);
    const k=Number(params.get('score'))*10;
    if(params.has('score')&&Number.isInteger(k)&&k>=0&&k<=10)bucket=k;
    const first=c==='cohort001';
    const panels=first?58:96;
    $('pool').innerHTML='<b>'+meta.cohort+' · '+fmt(meta.n)+' unique sequences · k = 10</b> · '+panels+' Pfam panels + Cohort0 · One global search · '+meta.pairs.length+' model pairs';
    $('guide').innerHTML='The <b>mKNN score</b> above each chart averages all proteins. Each bar shows <b>P(mKNN)</b>, the fraction of the '+fmt(meta.n)+' proteins with the score on the x-axis. Select a chart to explore its proteins.';
    $('methodPool').textContent=meta.cohort+' combines '+(first?'118,751 distinct sequences from 58 panels with 1,964 additional sequences from Cohort0.':'152,899 distinct sequences from 96 panels with 1,951 additional sequences from Cohort0.')+' A protein can have neighbors from any family. The neighborhood can change when the cohort grows.';
    $('download').href=root+'histograms.csv';
    $('heat-download').href='figures/'+c+'-heatmap.png?v=k10';
    $('figure').href='figures/'+c+'.png?v=k10';
    $('status').textContent=''; $('report').hidden=false;
    overview();
    heatmap();
    await openPair(requested?.q||'qwen3_14b',requested?.p||'prott5');
    if(['#focus','#explorer','#heatmap'].includes(location.hash))$(location.hash.slice(1)).scrollIntoView();
  } catch(e){showError($('status'),e)}
}
async function openPair(q,p){
  const g=++generation;
  pair=meta.pairs.find(r=>r.q===q&&r.p===p); scores=null; page=0;
  document.querySelectorAll('.mini,.heat-cell').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.q===q&&b.dataset.p===p)));
  $('pair').textContent=label(pair);
  const tailN=pair.counts.slice(5).reduce((a,b)=>a+b,0);
  $('stats').innerHTML='<strong>mKNN score '+pair.mean.toFixed(5)+'</strong> · '+(100*pair.counts[0]/meta.n).toFixed(2)+'% share none · '+(100*tailN/meta.n).toFixed(2)+'% share at least five · '+fmt(pair.counts[10])+(pair.counts[10]===1?' shares':' share')+' all ten';
  $('exact').innerHTML='<b>k = 10</b> · Both panels use all <b>'+fmt(meta.n)+' proteins</b> from the first tie draw. The upper tail uses a smaller y-axis scale.';
  $('score').replaceChildren(new Option('All scores','-1'),...items(0,10).map(k=>new Option(score(k)+'  ·  '+fmt(pair.counts[k])+' proteins',k)));
  $('score').value=String(bucket);
  $('csv').disabled=true; $('matches').textContent='Loading proteins…';
  $('proteins').replaceChildren(); $('pages').hidden=$('columns').hidden=true;
  drawChart(); updateUrl();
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
    const c=pair.counts[3];
    $('readout').innerHTML='<strong>Example · 3 shared neighbors</strong><span>P(0.3) = '+fmt(c)+' / '+fmt(meta.n)+' ≈ <b>'+pval(c/meta.n)+'</b></span><span>All 11 bars sum to 1.</span>';
    return;
  }
  const n=pair.counts[k];
  $('readout').innerHTML='<strong>'+k+' of 10 neighbors shared</strong><span>P('+score(k)+') = <b>'+fmt(n)+'</b> / '+fmt(meta.n)+(n?' ≈ ':' = ')+'<b>'+pval(n/meta.n)+'</b></span><span>Count across 32 tie draws · '+fmt(pair.low[k])+'–'+fmt(pair.high[k])+' proteins</span>';
}
function selectBucket(k){
  bucket=k; $('score').value=String(k);
  drawChart(); updateUrl(); filter();
}
function drawChart(){
  if(!pair||$('report').hidden)return;
  histogram($('plot'),false);
  histogram($('zoomPlot'),true);
  describe(bucket);
  $('hint').textContent='Select a score to filter the list below. Dots mark positive probabilities whose bars would be shorter than two pixels. Filtering the list leaves both distributions unchanged.';
}
function histogram(target,zoom){
  const w=target.clientWidth;
  if(!w)return;
  const narrow=w<540, h=innerWidth<1150?278:304;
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
  s+='<text class="axis-title" transform="translate(13 '+((top+bottom)/2)+') rotate(-90)" text-anchor="middle">P(mKNN)</text>';
  s+='<text class="axis-title" x="'+((left+right)/2)+'" y="'+(h-5)+'" text-anchor="middle">mKNN</text>';
  ks.forEach((k,j)=>{
    const x=left+step*(j+.5), n=pair.counts[k], v=n/meta.n;
    s+='<g tabindex="0" role="button" aria-pressed="'+(bucket===k)+'" class="bin'+(bucket===k?' active':'')+'" data-k="'+k+'" aria-label="mKNN '+score(k)+', '+fmt(n)+' proteins, probability '+pval(v)+'">';
    s+='<rect class="area" x="'+(x-step*.48)+'" y="1" width="'+(step*.96)+'" height="'+(bottom+25)+'" rx="4"/>';
    s+='<rect class="bar" x="'+(x-bw/2)+'" y="'+y(v)+'" width="'+bw+'" height="'+(bottom-y(v))+'"/>';
    if(n&&bottom-y(v)<2)s+='<circle class="bar" cx="'+x+'" cy="'+y(v)+'" r="2.5"/>';
    if(step>65)s+='<text class="value" x="'+x+'" y="'+(y(v)-10)+'" text-anchor="middle">'+pval(v)+'</text>';
    s+='<text x="'+x+'" y="'+(bottom+20)+'" text-anchor="middle">'+score(k)+'</text></g>';
  });
  target.innerHTML=s+'</svg>';
  target.querySelectorAll('.bin').forEach(el=>{
    const k=Number(el.dataset.k);
    el.onpointerenter=e=>{if(e.pointerType==='mouse')describe(k)};
    el.onpointerleave=()=>describe(bucket); el.onfocus=()=>describe(k); el.onblur=()=>describe(bucket);
    el.onclick=()=>selectBucket(k);
    el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();selectBucket(k);target.querySelector('[data-k="'+k+'"]').focus()}};
  });
}
function explorePair(q,p){
  openPair(q,p);
  $('focus').scrollIntoView({block:'start'});
  history.replaceState(null,'',location.search+'#focus');
}
function heatmap(){
  const means=meta.pairs.map(r=>r.mean);
  const low=Math.floor(Math.min(...means)*1000)/1000;
  const high=Math.max(low+.001,Math.ceil(Math.max(...means)*1000)/1000);
  const colors=[[44,39,102],[53,83,143],[39,137,153],[91,202,166],[235,247,154]];
  $('ramp').style.background='linear-gradient(to right,'+colors.map(rgb=>'rgb('+rgb+')').join(',')+')';
  $('scale').innerHTML=[low,(low+high)/2,high].map(x=>'<span>'+x.toFixed(4)+'</span>').join('');
  $('heat-note').textContent='Each cell averages the first-draw scores of all '+fmt(meta.n)+' proteins, including zeros. Select a cell to explore its histogram and proteins.';
  const table=$('heatmap').querySelector('table');
  const qs=Object.keys(meta.qwen);
  table.innerHTML='<thead><tr><th scope="col">Protein model</th>'+qs.map(q=>'<th scope="col">'+esc(meta.qwen[q]).replace('-','<span class="model-hyphen">-</span><wbr>')+'</th>').join('')+'</tr></thead>';
  const body=table.createTBody();
  for(const [p,name] of Object.entries(meta.plm)){
    const row=body.insertRow();
    row.innerHTML='<th scope="row">'+esc(name)+'</th>';
    for(const q of qs){
      const r=meta.pairs.find(x=>x.q===q&&x.p===p);
      const pos=(colors.length-1)*(r.mean-low)/(high-low);
      const i=Math.min(Math.floor(pos),colors.length-2);
      const rgb=colors[i].map((v,k)=>Math.round(v+(colors[i+1][k]-v)*(pos-i)));
      const light=rgb.map(v=>v/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
      const luminance=.2126*light[0]+.7152*light[1]+.0722*light[2];
      const b=document.createElement('button');
      b.className='heat-cell'; b.dataset.q=q; b.dataset.p=p;
      b.textContent=r.mean.toFixed(5);
      b.setAttribute('aria-label',label(r)+', mKNN score '+b.textContent+'. Explore proteins');
      b.style.backgroundColor='rgb('+rgb+')';
      b.style.color=luminance>.179?'#000':'#fff';
      b.onclick=()=>explorePair(q,p);
      row.insertCell().append(b);
    }
  }
}
function overview(){
  const qs=Object.keys(meta.qwen);
  const max=Math.ceil(5*Math.max(...meta.pairs.map(r=>Math.max(...r.counts)))/meta.n)/5;
  const grid=$('grid');
  grid.innerHTML='<div class="matrix-head"><span>Protein model</span>'+qs.map(q=>'<span>'+esc(meta.qwen[q])+'</span>').join('')+'</div>';
  for(const p of Object.keys(meta.plm)){
    const row=document.createElement('section');
    row.className='matrix-row';
    row.innerHTML='<h3>'+esc(meta.plm[p])+'</h3>';
    for(const q of qs){
      const r=meta.pairs.find(x=>x.q===q&&x.p===p);
      const b=document.createElement('button');
      b.className='mini'; b.dataset.q=q; b.dataset.p=p;
      b.setAttribute('aria-label',label(r)+', mKNN score '+r.mean.toFixed(5)+'. Explore proteins');
      b.innerHTML='<span class="mobile-label">'+esc(meta.qwen[q])+'</span><span class="mini-mean">mKNN score <b>'+r.mean.toFixed(5)+'</b></span>';
      let s='<svg viewBox="0 0 216 111" aria-hidden="true">';
      for(const fraction of [0,.5,1]){
        const y=73-65*fraction;
        s+='<path d="M39 '+y+' H212" stroke="#405160"/><text x="34" y="'+(y+4)+'" text-anchor="end">'+(fraction*max).toFixed(1)+'</text>';
      }
      s+='<text transform="translate(10 43) rotate(-90)" class="pmf-label" text-anchor="middle">P(mKNN)</text>';
      for(const [k,n] of r.counts.entries()){
        const x=47+15.7*k, height=65*n/meta.n/max;
        s+='<g><title>'+esc(label(r))+' · '+k+' shared · '+fmt(n)+' of '+fmt(meta.n)+' proteins · P('+score(k)+') ≈ '+pval(n/meta.n)+'</title>';
        s+='<rect x="'+(x-7.8)+'" width="15.6" y="4" height="70" fill="transparent"/>';
        s+='<rect class="mini-bar" x="'+(x-5.9)+'" y="'+(73-height)+'" width="11.8" height="'+height+'"/></g>';
        if(k%2===0)s+='<text x="'+x+'" y="88" text-anchor="middle">'+score(k)+'</text>';
      }
      b.insertAdjacentHTML('beforeend',s+'<text x="126" y="105" text-anchor="middle">mKNN</text></svg>');
      b.onclick=()=>explorePair(q,p);
      row.append(b);
    }
    grid.append(row);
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
  const chunks=['cohort,qwen,protein_model,protein_id,protein_name,mknn_draw_1,shared_count_draw_1,minimum_mknn_across_draws,maximum_mknn_across_draws,draws_same_score,total_draws,shared_ids_draw_1,shared_names_draw_1\r\n'];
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
$('score').onchange=()=>selectBucket(Number($('score').value));
$('search').oninput=$('stable').onchange=filter;
$('prev').onclick=()=>changePage(-1); $('next').onclick=()=>changePage(1);
$('csv').onclick=saveFiltered;
new ResizeObserver(drawChart).observe($('plot'));
openCohort();

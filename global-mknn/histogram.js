'use strict';
const $ = id => document.getElementById(id);
const fmt = n => n.toLocaleString('en-US');
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const params = new URLSearchParams(location.search);
const K=params.get('k')==='590'?590:1179, BINS=50, PAGE=15;
const root=cohortPath+'data/k'+K+'/', tailMin=Math.floor(K/2)+1;
const figures=cohortPath+'figures/k'+K+'/';
document.querySelectorAll('[data-size]').forEach(el=>el.textContent=fmt(K));
$('possible-scores').textContent=fmt(K+1);
$('bin-max').textContent=fmt(Math.floor(K/BINS));
$('tail-min').textContent=fmt(tailMin);
$('score-example').textContent=K===590
  ?'For example, 295 shared IDs give a score of 295 / 590 = 0.5.'
  :'For example, 393 shared IDs give a score of 393 / 1,179 = 1/3.';
for (const [id,path] of Object.entries({'scores-download':root+'model_pair_scores.csv',download:root+'histograms.csv',figure:figures+'cross.png','within-figure':figures+'within.png','heat-download':figures+'heatmap.png'})) {
  $(id).setAttribute('href',path);
  $(id).download=cohortLabel+'-k'+K+'-'+path.split('/').pop();
}
document.querySelector('#k-options a[data-k="'+K+'"]').setAttribute('aria-current','page');
const score = k => (k/K).toFixed(6);
const pval = x => x === 0 ? '0' : x.toFixed(x < .0001 ? 7 : 5);
const items = (a,b) => Array.from({length:b-a+1},(_,i)=>a+i);
const binIndex = k => Math.ceil(BINS*k/K);
const binLabel = b => b===0?'Exactly 0':'('+((b-1)/BINS).toFixed(2)+', '+(b/BINS).toFixed(2)+']';
const bounds = b => b===0?[0,0]:[Math.floor((b-1)*K/BINS)+1,Math.floor(b*K/BINS)];
let meta, pair, roster, keys, scores, ordered, filtered, page=0;
let count, lo, hi, same, bucket=-1, exact=-1, generation=0;
const modelName = key => meta.qwen[key] || meta.plm[key];
const label = r => modelName(r.q)+' × '+modelName(r.p);
const findPair = (q,p) => meta.pairs.find(r=>r.q===q&&r.p===p||r.q===p&&r.p===q);
function updateUrl(){
  const query=new URLSearchParams({cohort,k:K,q:pair.q,p:pair.p});
  if(bucket>=0)query.set('bin',bucket);
  if(exact>=0)query.set('shared',exact);
  history.replaceState(null,'','?'+query+location.hash);
  for(const link of document.querySelectorAll('#k-options a')){
    const other=new URLSearchParams({cohort,k:link.dataset.k,q:pair.q,p:pair.p});
    link.setAttribute('href','?'+other+'#histograms');
  }
}
async function fetchOK(path){
  const res=await fetch(path);
  if(!res.ok)throw Error('Download failed ('+res.status+').');
  return res;
}
async function unzip(path){
  const raw=new Uint8Array(await (await fetchOK(path)).arrayBuffer());
  return pako.ungzip(raw);
}
function showError(el,e){
  el.textContent='Could not load this view. '+e.message+' ';
  const retry=document.createElement('button');
  retry.textContent='Reload'; retry.onclick=()=>location.reload(); el.append(retry);
}
// The score table and histogram explorer use the same ordered roster for the selected cohort.
const peopleRequest=unzip(root+'roster.bin').then(buf=>JSON.parse(new TextDecoder().decode(buf)));
async function openCohort(){
  try{
    meta=await (await fetchOK(root+'summary.json')).json();
    if(meta.cohort!==cohortLabel||meta.k!==K||meta.n!==cohortN||meta.draws!==32||meta.pairs.length!==45)throw Error('Unexpected cohort or model count.');
    for(const r of meta.pairs){
      if(r.counts.length!==K+1||r.counts.reduce((a,b)=>a+b,0)!==meta.n)throw Error('Incomplete histogram.');
      const mean=r.counts.reduce((sum,n,k)=>sum+n*k,0)/(K*meta.n);
      if(Math.abs(mean-r.mean)>1e-12)throw Error('Score mismatch.');
      r.bins=Array(BINS+1).fill(0);
      for(const [k,n] of r.counts.entries())r.bins[binIndex(k)]+=n;
    }
    const requested=findPair(params.get('q'),params.get('p'));
    const bin=Number(params.get('bin')),shared=Number(params.get('shared'));
    if(params.has('bin')&&Number.isInteger(bin)&&bin>=0&&bin<=BINS)bucket=bin;
    if(params.has('shared')&&Number.isInteger(shared)&&shared>=0&&shared<=K){
      exact=shared; bucket=binIndex(shared);
    }
    $('pool').innerHTML='<b>'+esc(meta.cohort)+' · '+fmt(meta.n)+' unique sequences · k = '+fmt(K)+'</b> · '+(isCohort002?96:58)+' Pfam panels + Cohort0 · One global search · '+meta.pairs.length+' model pairs';
    $('methodPool').textContent=meta.cohort+' combines '+(isCohort002?'152,899 distinct sequences from 96 panels with 1,951':'118,751 distinct sequences from 58 panels with 1,964')+' additional sequences from Cohort0. A protein can have neighbors from any family.';
    $('status').textContent=''; $('report').hidden=false;
    for(const within of [false,true]){
      const pairs=meta.pairs.filter(r=>Boolean(meta.plm[r.q])===within);
      overview(within,pairs);
    }
    heatmap();
    await openPair(requested?.q||'qwen3_14b',requested?.p||'prott5');
    if(location.hash==='#within-heatmap')history.replaceState(null,'',location.search+'#heatmap');
    if(['#focus','#explorer','#heatmap','#within','#overview'].includes(location.hash))$(location.hash.slice(1)).scrollIntoView();
  }catch(e){showError($('status'),e)}
}
async function openPair(q,p){
  const g=++generation;
  pair=findPair(q,p); scores=null; page=0;
  document.querySelectorAll('.mini,.heat-cell').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.q===pair.q&&b.dataset.p===pair.p)));
  $('pair').textContent=label(pair);
  $('explorer-pair').textContent=label(pair)+' · k = '+fmt(K);
  $('return').href=meta.plm[pair.q]?'#within':'#overview';
  $('return').textContent=meta.plm[pair.q]?'↑ Protein model histograms':'↑ Qwen3 × protein model histograms';
  const tailN=pair.bins.slice(BINS/2+1).reduce((a,b)=>a+b,0);
  $('stats').innerHTML='<strong>mKNN score '+pair.mean.toFixed(5)+'</strong> · '+fmt(pair.counts[0])+' '+(pair.counts[0]===1?'shares':'share')+' none ('+(100*pair.counts[0]/meta.n).toFixed(pair.counts[0]&&pair.counts[0]<13?4:2)+'%) · '+(100*tailN/meta.n).toFixed(2)+'% share at least '+fmt(tailMin)+' · '+fmt(pair.counts[K])+(pair.counts[K]===1?' shares':' share')+' all '+fmt(K);
  $('exact').innerHTML='<b>k = '+fmt(K)+'</b> · Each bar shows the fraction of all <b>'+fmt(meta.n)+' proteins</b> in an interval. Zero has its own bar. Positive bars include the right endpoint. The upper tail has its own y-axis scale.';
  $('score').replaceChildren(new Option('All scores','-1'),...pair.bins.map((n,b)=>new Option(binLabel(b)+' · '+fmt(n),b)));
  $('score').value=String(bucket);
  exactOptions();
  $('csv').disabled=true; $('matches').textContent='Loading proteins…';
  $('proteins').replaceChildren(); $('pages').hidden=$('columns').hidden=true;
  drawChart();updateUrl();
  try{
    const [people,raw]=await Promise.all([roster||peopleRequest,unzip(root+pair.q+'__'+pair.p+'.bin')]);
    if(g!==generation)return;
    const n=meta.n;
    if(people.length!==n||raw.byteLength!==8*n)throw Error('Incomplete protein list.');
    if(!roster){
      roster=people; keys=roster.map(([id,name])=>(id+' '+name).toLowerCase());
    }
    const values=new Uint16Array(raw.buffer,raw.byteOffset,4*n);
    count=values.subarray(0,n); lo=values.subarray(n,2*n); hi=values.subarray(2*n,3*n); same=values.subarray(3*n,4*n);
    const hist=Array(K+1).fill(0);
    ordered=new Uint32Array(n);
    for(let i=0;i<n;i++){
      if(lo[i]>count[i]||count[i]>hi[i]||hi[i]>K||same[i]<1||same[i]>meta.draws)throw Error('Invalid protein scores.');
      hist[count[i]]++;ordered[i]=i;
    }
    if(hist.some((v,i)=>v!==pair.counts[i]))throw Error('Histogram count mismatch.');
    ordered.sort((a,b)=>count[b]-count[a]||same[b]-same[a]||a-b);
    scores=values;filter();
  }catch(e){if(g===generation)showError($('matches'),e)}
}
function exactOptions(){
  const [a,b]=bucket<0?[0,K]:bounds(bucket);
  $('shared').replaceChildren(new Option('All counts','-1'),...items(a,b).map(k=>new Option(fmt(k)+' · '+score(k)+' · '+fmt(pair.counts[k])+' proteins',k)));
  $('shared').value=String(exact);
}
function describe(b,k=-1){
  if(b===-1&&k===-1){
    $('readout').innerHTML='<strong>All '+fmt(meta.n)+' proteins</strong><span>Each bar covers 0.02 of the score range, except the bar for exactly zero. All 51 bars sum to 1.</span>';
    return;
  }
  const [a,z]=k>=0?[k,k]:bounds(b);
  const n=k>=0?pair.counts[k]:pair.bins[b];
  const group=a===z?fmt(a):fmt(a)+'–'+fmt(z);
  const interval=k>=0?score(k):binLabel(b);
  $('readout').innerHTML='<strong>'+group+' of '+fmt(K)+' shared</strong><span>mKNN '+interval+'</span><span>Probability = <b>'+fmt(n)+'</b> / '+fmt(meta.n)+(n?' ≈ ':' = ')+'<b>'+pval(n/meta.n)+'</b></span>';
}
function selectBucket(b){
  bucket=b;exact=-1;
  $('score').value=String(bucket);
  exactOptions();drawChart();updateUrl();filter();
}
function selectExact(k){
  exact=k;
  if(k>=0&&bucket<0){
    bucket=binIndex(k);$('score').value=String(bucket);exactOptions();
  }
  drawChart();updateUrl();filter();
}
function drawChart(){
  if(!pair||$('report').hidden)return;
  histogram($('plot'),false);
  histogram($('zoomPlot'),true);
  describe(bucket,exact);
  $('hint').textContent='Select a bar to filter the protein list below. Dots mark positive probabilities shorter than two pixels. The plots and model-pair score always use the full cohort.';
}
function histogram(target,zoom){
  const w=target.clientWidth;
  if(!w)return;
  const h=innerWidth<1150?286:318;
  const ks=items(zoom?BINS/2+1:0,BINS);
  const peak=Math.max(1,...ks.map(b=>pair.bins[b]))/meta.n;
  const base=10**Math.floor(Math.log10(peak/4));
  const tick=Math.ceil(peak/4/base)*base;
  const steps=Math.ceil(peak/tick), yMax=tick*steps;
  const places=Math.max(1,Math.ceil(-Math.log10(base)));
  const top=18,bottom=h-54,left=47+places*(w<500?6.5:8),right=w-12;
  const step=(right-left)/ks.length,bw=step*.82;
  const y=v=>bottom-(bottom-top)*v/yMax;
  let s='<svg width="'+w+'" height="'+h+'" role="group" aria-label="mKNN probability histogram. Select a bar to filter proteins.">';
  for(let i=0;i<=steps;i++){
    const v=i*tick;
    s+='<line class="'+(i?'gridline':'base')+'" x1="'+left+'" x2="'+right+'" y1="'+y(v)+'" y2="'+y(v)+'"/><text x="'+(left-7)+'" y="'+(y(v)+4)+'" text-anchor="end">'+v.toFixed(places)+'</text>';
  }
  s+='<text class="axis-title" transform="translate(13 '+((top+bottom)/2)+') rotate(-90)" text-anchor="middle">P(mKNN)</text>';
  s+='<text class="axis-title" x="'+((left+right)/2)+'" y="'+(h-5)+'" text-anchor="middle">mKNN</text>';
  const tickEvery=zoom?5:(w<560?10:5);
  ks.forEach((b,j)=>{
    const x=left+step*(j+.5),n=pair.bins[b],v=n/meta.n;
    const active=bucket===b;
    s+='<g tabindex="0" role="button" aria-pressed="'+active+'" class="bin'+(active?' active':'')+'" data-k="'+b+'" aria-label="mKNN '+binLabel(b)+', '+fmt(n)+' proteins, probability '+pval(v)+'">';
    s+='<rect class="area" x="'+(x-step*.5)+'" y="1" width="'+step+'" height="'+(bottom+24)+'" rx="2"/>';
    s+='<rect class="bar" x="'+(x-bw/2)+'" y="'+y(v)+'" width="'+bw+'" height="'+(bottom-y(v))+'"/>';
    if(n&&bottom-y(v)<2)s+='<circle class="bar" cx="'+x+'" cy="'+y(v)+'" r="'+Math.min(2.3,bw/2)+'"/>';
    if(b%tickEvery===0)s+='<text x="'+(b?x+step/2:x)+'" y="'+(bottom+20)+'" text-anchor="middle">'+(b/BINS).toFixed(1)+'</text>';
    s+='</g>';
  });
  if(zoom)s+='<text x="'+left+'" y="'+(bottom+20)+'" text-anchor="middle">0.5</text>';
  target.innerHTML=s+'</svg>';
  target.querySelectorAll('.bin').forEach(el=>{
    const b=Number(el.dataset.k);
    el.onpointerenter=e=>{if(e.pointerType==='mouse')describe(b)};
    el.onpointerleave=()=>describe(bucket,exact);el.onfocus=()=>describe(b);el.onblur=()=>describe(bucket,exact);
    el.onclick=()=>selectBucket(b);
    el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();selectBucket(b);target.querySelector('[data-k="'+b+'"]').focus()}};
  });
}
function explorePair(q,p){
  openPair(q,p);
  $('focus').scrollIntoView({block:'start'});
  history.replaceState(null,'',location.search+'#focus');
}
function heatmap(){
  const panel=$('heatmap');
  const means=meta.pairs.map(r=>r.mean);
  const low=Math.floor(Math.min(...means)*1000)/1000;
  const high=Math.max(low+.001,Math.ceil(Math.max(...means)*1000)/1000);
  const colors=[[44,39,102],[53,83,143],[39,137,153],[91,202,166],[235,247,154]];
  panel.querySelector('.ramp').style.background='linear-gradient(to right,'+colors.map(rgb=>'rgb('+rgb+')').join(',')+')';
  panel.querySelector('.scale').innerHTML=[low,(low+high)/2,high].map(x=>'<span>'+x.toFixed(4)+'</span>').join('');
  const table=panel.querySelector('table');
  const models={...meta.qwen,...meta.plm};
  const columns=Object.keys(models);
  const header=name=>esc(name).replace('-', '-<wbr>').replace(' small open','<br> small open').replace(' UniRef50','<br> UniRef50');
  table.innerHTML='<thead><tr><th scope="col">Model</th>'+columns.map(q=>'<th scope="col">'+header(models[q])+'</th>').join('')+'</tr></thead>';
  const body=table.createTBody();
  for(const [p,name] of Object.entries(models)){
    const row=body.insertRow();
    row.innerHTML='<th scope="row">'+esc(name)+'</th>';
    for(const q of columns){
      if(q===p || (meta.qwen[q] && meta.qwen[p])){
        const td=row.insertCell();
        td.className='blank';
        td.setAttribute('aria-label',q===p?'Self-comparison':'Qwen3 pair not evaluated');
        continue;
      }
      const r=findPair(q,p);
      if(!r)throw Error('Missing scores for '+models[q]+' and '+name+'.');
      const pos=(colors.length-1)*(r.mean-low)/(high-low);
      const i=Math.min(Math.floor(pos),colors.length-2);
      const rgb=colors[i].map((v,k)=>Math.round(v+(colors[i+1][k]-v)*(pos-i)));
      const light=rgb.map(v=>v/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
      const luminance=.2126*light[0]+.7152*light[1]+.0722*light[2];
      const b=document.createElement('button');
      b.className='heat-cell'; b.dataset.q=r.q; b.dataset.p=r.p;
      b.textContent=r.mean.toFixed(5);
      b.setAttribute('aria-label',label(r)+', mKNN score '+b.textContent+'. Explore proteins');
      b.style.backgroundColor='rgb('+rgb+')';
      b.style.color=luminance>.179?'#000':'#fff';
      b.onclick=()=>explorePair(r.q,r.p);
      row.insertCell().append(b);
    }
  }
  // Show measured scores first when only the Qwen block would fit on a narrow screen.
  const wrap=panel.querySelector('.heat-wrap');
  const firstPLM=table.tHead.rows[0].cells[1+Object.keys(meta.qwen).length];
  new ResizeObserver(()=>{
    wrap.classList.toggle('scrollable',wrap.scrollWidth>wrap.clientWidth);
    if(!wrap.scrollLeft && firstPLM.offsetLeft+firstPLM.offsetWidth>wrap.clientWidth){
      wrap.scrollLeft=firstPLM.offsetLeft-table.tHead.rows[0].cells[0].offsetWidth-4;
    }
  }).observe(wrap);
}
function overview(within,pairs){
  const qs=within?Object.keys(meta.plm).slice(0,-1):Object.keys(meta.qwen);
  const max=Math.ceil(50*Math.max(...pairs.map(r=>Math.max(...r.bins)))/meta.n)/50;
  const grid=$(within?'within-grid':'grid');
  grid.innerHTML='<div class="matrix-head"><span>Protein model</span>'+qs.map(q=>'<span>'+esc(modelName(q))+'</span>').join('')+'</div>';
  for(const [index,p] of Object.keys(meta.plm).slice(within?1:0).entries()){
    const row=document.createElement('section');
    row.className='matrix-row';
    row.innerHTML='<h3>'+esc(meta.plm[p])+'</h3>';
    for(const q of (within?qs.slice(0,index+1):qs)){
      const r=findPair(q,p);
      const b=document.createElement('button');
      b.className='mini'; b.dataset.q=r.q; b.dataset.p=r.p;
      b.setAttribute('aria-label',label(r)+', mKNN score '+r.mean.toFixed(5)+'. Explore proteins');
      b.innerHTML='<span class="mobile-label">'+esc(modelName(q))+'</span><span class="mini-mean">mKNN score <b>'+r.mean.toFixed(5)+'</b></span>';
      let s='<svg viewBox="0 0 222 111" aria-hidden="true">';
      const left=49,step=164/(BINS+1);
      for(const fraction of [0,.5,1]){
        const y=73-65*fraction;
        s+='<path d="M49 '+y+' H213" stroke="#405160"/><text x="45" y="'+(y+4)+'" text-anchor="end">'+(fraction*max).toFixed(2)+'</text>';
      }
      s+='<text transform="translate(10 43) rotate(-90)" class="pmf-label" text-anchor="middle">P(mKNN)</text>';
      for(const [k,n] of r.bins.entries()){
        const x=left+step*(k+.5),height=65*n/meta.n/max;
        s+='<g><title>'+esc(label(r))+' · mKNN '+binLabel(k)+' · '+fmt(n)+' of '+fmt(meta.n)+' proteins · Probability '+pval(n/meta.n)+'</title>';
        s+='<rect x="'+(x-step/2)+'" width="'+step+'" y="4" height="70" fill="transparent"/>';
        s+='<rect class="mini-bar" x="'+(x-step*.42)+'" y="'+(73-height)+'" width="'+(step*.84)+'" height="'+height+'"/>';
        if(n&&height<1)s+='<circle class="rare" cx="'+x+'" cy="'+(73-height)+'" r="1.1"/>';
        s+='</g>';
        if(k%10===0)s+='<text x="'+(k?x+step/2:x)+'" y="88" text-anchor="middle">'+(k/BINS).toFixed(1)+'</text>';
      }
      b.insertAdjacentHTML('beforeend',s+'<text x="131" y="105" text-anchor="middle">mKNN</text></svg>');
      b.onclick=()=>explorePair(r.q,r.p);
      row.append(b);
    }
    grid.append(row);
  }
}
function filter(){
  if(!scores)return;
  const term=$('search').value.toLowerCase().trim();
  const stable=$('stable').checked;
  filtered=ordered.filter(i=>(exact>=0?count[i]===exact:bucket<0||binIndex(count[i])===bucket)&&(!stable||same[i]===meta.draws)&&(!term||keys[i].includes(term)));
  page=0;
  $('matches').textContent=fmt(filtered.length)+' of '+fmt(exact>=0?pair.counts[exact]:bucket<0?meta.n:pair.bins[bucket])+' proteins'+(exact>=0?' with '+fmt(exact)+' shared neighbors':bucket<0?' across all scores':' · mKNN '+binLabel(bucket))+' · Highest score first, then most consistent across draws';
  $('csv').disabled=!filtered.length;
  showRows();
}
function link(i){
  return '<a href="https://www.uniprot.org/uniprotkb/'+encodeURIComponent(roster[i][0])+'/entry" target="_blank" rel="noopener noreferrer">'+esc(roster[i][0])+'</a>';
}
async function expand(box,i){
  if(!box.open||box.querySelector('.expand'))return;
  const g=generation;
  const div=document.createElement('div'); div.className='expand';box.append(div);
  div.innerHTML='<div class="row"><strong>'+fmt(count[i])+' shared out of '+fmt(K)+' · mKNN '+score(count[i])+'</strong>'+link(i)+'</div>';
  if(isCohort002)return;
  const full=document.createElement('div');full.innerHTML='<p>Loading both neighbor sets…</p>';div.append(full);
  try{
    const [a,b]=await Promise.all([window.getNeighbors(pair.q,i),window.getNeighbors(pair.p,i)]);
    if(g!==generation||!box.isConnected)return;
    for(const arr of [a,b]){
      if(arr.length!==K||new Set(arr).size!==K||arr.some(j=>!Number.isInteger(j)||j<0||j>=meta.n||j===i))throw Error('Invalid neighbor set.');
    }
    const others=new Set(b),common=new Set(a.filter(j=>others.has(j)));
    if(common.size!==count[i])throw Error('Neighbor count does not match this score.');
    const list=(arr,model)=>{
      const members=[...arr].sort((u,v)=>Number(common.has(v))-Number(common.has(u))||roster[u][0].localeCompare(roster[v][0]));
      return '<div><h3>'+esc(model)+' · '+fmt(K)+' neighbors</h3><ul tabindex="0" aria-label="'+esc(model)+' neighbors">'+members.map(j=>'<li class="'+(common.has(j)?'match':'')+'">'+esc(roster[j][1])+'<small>'+link(j)+(common.has(j)?' · Shared':'')+'</small></li>').join('')+'</ul></div>';
    };
    const note=document.createElement('p');
    note.textContent=(common.size?'Shared IDs appear first in both lists, highlighted in green. ':'The models share no IDs. ')+'Each group is sorted by UniProt ID. The lists are unranked.';
    div.insertBefore(note,full);
    full.className='neighbors';full.innerHTML=list(a,modelName(pair.q))+list(b,modelName(pair.p));
  }catch(e){if(g===generation)showError(full,e)}
}
function showRows(){
  const start=page*PAGE;
  $('proteins').replaceChildren();
  for(const i of filtered.subarray(start,start+PAGE)){
    const el=document.createElement('details');
    el.className='protein';
    el.innerHTML='<summary><span>'+esc(roster[i][1])+'<small>'+esc(roster[i][0])+'</small></span><strong>'+score(count[i])+'</strong><span class="score-range">'+(lo[i]===hi[i]?score(lo[i]):score(lo[i])+'–<wbr>'+score(hi[i]))+'</span><span>'+same[i]+'/'+meta.draws+'</span></summary>';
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
  const chunks=['cohort,k,model_a,model_b,protein_id,protein_name,mknn_draw_1,shared_count_draw_1,minimum_mknn_across_draws,maximum_mknn_across_draws,draws_same_score,total_draws\r\n'];
  const prefix=[meta.cohort,K,modelName(pair.q),modelName(pair.p)].map(csvField).join(',')+',';
  let lines=[];
  for(const i of filtered){
    lines.push(prefix+[...roster[i],count[i]/K,count[i],lo[i]/K,hi[i]/K,same[i],meta.draws].map(csvField).join(',')+'\r\n');
    if(lines.length===1000){chunks.push(lines.join(''));lines=[]}
  }
  chunks.push(lines.join(''));
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(chunks,{type:'text/csv;charset=utf-8'}));
  a.download=[meta.cohort,'k'+K,pair.q,pair.p,exact>=0?'shared'+exact:bucket<0?'all':'bin'+bucket,$('stable').checked?'stable':'draw1'].join('_')+'.csv';
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}
$('shared').onchange=()=>selectExact(Number($('shared').value));
$('score').onchange=()=>selectBucket(Number($('score').value));
$('search').oninput=$('stable').onchange=filter;
$('prev').onclick=()=>changePage(-1); $('next').onclick=()=>changePage(1);
$('csv').onclick=saveFiltered;
new ResizeObserver(drawChart).observe($('plot'));
const reportReady=openCohort();

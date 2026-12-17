'use strict';
async function renderTails(people,terms,pairs,fetchMatrix){
  const sameClass = j => j<30 ? [0,30] : [30,15];
  const el = key => $('tail-'+key);
  const kindName={low:'Lowest mKNN',high:'Highest mKNN',jump:'Largest jumps',drop:'Largest drops'};
  const isGap=t=>t==='jump'||t==='drop', upper=t=>t==='high'||t==='jump';
  const signed=(v,places=3)=>(v>0?'+':'')+v.toFixed(places).replace('-','−');
  const number=(x,gap,places=3)=>gap?signed(x,places):x.toFixed(places);
  const den=(j,t)=>K*(isGap(t)?sameClass(j)[1]-1:1);
  const nameLink=i=>'<a href="https://www.uniprot.org/uniprotkb/'+encodeURIComponent(people[i][0])+'/entry" target="_blank" rel="noopener noreferrer">'+esc(people[i][0])+'</a>';
  for(const size of [590,1179]){
    const a=document.createElement('a');
    a.href='?cohort='+cohort+'&k='+size+'#tails';
    if(K===size)a.setAttribute('aria-current','page');
    a.textContent='k = '+fmt(size);
    el('k').append(a);
  }
  const json=async file=>(await fetchOK(cohortPath+file+'-'+K+'.json')).json();
  const [info,draws,examples,mat]=await Promise.all([json('tails'),unzip(cohortPath+'tails-'+K+'.bin'),json('gap-examples'),fetchMatrix(K)]);
  const N=people.length, stats=info.pairs;
  if(info.n!==N||info.cohort!==cohortLabel||info.k!==K||info.bytes!==draws.length||stats.length!==45||
      stats.some((p,j)=>p.q!==pairs[j].q||p.p!==pairs[j].p||p.mean!==pairs[j].mean))
    throw Error('The histogram and tail data do not match.');
  const totals=[new Int32Array(N),new Int32Array(N)], names=new Map();
  for(let i=0;i<N;i++){
    const name=people[i][1];
    names.set(name,(names.get(name)||0)+1);
    for(let j=0;j<45;j++)totals[+(j>=30)][i]+=mat[45*i+j];
  }
  const countAt=(i,j)=>mat[i*45+j];
  const gapAt=(i,j)=>countAt(i,j)*(j<30?30:15)-totals[+(j>=30)][i];
  const pairScore=(i,j)=>countAt(i,j)/K;
  const otherMean=(i,j)=>(totals[+(j>=30)][i]-countAt(i,j))/den(j,'jump');
  const gapScore=(i,j)=>gapAt(i,j)/den(j,'jump');
  const color=(x,gap=true)=>{
    const a=gap?[39,51,64]:[40,44,73], b=gap?(x<0?[255,150,94]:[80,228,206]):[130,191,255];
    const c=a.map((base,l)=>Math.round(base+(b[l]-base)*Math.abs(x)));
    const light=c.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
    return 'background:rgb('+c.join(',')+');color:'+(light[0]*.2126+light[1]*.7152+light[2]*.0722>.179?'#07121a':'#fff');
  };
  function exportRows(suffix,fields,records){
    const data=[fields.join(',')+'\r\n'];
    for(const row of records)data.push(row.map(x=>typeof x==='number'?String(x):csvField(x)).join(',')+'\r\n');
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob(data,{type:'text/csv;charset=utf-8'}));
    a.download=cohortLabel+'-k'+K+'-'+suffix+'.csv';a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),10000);
  }
  function exampleMap(sub){
    const within=sub==='within', start=within?30:0, m=within?15:30, parent=el(sub);
    const title=(within?'Protein model × protein model':'Qwen3 × protein model')+' · k = '+fmt(K);
    const cols=pairs.slice(start,start+m);
    const overlap=pct=>{
      const selected=stats.slice(start,start+m).map(r=>r[pct].jump);
      return (100*selected.reduce((a,s)=>a+s.common,0)/selected.reduce((a,s)=>a+s.n,0)).toFixed(1)+'%';
    };
    const overview=info.overview[m+'-1'];
    const brief='At k = '+fmt(K)+', '+fmt(overview.high.proteins)+' proteins reach the top 1% in at least one of these '+m+' pairs. They have '+fmt(overview.high.exact_names)+' distinct names. The bottom 1% contains '+fmt(overview.low.proteins)+' proteins with '+fmt(overview.low.exact_names)+' names.';
    let head='<tr><th scope="col" rowspan="2">Protein and UniProt ID</th>';
    for(const key of new Set(cols.map(p=>p.q))){
      const width=cols.filter(p=>p.q===key).length;
      head+='<th scope="colgroup" colspan="'+width+'">'+esc(modelName(key).replace(' small open',''))+'</th>';
    }
    const boundary=j=>j>start&&pairs[j].q!==pairs[j-1].q?'tail-split':'';
    const short=p=>modelName(p).replace('ESM2-','').replace('ESM3 small open','E3').replace('ProtT5-XL UniRef50','T5').replace(/M$/,within?'M':'');
    head+='</tr><tr>'+cols.map((p,x)=>'<th scope="col" class="'+boundary(start+x)+'" title="'+esc(label(p))+'">'+esc(short(p.p))+'</th>').join('')+'</tr>';
    const observation=within||!isCohort002?'':K===1179
      ?'For A0ACA9KK59, Qwen3-0.6B and ProtT5 share 1,035 neighbors. Of those, 1,031 carry the same GATOR complex protein NPRL3 name. For Q0BJV4, the low scores follow Qwen3-0.6B across all six protein models.'
      :'For alpha-amylase C1NA70, the high scores follow ESM3 across all five Qwen3 checkpoints. For transferase A0A9W3CUK7, Qwen3-14B shares just three of 590 neighbors with each of the six protein models.';
    const rows=examples[sub].map(([i,mark])=>{
      const cells=cols.map((p,x)=>{
        const j=start+x,g=gapScore(i,j);
        const text=people[i][0]+' · '+label(p)+' · gap '+signed(g,4);
        return '<td class="'+boundary(j)+'"><button class="tail-cell'+(j===mark?' marked':'')+'" data-i="'+i+'" data-j="'+j+'" aria-label="'+esc(text)+'" style="'+color(g)+'"></button></td>';
      });
      return '<tr><th scope="row"><span title="'+esc(people[i][1])+'">'+esc(people[i][1])+'</span>'+nameLink(i)+'</th>'+cells.join('')+'</tr>';
    }).join('');
    parent.innerHTML='<div class="row"><h2>'+title+'</h2><a download="'+cohortLabel+'-k'+K+'-gaps-'+sub+'.png" href="'+figures+'gaps-'+sub+'.png">Heatmap · PNG</a></div>'+
      '<p>'+brief+'</p>'+
      '<p class="hint">8, 35, 150 and 650 refer to ESM2 sizes in millions of parameters. E3 is ESM3 small open and T5 is ProtT5-XL UniRef50. On small screens, scroll sideways for all pairs.</p>'+
      '<div class="tail-scroll" role="region" aria-label="'+title+'" tabindex="0"><table class="tail-matrix"><thead>'+head+'</thead><tbody>'+rows+'</tbody></table></div>'+
      '<div class="tail-detail" aria-live="polite"></div>'+
      (observation?'<p>'+observation+'</p>':'')+
      '<p class="hint">Of the protein–pair scores with the largest 1% of jumps, '+overlap(1)+' also reached the top 1% by raw mKNN. At the 5% cutoff, that overlap was '+overlap(5)+'. Each protein can contribute once per pair.</p>';
    const detail=parent.querySelector('.tail-detail');
    let last;
    function read(b){
      if(!b||last===b)return;
      last?.setAttribute('aria-pressed','false');
      last=b;b.setAttribute('aria-pressed','true');
      const i=+b.dataset.i, j=+b.dataset.j,g=gapScore(i,j);
      detail.innerHTML='<b>'+esc(people[i][1])+'</b> · '+nameLink(i)+'<div class="row"><b>'+esc(label(pairs[j]))+'</b>'+
        '<span>Shared <b>'+fmt(countAt(i,j))+' / '+fmt(K)+'</b></span><span>mKNN <b>'+pairScore(i,j).toFixed(4)+'</b></span>'+
        '<span>Other '+(m-1)+' pairs <b>'+otherMean(i,j).toFixed(4)+'</b></span><strong style="color:'+(g>=0?'var(--green)':'var(--gold)')+'">Gap '+signed(g,4)+'</strong></div>';
    }
    for(const type of ['pointerover','focusin','click'])parent.addEventListener(type,e=>read(e.target.closest('.tail-cell')));
    read(parent.querySelector('.marked'));
  }
  const cuts=[['low',1],['low',5],['high',5],['high',1],['drop',1],['drop',5],['jump',5],['jump',1]];
  function cutoffMap(){
    const head='<thead><tr><th rowspan="2" scope="col">Model pair · k = '+fmt(K)+'</th><th colspan="4" scope="colgroup">mKNN score</th><th colspan="4" scope="colgroup">Gap from other pairs</th></tr><tr>'+
      cuts.map(([t,p])=>'<th scope="col">'+({low:'Low',high:'High',drop:'Drop',jump:'Jump'})[t]+' '+p+'%</th>').join('')+'</tr></thead>';
    const lines=stats.map((r,j)=>{
      const cells=cuts.map(([t,p])=>{
        const obj=r[p][t], v=obj.cut/den(j,t);
        const txt=label(pairs[j])+' · '+kindName[t]+' '+p+'% · '+number(v,isGap(t),5)+' · '+fmt(obj.n)+' proteins';
        return '<td><button class="tail-cell" data-j="'+j+'" data-t="'+t+'" data-p="'+p+'" title="'+esc(txt)+'" aria-label="'+esc(txt)+'" style="'+color(v,isGap(t))+'">'+number(v,isGap(t),4)+'</button></td>';
      });
      return '<tr><th scope="row">'+esc(label(pairs[j]))+'</th>'+cells.join('')+'</tr>';
    });
    el('map').innerHTML=head+'<tbody>'+lines.join('')+'</tbody>';
    el('map').onclick=e=>{
      const b=e.target.closest('button');
      if(!b)return;
      el('pair').value=b.dataset.j;el('kind').value=b.dataset.t;el('level').value=b.dataset.p;
      choose();el('proteins').scrollIntoView();
    };
    el('summary').onclick=()=>{
      const records=[];
      stats.forEach((r,j)=>cuts.forEach(([t,p])=>{
        const s=r[p][t];
        records.push([cohortLabel,K,modelName(r.q),modelName(r.p),p,t,s.cut/den(j,t),s.cut,den(j,t),s.n,s.n/N,
          s.names,s.top,s.topN,s.topTotal,s.stable,s.common??'',r.mean,r.meanGap]);
      }));
      exportRows('tail-cutoffs',['cohort','k','model_a','model_b','tail_pct','tail','cutoff','numerator','denominator','members','fraction','distinct_names','most_frequent_name','count_in_tail','count_in_cohort','in_all_32_draws','also_in_corresponding_score_tail','pair_mean','mean_gap'],records);
    };
  }
  let j,t,pct,selected,shown,drawHits,page=0;
  const pageSize=12;
  function choose(){
    j=+el('pair').value;t=el('kind').value;pct=+el('level').value;
    const s=stats[j][pct][t], m=sameClass(j)[1], gap=isGap(t), sign=upper(t)?1:-1;
    const get=gap?gapAt:countAt;
    const column=el('map').querySelector('[data-j="'+j+'"][data-t="'+t+'"][data-p="'+pct+'"]');
    el('map').querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false');
    column.setAttribute('aria-pressed','true');
    selected=[];drawHits=new Uint8Array(N);
    let stable=0;
    for(let i=0;i<N;i++){
      if(sign*(get(i,j)-s.cut)<0)continue;
      const n=draws[s.offset+selected.length];
      if(!(n>=1&&n<=32))throw Error('Invalid tail membership.');
      if(n===32)stable++;
      drawHits[i]=n;selected.push(i);
    }
    if(selected.length!==s.n||stable!==s.stable)throw Error('The score and tail counts disagree.');
    selected.sort((a,b)=>sign*(get(b,j)-get(a,j))||drawHits[b]-drawHits[a]||a-b);
    const limit=(gap?'Gap':'mKNN')+(sign>0?' ≥ ':' ≤ ')+number(s.cut/den(j,t),gap,5);
    const counterpart=stats[j][pct][gap?(sign>0?'high':'low'):(sign>0?'jump':'drop')];
    const common=gap?s.common:counterpart.common;
    const related=gap?(sign>0?'highest scores':'lowest scores'):(sign>0?'largest jumps':'largest drops');
    el('stats').innerHTML='<p><strong>'+fmt(s.n)+' proteins</strong> ('+(s.n/N*100).toFixed(2)+'%) · <b>'+limit+'</b> · '+fmt(s.names)+' distinct names · '+fmt(s.stable)+' in this tail in all 32 draws</p>'+
      '<p>Most frequent name · <b>'+esc(s.top)+'</b> · '+fmt(s.topN)+' in this tail out of '+fmt(s.topTotal)+' in '+cohortLabel+'</p>'+
      '<p>'+fmt(common)+' of '+fmt(s.n)+' ('+(100*common/s.n).toFixed(1)+'%) also fall in the '+pct+'% with the '+related+' for this pair. The average gap for this pair across the whole cohort is '+signed(stats[j].meanGap,4)+'.</p>';
    el('search').value='';filterRows();
  }
  function filterRows(){
    const search=el('search').value.trim().toLowerCase();
    shown=search?selected.filter(i=>terms[i].includes(search)):selected;
    page=0;paint();
  }
  function inspect(i){
    const [start,m]=sameClass(j);
    const cols=Object.keys(meta.plm);
    const rows=start?cols.slice(0,-1):Object.keys(meta.qwen);
    const head='<thead><tr><th>Gap in mKNN</th>'+cols.map(key=>'<th>'+esc(modelName(key))+'</th>').join('')+'</tr></thead>';
    const lines=rows.map(q=>'<tr><th>'+esc(modelName(q))+'</th>'+cols.map(p=>{
      const col=pairs.findIndex(h=>h.q===q&&h.p===p);
      if(col<0)return '<td></td>';
      const g=gapScore(i,col);
      return '<td><button class="tail-cell" style="'+color(g)+'" data-col="'+col+'" aria-label="'+esc(label(pairs[col]))+' gap '+signed(g,4)+'">'+signed(g,3)+'</button></td>';
    }).join('')+'</tr>');
    const box=el('inspect');
    box.hidden=false;
    box.innerHTML='<h3>'+esc(people[i][1])+' · '+nameLink(i)+'</h3><p>Gap from the other '+(m-1)+' pairs · k = '+fmt(K)+' · Select a cell to see the underlying score.</p>'+
      '<div class="tail-scroll" tabindex="0" role="region" aria-label="Single protein heatmap"><table>'+head+'<tbody>'+lines.join('')+'</tbody></table></div><p id="inspect-val" aria-live="polite"></p>';
    const view=col=>{
      box.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false');
      box.querySelector('[data-col="'+col+'"]').setAttribute('aria-pressed','true');
      $('inspect-val').textContent=label(pairs[col])+' · '+fmt(countAt(i,col))+' shared IDs · mKNN '+pairScore(i,col).toFixed(4)+' − other pairs '+otherMean(i,col).toFixed(4)+' = gap '+signed(gapScore(i,col),4)+' (rounded)';
    };
    box.onclick=e=>{const b=e.target.closest('button');if(b)view(+b.dataset.col)};
    view(j);box.scrollIntoView({block:'nearest'});
  }
  function paint(){
    el('inspect').hidden=true;
    const others=sameClass(j)[1]-1;
    const head='<thead><tr><th>Protein and UniProt ID</th><th>Same name<br>in cohort</th><th>Shared<br>IDs</th><th>mKNN</th><th>Mean of other<br>'+others+' pairs</th><th>Gap</th><th>Draws</th></tr></thead>';
    const rows=shown.slice(page*pageSize,(page+1)*pageSize).map(i=>{
      const name=people[i][1],g=gapScore(i,j);
      return '<tr><td><button class="inspect-protein" data-i="'+i+'">'+esc(name)+'</button>'+nameLink(i)+'</td><td>'+fmt(names.get(name))+'</td><td>'+fmt(countAt(i,j))+'</td><td>'+pairScore(i,j).toFixed(4)+'</td><td>'+otherMean(i,j).toFixed(4)+'</td><td><span class="gap-tag" style="'+color(g)+'">'+signed(g,4)+'</span></td><td>'+drawHits[i]+'/32</td></tr>';
    });
    el('list').innerHTML=head+'<tbody>'+rows.join('')+'</tbody>';
    el('found').textContent=fmt(shown.length)+' of '+fmt(selected.length)+' proteins';
    el('pages').hidden=shown.length<=pageSize;
    el('page').textContent='Page '+fmt(page+1)+' of '+fmt(Math.ceil(shown.length/pageSize));
    el('prev').disabled=page===0;el('next').disabled=(page+1)*pageSize>=shown.length;
    el('save').disabled=!shown.length;
  }
  function saveSelection(){
    const r=stats[j];
    exportRows(r.q+'-'+r.p+'-'+t+'-'+pct+'pct',
      ['cohort','k','model_a','model_b','tail','tail_pct','protein_id','protein_name','count_with_name_in_cohort','shared','mknn','other_pair_count','other_pairs_mean','gap','draws_in_tail_of_32'],
      shown.map(i=>[cohortLabel,K,modelName(r.q),modelName(r.p),t,pct,...people[i],names.get(people[i][1]),countAt(i,j),pairScore(i,j),sameClass(j)[1]-1,otherMean(i,j),gapScore(i,j),drawHits[i]]));
  }
  exampleMap('cross');exampleMap('within');cutoffMap();
  pairs.forEach((r,j)=>el('pair').add(new Option(label(r),j)));
  el('pair').value=String(examples.cross[0][1]);
  for(const field of ['pair','level','kind'])el(field).onchange=choose;
  el('list').onclick=e=>{const b=e.target.closest('.inspect-protein');if(b)inspect(+b.dataset.i)};
  el('search').oninput=filterRows;el('save').onclick=saveSelection;
  el('prev').onclick=()=>{page--;paint();el('list').scrollIntoView()};
  el('next').onclick=()=>{page++;paint();el('list').scrollIntoView()};
  choose();el('content').hidden=false;el('status').textContent='';
  $('tails').dataset.ready='true';
  if(['tails','tail-cross','tail-within','tail-cutoffs','tail-proteins'].includes(location.hash.slice(1)))$(location.hash.slice(1)).scrollIntoView();
}

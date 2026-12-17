'use strict';
(() => {
  const sizes = [590,1179], N = cohortN, pageSize = 12;
  const labels = ['Always aligned','Never or weakly aligned','Model-sensitive','Other'];
  const rules = ['All scores ≥ 0.8','All scores ≤ 0.2','Maximum ≥ 0.8 and median ≤ 0.2','All remaining proteins'];
  const kField=$('table-k'), groupField=$('table-group'), searchField=$('table-term');
  const sorter=$('table-sort'), compare=$('pair-column'), both=$('table-both');
  const groups={}, matrices={}, output=$('local-rows'), status=$('result-count');
  let people,terms,models,pairs,currentPage=0,matches=[],ready=false;
  const numberFocus = (i,k) => groups[k][6*i+5];
  const value = (n,k) => (n/k).toFixed(4);
  const matrix = k => matrices[k];
  const columns=['Minimum','Median','Maximum','Pairs ≥ 0.8','Draws in group','Selected pair'];
  function markSelection() {
    for(const b of document.querySelectorAll('.group-grid button')){
      const active=b.dataset.group===groupField.value && (both.checked?b.dataset.k==='both':b.dataset.k===kField.value);
      b.setAttribute('aria-pressed',String(active));
    }
  }
  function groupTable(){
    const counts=sizes.map(()=>[0,0,0,0]), shared=[0,0,0,0], zeros=[0,0];
    for(let i=0;i<N;i++){
      for(let j=0;j<sizes.length;j++){
        const k=sizes[j], g=groups[k], at=i*6, code=g[at+5];
        const expected=5*g[at]>=4*k?0:5*g[at+2]<=k?1:
          5*g[at+2]>=4*k && 5*g[at+1]<=2*k?2:3;
        if(code!==expected || g[at+2]>k || g[at+3]>30 || g[at+4]<1 || g[at+4]>32)
          throw Error('The group classifications could not be verified.');
        counts[j][code]++;
        if(g[at+2]===0)zeros[j]++;
      }
      if(numberFocus(i,590)===numberFocus(i,1179)) shared[numberFocus(i,590)]++;
    }
    function countRow(label,j){
      const cells=[...sizes,'both'].map((k,d)=>{
        const n=j===-1?(d===2?shared.reduce((a,b)=>a+b,0):N):d===2?shared[j]:counts[d][j];
        const size=d===2?'both k values':'k = '+fmt(k);
        return '<td><button data-group="'+j+'" data-k="'+k+'" aria-label="'+label+', '+size+', '+fmt(n)+' proteins">'+fmt(n)+'</button></td>';
      }).join('');
      const rule=j===-1?'All four groups':rules[j];
      return '<tr><th scope="row"><span class="group-label g'+j+'">'+label+'</span><small>'+rule+'</small></th><td>'+rule+'</td>'+cells+'</tr>';
    }
    $('group-counts').innerHTML=labels.map(countRow).join('');
    $('group-total').innerHTML=countRow('Total',-1);
    $('no-overlap').textContent='The never or weakly aligned group includes '+fmt(zeros[0])+' proteins with no shared neighbors across all 30 pairs at k = 590 and '+fmt(zeros[1])+' at k = 1,179.';
    document.querySelector('.group-grid').onclick=e=>{
      const b=e.target.closest('button');
      if(!b)return;
      both.checked=b.dataset.k==='both';
      if(!both.checked)kField.value=b.dataset.k;
      groupField.value=b.dataset.group;
      searchField.value='';
      chooseGroup();
      $('scores').scrollIntoView();
    };
  }
  async function readBinary(k,part,width){
    const buf=await unzip(cohortPath+'tables/'+part+'-'+k+'.bin');
    if(buf.byteLength!==2*N*width)throw Error('Incomplete '+part+' data.');
    return new Uint16Array(buf.buffer,buf.byteOffset,N*width);
  }
  const loading={};
  function fetchMatrix(k){
    if(!loading[k]){
      loading[k]=readBinary(k,'scores',45).then(raw=>{
        for(let i=0;i<raw.length;i++) if(raw[i]>k)throw Error('Invalid shared neighbor count.');
        return matrices[k]=raw;
      }).catch(error=>{delete loading[k];throw error});
    }
    return loading[k];
  }
  function details(i,k){
    const a=matrix(k), start=i*45;
    const q=Object.keys(models.qwen),p=Object.keys(models.plm);
    const viz=(left,within)=>{
      const title=within?'Protein model × protein model':'Qwen3 × protein model';
      const head=p.map(m=>'<th scope="col">'+esc(models.plm[m])+'</th>').join('');
      let rows='';
      for(const [j,key] of left.entries()){
        if(within && j===left.length-1)break;
        const cells=p.map((m,l)=>{
          if(within && l<=j)return '<td class="absent"></td>';
          const col=pairs.findIndex(d=>d.q===key&&d.p===m);
          const count=a[start+col];
          return '<td class="'+(count*5>=k*4?'strong-score':'')+'" title="'+count+' / '+fmt(k)+'">'+value(count,k)+'</td>';
        }).join('');
        rows+='<tr><th scope="row">'+esc(models.qwen[key]||models.plm[key])+'</th>'+cells+'</tr>';
      }
      return '<div class="detail-table" tabindex="0" role="region" aria-label="'+title+'"><table><caption>'+title+'</caption><thead><tr><th scope="col">k = '+fmt(k)+'</th>'+head+'</tr></thead><tbody>'+rows+'</tbody></table></div>';
    };
    const [id]=people[i],g=numberFocus(i,k);
    return '<div class="local-detail"><div class="row"><strong class="group-label g'+g+'">'+labels[g]+'</strong><a href="https://www.uniprot.org/uniprotkb/'+encodeURIComponent(id)+'/entry" target="_blank" rel="noopener noreferrer">'+esc(id)+' on UniProt ↗</a></div>'+
      '<p class="tiny">Scores ≥ 0.8 are highlighted. Only the first 30 pairs determine the group. The second table shows each of the 15 protein model pairs once.</p>'+
      viz(q,false)+viz(p,true)+'</div>';
  }
  function paint(){
    const k=+kField.value, g=groups[k], pair=+compare.value, mat=matrix(k);
    const first=currentPage*pageSize;
    output.replaceChildren();
    $('local-pages').hidden=matches.length<=pageSize;
    $('local-head').hidden=!matches.length;
    $('local-page').textContent='Page '+fmt(currentPage+1)+' of '+fmt(Math.ceil(matches.length/pageSize));
    $('local-next').disabled=first+pageSize>=matches.length;
    $('local-prev').disabled=!currentPage;
    status.textContent=fmt(matches.length)+' '+(matches.length===1?'protein':'proteins')+' · k = '+fmt(k);
    if(!matches.length){
      output.textContent=searchField.value.trim()?'No matches in this selection. Try another name, ID or group.':'No proteins meet this rule for the selected neighborhood size.';
      return;
    }
    for(const i of matches.slice(first,first+pageSize)){
      const off=i*6,[id,name]=people[i];
      const values=[value(g[off],k),value(g[off+1],2*k),value(g[off+2],k),g[off+3]+' / 30',g[off+4]+' / 32',mat?value(mat[45*i+pair],k):'…'];
      const box=document.createElement('details');
      box.className='local-item';
      box.innerHTML='<summary class="protein-data"><span class="local-name">'+esc(name)+'<small>'+esc(id)+'</small></span>'+
        values.map((v,j)=>'<span data-caption="'+columns[j]+'">'+v+'</span>').join('')+'</summary>';
      box.ontoggle=()=>{
        if(!box.open||box.querySelector('.local-detail'))return;
        if(matrix(k))box.insertAdjacentHTML('beforeend',details(i,k));
        else box.insertAdjacentHTML('beforeend','<div class="local-detail">Loading all 45 scores…</div>');
      };
      box.dataset.index=i;
      output.append(box);
    }
  }
  function refresh(){
    if(!ready)return;
    markSelection();
    const k=+kField.value, code=+groupField.value, term=searchField.value.trim().toLowerCase();
    const g=groups[k], col=+compare.value, mat=matrix(k);
    currentPage=0;matches=[];
    for(let i=0;i<N;i++){
      if(code!==-1 && g[6*i+5]!==code)continue;
      if(both.checked && numberFocus(i,590)!==numberFocus(i,1179))continue;
      if(!term||terms[i].includes(term))matches.push(i);
    }
    const field=sorter.value;
    if(field==='pair' && mat)matches.sort((i,j)=>mat[45*j+col]-mat[45*i+col]||i-j);
    else if(field!=='id'){
      const n=field==='min'?0:field==='median'?1:2, dir=field==='low'?1:-1;
      matches.sort((i,j)=>dir*(g[6*i+n]-g[6*j+n])||i-j);
    }
    paint();
    if(!mat)fetchMatrix(k).then(()=>{
      if(+kField.value!==k)return;
      if(sorter.value==='pair'){refresh();return}
      for(const row of output.querySelectorAll('.local-item')){
        const i=+row.dataset.index;
        row.querySelector('summary span:last-child').textContent=value(matrix(k)[45*i+(+compare.value)],k);
        row.querySelector('.local-detail')?.remove();
        if(row.open) row.insertAdjacentHTML('beforeend',details(i,k));
      }
    }).catch(e=>{if(+kField.value===k)showError(status,e)});
  }
  function chooseGroup(){
    sorter.value=['min','low','max','max'][+groupField.value]||'id';
    refresh();
  }
  function go(d){
    currentPage+=d;paint();$('scores').scrollIntoView();
  }
  async function init(){
    const [rosterData,small,large]=await Promise.all([peopleRequest,readBinary(590,'groups',6),readBinary(1179,'groups',6),reportReady]);
    if(rosterData.length!==N||!meta||meta.pairs.length!==45)throw Error('Missing protein or model data.');
    people=rosterData; terms=keys||people.map(([id,name])=>(id+' '+name).toLowerCase());
    groups[590]=small;groups[1179]=large;
    models=meta;pairs=models.pairs;
    for(const [j,r] of pairs.entries()){
      compare.add(new Option(label(r),j,false,r.q==='qwen3_14b'&&r.p==='esm3'));
    }
    groupTable();
    renderTails(people,terms,pairs,fetchMatrix).catch(e=>showError($('tail-status'),e));
    kField.onchange=both.onchange=compare.onchange=sorter.onchange=refresh;
    searchField.oninput=refresh;
    groupField.onchange=chooseGroup;
    $('local-prev').onclick=()=>go(-1);
    $('local-next').onclick=()=>go(1);
    ready=true;
    refresh();
    document.body.dataset.scores='ready';
    const hash=location.hash.slice(1);
    if(['histograms','overview','within','focus','explorer','heatmap','families','individual','scores','groups','tails'].includes(hash))
      $(hash).scrollIntoView();
  }
  init().catch(e=>showError(status,e));
})();

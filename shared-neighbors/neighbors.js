"use strict";

const $ = id => document.getElementById(id);
const url = new URL(location.href);
const params = url.searchParams;
const labels = ["Biological similarity", "Sequence identity", "Name similarity"];
const keys = ["bio", "sequence", "name"];
const colors = {
  "ESM2-8M": "#79cbb9", "ESM2-35M": "#a9cf77", "ESM2-150M": "#c7a9ee", "ESM2-650M": "#d3cc86",
  "ESM2-3B": "#ff95b0", "ESM3 small open": "#8cbdf5", "ProtT5-XL UniRef50": "#f3ae77", "ProteinGLM-1B-MLM": "#67d5f0",
  "Qwen3-0.6B": "#70d8cc", "Qwen3-1.7B": "#a9cf77", "Qwen3-4B": "#c7a9ee", "Qwen3-8B": "#f3ae77", "Qwen3-14B": "#ff95b0"
};
const compact = {"ESM3 small open":"ESM3", "ProtT5-XL UniRef50":"ProtT5-XL", "ProteinGLM-1B-MLM":"ProteinGLM"};
const short = m => compact[m] || m.replace("Qwen3-", "");
const fmt = x => x.toLocaleString("en-US");
const dec = x => x.toFixed(4);
const dot = model => `<i class="dot" style="--model:` + colors[model] + `"></i>`;
const nameTag = model => dot(model) + `<span class="full-name">` + model + `</span><span class="short-name">` + short(model) + `</span>`;
const lines = [["q","Qwen3","8 4"],["p","PLM","2 4"],["s","Shared","none"]];
const groups = {p:"PLM top 10", q:"Qwen3 top 10", s:"Shared neighbors"};
let layout = params.get("layout") === "together" ? "together" : "separate";
let dataset = params.get("dataset") === "PF00001" ? "PF00001" : "cohort0";
let varying = ["all-plm","one-plm"].includes(params.get("view")) ? "qwen" : "plm";
let partner = ["all-plm","all-qwen"].includes(params.get("view")) ? "all" : params.get("fixed");
let match = params.get("match") === "series" ? "series" : "pair";
let metric = Math.max(0, keys.indexOf(params.get("metric")));
let tab = location.hash === "#overlap" || params.get("plot") === "overlap" ? "overlap" : "similarity";
let data;
const selectedModels = new Map(), selectedCells = new Map();
const axis = () => varying === "plm" ? "qwen" : "plm";
const view = () => partner === "all" ? "all-" + axis() : partner === "Qwen3-14B" ? "14b" : "one-" + axis();

function updatePartners() {
  const fixed = axis();
  const choices = data[fixed];
  if (partner !== "all" && !choices.includes(partner)) partner = fixed === "qwen" ? "Qwen3-14B" : "ProtT5-XL UniRef50";
  $("fixed-label").textContent = fixed === "qwen" ? "Keep Qwen3 fixed" : "Keep protein model fixed";
  const list = choices.map(m => new Option(m, m));
  list.push(new Option(fixed === "qwen" ? "All 5 Qwen3 sizes" : "All 8 protein models", "all"));
  $("fixed").replaceChildren(...list);
  $("fixed").value = partner;
  $("fixed").disabled = false;
}

function updateURL() {
  const state = new URL(location.href);
  state.search = new URLSearchParams({dataset, view:view(), match, metric:keys[metric], plot:tab});
  if (partner !== "all") state.searchParams.set("fixed", partner);
  if (layout === "together") state.searchParams.set("layout", layout);
  if (tab === "overlap") state.searchParams.set("scale", $("fit").checked ? "fit" : "common");
  state.hash = "";
  history.replaceState(null, "", state);
}

function originals() {
  const v = view();
  const one = v === "14b";
  const plm = varying === "plm";
  const stem = tab === "similarity"
    ? "fig1" + (plm ? "a_" : "b_") + dataset + (one ? "_vary_plm_qwen14b" : plm ? "_vary_plm_all_qwen" : "_vary_qwen_by_plm") + (match === "series" ? "_series_matched" : "")
    : "fig2" + (plm ? "a_" : "b_") + dataset + (one ? "_plm_overlap_qwen14b" : plm ? "_plm_overlap_all_qwen" : "_qwen_overlap_by_plm");
  const label = tab === "similarity" ? "Original three-metric figure" : "Original heatmap";
  const scope = one ? "Qwen3-14B" : plm ? "all five Qwen3 sizes" : "all eight PLMs";
  return '<div class="downloads">' + label + ' · ' + scope +
    ' <a target="_blank" rel="noopener" href="figures/' + stem + '.pdf">PDF ↗</a><a download href="figures/' + stem + '.png">PNG ↓</a></div>';
}

function panel(title, text) {
  const card = document.createElement("section");
  card.className = "panel";
  card.innerHTML = '<div class="panel-head"><h2>' + title + '</h2><span>' + text + '</span></div>';
  return card;
}

function drawChart(host, rows, fixed) {
  const w = Math.round(host.getBoundingClientRect().width);
  if (!w) return;
  const group = host.dataset.group;
  const shown = group ? lines.filter(([k]) => k===group) : lines;
  const h = group ? 260 : w < 460 ? 292 : 342;
  const left = w < 360 ? 49 : 59, right = w - (group ? 23 : w < 480 ? 61 : 77), top = 14, bottom = h - 52;
  const xs = rows.map(r => r.x);
  const low = Math.min(...xs), high = Math.max(...xs), pad = Math.max((high-low)*0.055, .0004);
  const x = v => left + (v - low + pad) / (high - low + 2*pad) * (right-left);
  const y = v => bottom - v * (bottom-top);
  const sequence = rows.map((_,i) => i);
  if (varying === "plm") sequence.sort((a,b) => rows[a].x - rows[b].x);
  const last = rows[sequence.at(-1)];
  const parts = [];
  for (let n=0;n<=5;n++) {
    const py=y(n/5);
    parts.push('<path class="grid" d="M'+left+' '+py+'H'+right+'"/><text text-anchor="end" x="'+(left-8)+'" y="'+(py+4)+'">'+(n/5).toFixed(1)+'</text>');
  }
  const goal = (high-low+2*pad)/Math.max(2.45,Math.floor((right-left)/62));
  const step = [0.0001,0.0002,0.0005,0.001,0.002,0.0025,0.005,0.01,0.02,0.025,0.05,0.1].find(s => s >= goal) || 0.2;
  for (let k=Math.ceil((low-pad)/step); k*step<=high+pad; k++) {
    const px=x(k*step);
    parts.push('<path class="grid vertical" d="M'+px+' '+top+'V'+bottom+'"/><text x="'+px+'" y="'+(bottom+20)+'" text-anchor="middle">'+(k*step).toFixed(step*1000%1 ? 4 : 3)+'</text>');
  }
  parts.push('<text class="axis-title x" text-anchor="middle" x="'+((left+right)/2)+'" y="'+(bottom+45)+'">Global mKNN</text>');
  parts.push('<text class="axis-title y" text-anchor="middle" transform="translate(14 '+((top+bottom)/2)+') rotate(-90)">Mean '+labels[metric].toLowerCase()+'</text>');
  const ordered = shown.map(([k,label,dash]) => ({k,label,dash,py:y(last.scores[k])})).sort((a,b)=>a.py-b.py);
  let prev = top-21;
  for (const line of ordered) {
    const {k,label,dash,py} = line;
    const pos = Math.max(prev+21,py);
    const path = sequence.map(i => x(rows[i].x)+","+y(rows[i].scores[k])).join(" ");
    parts.push('<polyline points="'+path+'" class="trace '+k+'" stroke-dasharray="'+(group?"none":dash)+'"/>');
    if (!group) parts.push('<path class="tail" d="M'+x(last.x)+' '+py+'L'+(right+5)+' '+pos+'"/>' +
      '<text class="line-label" x="'+(right+8)+'" y="'+(pos+4)+'">'+label+'</text>');
    prev=pos;
  }
  parts.push('<line class="guide" y1="'+top+'" y2="'+bottom+'"/>');
  rows.forEach((r,i) => {
    const model = r[varying];
    parts.push('<g data-point="'+i+'" fill="'+colors[model]+'">');
    for(const [k,label] of shown) {
      parts.push('<circle data-key="'+k+'" cx="'+x(r.x)+'" cy="'+y(r.scores[k])+'" r="5.5"><title>'+model+' · '+label+' '+dec(r.scores[k])+' · mKNN '+dec(r.x)+'</title></circle>');
    }
    parts.push('</g>');
  });
  host.innerHTML = '<svg viewBox="0 0 '+w+' '+h+'" role="img" aria-label="'+(group?groups[group]+'. ':'')+labels[metric]+' against global mKNN with '+fixed+' fixed. Exact values are in the model table.">'+parts.join("")+'</svg>';
  host.querySelector("svg").style.height = h+"px";
  host.insertAdjacentHTML("beforeend",'<div class="tip" aria-hidden="true" hidden></div>');
}

function similarity(fixed) {
  const field = match === "series" ? "fixed_"+axis() : "pair";
  const rows = data[dataset].points.filter(r=>r[axis()]===fixed).map(r=>({...r,scores:r[field][metric]}));
  const ns = rows.map(r=>r.scores.n);
  const count = Math.min(...ns)===Math.max(...ns) ? fmt(ns[0])+" starting proteins per pair" :
    fmt(Math.min(...ns))+"–"+fmt(Math.max(...ns))+" starting proteins per pair";
  const card = panel(fixed + " fixed",count);
  const split = layout==="separate";
  const values = '<div class="values"><table><thead><tr><th>'+(varying==="plm"?"Protein model":"Qwen3 size")+'</th><th>mKNN</th><th>PLM</th><th>Qwen3</th><th>Shared</th></tr></thead><tbody>' +
    rows.map((r,i)=>'<tr data-model="'+i+'"><th scope="row"><button aria-label="Select '+r[varying]+'">'+nameTag(r[varying])+'</button></th>'+
      [r.x,r.scores.p,r.scores.q,r.scores.s].map(n=>'<td>'+dec(n)+'</td>').join("")+'</tr>').join("")+
    '</tbody></table></div>';
  const controls = '<div class="legend" role="group" aria-label="Highlight a model pair">'+rows.map((r,i)=>
    '<button data-pick="'+i+'" aria-label="Select '+r[varying]+'">'+dot(r[varying])+short(r[varying])+'</button>').join("")+'</div>';
  const charts = Object.entries(groups).map(([k,label])=>'<div class="mini"><h3>'+label+'<span data-value="'+k+'"></span></h3>'+
    '<div class="plot" data-group="'+k+'"></div></div>').join("");
  card.classList.toggle("split",split);
  card.innerHTML += split ? controls+'<div class="reading"></div><div class="triptych">'+charts+'</div>'+
    '<details class="numbers"><summary>All model pairs and scores</summary>'+values+'</details>' :
    '<div class="plot-layout"><div class="plot"></div>'+values+'</div><div class="reading"></div>';
  const plots = [...card.querySelectorAll(".plot")];
  const readout = card.querySelector(".reading");
  let pinned = selectedModels.get(fixed) ?? (varying==="plm" ? 6 : 4);
  let selected = pinned;
  const buttons = [...card.querySelectorAll("[data-model] button, [data-pick]")];
  function active(i=selected,preview=null) {
    selected=i;
    const r=rows[i];
    const model=r[varying];
    card.style.setProperty("--selected",colors[model]);
    buttons.forEach(b=>{
      const tr=b.closest("tr");
      const j=Number(tr?tr.dataset.model:b.dataset.pick);
      (tr||b).classList.toggle("chosen",i===j);
      b.setAttribute("aria-pressed",pinned===j);
    });
    card.querySelectorAll("[data-value]").forEach(v=>v.textContent=dec(r.scores[v.dataset.value]));
    for(const plot of plots) {
      const group = plot.querySelector('g[data-point="'+i+'"]');
      if (!group) continue;
      plot.querySelectorAll("g").forEach(g=>g.classList.toggle("chosen",g===group));
      group.parentNode.appendChild(group);
      const guide = plot.querySelector(".guide");
      const at = group.querySelector("circle").getAttribute("cx");
      guide.setAttribute("x1",at);
      guide.setAttribute("x2",at);
      guide.style.stroke=colors[model];
      const tip=plot.querySelector(".tip");
      tip.hidden=preview!==plot;
      if (preview===plot) {
        const left=Number(at)>plot.clientWidth/2;
        tip.style.left=left?"2px":"auto";
        tip.style.right=left?"auto":"2px";
        tip.innerHTML='<strong>'+dot(model)+model+'</strong><p>mKNN <b>'+dec(r.x)+'</b></p>' +
          Object.entries(groups).map(([k,label])=>'<p>'+label+' <b>'+dec(r.scores[k])+'</b></p>').join("");
      }
    }
    readout.innerHTML='<strong>'+dot(model)+r.qwen+' × '+r.plm+'</strong><span>mKNN <b>'+dec(r.x)+'</b> · '+(r.x*10).toFixed(2)+' of 10 shared on average across all 2,048 proteins</span>'+
      '<span>Scores use '+fmt(r.scores.n)+' starting proteins</span>'+
      (split?'':'<span class="score-line">PLM '+dec(r.scores.p)+' <span>Qwen3 '+dec(r.scores.q)+'</span> <b>Shared '+dec(r.scores.s)+'</b></span>');
  }
  function pin(i,plot) {
    pinned=i;
    selectedModels.set(fixed,i);
    active(i,plot);
  }
  for(const b of buttons) {
    const el=b.closest("tr")||b;
    const i=Number(el.dataset.model??el.dataset.pick);
    el.onpointerenter=()=>active(i);
    el.onfocusin=()=>active(i);
    el.onclick=()=>pin(i);
    el.onpointerleave=()=>active(pinned);
  }
  for (const plot of plots) {
    plot.onpointermove=e=>{
      const svg=plot.querySelector("svg");
      const box=svg.getBoundingClientRect();
      const px=e.clientX-box.left, py=e.clientY-box.top;
      let closest=Infinity, idx=pinned;
      for(const circle of svg.querySelectorAll("circle")) {
        const distance=Math.hypot(px-circle.cx.baseVal.value, (py-circle.cy.baseVal.value)*.4);
        if(distance<closest) {closest=distance;idx=+circle.parentNode.dataset.point;}
      }
      if(idx!==selected || plot.querySelector(".tip").hidden)active(idx,plot);
    };
    plot.onpointerleave=()=>active(pinned);
    plot.onclick=e=>{
      const g=e.target.closest("[data-point]");
      pin(g ? +g.dataset.point : selected,plot);
    };
  }
  $("results").appendChild(card);
  card.redraw=()=>{
    for(const plot of plots) drawChart(plot,rows,fixed);
    active();
  };
  card.redraw();
}

// All visible matrices share one Viridis scale. Self-comparisons are always neutral.
const ramp = ["#440154","#482878","#3e4989","#31688e","#26828e","#1f9e89","#35b779","#6ece58","#b5de2b","#fde725"];
let lo=.48, hi=.75;
function updateScale(fixed) {
  lo=.48;
  hi=.75;
  if ($("fit").checked) {
    const values=data[dataset].cells.filter(c=>c.axis===axis()&&fixed.includes(c.fixed)&&c.a!==c.b).map(c=>c.j);
    lo=Math.floor(100*Math.min(...values))/100;
    hi=Math.ceil(100*Math.max(...values))/100;
  }
  document.querySelectorAll(".ticks span").forEach((tick,i)=>tick.textContent=(lo+(hi-lo)*i/3).toFixed(2));
}
function paint(j) {
  const t=Math.max(0,Math.min(1,(j-lo)/(hi-lo)))*(ramp.length-1);
  const left=Math.min(Math.floor(t),ramp.length-2);
  const rgb=[1,3,5].map(p=>{
    const a=parseInt(ramp[left].slice(p,p+2),16), b=parseInt(ramp[left+1].slice(p,p+2),16);
    return Math.round(a+(t-left)*(b-a));
  });
  const [r,g,b]=rgb.map(v=>v/255<=.04045?v/3294.6:Math.pow((v/255+.055)/1.055,2.4));
  return "background:rgb("+rgb.join(",")+");color:" + (r*.2126+g*.7152+b*.0722>.179?"black":"white");
}

function overlap(fixed) {
  const models=data[varying];
  const cells=data[dataset].cells.filter(c=>c.axis===axis()&&c.fixed===fixed);
  const card=panel(fixed+" fixed", "All 2,048 queries");
  const n=models.length;
  const abbr=m=>short(m).replace("ESM2-","").replace("ProteinGLM","GLM").replace("ProtT5-XL","ProtT5");
  const head=models.map(m=>'<th scope="col" title="'+m+'">'+dot(m)+abbr(m)+'</th>').join("");
  const body=models.map((m,i)=>{
    const line=models.map((b,j)=>{
      const index=i*n+j;
      const cell=cells[index];
      if(cell.a!==m||cell.b!==b)throw Error("Unexpected heatmap order");
      const style=i===j ? "" : paint(cell.j);
      return '<td><button data-cell="'+index+'" aria-label="'+m+' and '+b+', Jaccard '+dec(cell.j)+'" style="'+style+'">'+cell.j.toFixed(2)+'</button></td>';
    }).join("");
    return '<tr><th scope="row" title="'+m+'">'+nameTag(m)+'<span class="tiny">'+abbr(m)+'</span></th>'+line+'</tr>';
  }).join("");
  card.innerHTML+='<div class="heat-layout"><div class="table-scroll"><table class="heat" style="--size:'+n+'"><thead><tr><th></th>'+head+'</tr></thead><tbody>'+body+'</tbody></table></div><div class="cell-detail"></div></div>';
  const detail=card.querySelector(".cell-detail");
  const buttons=[...card.querySelectorAll("[data-cell]")];
  let pinned=selectedCells.get(fixed) ?? (varying==="plm"?6:4);
  function show(i) {
    const c=cells[i];
    buttons.forEach((b,j)=>{
      b.classList.toggle("chosen",j===i);
      b.setAttribute("aria-pressed",j===pinned);
    });
    detail.innerHTML='<div class="eyebrow">Jaccard overlap</div><strong class="fraction">'+dec(c.j)+'</strong>'+
      '<div class="identity headings"><span>'+(varying==="plm"?"Protein model":"Qwen3 size")+'</span><span>Shared edges</span></div>'+
      '<div class="identity">'+dot(c.a)+c.a+' <b>'+fmt(c.na)+'</b></div><div class="identity">'+dot(c.b)+c.b+' <b>'+fmt(c.nb)+'</b></div>'+
      '<p>With '+fixed+' fixed, <strong>'+fmt(c.both)+'</strong> directed edges appear in both comparisons out of <strong>'+fmt(c.union)+'</strong> distinct edges in either.</p>'+
      '<div class="equation">'+fmt(c.both)+' ÷ '+fmt(c.union)+' = '+dec(c.j)+'</div>';
  }
  buttons.forEach((b,i)=>{
    b.onpointerenter=()=>show(i);
    b.onfocus=()=>show(i);
    b.onclick=()=>{pinned=i;selectedCells.set(fixed,i);show(i);};
  });
  card.querySelector(".heat").onpointerleave=()=>show(pinned);
  show(pinned);
  $("results").appendChild(card);
}

function render() {
  const plm=varying==="plm";
  const fixed = partner==="all" ? data[axis()] : [partner];
  const across = plm ? "eight protein models" : "five Qwen3 sizes";
  const description = partner==="all" ? "Each chart holds one "+(plm?"Qwen3 size":"protein model")+" fixed." : "Every comparison uses "+partner+".";
  $("comparison").textContent=description+(tab==="similarity" ? " Select a color to follow the same model pair across all three scores." : " Select a cell to see how many shared edges the two comparisons have in common.");
  for (const [key,value] of [["tab",tab],["match",match],["metric",String(metric)],["layout",layout]]) {
    for (const button of document.querySelectorAll("[data-"+key+"]")) button.setAttribute("aria-pressed",button.dataset[key]===value);
  }
  $("overlap").hidden=tab!=="overlap";
  $("similarity").hidden=tab!=="similarity";
  $("match-note").textContent=match==="series"
    ? "Keep the same starting proteins across all "+across+" for each fixed model. Its top 10 stay the same, so its line is flat."
    : "Each color uses the same starting proteins for all three scores. Different colors can use different starting proteins.";
  const results=$("results");
  results.replaceChildren();
  if(tab==="overlap")updateScale(fixed);
  for (const model of fixed) (tab==="similarity" ? similarity : overlap)(model);
  results.insertAdjacentHTML("beforeend",originals());
}

async function start() {
  const response=await fetch("data.json?v=22052efe020a");
  if(!response.ok) throw Error("Could not load scores");
  data=await response.json();
  $("dataset").value=dataset;
  $("compare").value=varying;
  updatePartners();
  $("dataset").onchange=()=>{dataset=$("dataset").value;updateURL();render();};
  $("fit").checked = params.has("scale") ? params.get("scale")==="fit" : varying==="qwen";
  $("fit").onchange=()=>{updateURL();render();};
  $("compare").onchange=()=>{varying=$("compare").value;partner=null;$("fit").checked=varying==="qwen";updatePartners();updateURL();render();};
  $("fixed").onchange=()=>{partner=$("fixed").value;updateURL();render();};
  for(const b of document.querySelectorAll("button[data-metric],button[data-tab],button[data-match],button[data-layout]")) {
    b.onclick=()=>{
      if (b.dataset.metric!==undefined) metric=+b.dataset.metric;
      if (b.dataset.tab) tab=b.dataset.tab;
      if (b.dataset.match) match=b.dataset.match;
      if (b.dataset.layout) layout=b.dataset.layout;
      updateURL();
      render();
    };
  }
  document.querySelector(".scale > div").style.background="linear-gradient(to right,"+ramp.join(",")+")";
  render();
  let lastWidth=$("results").clientWidth;
  new ResizeObserver(()=>{
    const w=$("results").clientWidth;
    if(w===lastWidth)return;
    lastWidth=w;
    document.querySelectorAll(".panel").forEach(el=>el.redraw?.());
  }).observe($("results"));
}
start().catch(error=>{
  console.error(error);
  $("results").textContent="The interactive plots could not load. Refresh the page to try again.";
});

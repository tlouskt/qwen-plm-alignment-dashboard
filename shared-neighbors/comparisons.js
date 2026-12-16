"use strict";

const weightedToggle=document.getElementById("show-weighted");
const weightedAnchor=()=>["#weighted","#weighted-pppl","#breakdown"].includes(location.hash);
function showWeightedAnchor() {
  if (!weightedAnchor()) return;
  weightedToggle.checked=true;
  document.body.classList.add("show-weighted");
  document.querySelector(location.hash).scrollIntoView();
}
weightedToggle.onchange=()=>{
  document.body.classList.toggle("show-weighted",weightedToggle.checked);
  if (!weightedToggle.checked && weightedAnchor()) {
    history.replaceState(null,"",location.hash==="#weighted-pppl"?"#pppl":"#shared");
  }
};
window.addEventListener("hashchange",showWeightedAnchor);
showWeightedAnchor();

const modelTicks = {"ESM3 small open":["ESM3","1.4B"], "ProtT5-XL UniRef50":["ProtT5-XL","≈3B"],
  "ProteinGLM-1B-MLM":["ProteinGLM","1B"]};

function watchComparisonWidth(node,draw) {
  node.observer?.disconnect();
  let width=node.clientWidth;
  draw();
  node.observer=new ResizeObserver(()=>{
    if (node.clientWidth!==width) {
      width=node.clientWidth;
      draw();
    }
  });
  node.observer.observe(node);
}

function comparisonTick(model,x,baseline,narrow) {
  const parts=modelTicks[model] || model.split("-");
  const ty=baseline+(narrow?14:23);
  return narrow ?
    `<text class="tick x" x="${x}" y="${ty}" transform="rotate(-58 ${x} ${ty})" text-anchor="end">${parts.join(" ")}</text>` :
    `<text class="tick x" x="${x}" y="${ty}" text-anchor="middle">${parts[0]}<tspan x="${x}" dy="16">${parts[1]}</tspan></text>`;
}

function bindComparison(g,show,pin,onSelect) {
  const model=g.dataset.model;
  g.onpointerenter=g.onfocus=()=>show(model);
  g.onpointerleave=g.onblur=()=>show();
  g.onclick=()=>{pin(model);onSelect?.(model);};
  g.onkeydown=e=>{
    if (e.key==="Enter" || e.key===" ") { e.preventDefault(); g.onclick(); }
  };
}

function commonCharts(points,checkpoint,onSelect) {
  const root=document.getElementById("common");
  const rows=points.slice().sort((a,b)=>sizes.get(a.plm)-sizes.get(b.plm));
  const metrics=["mean","median"];
  let active="ESM2-150M";

  function show(model=active) {
    const p=rows.find(row=>row.plm===model);
    for (const point of root.querySelectorAll(".common-point")) {
      point.setAttribute("aria-pressed",String(point.dataset.model===active));
      point.classList.toggle("lit",point.dataset.model===model);
    }
    for (const metric of metrics) {
      root.querySelector("#common-"+metric+" .common-readout").innerHTML=
        `<strong>${checkpoint} × ${model}</strong>
         <span class="common-q">Qwen3 full 10 <b>${p["qwen_bio_matched_"+metric].toFixed(5)}</b></span>
         <span class="common-p">PLM full 10 <b>${p["plm_bio_matched_"+metric].toFixed(5)}</b></span>
         <span class="common-s">Shared <b>${p["shared_bio_cond_"+metric].toFixed(5)}</b></span>`;
    }
    root.querySelector("#common-detail").innerHTML=`<strong>${checkpoint} × ${model}</strong>${countsHTML(p)}`;
  }
  function pin(model) { active=model; show(); }

  function draw(chart,metric) {
    const label=metric==="mean"?"Mean":"Median";
    const w=Math.max(280,chart.clientWidth), narrow=w<600;
    const left=narrow?68:76, right=w-(narrow?12:16), top=18, bottom=narrow?325:355;
    const height=bottom+(narrow?121:80);
    const hi=gpcr?1:.8, y=v=>bottom-v/hi*(bottom-top);
    const step=(right-left)/rows.length;
    const out=[];
    for (let t=0;t<=hi*10;t++) {
      const py=y(t/10);
      out.push(`<path class="grid y" d="M${left} ${py}H${right}"/>
        <text class="tick y" x="${left-7}" y="${py}" dominant-baseline="middle" text-anchor="end">${(t/10).toFixed(1)}</text>`);
    }
    out.push(`<path class="axis" fill="none" d="M${left} ${top}V${bottom}H${right}"/>
      <text class="axis-label y" transform="translate(${narrow?16:17} ${(top+bottom)/2}) rotate(-90)" text-anchor="middle">
        <tspan x="0">${label} biological similarity </tspan><tspan x="0" dy="16">(weighted GO MF/BP + EC)</tspan></text>
      <text class="axis-label x" x="${w/2}" y="${height-9}" text-anchor="middle">Protein model and size</text>`);
    const coords=rows.map((row,i)=>({
      row,x:left+(i+.5)*step,qwen:row["qwen_bio_matched_"+metric],
      full:row["plm_bio_matched_"+metric],shared:row["shared_bio_cond_"+metric]
    }));
    for (const [key,style] of [["qwen","q"],["full","p"],["shared","s"]]) {
      const d=coords.map((p,i)=>(i?"L":"M")+p.x+" "+y(p[key])).join("");
      out.push(`<path class="common-line common-${style}" data-series="${key}" d="${d}"/>`);
    }
    for (const p of coords) {
      const model=p.row.plm, radius=narrow?4:5;
      const aria=`${checkpoint} × ${model}, ${label.toLowerCase()} biological similarity. Qwen3 full top 10 ${p.qwen.toFixed(5)}, PLM full top 10 ${p.full.toFixed(5)}, shared ${p.shared.toFixed(5)}. ${p.row.n_scored_cond} starting proteins scored.`;
      out.push(`<g class="common-point" tabindex="0" role="button" data-model="${model}" aria-label="${aria}">
        <path class="common-guide" d="M${p.x} ${top}V${bottom}"/>
        <circle class="common-full common-p" cx="${p.x}" cy="${y(p.full)}" r="${radius+1}"/>
        <circle class="common-qwen common-q" cx="${p.x}" cy="${y(p.qwen)}" r="${radius-1}"/>
        <circle class="common-shared common-s" cx="${p.x}" cy="${y(p.shared)}" r="${radius}"/>
        ${comparisonTick(model,p.x,bottom,narrow)}
        <rect class="hit" x="${p.x-step/2}" width="${step}" y="${top-5}" height="${bottom-top+8}"/>
      </g>`);
    }
    chart.innerHTML=`<svg class="${narrow?"compact":""}" viewBox="0 0 ${w} ${height}" role="group"
      aria-label="${label} biological similarity with ${checkpoint} on the scorable starting proteins for each model pair">${out.join("")}</svg>`;
    for (const g of chart.querySelectorAll(".common-point")) bindComparison(g,show,pin,onSelect);
    show();
  }
  for (const metric of metrics) {
    const chart=root.querySelector("#common-"+metric+" .common-chart");
    watchComparisonWidth(chart,()=>draw(chart,metric));
  }
  return pin;
}

function breakdownChart(group,checkpoint,onSelect,pppl) {
  const ranked=group.filter(p=>Number.isFinite(pppl[p.plm])).sort((a,b)=>pppl[a.plm]-pppl[b.plm]);
  const rows=ranked.concat(group.filter(p=>!Number.isFinite(pppl[p.plm])));
  const formatPPPL=(model,digits)=>Number.isFinite(pppl[model])?pppl[model].toFixed(digits):"unavailable";
  const panel=document.getElementById("weighted"), chart=panel.querySelector(".chart");
  const keys=["mknn_bio","mknn_dissim","mknn_unscored"];
  let active;
  function show(model=active) {
    if (!model) return;
    const p=rows.find(row=>row.plm===model);
    for (const mark of chart.querySelectorAll(".stack")) {
      mark.setAttribute("aria-pressed",String(mark.dataset.model===active));
      mark.classList.toggle("lit",mark.dataset.model===model);
    }
    panel.querySelector("figcaption").innerHTML=`<strong>${checkpoint} × ${model}</strong>
      <span>Median PPPL <b>${formatPPPL(model,5)}</b></span>
      <span>Bio-weighted mKNN <b>${p.mknn_bio.toFixed(5)}</b></span>
      <span>Biological mismatch <b>${p.mknn_dissim.toFixed(5)}</b></span>
      <span>Unscored overlap <b>${p.mknn_unscored.toFixed(5)}</b></span>
      <span>Raw mKNN <b>${p.global_mknn.toFixed(5)}</b></span>${countsHTML(p)}`;
  }
  function pin(model) { active=model; show(); }
  watchComparisonWidth(chart,()=>{
    if (!chart.clientWidth) return;
    const w=Math.max(280,chart.clientWidth), compact=w<580;
    const left=compact?55:68, right=w-8, step=(right-left)/rows.length;
    const angled=step<66, thickness=Math.min(74,step*.76);
    const top=step<42?49:24, bottom=angled?378:421;
    // Retain one zero-based scale for all five checkpoints in each cohort.
    const limit=gpcr?30:22, interval=gpcr?5:2;
    const y=value=>bottom-(bottom-top)*value*100/limit;
    const out=[];
    for (let j=0;j<=limit;j+=interval) {
      const value=j/100, py=y(value);
      out.push(`<path class="grid y" d="M${left} ${py}H${right}"/>
        <text class="tick y" x="${left-7}" y="${py+4}" text-anchor="end">${value.toFixed(2)}</text>`);
    }
    out.push(`<path class="axis" fill="none" d="M${left} ${top}V${bottom}H${right}"/>
      <text class="tick pppl-label" x="${left-7}" y="${bottom+17}" text-anchor="end">PPPL</text>
      <text class="axis-label x" x="${w/2}" y="511" text-anchor="middle">Models by median PPPL (lower is better)</text>
      <text class="axis-label y" transform="translate(${compact?12:18} ${(top+bottom)/2}) rotate(-90)" text-anchor="middle">mKNN with ${checkpoint}</text>`);
    if (ranked.length<rows.length) {
      const divider=left+ranked.length*step;
      out.push(`<path class="pppl-divider" d="M${divider} ${top}V${bottom+21}"/>`);
    }
    const dots=rows.map((p,i)=>({x:left+(i+.5)*step, y:y(p.mknn_bio)}));
    rows.forEach((p,i)=>{
      const cx=dots[i].x, x=cx-thickness/2;
      const description=`${checkpoint} × ${p.plm}, median sequence PPPL ${formatPPPL(p.plm,5)}, bio-weighted mKNN ${p.mknn_bio.toFixed(5)}, biological mismatch ${p.mknn_dissim.toFixed(5)}, unscored overlap ${p.mknn_unscored.toFixed(5)}, raw mKNN ${p.global_mknn.toFixed(5)}`;
      let sum=0;
      const bars=keys.map(key=>{
        const base=y(sum);
        sum+=p[key];
        return `<rect data-key="${key}" x="${x}" y="${y(sum)}" width="${thickness}" height="${base-y(sum)}"/>`;
      }).join("");
      const barTop=y(p.global_mknn), vertical=thickness<49;
      // Leave room for the line as it slopes across the label's width.
      const drop=i>=ranked.length?0:Math.max(0,...[dots[i-1],i+1<ranked.length && dots[i+1]].filter(Boolean).map(d=>d.y-dots[i].y));
      const labelY=dots[i].y+(vertical?35:20)+drop*(vertical?8:24)/step;
      const totalLabel=step<42 ? `transform="translate(${cx+4} ${barTop-6}) rotate(-90)"` :
        `x="${cx}" y="${barTop-8}" text-anchor="middle"`;
      out.push(`<g class="stack" data-model="${p.plm}" role="button" tabindex="0" aria-label="${description}" style="color:${colors.get(p.plm)}">
        ${bars}
        <rect class="stack-outline" x="${x}" y="${barTop}" width="${thickness}" height="${bottom-barTop}"/>
        <text class="stack-score" transform="translate(${cx} ${labelY}) rotate(${vertical?-90:0})" y="4" text-anchor="middle">${p.mknn_bio.toFixed(4)}</text>
        <text class="bar-value" ${totalLabel}>${p.global_mknn.toFixed(4)}</text>
        <text class="pppl-tick" x="${cx}" y="${bottom+17}" text-anchor="middle" font-size="${step<32?10:compact?11:13}">${i<ranked.length?formatPPPL(p.plm,2):"—"}</text>
        ${comparisonTick(p.plm,cx,bottom+19,angled)}</g>`);
    });
    const path=dots.slice(0,ranked.length).map((d,i)=>(i?"L":"M")+d.x+" "+d.y).join("");
    out.push(`<g class="bio-overlay" aria-hidden="true">
      <path class="bio-outline" d="${path}"/><path class="bio-line" d="${path}"/>
      ${dots.map((d,i)=>`<circle class="bio-dot" data-model="${rows[i].plm}" cx="${d.x}" cy="${d.y}" r="${compact?4.5:5.5}"/>`).join("")}
      </g>`);
    chart.innerHTML=`<svg class="${compact?"compact":""}" viewBox="0 0 ${w} 523" role="group"
      aria-label="Contributions to mKNN alignment with ${checkpoint} by protein model in ascending median PPPL order">${out.join("")}</svg>`;
    for (const mark of chart.querySelectorAll(".stack")) bindComparison(mark,show,pin,onSelect);
    show();
  });
  return pin;
}

function comparisons({qwen,plms,points,pppl}) {
  plms=plms.slice().sort((a,b)=>sizes.get(a.model)-sizes.get(b.model));
  const headers={"ProteinGLM-1B-MLM":"ProteinGLM-<wbr>1B-MLM", "ESM3 small open":"ESM3-sm-open-v1<br>1.4B",
    "ProtT5-XL UniRef50":"ProtT5-XL<br>UniRef50 · ≈3B"};
  const matrix = document.getElementById("matrix");
  const checkpoint = document.getElementById("checkpoint");
  const rows = qwen.slice().sort((a,b)=>sizes.get(a.model)-sizes.get(b.model));
  const fmt = value => value.toFixed(4);
  const count = n => n.toLocaleString("en-US");
  const key = (q,p) => q+"|"+p;
  const byPair = new Map(points.map(p=>[key(p.qwen,p.plm),p]));
  if (byPair.size !== 40 || points.some(p=>!p.n_scored_cond || !Number.isFinite(p.shared_bio_cond_mean) ||
      p.n_scored_cond+p.n_unscored_overlap+p.n_zero_overlap!==2048 ||
      ![p.mknn_bio,p.mknn_dissim,p.mknn_unscored,p.global_mknn].every(v=>Number.isFinite(v) && v>=0 && v<=1) ||
      Math.abs(p.mknn_bio+p.mknn_dissim+p.mknn_unscored-p.global_mknn)>=1e-12 ||
      Math.abs(p.global_mknn-p.n_shared_edges/20480)>1e-12))
    throw Error("Invalid comparison data");
  let active = "ESM2-150M";
  const bounds = gpcr ? [.69,.75] : [.48,.61];
  // Use one scale for all 40 shared means within a cohort. Full-list margins are gray.
  const ramp = [[53,45,105],[40,89,145],[20,135,151],[72,187,161],[222,234,137]];
  const color = score => {
    const t = Math.min(1,Math.max(0,(score-bounds[0])/(bounds[1]-bounds[0])))*(ramp.length-1);
    const i = Math.min(ramp.length-2,Math.floor(t));
    const rgb = ramp[i].map((c,j)=>Math.round(c+(t-i)*(ramp[i+1][j]-c)));
    const lum = rgb.reduce((sum,v,j)=>sum+[.2126,.7152,.0722][j]*((v/255+.055)/1.055)**2.4,0);
    return "background:rgb("+rgb.join(",")+");color:"+(lum>.179?"#000":"#fff");
  };
  matrix.querySelector(".scale").innerHTML = bounds[0].toFixed(2)+'<i></i>'+bounds[1].toFixed(2);
  matrix.querySelector(".scale i").style.background =
    "linear-gradient(to right,"+ramp.map(c=>"rgb("+c.join(",")+")").join(",")+")";
  checkpoint.innerHTML = rows.slice().reverse().map(q=>`<option>${q.model}</option>`).join("");
  const marginal = ({n,mean,model})=>`<td class="margin" title="${model} full top 10 · ${scoreTitle} ${fmt(mean)} · ${count(n)} starting proteins">${fmt(mean)}</td>`;
  const heads = plms.map(p=>`<th scope="col" title="${p.model}">${headers[p.model] || p.model}</th>`).join("");
  const body = rows.map(q=>{
    const cells = plms.map(p=>{
      const item=byPair.get(key(q.model,p.model)), score=item.shared_bio_cond_mean;
      const title=`${q.model} × ${p.model} · scorable shared neighbors · ${scoreTitle} ${fmt(score)} · mKNN ${item.global_mknn.toFixed(5)} · ${count(item.n_scored_cond)} starting proteins`;
      return `<td><button type="button" data-q="${q.model}" data-p="${p.model}" aria-label="${title}" title="${title}" style="${color(score)}">${fmt(score)}</button></td>`;
    }).join("");
    return `<tr><th scope="row">${q.model}</th>${marginal(q)}${cells}</tr>`;
  }).join("");
  matrix.querySelector(".table-wrap").innerHTML=`<table aria-label="${scoreTitle} by model pair">
    <thead><tr class="matrix-axes"><th colspan="2">Qwen3 checkpoint ↓</th><th scope="colgroup" colspan="8">Protein language model (PLM) →</th></tr>
      <tr><th>Model size</th><th>Qwen3<br>full 10</th>${heads}</tr></thead>
    <tbody>${body}</tbody><tfoot><tr><th scope="row" colspan="2">PLM full 10</th>${plms.map(marginal).join("")}</tr></tfoot>
    </table>`;

  function describe(model) {
    const q=checkpoint.value, p=byPair.get(key(q,model));
    matrix.querySelector("figcaption").innerHTML=
      `<strong>${q} × ${model}</strong><span>Shared mean <b>${p.shared_bio_cond_mean.toFixed(5)}</b></span>
       <span>mKNN <b>${p.global_mknn.toFixed(5)}</b></span>${countsHTML(p)}`;
    for (const button of matrix.querySelectorAll("button")) {
      const here=button.dataset.q===q && button.dataset.p===model;
      button.setAttribute("aria-pressed",String(here));
      button.classList.toggle("highlight",here);
    }
  }
  const mode=document.getElementById("overlap-mode");
  let pins, metricPins, series;
  function select(model) {
    active=model;
    describe(model);
    for (const pin of [...pins,...metricPins]) pin(model);
  }
  function renderMetrics() {
    const reference=mode.value==="all";
    document.getElementById("mode-note").textContent=reference ?
      "Reference view. Both charts include every shared neighbor, even when biological annotations cannot be compared. The biological scores stay the same." :
      "Each point uses exactly the starting proteins and shared neighbors used for biological similarity. The full lists use the same starting proteins and all ten neighbors.";
    metricPins=["sequence","name"].map(id=>plot(id,series,active,select));
  }
  function render() {
    const q=checkpoint.value;
    for (const el of document.querySelectorAll("[data-checkpoint]")) el.textContent=q;
    const group=plms.map(p=>byPair.get(key(q,p.model)));
    series={points:group,pppl,plms,qwen};
    const ys=group.map(p=>p.shared_bio_cond_mean);
    yLimits.shared=[10*Math.floor(Math.min(...ys)*100-.5),10*Math.ceil(Math.max(...ys)*100+.5),5];
    pins=["shared","pppl","weighted-pppl"].map(id=>plot(id,series,active,select));
    pins.push(breakdownChart(group,q,select,pppl),commonCharts(group,q,select));
    renderMetrics();
    select(active);
  }
  for (const button of matrix.querySelectorAll("button")) {
    button.onclick=()=>{
      if (checkpoint.value===button.dataset.q) select(button.dataset.p);
      else {
        active=button.dataset.p;
        checkpoint.value=button.dataset.q;
        render();
      }
    };
  }
  checkpoint.onchange=render;
  mode.onchange=renderMetrics;
  for (const link of document.querySelectorAll('a[href="#point-math"]')) {
    link.onclick=()=>{document.getElementById("point-math").open=true;};
  }
  render();
}

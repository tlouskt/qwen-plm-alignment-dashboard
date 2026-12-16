"use strict";

const weightedToggle=document.getElementById("show-weighted");
const weightedAnchor=()=>location.hash==="#weighted";
function showWeightedAnchor() {
  if (!weightedAnchor()) return;
  weightedToggle.checked=true;
  document.body.classList.add("show-weighted");
  document.querySelector(location.hash).scrollIntoView();
}
weightedToggle.onchange=()=>{
  document.body.classList.toggle("show-weighted",weightedToggle.checked);
  if (!weightedToggle.checked && weightedAnchor()) {
    history.replaceState(null,"","#shared");
  }
};
window.addEventListener("hashchange",showWeightedAnchor);
showWeightedAnchor();

const modelTicks = {"ESM3 small open":["ESM3","1.4B"], "ProtT5-XL UniRef50":["ProtT5-XL","≈3B"],
  "ProteinGLM-1B-MLM":["ProteinGLM","1B"]};

function breakdownChart(points,checkpoint,onSelect) {
  const rows=points.slice().sort((a,b)=>a.global_mknn-b.global_mknn || a.plm.localeCompare(b.plm));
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
      <span>Bio-weighted <b>${p.mknn_bio.toFixed(5)}</b></span>
      <span>Biological mismatch <b>${p.mknn_dissim.toFixed(5)}</b></span>
      <span>Unscored overlap <b>${p.mknn_unscored.toFixed(5)}</b></span>
      <span>Global mKNN <b>${p.global_mknn.toFixed(5)}</b></span>${countsHTML(p)}`;
  }
  function pin(model) { active=model; show(); }
  function draw() {
    if (!chart.clientWidth) return;
    const w=Math.max(280,chart.clientWidth), compact=w<580;
    const left=compact?55:68, right=w-8, step=(right-left)/rows.length;
    const angled=step<83, thickness=Math.min(104,step*.72);
    const top=step<49?56:26, bottom=angled?401:444;
    const y=value=>bottom-(bottom-top)*value/.30;
    const out=[];
    for (let j=0;j<=6;j++) {
      const value=j/20, py=y(value);
      out.push(`<path class="grid y" d="M${left} ${py}H${right}"/>
        <text class="tick y" x="${left-7}" y="${py+4}" text-anchor="end">${value.toFixed(2)}</text>`);
    }
    out.push(`<path class="axis" fill="none" d="M${left} ${top}V${bottom}H${right}"/>
      <text class="axis-label x" x="${(left+right)/2}" y="511" text-anchor="middle">Protein model</text>
      <text class="axis-label y" transform="translate(${compact?12:18} ${(top+bottom)/2}) rotate(-90)" text-anchor="middle">Global mKNN alignment with ${checkpoint}</text>`);
    const dots=rows.map((p,i)=>({x:left+(i+.5)*step, y:y(p.mknn_bio)}));
    rows.forEach((p,i)=>{
      const cx=dots[i].x, x=cx-thickness/2;
      const description=`${checkpoint} × ${p.plm}, bio-weighted mKNN ${p.mknn_bio.toFixed(5)}, biological mismatch ${p.mknn_dissim.toFixed(5)}, unscored overlap ${p.mknn_unscored.toFixed(5)}, global mKNN ${p.global_mknn.toFixed(5)}`;
      const parts=modelTicks[p.plm] || p.plm.split("-");
      const ty=bottom+(angled?14:23);
      const tick=angled ?
        `<text class="tick x" x="${cx}" y="${ty}" transform="rotate(-58 ${cx} ${ty})" text-anchor="end">${parts.join(" ")}</text>` :
        `<text class="tick x" x="${cx}" y="${ty}" text-anchor="middle">${parts[0]}<tspan x="${cx}" dy="16">${parts[1]}</tspan></text>`;
      let sum=0;
      const bars=keys.map(key=>{
        const base=y(sum);
        sum+=p[key];
        return `<rect data-key="${key}" x="${x}" y="${y(sum)}" width="${thickness}" height="${base-y(sum)}"/>`;
      }).join("");
      const barTop=y(p.global_mknn), vertical=thickness<54;
      // Leave room for the line as it slopes across the label's width.
      const drop=Math.max(0,...[dots[i-1],dots[i+1]].filter(Boolean).map(d=>d.y-dots[i].y));
      const labelY=dots[i].y+(vertical?35:20)+drop*(vertical?8:24)/step;
      const totalLabel=step<49 ? `transform="translate(${cx+4} ${barTop-6}) rotate(-90)"` :
        `x="${cx}" y="${barTop-8}" text-anchor="middle"`;
      out.push(`<g class="stack" data-model="${p.plm}" role="button" tabindex="0" aria-label="${description}" style="color:${colors.get(p.plm)}">
        ${bars}
        <rect class="stack-outline" x="${x}" y="${barTop}" width="${thickness}" height="${bottom-barTop}"/>
        <text class="stack-score" transform="translate(${cx} ${labelY}) rotate(${vertical?-90:0})" y="4" text-anchor="middle">${p.mknn_bio.toFixed(4)}</text>
        <text class="bar-value" ${totalLabel}>${p.global_mknn.toFixed(4)}</text>
        ${tick}</g>`);
    });
    const path=dots.map((d,i)=>(i?"L":"M")+d.x+" "+d.y).join("");
    out.push(`<g class="bio-overlay" aria-hidden="true">
      <path class="bio-outline" d="${path}"/><path class="bio-line" d="${path}"/>
      ${dots.map((d,i)=>`<circle class="bio-dot" data-model="${rows[i].plm}" cx="${d.x}" cy="${d.y}" r="${compact?4.5:5.5}"/>`).join("")}
      </g>`);
    chart.innerHTML=`<svg class="${compact?"compact":""}" viewBox="0 0 ${w} 523" role="group"
      aria-label="Contributions to mKNN alignment with ${checkpoint} by protein model">${out.join("")}</svg>`;
    for (const mark of chart.querySelectorAll(".stack")) {
      const model=mark.dataset.model;
      mark.onpointerenter=mark.onfocus=()=>show(model);
      mark.onpointerleave=mark.onblur=()=>show();
      mark.onclick=()=>onSelect(model);
      mark.onkeydown=e=>{
        if (e.key==="Enter" || e.key===" ") { e.preventDefault(); mark.onclick(); }
      };
    }
    show();
  }
  chart.observer?.disconnect();
  let width=chart.clientWidth;
  draw();
  chart.observer=new ResizeObserver(()=>{
    if (chart.clientWidth!==width) { width=chart.clientWidth; draw(); }
  });
  chart.observer.observe(chart);
  return pin;
}

function comparisons({qwen,plms,points,matchedPPPL,matchedOverlap}) {
  plms=plms.slice().sort((a,b)=>sizes.get(a.model)-sizes.get(b.model));
  const checkpoint = document.getElementById("checkpoint");
  const rows = qwen.slice().sort((a,b)=>sizes.get(a.model)-sizes.get(b.model));
  const key = (q,p) => q+"|"+p;
  const byPair = new Map(points.map(p=>[key(p.qwen,p.plm),p]));
  if (byPair.size !== 40 || points.some(p=>!p.n_scored_cond || !Number.isFinite(p.shared_bio_cond_mean) ||
      p.n_scored_cond+p.n_unscored_overlap+p.n_zero_overlap!==2048 ||
      ![p.mknn_bio,p.mknn_dissim,p.mknn_unscored,p.global_mknn].every(v=>Number.isFinite(v) && v>=0 && v<=1) ||
      Math.abs(p.mknn_bio+p.mknn_dissim+p.mknn_unscored-p.global_mknn)>=1e-12 ||
      Math.abs(p.global_mknn-p.n_shared_edges/20480)>1e-12))
    throw Error("Invalid comparison data");
  let active = "ESM2-150M";
  checkpoint.innerHTML = rows.slice().reverse().map(q=>`<option>${q.model}</option>`).join("");
  const mode=document.getElementById("overlap-mode");
  let pins, metricPins, series;
  function select(model) {
    active=model;
    for (const pin of [...pins,...metricPins]) pin(model);
  }
  function renderMetrics() {
    const reference=mode.value==="all";
    document.getElementById("mode-note").textContent=reference ?
      "These averages include every shared neighbor, even when a biological score is unavailable. The starting proteins and mKNN stay the same." :
      "For each model, both averages use exactly the same starting proteins and shared neighbors as BioSim. The x-axis counts all shared neighbors on those proteins.";
    metricPins=["sequence","name"].map(id=>plot(id,series,active,select));
  }
  function render() {
    const q=checkpoint.value;
    for (const el of document.querySelectorAll("[data-checkpoint]")) el.textContent=q;
    const group=plms.map(p=>byPair.get(key(q,p.model)));
    series={points:group,matchedPPPL:matchedPPPL[q],matchedOverlap:matchedOverlap[q],plms,qwen};
    const n=group[0].n_common_matched_fixed_qwen;
    const distinct=group[0].n_distinct_sequences_common_matched_fixed_qwen;
    if (group.length!==8 || !(distinct>0 && distinct<=n && n<=2048) ||
        group.some(p=>p.n_common_matched_fixed_qwen!==n || p.n_distinct_sequences_common_matched_fixed_qwen!==distinct ||
          !Number.isFinite(p.mknn_common_matched_fixed_qwen) ||
          !Number.isFinite(p.shared_bio_cond_common_matched_fixed_qwen_mean) ||
          !(series.matchedPPPL[p.plm]===null || Number.isFinite(series.matchedPPPL[p.plm]) && series.matchedPPPL[p.plm]>=1) ||
          p.n_pairs_scored_common_matched_fixed_qwen<n ||
          p.n_shared_edges_common_matched_fixed_qwen<p.n_pairs_scored_common_matched_fixed_qwen ||
          Math.abs(p.mknn_common_matched_fixed_qwen-p.n_shared_edges_common_matched_fixed_qwen/(10*n))>1e-12))
      throw Error("Inconsistent matched protein counts");
    for (const el of document.querySelectorAll("[data-common-n]")) el.textContent=n.toLocaleString("en-US");
    for (const el of document.querySelectorAll("[data-sequences-n]")) el.textContent=distinct.toLocaleString("en-US");
    // Summed pairwise signs give twice the centered ranks, with midranks for ties.
    const ranks=values=>values.map(v=>values.reduce((sum,w)=>sum+Math.sign(v-w),0));
    const rx=ranks(group.map(p=>p.mknn_common_matched_fixed_qwen));
    const ry=ranks(group.map(p=>p.shared_bio_cond_common_matched_fixed_qwen_mean));
    const rho=rx.reduce((s,x,i)=>s+x*ry[i],0)/(Math.hypot(...rx)*Math.hypot(...ry));
    document.querySelector("#shared [data-rho]").textContent=Number.isFinite(rho)?rho.toFixed(2).replace("-","−"):"NA";
    pins=["shared","pppl"].map(id=>plot(id,series,active,select));
    pins.push(breakdownChart(group,q,select));
    renderMetrics();
    select(active);
  }
  checkpoint.onchange=render;
  mode.onchange=renderMetrics;
  for (const link of document.querySelectorAll('a[href="#point-math"]')) {
    link.onclick=()=>{document.getElementById("point-math").open=true;};
  }
  render();
}

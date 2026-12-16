"use strict";

const weightedToggle=document.getElementById("show-weighted");
const weightedAnchor=()=>location.hash==="#weighted-pppl";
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

function comparisons({qwen,plms,points,pppl,matchedPPPL}) {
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
      "Reference view. Both charts include every shared neighbor, even when biological annotations cannot be compared. The biological scores stay the same." :
      "Each model uses its own starting proteins and shared neighbors with comparable annotations. Full lists use all ten neighbors.";
    metricPins=["sequence","name"].map(id=>plot(id,series,active,select));
  }
  function render() {
    const q=checkpoint.value;
    for (const el of document.querySelectorAll("[data-checkpoint]")) el.textContent=q;
    const group=plms.map(p=>byPair.get(key(q,p.model)));
    series={points:group,pppl,matchedPPPL:matchedPPPL[q],plms,qwen};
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
    pins=["shared","pppl","weighted-pppl"].map(id=>plot(id,series,active,select));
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

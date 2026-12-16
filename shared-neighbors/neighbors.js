"use strict";

const colors = new Map([
  ["ESM2-8M", "#79cbb9"], ["ESM2-35M", "#a9cf77"], ["ESM2-150M", "#c7a9ee"],
  ["ESM2-650M", "#d3cc86"], ["ESM2-3B", "#ff95b0"], ["ESM3 small open", "#8cbdf5"],
  ["ProtT5-XL UniRef50", "#f3ae77"], ["ProteinGLM-1B-MLM", "#67d5f0"],
  ["Qwen3-0.6B", "#70d8cc"], ["Qwen3-1.7B", "#a9cf77"], ["Qwen3-4B", "#c7a9ee"],
  ["Qwen3-8B", "#f3ae77"], ["Qwen3-14B", "#ff95b0"]
]);
const sizeLabels = {
  "ESM3 small open": ["ESM3 small open", "1.4B"],
  "ProtT5-XL UniRef50": ["ProtT5-XL", "UniRef50 · ≈3B"],
  "ProteinGLM-1B-MLM": ["ProteinGLM", "1B-MLM"]
};
const sizes = new Map([
  ["ESM2-8M",8],["ESM2-35M",35],["ESM2-150M",150],["ESM2-650M",650],
  ["ProteinGLM-1B-MLM",1000],["ESM3 small open",1400],["ESM2-3B",3000],
  ["ProtT5-XL UniRef50",3000],["Qwen3-0.6B",600],["Qwen3-1.7B",1700],
  ["Qwen3-4B",4000],["Qwen3-8B",8000],["Qwen3-14B",14000]
]);
const axes = {qwen:"Qwen3 model and size", pppl:"Median sequence PPPL"};
const dataset = document.body.dataset.dataset;
const gpcr = dataset === "gpcr";
// Bounds and tick spacing in thousandths.
const yLimits = gpcr ? {full:[380,540,20], qwen:[460,510,5]}
                     : {full:[135,175,5], qwen:[165,205,5]};

function scoreLimits(ys) {
  // Fit the points displayed at this checkpoint. Leave room for the dots at both ends.
  const low = Math.min(...ys)*1000, high = Math.max(...ys)*1000;
  const pad = Math.max(1, (high-low)*.05);
  const step = [2,5,10].find(s => high-low <= 9*s) || 20;
  return [step*Math.floor((low-pad)/step), step*Math.ceil((high+pad)/step), step];
}
const scoreTitle = "Mean biological similarity (weighted GO MF/BP + EC)";
function scoreLines(spacing) {
  return `<tspan x="0">Mean biological similarity </tspan><tspan x="0" dy="${spacing}">(weighted GO MF/BP + EC)</tspan>`;
}

function draw(chart, points, id, show) {
  const available = chart.getBoundingClientRect().width;
  if (!available) return;
  const width = Math.max(280, available);
  const extra = id==="sequence" || id==="name";
  const full = id==="full";
  const pppl = full || id==="pppl";
  const numeric = id==="shared" || pppl || extra, compact = width < 580;
  const yTitle = id==="sequence" ? "Mean sequence identity" : id==="name" ? "Mean name similarity" : scoreTitle;
  const xTitle = pppl ? axes.pppl : numeric ? "mKNN alignment with "+points[0].qwen : axes[id];
  chart.classList.toggle("compact", compact);
  const axisLeft = extra ? (compact ? 48 : 68) : (compact ? 71 : 88);
  const missing = pppl && points.some(p=>!Number.isFinite(p.x));
  const divider = missing ? width - (compact ? 96 : 130) : width;
  const left = numeric ? axisLeft + 18 : axisLeft;
  const right = missing ? divider-16 : width - (numeric ? 21 : 12);
  const gridEnd = missing ? width-2 : right;
  const angled = !numeric && (right-left)/points.length < 50;
  const top = 24, bottom = extra ? 380 : 444;
  // A short unscaled stub below the first tick carries each omission mark.
  const baseline = bottom + 18, height = baseline + (numeric && !full ? 61 : angled ? 126 : 80);
  const xs = points.map(p=>p.x);
  const limits = id==="shared" || extra ? scoreLimits(xs) : null;
  const xStep = limits ? limits[2]/1000 : 1;
  const xMin = limits ? limits[0]/1000 : pppl ? 3 : 0;
  const xSpan = limits ? (limits[1]-limits[0])/1000 : pppl ? (gpcr ? 7 : 11) : 1;
  const ys = points.map(p=>p.mean);
  const [min,max,step] = extra ? [10*Math.floor(Math.min(...ys)*100-0.5),
    10*Math.ceil(Math.max(...ys)*100+0.5),10] : numeric && !full ? scoreLimits(ys) : yLimits[id];
  const y = v => bottom - (v * 1000 - min) / (max - min) * (bottom - top);
  // Models without a complete PPPL score sit outside the numeric scale.
  const x = (p,i) => missing && !Number.isFinite(p.x) ? (divider+width)/2 :
    left + (right-left) * (numeric ? (p.x-xMin)/xSpan : (i+.5)/points.length);
  const out = [];
  if (missing) out.push(`<rect x="${divider}" y="${top}" width="${width-divider}" height="${bottom-top}" fill="#24303c"/>
    <path class="pppl-divider" d="M${divider} ${top}V${baseline+21}"/>
    <text class="tick" x="${(divider+width)/2}" y="${baseline+21}" text-anchor="middle">No PPPL</text>`);
  for (let i = min; i <= max; i += step) {
    const py = y(i / 1000);
    const minor = step===5 && i%10!==0 ? " minor" : "";
    out.push(`<path class="grid y${minor}" d="M${axisLeft} ${py}H${gridEnd}"/>
      <text class="tick y" x="${axisLeft - 8}" y="${py + 4}" text-anchor="end">${(i / 1000).toFixed(step<10?3:2)}</text>`);
  }
  const intervals = Math.round(xSpan/xStep);
  const stride = limits ? Math.max(1,Math.ceil(intervals*43/(right-left))) : compact ? 2 : 1;
  const ticks = pppl ? Array.from({length:xSpan+1},(_,i)=>({x:xMin+i})).filter((p,i)=>!compact || i===0 || p.x%2===0) :
    numeric ? Array.from({length:intervals+1},(_,i)=>({x:xMin+i*xStep}))
      .filter((p,i)=>i===intervals || (i%stride===0 && intervals-i>=stride)) :
    points;
  ticks.forEach((p,i)=>{
    const px = x(p,i);
    out.push(`<path class="axis" d="M${px} ${baseline}v5"/>
      <path class="grid x" d="M${px} ${top}V${bottom}"/>`);
    if (numeric) {
      out.push(`<text class="tick x" x="${px}" y="${baseline+21}" text-anchor="middle">${p.x.toFixed(pppl?0:xStep<.01?3:2)}</text>`);
    } else {
      const parts = modelTicks[p.model] || p.model.split("-");
      const ty = baseline + (angled ? 15 : 22);
      const anchor = angled ? `text-anchor="end" transform="rotate(-58 ${px} ${ty})"` : 'text-anchor="middle"';
      const label = angled ? parts.join(" ") : `${parts[0]}<tspan x="${px}" dy="16">${parts[1]}</tspan>`;
      out.push(`<text class="tick x" x="${px}" y="${ty}" ${anchor} font-weight="600" style="fill:${colors.get(p.model)}">${label}</text>`);
    }
  });
  const xSpine = numeric ? `h4M${axisLeft+15} ${baseline}H${right}` : `H${right}`;
  out.push(`<path class="axis" fill="none" d="M${axisLeft} ${top}V${bottom+5}M${axisLeft} ${bottom+15}V${baseline}${xSpine}"/>
    <path class="axis-break y" d="M${axisLeft-4} ${bottom+10}l8 -4m-8 9l8 -4"/>
    <text class="axis-label y" transform="translate(${compact ? 13 : 18} ${(top+bottom)/2}) rotate(-90)" text-anchor="middle">${extra?yTitle:scoreLines(compact?15:18)}</text>
    <text class="axis-label x" x="${width<340?width/2:(left+right)/2}" y="${height-12}" text-anchor="middle">${xTitle}</text>`);
  if (numeric) out.push(`<path class="axis-break x" d="M${axisLeft+5} ${baseline+4}l4 -8m1 8l4 -8"/>`);

  const fontSize = compact ? 12 : 14, leading = fontSize + 2;
  const measure = document.createElement("canvas").getContext("2d");
  measure.font = `650 ${fontSize}px ${getComputedStyle(chart).fontFamily}`;
  const leaders = [], marks = [], boxes = [];
  const radius = numeric && compact ? 4 : compact ? 5 : 7;
  const dots = points.map((p,i)=>({p,px:x(p,i),py:y(p.mean)}));
  // Names are already on the categorical axes. Numeric axes need direct labels.
  for (const [i,{p,px,py}] of dots.entries()) {
    const r = numeric ? Math.min(radius,...dots.map((d,j)=>i===j ? Infinity :
      .45*Math.hypot(d.px-px,d.py-py))) : radius;
    const noPPPL = missing && !Number.isFinite(p.x);
    const labels = missing && width<420 ? modelTicks : sizeLabels;
    const names = numeric ? labels[p.model] || [p.model] : [];
    const boxLeft = noPPPL ? divider+3 : axisLeft+2;
    const boxRight = missing && !noPPPL ? divider-3 : width-2;
    const value = p.mean.toFixed(4);
    const w = Math.ceil(Math.max(...names.concat(value).map(s=>measure.measureText(s).width)))+5;
    const h = leading * (names.length+1);
    const intersects = (a,b) => a.x < b.x+b.w+3 && b.x < a.x+a.w+3 && a.y < b.y+b.h+3 && b.y < a.y+a.h+3;
    let best;
    const preferred = !numeric || i%2===0 ? -1 : 1;
    for (let dy=0;dy<bottom-top;dy+=7) {
      if (best && dy>best.cost+18) break;
      for (const sign of [preferred,-preferred]) {
        const by = py+sign*(radius+7+dy)-(sign<0?h:0);
        if (by<2 || by+h>bottom+6) continue;
        const center = Math.max(boxLeft+1,Math.min((missing?boxRight:right+16)-w,px-w/2));
        for (const dx of [0,-15,15,-35,35,-60,60,-85,85,-110,110]) {
          const bx=center+dx;
          if (bx<boxLeft || bx+w>boxRight) continue;
          const box = {x:bx,y:by,w,h};
          if (boxes.some(b=>intersects(b,box)) || dots.some(d=>intersects(box,
              {x:d.px-radius-2,y:d.py-radius-2,w:2*radius+4,h:2*radius+4}))) continue;
          const cx = Math.max(bx+5,Math.min(bx+w-5,px));
          const cy = by+(sign<0?h:0);
          const cost = Math.hypot(px-cx,py-cy)+Math.abs(bx+w/2-px)*.26+(sign===preferred?0:4);
          if (!best || best.cost>cost) best={box,cx,cy,cost};
        }
      }
    }
    if (!best) throw Error("Cannot place label for "+p.model);
    const {box,cx,cy} = best;
    boxes.push(box);
    const tx=box.x+w/2, ty=box.y+fontSize;
    const description = p.model + (noPPPL ? ", median PPPL unavailable" : numeric ? (pppl ? ", median PPPL " : ", mKNN ") + p.x.toFixed(5) : "") +
      ", " + yTitle + " " + p.mean.toFixed(5) + ", " + p.n + " proteins scored";
    leaders.push(`<path class="leader" stroke="${colors.get(p.model)}" d="M${px} ${py}L${cx} ${cy}"/>`);
    marks.push(`<g class="point" data-model="${p.model}" tabindex="0" role="button" style="color:${colors.get(p.model)}" aria-label="${description}">
      <circle class="halo" cx="${px}" cy="${py}" r="${compact ? 8 : 11}"/>
      <circle class="mark" cx="${px}" cy="${py}" r="${r}" fill="currentColor"/>
      ${numeric ? `<text class="model-label" x="${tx}" y="${ty}" text-anchor="middle">${names.map((name,j)=>
        `<tspan x="${tx}" dy="${j ? leading : 0}">${name}</tspan>`).join("")}</text>` : ""}
      <text class="value" x="${tx}" y="${ty+names.length*leading}" text-anchor="middle">${value}</text></g>`);
  }
  const guide = extra ? "" : `<line class="reading-line" x1="${axisLeft}" x2="${gridEnd}"/>`;
  chart.innerHTML = `<svg viewBox="0 0 ${width} ${height}" role="group" aria-label="${yTitle} by ${xTitle}">${out.join("")}${guide}${leaders.join("")}${marks.join("")}</svg>`;
  for (const mark of chart.querySelectorAll(".point")) {
    const model = mark.dataset.model;
    mark.onpointerenter = mark.onfocus = () => show(model);
    mark.onpointerleave = mark.onblur = () => show();
    mark.onclick = () => show(model, true);
    mark.onkeydown = e => {
      if (e.key==="Enter" || e.key===" ") { e.preventDefault(); mark.onclick(); }
    };
  }
  show();
}

function countsHTML(point) {
  const parts = [["n_scored_cond","scored for biology"],["n_unscored_overlap","overlap without comparable annotations"],["n_zero_overlap","no overlap"]];
  return `<span class="counts">${parts.map(([key,label])=>
    `<span><b data-count="${key}">${point[key].toLocaleString("en-US")}</b> ${label}</span>`).join("")}<span>2,048 total</span></span>`;
}

function plot(id, data, initial, onSelect) {
  const figure = document.getElementById(id);
  const chart = figure.querySelector(".chart");
  const reading = figure.querySelector("figcaption");
  const metric = id==="sequence" ? "seq" : id==="name" ? "name" : "bio";
  const pppl = id==="pppl";
  const shared = id==="shared" || pppl || metric!=="bio";
  const reference = metric!=="bio" && document.getElementById("overlap-mode").value==="all";
  const key = metric==="bio" ? "shared_bio_cond_common_matched_fixed_qwen_mean" :
    `shared_${metric}_matched_common_matched_fixed_qwen_mean`;
  const rows = shared ? data.points.map(p=>({
    ...p, model:p.plm,
    x:pppl ? data.matchedPPPL[p.plm] : p.mknn_common_matched_fixed_qwen,
    mean:reference ? data.matchedOverlap[p.plm][metric] : p[key], n:p.n_common_matched_fixed_qwen
  })) : id==="full" ? data.plms.map(p=>({...p,x:data.pppl[p.model]})) : data.qwen;
  const points = shared && !pppl ? rows.filter(p=>Number.isFinite(p.x)).sort((a,b)=>a.x-b.x) :
    rows.slice().sort((a,b)=>(a.x??Infinity)-(b.x??Infinity) || sizes.get(a.model)-sizes.get(b.model));
  const expected = id==="qwen" ? 5 : 8;
  if (points.length!==expected || new Set(points.map(p=>p.model)).size!==expected ||
      points.some(p=>!colors.has(p.model) || !Number.isFinite(p.mean) || !p.n)) {
    throw Error("Incomplete model data for "+id);
  }
  let selected = initial || points[0].model;
  function show(model=selected, pin=false) {
    if (pin) selected=model;
    const p = rows.find(row=>row.model===model);
    const line=chart.querySelector(".reading-line");
    const dot=chart.querySelector(`.point[data-model="${model}"] .mark`);
    if (line) {
      line.style.visibility=dot?"visible":"hidden";
      if (dot) {
        line.setAttribute("y1",dot.getAttribute("cy"));
        line.setAttribute("y2",dot.getAttribute("cy"));
        line.setAttribute("stroke",colors.get(model));
      }
    }
    for (const mark of chart.querySelectorAll(".point")) {
      mark.classList.toggle("selected",mark.dataset.model===model);
      mark.setAttribute("aria-pressed",mark.dataset.model===selected);
    }
    const label = `<strong style="color:${colors.get(model)}">${shared?p.qwen+" × ":""}${model}</strong>`;
    if (!shared) {
      const detail = id==="full" ? `<span>Median PPPL <b>${Number.isFinite(p.x)?p.x.toFixed(5):"unavailable"}</b></span>` : "";
      reading.innerHTML = label+detail+`<span>Mean <b>${p.mean.toFixed(5)}</b></span><span>${p.n.toLocaleString("en-US")} proteins scored</span>`;
      return;
    }
    const coord = Number.isFinite(p.x) ? `<span>${pppl?"Median PPPL":"mKNN"} <b>${p.x.toFixed(5)}</b></span>` :
      "<span>Median PPPL unavailable</span>";
    if (metric==="bio") {
      const total=p.n_shared_edges_common_matched_fixed_qwen;
      const scored=p.n_pairs_scored_common_matched_fixed_qwen;
      const xNote=pppl ? (Number.isFinite(p.x) ? "Median PPPL uses the matched starting proteins." : "Median PPPL is unavailable for this model.") :
        "mKNN counts all shared pairs.";
      reading.innerHTML = label+coord+`<span>Shared mean <b>${p.mean.toFixed(5)}</b></span>
        <span>Qwen3 full <b>${p.qwen_bio_matched_common_matched_fixed_qwen_mean.toFixed(5)}</b></span>
        <span>PLM full <b>${p.plm_bio_matched_common_matched_fixed_qwen_mean.toFixed(5)}</b></span>
        <span class="pair-counts">
          <span>Total shared pairs<b data-pairs="total">${total.toLocaleString("en-US")}</b></span>
          <span>Scorable shared pairs<b data-pairs="scorable">${scored.toLocaleString("en-US")}</b></span>
          <span>Unscored pairs<b data-pairs="unscored">${(total-scored).toLocaleString("en-US")}</b></span>
        </span>
        <span class="pair-note">${xNote} BioSim averages scorable pairs per protein.</span>`;
      return;
    }
    const pairCount=reference ? p.n_shared_edges_common_matched_fixed_qwen : p.n_pairs_scored_common_matched_fixed_qwen;
    reading.innerHTML = label+coord+`<span>Shared mean <b>${p.mean.toFixed(5)}</b></span>
      <span>Qwen3 full <b>${p["qwen_"+metric+"_matched_common_matched_fixed_qwen_mean"].toFixed(5)}</b></span>
      <span>PLM full <b>${p["plm_"+metric+"_matched_common_matched_fixed_qwen_mean"].toFixed(5)}</b></span>
      <span>${p.n.toLocaleString("en-US")} starting accessions · ${pairCount.toLocaleString("en-US")} ${reference?"shared pairs":"scorable shared pairs"}</span>`;
  }
  const update=(model,pin)=>pin && onSelect ? onSelect(model) : show(model,pin);
  draw(chart, points, id, update);
  let width=chart.getBoundingClientRect().width;
  chart.observer?.disconnect();
  chart.observer=new ResizeObserver(()=>{
    const nextWidth=chart.getBoundingClientRect().width;
    if (nextWidth!==width) { width=nextWidth; draw(chart,points,id,update); }
  });
  chart.observer.observe(chart);
  return model=>show(model,true);
}

async function scores(file) {
  const response=await fetch(file);
  if (!response.ok) throw Error("Failed to load "+file);
  return response.json();
}
async function loadDashboard() {
  const [data,pppl,matchedPPPL,matchedOverlap] = await Promise.all([
    scores(dataset+".json?v=within-dot-1"),scores("pppl.json?v=1"),scores("matched-pppl.json?v=1"),scores("matched-overlap.json?v=1")
  ]);
  plot("full",{...data,pppl:pppl[dataset]});
  plot("qwen",data);
  comparisons({...data, matchedPPPL:matchedPPPL[dataset], matchedOverlap:matchedOverlap[dataset]});
}
loadDashboard().catch(error=>{
  console.error(error);
  for (const chart of document.querySelectorAll(".chart:empty")) {
    chart.textContent="Could not load these results. Refresh to try again.";
  }
});

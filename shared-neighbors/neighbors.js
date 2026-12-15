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
const axes = {full:"Protein model and size", qwen:"Qwen3 model and size", shared:"mKNN alignment with Qwen3-14B", pppl:"Median sequence PPPL"};
const dataset = document.body.dataset.dataset;
const gpcr = dataset === "gpcr";
// Bounds and tick spacing in thousandths.
const yLimits = gpcr ? {full:[380,540,20], qwen:[460,510,5], shared:[480,565,5]}
                     : {full:[135,175,5], qwen:[165,205,5], shared:[330,385,5]};
const scoreTitle = "Mean biological similarity (weighted GO MF/BP + EC)";
function scoreLines(spacing) {
  return `<tspan x="0">Mean biological similarity </tspan><tspan x="0" dy="${spacing}">(weighted GO MF/BP + EC)</tspan>`;
}

function draw(chart, points, id, show) {
  const available = chart.getBoundingClientRect().width;
  if (!available) return;
  const width = Math.max(280, available);
  const extra = id==="sequence";
  const pppl = id==="pppl";
  const shared = id === "shared" || pppl || extra, compact = width < 580;
  const yTitle = extra ? "Mean sequence identity" : scoreTitle;
  const xTitle = extra ? "mKNN alignment with "+points[0].qwen : axes[id];
  chart.classList.toggle("compact", compact);
  const axisLeft = extra ? (compact ? 48 : 68) : (compact ? 71 : 88);
  const left = shared ? axisLeft + 18 : axisLeft, right = width - (shared ? 21 : 12);
  const angled = !shared && (right-left)/points.length < 50;
  const top = 24, bottom = extra ? 380 : 444;
  // A short unscaled stub below the first tick carries each omission mark.
  const baseline = bottom + 18, height = baseline + (shared ? 61 : angled ? 126 : 80);
  const xStep = gpcr ? .02 : .01;
  const xMin = pppl ? 3 : extra ? Math.floor(Math.min(...points.map(p=>p.x))*100)/100 : gpcr ? .18 : .15;
  const xSpan = pppl ? (gpcr ? 7 : 11) : 6*xStep;
  const ys = points.map(p=>p.mean);
  const [min,max,step] = extra ? [10*Math.floor(Math.min(...ys)*100-0.5),
    10*Math.ceil(Math.max(...ys)*100+0.5),10] : yLimits[pppl?"shared":id];
  const y = v => bottom - (v * 1000 - min) / (max - min) * (bottom - top);
  // Full lists have one slot per size-ordered model, even for tied parameter counts.
  const x = (p,i) => left + (right-left) * (shared ? (p.x-xMin)/xSpan : (i+.5)/points.length);
  const out = [];
  for (let i = min; i <= max; i += step) {
    const py = y(i / 1000);
    const minor = step===5 && i%10!==0 ? " minor" : "";
    out.push(`<path class="grid y${minor}" d="M${axisLeft} ${py}H${right}"/>
      <text class="tick y" x="${axisLeft - 8}" y="${py + 4}" text-anchor="end">${(i / 1000).toFixed(step===5?3:2)}</text>`);
  }
  const ticks = pppl ? Array.from({length:xSpan+1},(_,i)=>({x:xMin+i})).filter((p,i)=>!compact || i===0 || p.x%2===0) :
    shared ? Array.from({length:compact?4:7},(_,i)=>({x:xMin+i*xStep*(compact?2:1)})) :
    points;
  ticks.forEach((p,i)=>{
    const px = x(p,i);
    out.push(`<path class="axis" d="M${px} ${baseline}v5"/>
      <path class="grid x" d="M${px} ${top}V${bottom}"/>`);
    if (shared) {
      out.push(`<text class="tick x" x="${px}" y="${baseline+21}" text-anchor="middle">${p.x.toFixed(pppl?0:2)}</text>`);
    } else {
      const parts = modelTicks[p.model] || p.model.split("-");
      const ty = baseline + (angled ? 15 : 22);
      const anchor = angled ? `text-anchor="end" transform="rotate(-58 ${px} ${ty})"` : 'text-anchor="middle"';
      const label = angled ? parts.join(" ") : `${parts[0]}<tspan x="${px}" dy="16">${parts[1]}</tspan>`;
      out.push(`<text class="tick x" x="${px}" y="${ty}" ${anchor} font-weight="600" style="fill:${colors.get(p.model)}">${label}</text>`);
    }
  });
  const xSpine = shared ? `h4M${axisLeft+15} ${baseline}H${right}` : `H${right}`;
  out.push(`<path class="axis" fill="none" d="M${axisLeft} ${top}V${bottom+5}M${axisLeft} ${bottom+15}V${baseline}${xSpine}"/>
    <path class="axis-break y" d="M${axisLeft-4} ${bottom+10}l8 -4m-8 9l8 -4"/>
    <text class="axis-label y" transform="translate(${compact ? 13 : 18} ${(top+bottom)/2}) rotate(-90)" text-anchor="middle">${extra?yTitle:scoreLines(compact?15:18)}</text>
    <text class="axis-label x" x="${width<340?width/2:(left+right)/2}" y="${height-12}" text-anchor="middle">${xTitle}</text>`);
  if (shared) out.push(`<path class="axis-break x" d="M${axisLeft+5} ${baseline+4}l4 -8m1 8l4 -8"/>`);

  const fontSize = compact ? 12 : 14, leading = fontSize + 2;
  const measure = document.createElement("canvas").getContext("2d");
  measure.font = `650 ${fontSize}px ${getComputedStyle(chart).fontFamily}`;
  const leaders = [], marks = [], boxes = [];
  const radius = shared && compact ? 4 : compact ? 5 : 7;
  const dots = points.map((p,i)=>({p,px:x(p,i),py:y(p.mean)}));
  // Names are already on the categorical axes. Numeric axes need direct labels.
  for (const [i,{p,px,py}] of dots.entries()) {
    const r = extra ? Math.min(radius,...dots.map((d,j)=>i===j ? Infinity :
      .45*Math.hypot(d.px-px,d.py-py))) : radius;
    const names = shared ? sizeLabels[p.model] || [p.model] : [];
    const value = p.mean.toFixed(4);
    const w = Math.ceil(Math.max(...names.concat(value).map(s=>measure.measureText(s).width)))+5;
    const h = leading * (names.length+1);
    const intersects = (a,b) => a.x < b.x+b.w+3 && b.x < a.x+a.w+3 && a.y < b.y+b.h+3 && b.y < a.y+a.h+3;
    let best;
    const preferred = !shared || i%2===0 ? -1 : 1;
    for (let dy=0;dy<bottom-top;dy+=7) {
      if (best && dy>best.cost+18) break;
      for (const sign of [preferred,-preferred]) {
        const by = py+sign*(radius+7+dy)-(sign<0?h:0);
        if (by<2 || by+h>bottom+6) continue;
        const center = Math.max(axisLeft+3,Math.min(right+16-w,px-w/2));
        for (const dx of [0,-15,15,-35,35,-60,60,-85,85,-110,110]) {
          const bx=center+dx;
          if (bx<axisLeft+2 || bx+w>width-2) continue;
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
    const description = p.model + (shared ? (pppl ? ", median PPPL " : ", mKNN ") + p.x.toFixed(5) : "") +
      ", " + yTitle + " " + p.mean.toFixed(5) + ", " + p.n + " proteins scored";
    leaders.push(`<path class="leader" stroke="${colors.get(p.model)}" d="M${px} ${py}L${cx} ${cy}"/>`);
    marks.push(`<g class="point" data-model="${p.model}" tabindex="0" role="button" style="color:${colors.get(p.model)}" aria-label="${description}">
      <circle class="halo" cx="${px}" cy="${py}" r="${compact ? 8 : 11}"/>
      <circle class="mark" cx="${px}" cy="${py}" r="${r}" fill="currentColor"/>
      ${shared ? `<text class="model-label" x="${tx}" y="${ty}" text-anchor="middle">${names.map((name,j)=>
        `<tspan x="${tx}" dy="${j ? leading : 0}">${name}</tspan>`).join("")}</text>` : ""}
      <text class="value" x="${tx}" y="${ty+names.length*leading}" text-anchor="middle">${value}</text></g>`);
  }
  const guide = extra ? "" : `<line class="reading-line" x1="${axisLeft}" x2="${right}"/>`;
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

function plot(id, data, checkpoint="Qwen3-14B", initial, onSelect) {
  const figure = document.getElementById(id);
  const chart = figure.querySelector(".chart");
  const reading = figure.querySelector("figcaption");
  const metric = id==="sequence" ? 1 : 0;
  const pppl = id === "pppl";
  const shared = id === "shared" || pppl || metric!==0;
  const points = shared ? data.points
    .filter(p => p.qwen===checkpoint && !(pppl && gpcr && ["ESM2-3B","ProteinGLM-1B-MLM"].includes(p.plm)))
    .map(p => ({model:p.plm, qwen:checkpoint, x:pppl?data.pppl[p.plm]:p.x, mean:p.pair[metric].s, n:p.pair[metric].n,
        q:p.pair[metric].q,p:p.pair[metric].p,empty:p.pair[metric].empty,measuredZero:p.pair[metric].measuredZero}))
    .sort((a,b)=>a.x-b.x) : (id === "full" ? data.plms : data.qwen).slice().sort((a,b)=>sizes.get(a.model)-sizes.get(b.model));
  const expected = id==="qwen" ? 5 : pppl && gpcr ? 6 : 8;
  if (points.length!==expected || new Set(points.map(p=>p.model)).size!==expected ||
      points.some(p=>!colors.has(p.model) || !Number.isFinite(p.mean) || (shared && !Number.isFinite(p.x)))) {
    throw Error("Incomplete model data for " + id);
  }
  let selected = initial ||
    (id==="qwen" ? "Qwen3-0.6B" : "ESM2-8M");
  function show(model=selected, pin=false) {
    if (pin) selected=model;
    const p = points.find(row=>row.model===model);
    const line=chart.querySelector(".reading-line");
    if (line) {
      const cy=chart.querySelector(`.point[data-model="${model}"] .mark`).getAttribute("cy");
      line.setAttribute("y1",cy);
      line.setAttribute("y2",cy);
      line.setAttribute("stroke",colors.get(model));
    }
    for (const mark of chart.querySelectorAll("[data-model]")) {
      mark.classList.toggle("selected",mark.dataset.model===model);
      mark.setAttribute("aria-pressed",mark.dataset.model===selected);
    }
    reading.innerHTML = `<strong style="color:${colors.get(model)}">${model}</strong>
      ${shared ? `<span>${pppl?"Median PPPL":"mKNN"} <b>${p.x.toFixed(5)}</b></span>` : ""}
      <span>${metric?"Shared":"Mean"} <b>${p.mean.toFixed(5)}</b></span>
      ${metric?`<span>Qwen3 full <b>${p.q.toFixed(5)}</b></span><span>PLM full <b>${p.p.toFixed(5)}</b></span>`:""}
      <span>${p.n.toLocaleString("en-US")} proteins scored</span>
      ${shared && !metric ? `<span>${p.empty} with no overlap</span><span>${p.measuredZero} with no matching terms</span>
      <span>${2048-p.n} excluded for annotation gaps</span>` : ""}`;
  }
  const update = (model,pin)=>pin && onSelect ? onSelect(model) : show(model,pin);
  draw(chart, points, id, update);
  let width = chart.getBoundingClientRect().width;
  chart.observer?.disconnect();
  chart.observer = new ResizeObserver(() => {
    const nextWidth = chart.getBoundingClientRect().width;
    if (nextWidth!==width) { width=nextWidth; draw(chart, points, id, update); }
  });
  chart.observer.observe(chart);
  return show;
}

async function scores(file) {
  const response=await fetch(file);
  if (!response.ok) throw Error("Failed to load "+file);
  return response.json();
}
Promise.all([scores(dataset+".json?v=two-sets-1"), scores("common.json?v=1")]).then(([source,common])=>{
  // Keep the original study export intact. Only biological scores in the shared views change.
  const fixed=common[dataset], panels={...common.otherCheckpoints[dataset],"Qwen3-14B":fixed};
  const points=source.points.map(p=>{
    const panel=panels[p.qwen], m=panel.models[p.plm];
    if (panel.n+panel.missing+panel.fullExcluded+panel.sharedExcluded!==2048 ||
        m.empty+m.measuredZero>panel.n) throw Error("Invalid matched counts");
    const bio={n:panel.n, q:panel.qwen.mean, p:m.full.mean, s:m.shared.mean,
      empty:m.empty, measuredZero:m.measuredZero};
    return {...p,pair:[bio,p.pair[1]]};
  });
  const data={...source,points};
  for (const id of ["full","qwen","shared"]) plot(id,data);
  commonCharts(fixed);
  barChart(data);
  comparisons(data);
  scores("pppl.json?v=1").then(values=>plot("pppl",{points:data.points,pppl:values[dataset]})).catch(error=>{
    console.error(error);
    document.querySelector("#pppl .chart").textContent="Could not load the pseudo-perplexity scores. Refresh to try again.";
  });
}).catch(error=>{
  console.error(error);
  for (const chart of document.querySelectorAll(".chart:empty, .common-chart:empty, #matrix .table-wrap:empty")) {
    chart.textContent="Could not load these results. Refresh to try again.";
  }
});

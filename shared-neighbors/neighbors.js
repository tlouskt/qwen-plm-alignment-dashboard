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
const axes = {full:"Protein model and size", qwen:"Qwen3 model size", shared:"mKNN alignment with Qwen3-14B"};
// In thousandths. Both full-neighbor charts span 0.05, with ticks every 0.01.
const yLimits = {full:[130,180], qwen:[160,210], shared:[480,550]};

// Keep the clustered shared neighbors identifiable at their actual coordinates.
const sharedCallouts = {
  "ProteinGLM-1B-MLM": [0,-34,"middle"],
  "ESM2-8M": [-8,-42,"middle"],
  "ESM2-650M": [-18,30,"middle"],
  "ESM2-150M": [0,32,"middle"],
  "ESM2-35M": [30,8,"start"],
  "ESM2-3B": [15,-27,"start"],
  "ESM3 small open": [10,25,"middle"],
  "ProtT5-XL UniRef50": [-4,-44,"end"]
};

function draw(chart, points, id, show) {
  const available = chart.getBoundingClientRect().width;
  if (!available) return;
  const width = Math.max(280, available);
  const shared = id === "shared", compact = width < 580;
  chart.classList.toggle("compact", compact);
  const axisLeft = compact ? 48 : 68;
  const left = axisLeft + (shared ? 18 : 0), right = width - (shared ? 20 : 8);
  const top = 24, bottom = shared ? 380 : 392;
  // A short unscaled stub below the first tick carries each omission mark.
  const baseline = bottom + 18, height = baseline + (shared ? 61 : 41);
  const [min,max] = yLimits[id];
  const y = v => bottom - (v * 1000 - min) / (max - min) * (bottom - top);
  const x = (p, i) => left + (right - left) * (shared ? (p.x - .15) / .06 : (i + .5) / points.length);
  const sideways = id === "full" && (right-left)/points.length < 45;
  const out = [];
  for (let i = min; i <= max; i += 10) {
    const py = y(i / 1000);
    out.push(`<path class="grid y" d="M${axisLeft} ${py}H${right}"/>
      <text class="tick y" x="${axisLeft - 8}" y="${py + 4}" text-anchor="end">${(i / 1000).toFixed(2)}</text>`);
  }
  const ticks = shared ? (compact ? [.15,.17,.19,.21] : [.15,.16,.17,.18,.19,.20,.21]).map(x=>({x})) : points;
  ticks.forEach((p,i)=>{
    const px = x(p,i);
    out.push(`<path class="axis" d="M${px} ${baseline}v5"/>`);
    if (shared) {
      out.push(`<path class="grid x" d="M${px} ${top}V${bottom}"/>
        <text class="tick x" x="${px}" y="${baseline+21}" text-anchor="middle">${p.x.toFixed(2)}</text>`);
    }
  });
  const xSpine = shared ? `h4M${axisLeft+15} ${baseline}H${right}` : `H${right}`;
  out.push(`<path class="axis" fill="none" d="M${axisLeft} ${top}V${bottom+5}M${axisLeft} ${bottom+15}V${baseline}${xSpine}"/>
    <path class="axis-break y" d="M${axisLeft-4} ${bottom+10}l8 -4m-8 9l8 -4"/>
    <text class="axis-label y" transform="translate(${compact ? 13 : 18} ${(top+bottom)/2}) rotate(-90)" text-anchor="middle">Mean biological similarity</text>
    <text class="axis-label x" x="${(left+right)/2}" y="${height-12}" text-anchor="middle">${axes[id]}</text>`);
  if (shared) out.push(`<path class="axis-break x" d="M${axisLeft+5} ${baseline+4}l4 -8m1 8l4 -8"/>`);

  const fontSize = compact ? 12 : 14, leading = fontSize + 2;
  const measure = document.createElement("canvas").getContext("2d");
  measure.font = `650 ${fontSize}px ${getComputedStyle(chart).fontFamily}`;
  const leaders = [], marks = [];
  points.forEach((p,i)=>{
    const px=x(p,i), py=y(p.mean), value=p.mean.toFixed(4);
    const description = p.model + (shared ? ", mKNN " + p.x.toFixed(5) : "") +
      ", mean biological similarity " + p.mean.toFixed(5) + ", " + p.n + " proteins scored";
    let names = sizeLabels[p.model] || [p.model];
    let direct;
    if (sideways) {
      const name = p.model === "ESM3 small open" ? "ESM3 small open · 1.4B" :
        p.model === "ProtT5-XL UniRef50" ? "ProtT5-XL UniRef50 · ≈3B" : p.model;
      const half = measure.measureText(value).width / 2;
      const tx = Math.max(axisLeft+2+half, Math.min(right-half, px));
      const labelBelow = py-top < measure.measureText(name).width + 12;
      const ty = labelBelow ? py-(i%2 ? 33 : 12) : bottom-(i%2 ? 4 : 23);
      leaders.push(`<path class="leader" stroke="${colors.get(p.model)}" d="M${px} ${py}L${tx} ${labelBelow ? ty+3 : ty-fontSize}"/>`);
      direct = `<text class="model-label" transform="translate(${px+4} ${py+(labelBelow ? 11 : -11)}) rotate(-90)" text-anchor="${labelBelow ? "end" : "start"}">${name}</text>
        <text class="value" x="${tx}" y="${ty}" text-anchor="middle">${value}</text>`;
    } else {
      let tx=px, ty, anchor="middle";
      if (shared) {
        const [dx,dy,align] = sharedCallouts[p.model];
        tx += dx;
        ty = py + dy;
        anchor = align;
        if (p.model === "ESM3 small open" && !compact) names = ["ESM3 small open · 1.4B"];
        if (p.model === "ProtT5-XL UniRef50") names = ["ProtT5-XL UniRef50 · ≈3B"];
        if (p.model === "ProteinGLM-1B-MLM") names = [p.model];
      } else {
        if (id === "qwen" && (right-left)/points.length < 90) names = p.model.split("-");
        const above = id === "full" ? [0,2,4,5].includes(i) :
          (right-left)/points.length < 42 && i%2 === 0;
        ty = above ? py - 16 - names.length*leading : py + 24;
      }
      const boxWidth = Math.max(...names.concat(value).map(s=>measure.measureText(s).width));
      const offset = anchor === "start" ? 0 : anchor === "end" ? boxWidth : boxWidth/2;
      tx = Math.max(axisLeft+2+offset, Math.min(right-boxWidth+offset, tx));
      const boxLeft=tx-offset, boxRight=boxLeft+boxWidth;
      const boxTop=ty-fontSize, boxBottom=ty+names.length*leading+3;
      const lx = Math.max(boxLeft,Math.min(boxRight,px));
      const ly = Math.max(boxTop,Math.min(boxBottom,py));
      leaders.push(`<path class="leader" stroke="${colors.get(p.model)}" d="M${px} ${py}L${lx} ${ly}"/>`);
      direct = `<text class="model-label" x="${tx}" y="${ty}" text-anchor="${anchor}">${names.map((name,j)=>
        `<tspan x="${tx}" dy="${j ? leading : 0}">${name}</tspan>`).join("")}</text>
        <text class="value" x="${tx}" y="${ty+names.length*leading}" text-anchor="${anchor}">${value}</text>`;
    }
    marks.push(`<g class="point" data-model="${p.model}" tabindex="0" role="button" style="color:${colors.get(p.model)}" aria-label="${description}">
      <circle class="halo" cx="${px}" cy="${py}" r="${compact ? 8 : 11}"/>
      <circle class="mark" cx="${px}" cy="${py}" r="${shared && compact ? 4 : compact ? 5 : 7}" fill="currentColor"/>
      ${direct}</g>`);
  });
  chart.innerHTML = `<svg viewBox="0 0 ${width} ${height}" role="group" aria-label="Mean biological similarity by ${axes[id]}">${out.join("")}${leaders.join("")}${marks.join("")}</svg>`;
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

async function plot(id, path) {
  const figure = document.getElementById(id);
  const chart = figure.querySelector(".chart");
  const reading = figure.querySelector("figcaption");
  const shared = id === "shared";
  const response = await fetch(path);
  if (!response.ok) throw Error("Failed to load " + id);
  const data = await response.json();
  const points = shared ? data.cohort0.points
    .filter(p => p.qwen==="Qwen3-14B")
    .map(p => ({model:p.plm, x:p.x, mean:p.pair[0].s, n:p.pair[0].n}))
    .sort((a,b)=>a.x-b.x) : data;
  const expected = id==="qwen" ? 5 : 8;
  if (points.length!==expected || new Set(points.map(p=>p.model)).size!==expected ||
      points.some(p=>!colors.has(p.model) || !Number.isFinite(p.mean))) {
    throw Error("Incomplete model data for " + id);
  }
  let selected = id==="qwen" ? "Qwen3-0.6B" : "ESM2-8M";
  function show(model=selected, pin=false) {
    if (pin) selected=model;
    const p = points.find(row=>row.model===model);
    for (const mark of chart.querySelectorAll("[data-model]")) {
      mark.classList.toggle("selected",mark.dataset.model===model);
      mark.setAttribute("aria-pressed",mark.dataset.model===selected);
    }
    reading.innerHTML = `<strong style="color:${colors.get(model)}">${model}</strong>
      ${shared ? `<span>mKNN <b>${p.x.toFixed(5)}</b></span>` : ""}
      <span>Mean <b>${p.mean.toFixed(5)}</b></span>
      <span>${p.n.toLocaleString("en-US")} proteins scored</span>`;
  }
  draw(chart, points, id, show);
  let width = chart.getBoundingClientRect().width;
  new ResizeObserver(() => {
    const nextWidth = chart.getBoundingClientRect().width;
    if (nextWidth!==width) { width=nextWidth; draw(chart, points, id, show); }
  }).observe(chart);
}

for (const [id,file] of [["full","plms.json?v=45c9fc5c08d8"],["qwen","qwen.json?v=8bfc24146b6b"],["shared","data.json?v=22052efe020a"]]) {
  plot(id,file).catch(error=>{
    console.error(error);
    document.querySelector("#"+id+" .chart").textContent="Could not load this chart. Refresh to try again.";
  });
}

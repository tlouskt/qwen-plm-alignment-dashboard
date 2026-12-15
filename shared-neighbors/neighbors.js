"use strict";

const colors = new Map([
  ["ESM2-8M", "#79cbb9"], ["ESM2-35M", "#a9cf77"], ["ESM2-150M", "#c7a9ee"],
  ["ESM2-650M", "#d3cc86"], ["ESM2-3B", "#ff95b0"], ["ESM3 small open", "#8cbdf5"],
  ["ProtT5-XL UniRef50", "#f3ae77"], ["ProteinGLM-1B-MLM", "#67d5f0"],
  ["Qwen3-0.6B", "#70d8cc"], ["Qwen3-1.7B", "#a9cf77"], ["Qwen3-4B", "#c7a9ee"],
  ["Qwen3-8B", "#f3ae77"], ["Qwen3-14B", "#ff95b0"]
]);
const short = {"ESM3 small open":"ESM3 small", "ProtT5-XL UniRef50":"ProtT5-XL", "ProteinGLM-1B-MLM":"ProteinGLM-1B"};
const label = model => short[model] || model;
const axes = {full:"Protein model and size", qwen:"Qwen3 model size", shared:"mKNN alignment with Qwen3-14B"};

function draw(chart, points, id, show) {
  const width = chart.clientWidth;
  if (!width) return;
  const shared = id === "shared", small = width < 580;
  const angled = id === "full" && width < 490;
  const key = shared && width < 840;
  chart.classList.toggle("compact", small);
  const height = 390 + (angled ? 38 : 0);
  const left = small ? 60 : 76, right = width - (small ? 20 : 29);
  const top = 20, bottom = height - (shared ? 65 : angled ? 116 : 82);
  const min = shared ? 480 : 130, max = shared ? 550 : 210;
  const y = v => bottom - (v * 1000 - min) / (max - min) * (bottom - top);
  const x = (p, i) => left + (right - left) * (shared ? (p.x - .15) / .06 : (i + .5) / points.length);
  const out = [];
  for (let i = min; i <= max; i += 10) {
    const py = y(i / 1000);
    out.push(`<path class="grid" d="M${left} ${py}H${right}"/>
      <text class="tick y" x="${left - 9}" y="${py + 4}" text-anchor="end">${(i / 1000).toFixed(2)}</text>`);
  }
  const ticks = shared ? (small ? [.15,.17,.19,.21] : [.15,.16,.17,.18,.19,.20,.21]).map(x=>({x})) : points;
  ticks.forEach((p,i)=>{
    const px = x(p,i);
    out.push(`<path class="axis" d="M${px} ${bottom}v5"/>`);
    if (shared) {
      out.push(`<path class="grid" d="M${px} ${top}V${bottom}"/>
        <text class="tick x" x="${px}" y="${bottom+22}" text-anchor="middle">${p.x.toFixed(2)}</text>`);
    } else if (angled) {
      out.push(`<text class="tick x angled" transform="translate(${px+4} ${bottom+13}) rotate(-58)" text-anchor="end">${label(p.model)}</text>`);
    } else {
      const [family, size] = label(p.model).split(/[- ]/);
      out.push(`<text class="tick x" x="${px}" y="${bottom+21}" text-anchor="middle">${family}<tspan x="${px}" dy="16">${size}</tspan></text>`);
    }
  });
  out.push(`<path class="axis" fill="none" d="M${left} ${top}V${bottom}H${right}"/>
    <text class="axis-label y" transform="translate(${small ? 14 : 18} ${(top+bottom)/2}) rotate(-90)" text-anchor="middle">Mean biological similarity</text>
    <text class="axis-label x" x="${(left+right)/2}" y="${height-15}" text-anchor="middle">${axes[id]}</text>`);

  points.forEach((p,i)=>{
    const px=x(p,i), py=y(p.mean);
    const description = p.model + (shared ? ", mKNN " + p.x.toFixed(5) : "") +
      ", mean biological similarity " + p.mean.toFixed(5) + ", " + p.n + " proteins scored";
    out.push(`<g class="point" data-model="${p.model}" tabindex="0" role="button" style="color:${colors.get(p.model)}" aria-label="${description}">
      <circle class="halo" cx="${px}" cy="${py}" r="${small ? 10 : 12}"/>
      <circle class="mark" cx="${px}" cy="${py}" r="${shared && width<550 ? 4.8 : small || key ? 6.5 : 8}" fill="currentColor"/>`);
    if (!shared) {
      const stagger = angled || (id==="qwen" && width<340);
      const dy = stagger ? (i%2===0 ? 28 : -27) : -17;
      const tx = Math.max(left+17,Math.min(px,right-9)) + (angled && p.model==="ESM2-3B" ? 6 : 0);
      out.push(`<text class="value" x="${tx}" y="${py+dy}" text-anchor="middle">${p.mean.toFixed(4)}</text>`);
    } else if (!key) {
      // Separate the labels for the six models clustered near mKNN 0.16.
      const [dx,dy,anchor] = {
        "ProteinGLM-1B-MLM":[0,-30,"middle"], "ESM2-8M":[-16,-15,"end"],
        "ESM2-650M":[-12,22,"end"], "ESM2-150M":[0,26,"middle"],
        "ESM2-35M":[12,22,"start"], "ESM2-3B":[12,-19,"start"],
        "ESM3 small open":[0,-34,"middle"], "ProtT5-XL UniRef50":[-10,-30,"end"]
      }[p.model];
      out.push(`<text x="${px+dx}" y="${py+dy}" text-anchor="${anchor}" fill="currentColor">${label(p.model)}</text>
        <text class="value" x="${px+dx}" y="${py+dy+19}" text-anchor="${anchor}">${p.mean.toFixed(4)}</text>`);
    }
    out.push("</g>");
  });
  const legend = key ? '<div class="model-key">' + points.map(p =>
    `<button data-model="${p.model}" style="--color:${colors.get(p.model)}" aria-label="${p.model} ${p.mean.toFixed(4)}">${label(p.model).replace("ProteinGLM-1B","ProteinGLM")}<span>${p.mean.toFixed(4)}</span></button>`).join("")+'</div>' : "";
  chart.innerHTML = `<svg viewBox="0 0 ${width} ${height}" role="group" aria-label="Mean biological similarity by ${axes[id]}">${out.join("")}</svg>` + legend;
  for (const mark of chart.querySelectorAll("[data-model]")) {
    const model = mark.dataset.model;
    mark.onpointerenter = mark.onfocus = () => show(model);
    mark.onpointerleave = mark.onblur = () => show();
    mark.onclick = () => show(model, true);
    if (mark.matches(".point")) mark.onkeydown = e => {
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
  let width = chart.clientWidth;
  new ResizeObserver(() => {
    if (chart.clientWidth!==width) { width=chart.clientWidth; draw(chart, points, id, show); }
  }).observe(chart);
}

for (const [id,file] of [["full","plms.json?v=45c9fc5c08d8"],["qwen","qwen.json?v=8bfc24146b6b"],["shared","data.json?v=22052efe020a"]]) {
  plot(id,file).catch(error=>{
    console.error(error);
    document.querySelector("#"+id+" .chart").textContent="Could not load this chart. Refresh to try again.";
  });
}

"use strict";

const colors = new Map([
  ["ESM2-8M", "#79cbb9"],
  ["ESM2-35M", "#a9cf77"],
  ["ESM2-150M", "#c7a9ee"],
  ["ESM2-650M", "#d3cc86"],
  ["ESM2-3B", "#ff95b0"]
]);

function draw(chart, points, shared, show) {
  const width = chart.clientWidth;
  const small = width < 550;
  chart.classList.toggle("compact", small);
  const height = width < 400 ? 348 : 390;
  const left = small ? 60 : 76, right = width - (small ? 20 : 29);
  const top = 20, bottom = height - 65;
  const min = shared ? 500 : 138, max = shared ? 535 : 148;
  const y = v => bottom - (v * 1000 - min) / (max - min) * (bottom - top);
  const x = (p, i) => left + (right - left) * (shared ? (p.x - .158) / .016 : (i + .5) / points.length);
  const out = [];
  for (let i = min; i <= max; i += shared ? 5 : 2) {
    const py = y(i / 1000);
    out.push(`<path class="grid" d="M${left} ${py}H${right}"/>
      <text class="tick y" x="${left - 9}" y="${py + 4}" text-anchor="end">${(i / 1000).toFixed(3)}</text>`);
  }
  const ticks = shared ? [.158,.162,.166,.170,.174].map(x=>({x})) : points;
  ticks.forEach((p,i)=>{
    const px = x(p,i);
    if (shared) out.push(`<path class="grid" d="M${px} ${top}V${bottom}"/>`);
    out.push(`<path class="axis" d="M${px} ${bottom}v5"/>
      <text class="tick x" x="${px}" y="${bottom + 22}" text-anchor="middle">${shared ? p.x.toFixed(3) : p.model.slice(5)}</text>`);
  });
  const xlabel = shared ? "mKNN alignment with Qwen3-14B" : "ESM2 model size";
  out.push(`<path class="axis" fill="none" d="M${left} ${top}V${bottom}H${right}"/>
    <text class="axis-label y" transform="translate(${small ? 14 : 18} ${(top + bottom)/2}) rotate(-90)" text-anchor="middle">Mean biological similarity</text>
    <text class="axis-label x" x="${(left + right)/2}" y="${height - 15}" text-anchor="middle">${xlabel}</text>`);
  if (shared) {
    out.push(`<polyline class="curve" points="${points.map((p,i)=>x(p,i)+","+y(p.mean)).join(" ")}"/>`);
  }
  points.forEach((p,i)=>{
    const px = x(p,i), py = y(p.mean);
    // Stagger the labels where the three middle mKNN values cluster.
    const anchor = shared ? ["start","end","middle","start","end"][i] : "middle";
    const dx = shared ? [-6, -10, 0, 10, 6][i] : 0;
    const below = shared && i > 0 && i < 4;
    const ty = py + (below ? 25 : -35);
    const name = small ? p.model.slice(5) : p.model;
    const description = p.model + (shared ? ", mKNN " + p.x.toFixed(5) : "") +
      ", mean biological similarity " + p.mean.toFixed(5) + ", " + p.n + " proteins scored";
    out.push(`<g class="point" data-model="${p.model}" tabindex="0" role="button" style="color:${colors.get(p.model)}" aria-label="${description}">
      <circle class="halo" cx="${px}" cy="${py}" r="${small ? 10 : 12}"/>
      <circle class="mark" cx="${px}" cy="${py}" r="${small ? 6.5 : 8}" fill="currentColor"/>
      ${shared ? `<text x="${px+dx}" y="${ty}" text-anchor="${anchor}" fill="currentColor">${name}</text>` : ""}
      <text class="value" x="${px+dx}" y="${shared ? ty+(small ? 15 : 19) : py-17}" text-anchor="${anchor}">${p.mean.toFixed(4)}</text>
    </g>`);
  });
  chart.innerHTML = `<svg viewBox="0 0 ${width} ${height}" role="group" aria-label="Mean biological similarity by ${xlabel}">${out.join("")}</svg>`;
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
  // Only the shared-neighbor plot uses a Qwen3 comparison.
  const points = shared ? data.cohort0.points
    .filter(p => p.qwen==="Qwen3-14B" && colors.has(p.plm))
    .map(p => ({model:p.plm, x:p.x, mean:p.pair[0].s, n:p.pair[0].n}))
    .sort((a,b)=>a.x-b.x) : data;
  if (points.length!==5 || new Set(points.map(p=>p.model)).size!==5 ||
      points.some(p=>!colors.has(p.model) || !Number.isFinite(p.mean))) {
    throw Error("Expected all five ESM2 checkpoints");
  }
  let selected = "ESM2-8M";
  function show(model=selected, pin=false) {
    if (pin) selected=model;
    const p = points.find(row=>row.model===model);
    for (const mark of chart.querySelectorAll(".point")) {
      mark.classList.toggle("selected",mark.dataset.model===model);
      mark.setAttribute("aria-pressed",mark.dataset.model===selected);
    }
    reading.innerHTML = `<strong style="color:${colors.get(model)}">${model}</strong>
      ${shared ? `<span>mKNN <b>${p.x.toFixed(5)}</b></span>` : ""}
      <span>Mean <b>${p.mean.toFixed(5)}</b></span>
      <span>${p.n.toLocaleString("en-US")} proteins scored</span>`;
  }
  draw(chart, points, shared, show);
  let width = chart.clientWidth;
  new ResizeObserver(() => {
    if (chart.clientWidth!==width) { width=chart.clientWidth; draw(chart, points, shared, show); }
  }).observe(chart);
}

for (const [id,file] of [["esm2","esm2.json?v=b42dad9a0f60"],["shared","data.json?v=22052efe020a"]]) {
  plot(id,file).catch(error=>{
    console.error(error);
    document.querySelector("#"+id+" .chart").textContent="Could not load this chart. Refresh to try again.";
  });
}

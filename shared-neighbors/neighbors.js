"use strict";

const chart = document.getElementById("chart");
const reading = document.getElementById("reading");
const colors = new Map([
  ["ESM2-8M", "#79cbb9"],
  ["ESM2-35M", "#a9cf77"],
  ["ESM2-150M", "#c7a9ee"],
  ["ESM2-650M", "#d3cc86"],
  ["ESM2-3B", "#ff95b0"]
]);
let selected = "ESM2-8M";

function draw(points) {
  const width = chart.clientWidth;
  const small = width < 620;
  chart.classList.toggle("compact",small);
  const height = small ? 410 : Math.round(Math.max(390, Math.min(515, width * 0.51)));
  const left = small ? 60 : 80, right = width - (small ? 18 : 32);
  const top = small ? 18 : 28, bottom = height - (small ? 62 : 70);
  const x = v => left + (v - .158) / .016 * (right - left);
  const y = v => bottom - (v - .500) / .035 * (bottom - top);
  const out = [];
  for (let i = 500; i <= 535; i += 5) {
    const py = y(i / 1000);
    out.push(`<path class="grid" d="M${left} ${py}H${right}"/>
      <text class="tick y" x="${left - 10}" y="${py + 4}" text-anchor="end">${(i / 1000).toFixed(3)}</text>`);
  }
  for (let i = 158; i <= 174; i += small ? 4 : 2) {
    const px = x(i / 1000);
    out.push(`<path class="grid" d="M${px} ${top}V${bottom}"/>
      <text class="tick x" x="${px}" y="${bottom + 21}" text-anchor="middle">${(i / 1000).toFixed(3)}</text>`);
  }
  out.push(`<path class="axis" fill="none" d="M${left} ${top}V${bottom}H${right}"/>
    <text class="axis-label y" transform="translate(${small ? 14 : 18} ${(top + bottom)/2}) rotate(-90)" text-anchor="middle">Mean biological similarity</text>
    <text class="axis-label x" x="${(left + right)/2}" y="${height - 14}" text-anchor="middle">mKNN alignment with Qwen3-14B</text>
    <polyline class="curve" points="${points.map(p=>x(p.x)+","+y(p.bio)).join(" ")}"/>`);

  // Keep labels clear of the three closely spaced middle checkpoints.
  for (const p of points) {
    const px = x(p.x), py = y(p.bio);
    const start = p.plm === "ESM2-8M", end = p.plm === "ESM2-3B";
    const below = !start && !end;
    const anchor = start ? "start" : end ? "end" : p.plm === "ESM2-650M" ? "end" : p.plm === "ESM2-35M" ? "start" : "middle";
    const tx = px + (start ? -7 : end ? 7 : anchor === "end" ? -11 : anchor === "start" ? 9 : 0);
    const ty = py + (below ? 25 : -35);
    const description = p.plm + ", mKNN " + p.x.toFixed(5) + ", mean biological similarity " + p.bio.toFixed(5) + ", " + p.n + " proteins scored";
    out.push(`<g class="point" data-model="${p.plm}" tabindex="0" role="button" style="color:${colors.get(p.plm)}" aria-label="${description}">
      <circle class="halo" cx="${px}" cy="${py}" r="12"/>
      <circle class="mark" cx="${px}" cy="${py}" r="${small ? 6.5 : 8}" fill="currentColor"/>
      <text x="${tx}" y="${ty}" text-anchor="${anchor}" fill="currentColor">${p.plm}</text>
      <text class="value" x="${tx}" y="${ty + (small ? 15 : 19)}" text-anchor="${anchor}">${p.bio.toFixed(4)}</text>
    </g>`);
  }
  chart.innerHTML = `<svg viewBox="0 0 ${width} ${height}" role="group" aria-label="Five ESM2 sizes, ordered by mKNN alignment with Qwen3-14B">${out.join("")}</svg>`;
  const marks = [...chart.querySelectorAll(".point")];
  function show(name) {
    const p = points.find(r=>r.plm===name);
    for (const mark of marks) {
      mark.classList.toggle("selected",mark.dataset.model===name);
      mark.setAttribute("aria-pressed",mark.dataset.model===selected);
    }
    reading.innerHTML = `<strong style="color:${colors.get(name)}">${name}</strong>
      <span>mKNN <b>${p.x.toFixed(5)}</b></span>
      <span>Mean biological similarity <b>${p.bio.toFixed(5)}</b></span>
      <span>${p.n.toLocaleString("en-US")} proteins scored</span>`;
  }
  for (const mark of marks) {
    const name = mark.dataset.model;
    mark.onpointerenter = mark.onfocus = () => show(name);
    mark.onpointerleave = mark.onblur = () => show(selected);
    mark.onclick = () => { selected = name; show(name); };
    mark.onkeydown = e => {
      if (e.key==="Enter" || e.key===" ") { e.preventDefault(); mark.onclick(); }
    };
  }
  show(selected);
}

async function start() {
  const response = await fetch("data.json?v=22052efe020a");
  if (!response.ok) throw Error("Failed to load cohort0 scores");
  const data = await response.json();
  const points = data.cohort0.points
    .filter(p => p.qwen==="Qwen3-14B" && colors.has(p.plm))
    .map(p => ({plm:p.plm, x:p.x, bio:p.pair[0].s, n:p.pair[0].n}))
    .sort((a,b) => a.x-b.x);
  if (points.length!==5 || new Set(points.map(p=>p.plm)).size!==5)
    throw Error("Expected all five ESM2 checkpoints");
  draw(points);
  let width = chart.clientWidth;
  new ResizeObserver(() => {
    if (chart.clientWidth!==width) { width=chart.clientWidth; draw(points); }
  }).observe(chart);
}
start().catch(error => {
  console.error(error);
  chart.textContent="Could not load the ESM2 scores. Refresh the page to try again.";
});

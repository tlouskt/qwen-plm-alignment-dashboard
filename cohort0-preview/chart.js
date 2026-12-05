"use strict";

const style = {
  t6_8M:           { label: "ESM2-8M", color: "#79cbb9", name: "ESM2 (8M)" },
  t12_35M:         { label: "ESM2-35M", color: "#a9cf77", name: "ESM2 (35M)" },
  t30_150M:        { label: "ESM2-150M", color: "#69c8c1", name: "ESM2 (150M)" },
  t33_650M:        { label: "ESM2-650M", color: "#d3cc86", name: "ESM2 (650M)" },
  esm3_prefix511:  { label: "ESM3 small open (1.4B)", color: "#8cbdf5", name: "ESM3 small open<br>(1.4B)" },
  prott5_prefix511:{ label: "ProtT5-XL UniRef50 (≈3B total)", color: "#f3ae77", name: "ProtT5-XL UniRef50<br>(≈3B total)" }
};

async function start() {
  const res = await fetch("points.json?v=cohort0-1c8d7498eb54");
  if (!res.ok) throw new Error("Could not load verified checkpoint scores.");
  const data = await res.json();
  const chart = document.getElementById("chart");
  const buttons = [...document.querySelectorAll("button[data-view]")];
  const small = window.matchMedia("(max-width: 600px)");
  let active = "full";

  function draw() {
    const view = data[active];
    const points = view.points;
    const xMax = Math.ceil(Math.max(...points.map(p => p.x)) * 1.1 / 2) * 2;
    const yMax = Math.ceil(Math.max(...points.map(p => p.y)) * 1.15 * 20) / 20;
    const n = view.n.toLocaleString("en-US");
    const shared = active === "shared";
    buttons.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.view === active)));
    document.getElementById("view-title").textContent = shared
      ? "Six checkpoints on " + n + " shared accessions"
      : (points.length === Object.keys(style).length ? "All six checkpoints completed on all " : points.length + " of " + Object.keys(style).length + " checkpoints completed on all ") + n + " accessions";
    document.getElementById("coverage").textContent = shared
      ? "The December 3 snapshot compares the same " + n + " accessions across all six models (" + view.unique.toLocaleString("en-US") + " distinct sequences)."
      : "Both axes cover the original September roster of " + n + " accessions (" + view.unique.toLocaleString("en-US") + " distinct sequences).";
    document.getElementById("method").textContent = shared
      ? "Alignment averages the shared fraction of each protein’s ten nearest neighbors. The October per-protein lists use the September embeddings and search the full 2,048-protein cohort."
      : "Alignment uses the aggregate score saved by the original September run. Each accession contributes once to the median pseudoperplexity.";

    const rows = points.map(p => {
      const s = style[p.model];
      const tr = document.createElement("tr");
      const name = document.createElement("th");
      name.scope = "row";
      const dot = document.createElement("span");
      dot.className = "dot";
      dot.style.setProperty("--color", s.color);
      name.append(dot, s.label);
      tr.append(name);
      for (const value of [n, p.x.toFixed(4), p.y.toFixed(6)]) {
        const td = document.createElement("td");
        td.textContent = value;
        tr.append(td);
      }
      return tr;
    });
    document.getElementById("points").replaceChildren(...rows);

    const axis = {color:"#bdc9d4",gridcolor:"#35414b",zeroline:false,fixedrange:true};
    const trace = {
      type:"scatter", mode:"markers", x:points.map(p => p.x), y:points.map(p => p.y),
      text:points.map(p => style[p.model].label),
      marker:{size:small.matches ? 12 : 14, color:points.map(p => style[p.model].color), line:{width:1,color:"#12191f"}},
      hovertemplate:"<b>%{text}</b><br>Median PPPL %{x:.4f}<br>Raw overlap %{y:.6f}<br>" + n + " accessions<extra></extra>"
    };
    const margin = {l:small.matches ? 62 : 76,r:18,t:small.matches ? 90 : 24,b:53};
    const width = chart.clientWidth, height = chart.clientHeight;
    const plotWidth = width - margin.l - margin.r;
    const plotHeight = height - margin.t - margin.b;
    const fontSize = small.matches ? 11 : 12;
    const context = document.createElement("canvas").getContext("2d");
    context.font = fontSize + "px system-ui, sans-serif";
    const dots = points.map(p => ({x:margin.l + p.x / xMax * plotWidth,
      y:margin.t + (1 - p.y / yMax) * plotHeight}));
    const annotations = Array(points.length);
    const placed = [];
    const overlaps = (a,b,gap=7) => a.l < b.r + gap && a.r + gap > b.l && a.t < b.b + gap && a.b + gap > b.t;
    const crosses = (start,end,box) => {
      let low = 0, high = 1;
      for (const [axis,min,max] of [["x",box.l-3,box.r+3],["y",box.t-3,box.b+3]]) {
        const delta = end[axis] - start[axis];
        if (!delta) {if (start[axis] < min || start[axis] > max) return false;}
        else {
          const a = (min-start[axis])/delta, b = (max-start[axis])/delta;
          low = Math.max(low,Math.min(a,b)); high = Math.min(high,Math.max(a,b));
          if (low > high) return false;
        }
      }
      return true;
    };
    // Place the highest points first; search nearby free space before using the
    // extra phone headroom. Leader lines keep displaced labels tied to their dots.
    for (const index of points.map((_,i) => i).sort((a,b) => dots[a].y - dots[b].y)) {
      const p = points[index], s = style[p.model], dot = dots[index];
      const lines = [...s.name.split("<br>"), "Median PPPL " + p.x.toFixed(4)];
      const boxWidth = Math.ceil(Math.max(...lines.map(line => context.measureText(line).width))) + 14;
      const boxHeight = Math.ceil(lines.length * fontSize * 1.3) + 10;
      let best;
      for (let cy = 8 + boxHeight / 2; cy <= height - margin.b - boxHeight / 2 - 8; cy += 6) {
        for (let cx = 8 + boxWidth / 2; cx <= width - boxWidth / 2 - 8; cx += 6) {
          const box = {l:cx-boxWidth/2,r:cx+boxWidth/2,t:cy-boxHeight/2,b:cy+boxHeight/2};
          // Keep labels clear of the axis ticks and titles below the top margin.
          if (box.b > margin.t - 8 && box.l < margin.l + 8) continue;
          if (placed.some(other => overlaps(box,other))) continue;
          if (dots.some(d => overlaps(box,{l:d.x-8,r:d.x+8,t:d.y-8,b:d.y+8},3))) continue;
          const center = {x:cx,y:cy};
          const crossings = placed.filter(other => crosses(dot,center,other) || crosses(other.dot,other.center,box)).length;
          const distance = Math.hypot(cx-dot.x, cy-dot.y) + crossings * 1000;
          if (!best || distance < best.distance) best = {...box,cx,cy,dot,center,distance};
        }
      }
      if (!best) throw new Error("Could not place every checkpoint label without overlap.");
      placed.push(best);
      annotations[index] = {x:p.x,y:p.y,text:lines.join("<br>"),ax:best.cx-dot.x,ay:best.cy-dot.y,
        xanchor:"center",yanchor:"middle",align:"center",arrowhead:0,arrowwidth:1,
        arrowcolor:s.color,standoff:9,font:{size:fontSize,color:s.color},
        bgcolor:"#1c232b",bordercolor:s.color,borderwidth:1,borderpad:4};
    }
    Plotly.react(chart, [trace], {
      autosize:true, paper_bgcolor:"#1c232b", plot_bgcolor:"#1c232b",
      font:{family:"system-ui, sans-serif",color:"#edf3fa",size:13},showlegend:false,
      margin,
      xaxis:{...axis,title:{text:"Median sequence pseudoperplexity",font:{size:small.matches ? (width < 320 ? 11 : 13) : 15.6}},range:[0,xMax],dtick:2},
      yaxis:{...axis,title:{text:"mKNN alignment with Qwen3-14B (k=10)"},range:[0,yMax],nticks:6,tickformat:".2f"},
      hovermode:"closest",annotations
    }, {displayModeBar:false,responsive:true});
  }
  buttons.forEach(b => b.addEventListener("click", () => {active = b.dataset.view; draw();}));
  window.addEventListener("resize", draw);
  draw();
}

start().catch(() => {
  document.getElementById("coverage").textContent = "The verified chart data could not be loaded. Reload this page to try again.";
});

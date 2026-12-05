"use strict";

const style = {
  t6_8M:           { label: "ESM2-8M", color: "#79cbb9", dx: 0, dy: -28 },
  t12_35M:         { label: "ESM2-35M", color: "#a9cf77", dx: 6, dy: -35 },
  t30_150M:        { label: "ESM2-150M", color: "#69c8c1", dx: 0, dy: 30 },
  t33_650M:        { label: "ESM2-650M", color: "#d3cc86", dx: 0, dy: 25 },
  esm3_prefix511:  { label: "ESM3 small open (1.4B)", color: "#8cbdf5", dx: -12, dy: -30 },
  prott5_prefix511:{ label: "ProtT5-XL UniRef50 (≈3B total)", color: "#f3ae77", dx: 0, dy: -25 }
};

async function start() {
  const res = await fetch("points.json?v=cohort0-a85d2c28ac26");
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
    const annotations = small.matches ? [] : points.map(p => {
      const s = style[p.model];
      return {x:p.x, y:p.y, text:s.label, ax:s.dx, ay:s.dy, arrowhead:0,arrowwidth:1,
        arrowcolor:s.color,standoff:8, font:{size:12,color:s.color}, bgcolor:"#1c232b"};
    });
    Plotly.react(chart, [trace], {
      autosize:true, paper_bgcolor:"#1c232b", plot_bgcolor:"#1c232b",
      font:{family:"system-ui, sans-serif",color:"#edf3fa",size:13},showlegend:false,
      margin:{l:small.matches ? 62 : 76,r:18,t:16,b:53},
      xaxis:{...axis,title:{text:"Median sequence pseudoperplexity"},range:[0,xMax],dtick:2},
      yaxis:{...axis,title:{text:"mKNN alignment with Qwen3-14B (k=10)"},range:[0,yMax],nticks:6,tickformat:".2f"},
      hovermode:"closest",annotations
    }, {displayModeBar:false,responsive:true});
  }
  buttons.forEach(b => b.addEventListener("click", () => {active = b.dataset.view; draw();}));
  small.addEventListener("change", draw);
  draw();
}

start().catch(() => {
  document.getElementById("coverage").textContent = "The verified chart data could not be loaded. Reload this page to try again.";
});

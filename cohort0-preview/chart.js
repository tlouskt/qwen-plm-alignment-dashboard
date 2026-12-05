"use strict";

const style = {
  t6_8M:            { label: "ESM2-8M", color: "#79cbb9", symbol: "circle", glyph: "●" },
  t12_35M:          { label: "ESM2-35M", color: "#a9cf77", symbol: "square", glyph: "■" },
  t30_150M:         { label: "ESM2-150M", color: "#69c8c1", symbol: "diamond", glyph: "◆" },
  t33_650M:         { label: "ESM2-650M", color: "#d3cc86", symbol: "triangle-up", glyph: "▲" },
  esm3_prefix511:   { label: "ESM3 small open (1.4B)", color: "#8cbdf5", symbol: "cross", glyph: "✚" },
  prott5_prefix511: { label: "ProtT5-XL UniRef50 (≈3B total)", color: "#f3ae77", symbol: "star", glyph: "★" }
};

async function start() {
  const res = await fetch("points.json?v=cohort0-1c8d7498eb54");
  if (!res.ok) throw new Error("Could not load verified checkpoint scores.");
  const view = (await res.json()).full;
  const chart = document.getElementById("chart");
  const small = window.matchMedia("(max-width: 600px)");

  function draw() {
    const points = view.points;
    const xMax = Math.ceil(Math.max(...points.map(p => p.x)) * 1.1 / 2) * 2;
    const yMax = Math.ceil(Math.max(...points.map(p => p.y)) * 1.15 * 20) / 20;
    const n = view.n.toLocaleString("en-US");
    document.getElementById("view-title").textContent = points.length + " checkpoints on " + n + " accessions";
    document.getElementById("coverage").textContent = "Each model uses the same " + n + " UniProt accessions ("
      + view.unique.toLocaleString("en-US") + " distinct full-length sequences). Nine pairs of accessions have identical sequences.";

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

    const entries = points.map(p => {
      const model = style[p.model];
      const entry = document.createElement("li");
      const mark = document.createElement("span");
      mark.className = "legend-mark";
      mark.setAttribute("aria-hidden", "true");
      mark.style.color = model.color;
      mark.textContent = model.glyph;
      const name = document.createElement("span");
      name.className = "legend-name";
      name.textContent = model.label;
      const coords = document.createElement("span");
      coords.className = "coords";
      coords.textContent = "(" + p.x.toFixed(4) + ", " + p.y.toFixed(4) + ")";
      const count = document.createElement("span");
      count.className = "legend-n";
      count.textContent = "n = " + n;
      const values = document.createElement("span");
      values.className = "legend-values";
      values.append(coords, count);
      entry.append(mark, name, values);
      return entry;
    });
    document.getElementById("coordinate-legend").replaceChildren(...entries);

    const axis = {color:"#bdc9d4",gridcolor:"#35414b",zeroline:false,fixedrange:true};
    const trace = {
      type:"scatter", mode:"markers", x:points.map(p => p.x), y:points.map(p => p.y),
      text:points.map(p => style[p.model].label),
      marker:{size:small.matches ? 10 : 14, color:points.map(p => style[p.model].color), symbol:points.map(p => style[p.model].symbol), line:{width:1,color:"#12191f"}},
      hovertemplate:"<b>%{text}</b><br>(%{x:.4f}, %{y:.4f})<br>" + n + " accessions<extra></extra>"
    };
    const margin = {l:small.matches ? 58 : 68, r:12, t:12, b:48};
    Plotly.react(chart, [trace], {
      autosize:true, paper_bgcolor:"#1c232b", plot_bgcolor:"#1c232b",
      font:{family:"system-ui, sans-serif",color:"#edf3fa",size:13},showlegend:false,
      margin,
      xaxis:{...axis,title:{text:"Median sequence pseudoperplexity",font:{size:small.matches ? 12 : 14}},range:[0,xMax],dtick:2},
      yaxis:{...axis,title:{text:"mKNN alignment with Qwen3-14B (k=10)",font:{size:small.matches ? 11 : 13}},range:[0,yMax],nticks:6,tickformat:".2f"},
      hovermode:"closest"
    }, {displayModeBar:false,responsive:true});
  }
  small.addEventListener("change", draw);
  draw();
}

start().catch(() => {
  document.getElementById("coverage").textContent = "The verified chart data could not be loaded. Reload this page to try again.";
});

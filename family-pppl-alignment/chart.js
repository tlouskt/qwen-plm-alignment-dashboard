"use strict";

const models = [
  {key:"ProtT5-XL UniRef50", label:"ProtT5-XL UniRef50 (≈3B total)", color:"#f3ae77", symbol:"circle"},
  {key:"ESM3 small open", label:"ESM3 small open (1.4B)", color:"#8cbdf5", symbol:"diamond"}
];

async function start() {
  const res = await fetch("points.json?v=n2048-20261204");
  if (!res.ok) throw new Error("Could not load verified family scores.");
  const data = await res.json();
  const families = data.families;
  if (!families.length || families.some(f => f.n !== 2048 || f.points.length !== models.length)) {
    throw new Error("Unexpected family roster or score count.");
  }
  const selector = document.getElementById("family");
  const chart = document.getElementById("chart");
  const pairedChart = document.getElementById("paired-chart");
  const small = window.matchMedia("(max-width: 600px)");
  const allPoints = families.flatMap(f => f.points);
  const xMax = Math.ceil(Math.max(...allPoints.map(p => p.x)) * 1.08 / 2) * 2;
  const yMax = Math.ceil(Math.max(...allPoints.map(p => p.y)) * 1.13 / 0.05) * 0.05;
  const pairs = families.map(f => {
    const prott5 = f.points.find(p => p.model === "ProtT5-XL UniRef50");
    const esm3 = f.points.find(p => p.model === "ESM3 small open");
    if (![prott5?.y, esm3?.y].every(score => Number.isFinite(score) && score >= 0 && score <= 1)) {
      throw new Error("Missing paired alignment scores for " + f.name);
    }
    return {name:f.name, prott5:prott5.y, esm3:esm3.y};
  });
  const pairedMax = Math.ceil(Math.max(...pairs.map(p => Math.max(p.prott5, p.esm3))) * 1.04 / 0.05) * 0.05;
  const options = families.map(f => {
    const option = document.createElement("option");
    option.value = f.name;
    option.textContent = f.name;
    return option;
  });
  const all = document.createElement("option");
  all.value = "__all__";
  all.textContent = "2,048 unique sequences per family · all families";
  selector.replaceChildren(all, ...options);
  selector.value = all.value;
  selector.disabled = false;
  const rows = families.flatMap(f => f.points.map(p => ({...p, family:f.name, n:f.n})));
  const exclusions = document.getElementById("excluded-families");
  exclusions.querySelector("summary").textContent = "Excluded families (" + data.excluded.length + ")";
  const excludedRows = data.excluded.map(f => {
    const tr = document.createElement("tr");
    const name = document.createElement("th");
    name.scope = "row";
    name.textContent = f.name;
    const count = document.createElement("td");
    count.textContent = f.n.toLocaleString("en-US");
    tr.append(name, count);
    return tr;
  });
  exclusions.querySelector("tbody").replaceChildren(...excludedRows);
  if (location.hash === "#excluded-families") {
    exclusions.open = true;
    exclusions.scrollIntoView();
  }

  function draw() {
    const showAll = selector.value === "__all__";
    document.getElementById("score-table").classList.toggle("single-family", !showAll);
    const tableRows = showAll ? rows : rows.filter(p => p.family === selector.value);
    const title = "Median pseudoperplexity and mKNN alignment";
    document.getElementById("view-title").textContent = title;
    document.getElementById("coverage").textContent = showAll
      ? rows.length + " points across " + families.length + " families. Hover over a point to see its family and scores."
      : selector.value + " is highlighted (" + tableRows[0].n.toLocaleString("en-US") + " proteins).";
    document.getElementById("table-caption").textContent = showAll
      ? "Values for all " + families.length + " families (" + rows.length + " model points)"
      : "Values for the highlighted family · " + selector.value;
    chart.setAttribute("aria-label", title + ". Median sequence pseudoperplexity on the x-axis and mKNN alignment with Qwen3-14B (k=10) on the y-axis.");

    document.getElementById("points").replaceChildren(...tableRows.map(p => {
      const s = models.find(m => m.key === p.model);
      const tr = document.createElement("tr");
      const family = document.createElement("th");
      family.scope = "row";
      family.textContent = p.family;
      const model = document.createElement("td");
      const label = document.createElement("span");
      label.className = "model-label";
      const marker = document.createElement("span");
      marker.className = "marker " + s.symbol;
      marker.style.setProperty("--color", s.color);
      marker.setAttribute("aria-hidden", "true");
      label.append(marker, s.label);
      model.append(label);
      tr.append(family, model);
      for (const value of [p.n.toLocaleString("en-US"), p.x.toFixed(4), p.y.toFixed(6)]) {
        const td = document.createElement("td");
        td.textContent = value;
        tr.append(td);
      }
      return tr;
    }));

    const traces = models.map(s => {
      const points = rows.filter(p => p.model === s.key);
      const highlighted = p => p.family === selector.value;
      if (!showAll) points.sort((a, b) => Number(highlighted(a)) - Number(highlighted(b)));
      return {
        type:"scatter", mode:"markers", name:s.label,
        x:points.map(p => p.x), y:points.map(p => p.y),
        customdata:points.map(p => [p.family, s.label, p.n]),
        marker:{size:showAll ? 9 : points.map(p => highlighted(p) ? 15 : 8),
          opacity:showAll ? 1 : points.map(p => highlighted(p) ? 1 : 0.4),
          color:s.color,symbol:s.symbol,line:{width:1,color:"#12191f"}},
        hovertemplate:"<b>%{customdata[0]}</b><br>%{customdata[1]}<br>%{customdata[2]:,} proteins<br>Median PPPL %{x:.4f}<br>Raw mKNN alignment %{y:.6f}<extra></extra>"
      };
    });
    const axis = {color:"#bdc9d4",gridcolor:"#35414b",zeroline:false,fixedrange:true};
    const ppplDraw = Plotly.react(chart, traces, {
      autosize:true,paper_bgcolor:"#1c232b",plot_bgcolor:"#1c232b",
      font:{family:"system-ui, sans-serif",color:"#edf3fa",size:small.matches ? 11 : 13},
      margin:{l:small.matches ? 62 : 76,r:16,t:small.matches ? 66 : 43,b:58},
      legend:{orientation:"h",x:0,y:1.15,font:{size:small.matches ? 11 : 13},itemclick:false,itemdoubleclick:false},
      xaxis:{...axis,title:{text:"Median sequence pseudoperplexity",standoff:12},range:[0,xMax],dtick:small.matches ? 5 : 2},
      yaxis:{...axis,title:{text:"mKNN alignment with Qwen3-14B (k=10)",standoff:12},range:[0,yMax],dtick:0.05,tickformat:".2f"},
      hovermode:"closest"
    }, {displayModeBar:false,responsive:true});
    const highlighted = p => p.name === selector.value;
    const displayed = showAll ? pairs : [...pairs].sort((a,b) => Number(highlighted(a)) - Number(highlighted(b)));
    const tickAxis = {...axis,range:[0,pairedMax],dtick:0.05,tickformat:".2f",constrain:"domain"};
    const pairedDraw = Plotly.react(pairedChart, [{
      type:"scatter",mode:"markers",
      x:displayed.map(p => p.prott5),y:displayed.map(p => p.esm3),text:displayed.map(p => p.name),
      marker:{color:"#7dd8ca",size:showAll ? 9 : displayed.map(p => highlighted(p) ? 15 : 8),
        opacity:showAll ? 0.9 : displayed.map(p => highlighted(p) ? 1 : 0.4),
        line:{color:"#142226",width:1}},
      hovertemplate:"<b>%{text}</b><br>ProtT5-XL UniRef50 (≈3B total): %{x:.6f}<br>ESM3 small open (1.4B): %{y:.6f}<extra></extra>"
    }], {
      autosize:true,paper_bgcolor:"#1c232b",plot_bgcolor:"#1c232b",showlegend:false,
      font:{family:"system-ui, sans-serif",color:"#edf3fa",size:small.matches ? 11 : 13},
      margin:{l:small.matches ? 65 : 85,r:18,t:14,b:small.matches ? 69 : 85},
      xaxis:{...tickAxis,title:{text:"ProtT5-XL UniRef50 (≈3B total)<br>mKNN alignment with Qwen3-14B (k=10)",standoff:10}},
      yaxis:{...tickAxis,scaleanchor:"x",scaleratio:1,title:{text:"ESM3 small open (1.4B)<br>mKNN alignment with Qwen3-14B (k=10)",standoff:10}},
      shapes:[{type:"line",x0:0,y0:0,x1:pairedMax,y1:pairedMax,layer:"below",line:{color:"#a6b4c0",width:1.5,dash:"dash"}}],
      hovermode:"closest"
    }, {displayModeBar:false,responsive:true});
    return Promise.all([ppplDraw,pairedDraw]);
  }
  selector.addEventListener("change", () => draw().catch(showError));
  small.addEventListener("change", () => draw().catch(showError));
  await draw();
}

function showError() {
  document.getElementById("coverage").textContent = "The verified chart could not be loaded. Reload this page to try again.";
}

start().catch(showError);

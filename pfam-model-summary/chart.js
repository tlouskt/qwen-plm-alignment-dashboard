"use strict";

const modelStyles = {
  t6_8M: { label: "ESM2-8M", color: "#79cbb9" },
  t12_35M: { label: "ESM2-35M", color: "#a9cf77" },
  t30_150M: { label: "ESM2-150M", color: "#c7a9ee" },
  t33_650M: { label: "ESM2-650M", color: "#d3cc86" },
  esm3_prefix511: { label: "ESM3 small open (1.4B)", color: "#8cbdf5" },
  prott5_prefix511: { label: "ProtT5-XL UniRef50 (≈3B total)", color: "#f3ae77" }
};

// Place coordinate labels in pixel space so nearby circles remain visible.
function coordinateLabels(points, xMax, yMin, yMax, width, height, fontSize) {
  const positions = points.map(p => ({x:p.x / xMax * width, y:(yMax - p.y) / (yMax - yMin) * height}));
  const labels = [];
  const intersects = (a,b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  return points.map((p,i) => {
    const text = "(" + p.x.toFixed(2) + ", " + p.y.toFixed(4) + ")";
    const w = text.length * fontSize * 0.59 + 10;
    const h = fontSize + 10;
    const pos = positions[i];
    const offsets = [[0,-27],[0,27],[-w/2-14,0],[w/2+14,0],[-w/2-10,-29],[w/2+10,-29],[-w/2-10,29],[w/2+10,29],[0,-54],[0,54],[-w/2-10,-56],[w/2+10,56],[0,-81],[0,81],[-w/2-10,-83],[w/2+10,83]];
    const extra = [];
    for (let cy=h/2+5; cy<height-h/2; cy+=12) {
      for (let cx=w/2+5; cx<width-w/2; cx+=12) extra.push([cx-pos.x,cy-pos.y]);
    }
    offsets.push(...extra.sort((a,b)=>Math.hypot(...a)-Math.hypot(...b)));
    let best;
    offsets.forEach(([dx,dy],rank) => {
      dx = Math.max(w/2+3,Math.min(width-w/2-3,pos.x+dx))-pos.x;
      dy = Math.max(h/2+3,Math.min(height-h/2-3,pos.y+dy))-pos.y;
      const box = {left:pos.x+dx-w/2,right:pos.x+dx+w/2,top:pos.y+dy-h/2,bottom:pos.y+dy+h/2};
      const overflow = Math.max(0,-box.left)+Math.max(0,box.right-width)+Math.max(0,-box.top)+Math.max(0,box.bottom-height);
      const markers = positions.filter(v => intersects(box,{left:v.x-10,right:v.x+10,top:v.y-10,bottom:v.y+10})).length;
      const collisions = labels.filter(v => intersects(box,v)).length;
      const score = overflow * 100 + markers * 10000 + collisions * 20000 + rank;
      if (!best || score < best.score) best = {box,dx,dy,score};
    });
    labels.push(best.box);
    return {
      x:p.x,y:p.y,xref:"x",yref:"y",ax:best.dx,ay:best.dy,xanchor:"center",yanchor:"middle",text,
      font:{size:fontSize,color:modelStyles[p.key].color},showarrow:true,arrowhead:0,
      arrowwidth:1,arrowcolor:modelStyles[p.key].color,standoff:8,
      bgcolor:"#1c232b",borderpad:2,captureevents:false
    };
  });
}

async function start() {
  const response = await fetch("report.json?v=dec8-final");
  if (!response.ok) throw new Error("Could not load verified model summaries.");
  const report = await response.json();
  if (report.family_count !== 58 || report.sequences_per_family !== 2048 || report.membership_count !== 118784 || !Array.isArray(report.models)) {
    throw new Error("The report does not describe the required family rosters.");
  }
  const models = report.models.filter(m => Object.hasOwn(modelStyles,m.key));
  const complete = m => m.pppl_families === 58 && m.alignment_families === 58 && Number.isFinite(m.x) && Number.isFinite(m.y);
  const points = models.filter(complete);
  const pending = models.filter(m => !complete(m));
  const chart = document.getElementById("chart");
  document.getElementById("view-title").textContent = points.length + " of 6 models complete across all 58 families";
  document.getElementById("coverage").textContent = "Every displayed model uses the same 58 families · 2,048 sequences per family · 118,784 family memberships.";
  const status = document.getElementById("status");
  status.textContent = pending.length ? "Pending models (not plotted):" : "All six intended models have complete pseudoperplexity and within-family alignment coverage.";
  if (pending.length) {
    const list = document.createElement("ul");
    list.append(...pending.map(m => {
      const entry = document.createElement("li");
      entry.textContent = modelStyles[m.key].label + ": pseudoperplexity " + m.pppl_families + "/58; alignment " + m.alignment_families + "/58 families.";
      return entry;
    }));
    status.append(list);
  }
  document.getElementById("chart-values").textContent = points.map(p => modelStyles[p.key].label + ": median of 58 family pseudoperplexity medians " + p.x.toFixed(6) + ", mean of 58 raw within-family mKNN alignment scores " + p.y.toFixed(6) + ".").join(" ");
  document.getElementById("coordinate-legend").replaceChildren(...points.map(p => {
    const entry = document.createElement("li");
    const mark = document.createElement("span");
    mark.className = "legend-mark";
    mark.style.backgroundColor = modelStyles[p.key].color;
    mark.setAttribute("aria-hidden","true");
    const name = document.createElement("span");
    name.className = "legend-name";
    name.textContent = modelStyles[p.key].label;
    const count = document.createElement("span");
    count.className = "legend-n";
    count.textContent = "n = 58 families";
    entry.append(mark,name,count);
    return entry;
  }));
  if (!points.length) {
    document.getElementById("coverage").textContent = "No models yet have both scores verified across all 58 families.";
    return;
  }

  async function draw() {
    const small = chart.clientWidth < 420;
    const margin = {l:small ? 65 : 72,r:16,t:15,b:54};
    const xMax = Math.ceil(Math.max(...points.map(p => p.x)) * 1.15 / 2) * 2 || 2;
    const ys = points.map(p => p.y);
    const spread = Math.max(...ys) - Math.min(...ys);
    const pad = Math.max(spread * 0.22,0.003);
    const step = spread > 0.08 ? 0.02 : spread > 0.025 ? 0.01 : 0.005;
    const yMin = Math.max(0,Math.floor((Math.min(...ys)-pad)/step)*step);
    const yMax = Math.min(1,Math.ceil((Math.max(...ys)+pad)/step)*step);
    const truncated = yMin > 0;
    const domainStart = truncated ? 0.1 : 0;
    const width = chart.clientWidth-margin.l-margin.r;
    const height = (chart.clientHeight-margin.t-margin.b)*(1-domainStart);
    const axisColor = "#8899a7";
    const panelColor = "#1c232b";
    const axis = {color:"#bdc9d4",gridcolor:"#35414b",showline:true,linecolor:axisColor,linewidth:1,zeroline:false,fixedrange:true};
    const breakAnchor = {type:"path",xref:"paper",yref:"paper",xsizemode:"pixel",ysizemode:"pixel",xanchor:0,yanchor:domainStart*0.42};
    document.getElementById("scale-note").textContent = truncated
      ? "The double slash marks the omitted y-axis range from 0 to " + yMin.toFixed(3).replace(/0+$/,"").replace(/\.$/,"") + "."
      : "Both axes begin at zero.";
    await Plotly.react(chart,[{
      type:"scatter",mode:"markers",x:points.map(p => p.x),y:points.map(p => p.y),text:points.map(p => modelStyles[p.key].label),
      marker:{size:small ? 10 : 12,color:points.map(p => modelStyles[p.key].color),symbol:"circle",line:{width:1,color:"#12191f"}},
      hovertemplate:"<b>%{text}</b><br>Median of 58 family PPPL medians: %{x:.6f}<br>Mean of 58 within-family raw mKNN scores: %{y:.6f}<extra></extra>"
    }],{
      autosize:true,paper_bgcolor:panelColor,plot_bgcolor:panelColor,
      font:{family:"system-ui, sans-serif",color:"#edf3fa",size:12},showlegend:false,margin,
      shapes:truncated ? [
        {type:"line",xref:"paper",yref:"paper",x0:0,x1:0,y0:0,y1:domainStart,line:{color:axisColor,width:1}},
        {...breakAnchor,path:"M -5,-5 L 5,-1 L 5,5 L -5,1 Z",fillcolor:panelColor,line:{width:0}},
        {...breakAnchor,path:"M -5,-5 L 5,-1 M -5,1 L 5,5",line:{color:"#edf3fa",width:1.6}}
      ] : [],
      annotations:coordinateLabels(points,xMax,yMin,yMax,width,height,small ? 10 : 12),
      xaxis:{...axis,anchor:"free",position:0,range:[0,xMax],nticks:small ? 5 : 7,title:{text:"Median family pseudoperplexity",standoff:12,font:{size:small ? 11 : 13}}},
      yaxis:{...axis,domain:[domainStart,1],range:[yMin,yMax],dtick:step,tickformat:step < 0.01 ? ".3f" : ".2f",title:{text:"mKNN alignment with Qwen3-14B (k=10)",standoff:10,font:{size:small ? 10 : 12}}},
      hovermode:"closest"
    },{displayModeBar:false,responsive:false});
  }
  await draw();
  let lastWidth = chart.clientWidth;
  let timer;
  new ResizeObserver(() => {
    if (chart.clientWidth === lastWidth) return;
    lastWidth = chart.clientWidth;
    clearTimeout(timer);
    timer = setTimeout(() => draw().catch(showError),100);
  }).observe(chart);
}

function showError() {
  document.getElementById("coverage").textContent = "The verified model summary could not be loaded. Reload this page to try again.";
}

start().catch(showError);

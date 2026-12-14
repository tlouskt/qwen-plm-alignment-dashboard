"use strict";

// Equal distances on the color key represent these labeled slopes.
const slopeColors = [
  {value:-0.013, color:"#3164bd"},
  {value:-0.003, color:"#4295da"},
  {value:-0.001, color:"#72c8dc"},
  {value:0,      color:"#e3e6dd"},
  {value:0.001,  color:"#f8b06a"},
  {value:0.002,  color:"#e96746"}
];

function colorForSlope(slope) {
  if (slope <= slopeColors[0].value) return slopeColors[0].color;
  for (let i = 1; i < slopeColors.length; i++) {
    const low = slopeColors[i-1], high = slopeColors[i];
    if (slope > high.value) continue;
    const fraction = (slope - low.value) / (high.value - low.value);
    const rgb = [1, 3, 5].map(start => {
      const a = parseInt(low.color.slice(start, start+2), 16);
      const b = parseInt(high.color.slice(start, start+2), 16);
      return Math.round(a + (b-a)*fraction);
    });
    return "rgb(" + rgb.join(",") + ")";
  }
  return slopeColors[slopeColors.length-1].color;
}

function makeSlopeKeys(models) {
  const scale = document.getElementById("slope-scale");
  scale.querySelector(".slope-gradient").style.background =
    "linear-gradient(to right, " + slopeColors.map(stop => stop.color).join(", ") + ")";
  for (const [i, stop] of slopeColors.entries()) {
    const tick = document.createElement("span");
    tick.style.left = (100*i/(slopeColors.length-1)) + "%";
    tick.textContent = stop.value === 0 ? "0" : (stop.value < 0 ? "−" : "+") + Math.abs(stop.value).toFixed(3);
    scale.querySelector(".slope-ticks").append(tick);
  }
  const key = document.getElementById("slope-model-key");
  for (const model of models) {
    const item = document.createElement("li"), dot = document.createElement("span");
    dot.className = "marker circle";
    dot.style.setProperty("--color", model.color);
    dot.setAttribute("aria-hidden", "true");
    item.append(dot, model.label);
    key.append(item);
  }
}

function drawSlopeLines(families, slopes, models, markerTraces, layout) {
  const lines = families.map(f => {
    const points = models.map(model => f.points.find(p => p.model === model.key));
    const slope = slopes.get(f.name);
    return {
      type:"scatter", mode:"lines", name:f.name,
      x:points.map(p => p.x), y:points.map(p => p.y), meta:[f.name, slope],
      line:{color:colorForSlope(slope), width:families.length === 1 ? 3 : 1.8, simplify:false},
      hovertemplate:"<b>%{meta[0]}</b><br>Fitted slope %{meta[1]:+.7f}<extra></extra>"
    };
  });
  const markers = markerTraces.map(trace => ({
    ...trace, marker:{...trace.marker, size:families.length === 1 ? 11 : 6},
    customdata:trace.customdata.map(([family, label]) => [family, label, slopes.get(family)]),
    hovertemplate:"<b>%{customdata[0]}</b><br>%{customdata[1]}<br>Median pseudoperplexity %{x:.3f}<br>Raw alignment %{y:.5f}<br>Fitted slope %{customdata[2]:+.7f}<extra></extra>"
  }));
  return Plotly.react("slope-lines", [...lines, ...markers], layout, {displayModeBar:false, responsive:true});
}

function drawSlopeHistogram(slopes, small) {
  const values = [...slopes.values()];
  const negative = values.filter(v => v < 0).length, positive = values.filter(v => v > 0).length;
  const zero = values.length - negative - positive;
  const width = 0.001;
  const binIndices = values.map(v => Math.floor(v / width));
  const first = Math.min(0, ...binIndices), last = Math.max(0, ...binIndices);
  const counts = Array(last-first+1).fill(0);
  for (const index of binIndices) counts[index-first]++;
  const left = counts.map((_, i) => (first+i)*width);
  const report = negative + " negative · " + zero + " zero · " + positive + " positive";
  document.getElementById("slope-counts").textContent = report;
  document.getElementById("slope-histogram").setAttribute("aria-label", "Fitted slope distribution. " + report +
    ". Bin counts in ascending order from " + left[0].toFixed(3) + ", width 0.001: " + counts.join(", ") + ".");
  const trace = {
    type:"bar", x:left.map(v => v+width/2), y:counts, width,
    customdata:left.map((v, i) => [v, (first+i+1)*width]),
    marker:{color:left.map(v => v<0 ? "#72c8dc" : "#f8b06a"), line:{color:"#1c232b",width:1}},
    text:counts.map(n => n ? String(n) : ""), textposition:"outside",
    textfont:{color:"#edf3fa",size:small ? 10 : 12}, cliponaxis:false,
    hovertemplate:"%{customdata[0]:.3f} ≤ slope < %{customdata[1]:.3f}<br>%{y} families<extra></extra>"
  };
  const axis = {color:"#bdc9d4",gridcolor:"#35414b",zeroline:false,fixedrange:true};
  return Plotly.react("slope-histogram", [trace], {
    autosize:true,paper_bgcolor:"#1c232b",plot_bgcolor:"#1c232b",showlegend:false,
    font:{family:"system-ui, sans-serif",color:"#edf3fa",size:small ? 11 : 13},
    margin:{l:small ? 50 : 67,r:14,t:14,b:54},bargap:0,
    xaxis:{...axis,range:[first*width,(last+1)*width],tick0:0,dtick:small ? 0.005 : 0.002,tickformat:".3f",
      title:{text:"Fitted slope",standoff:10}},
    yaxis:{...axis,title:{text:"Number of families",standoff:8},range:[0,Math.max(...counts)*1.15],dtick:10},
    shapes:[{type:"line",xref:"x",x0:0,x1:0,yref:"paper",y0:0,y1:1,line:{color:"#e7edf3",width:1.5,dash:"dot"}}]
  }, {displayModeBar:false,responsive:true});
}

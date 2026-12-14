"use strict";

// Equal distances on the color key represent these labeled slopes.
const slopeColors = [
  {value:-0.012,  color:"#3779ed"},
  {value:-0.003,  color:"#4b96eb"},
  {value:-0.001,  color:"#66a8e2"},
  {value:-0.0002, color:"#849fb9"},
  {value:0,       color:"#95999e"},
  {value:0.0002,  color:"#bc979c"},
  {value:0.001,   color:"#e28c90"},
  {value:0.003,   color:"#ef666b"},
  {value:0.012,   color:"#ed454e"}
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
    "linear-gradient(to top, " + slopeColors.map(stop => stop.color).join(", ") + ")";
  for (const [i, stop] of slopeColors.entries()) {
    const tick = document.createElement("span");
    tick.style.bottom = (100*i/(slopeColors.length-1)) + "%";
    tick.textContent = stop.value === 0 ? "0" : (stop.value < 0 ? "−" : "+") + Math.abs(stop.value);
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

function drawSlopeLines(families, models, k, markerTraces, layout) {
  const lines = families.map(family => {
    const points = models.map(model => family.points.find(p => p.model === model.key));
    const first = points[0], last = points[points.length-1];
    const dx = last.x - first.x;
    if (dx === 0) throw new Error("Undefined endpoint slope for " + family.name);
    // Stored raw alignment represents an integer overlap count out of n × k.
    const denominator = family.n * k;
    const dy = (Math.round(last.y * denominator) - Math.round(first.y * denominator)) / denominator;
    const slope = dy / dx;
    return {
      type:"scatter", mode:"lines", name:family.name,
      x:points.map(p => p.x), y:points.map(p => p.y), meta:[family.name, slope],
      line:{color:colorForSlope(slope), width:families.length === 1 ? 3.5 : 2, simplify:false},
      hovertemplate:"<b>%{meta[0]}</b><br>First-to-last slope: " + slope.toPrecision(4) + "<extra></extra>"
    };
  });
  const markers = markerTraces.map(trace => ({
    ...trace, marker:{...trace.marker, size:families.length === 1 ? 11 : 6}
  }));
  return renderZoomableSlopeLines([...lines, ...markers], layout);
}

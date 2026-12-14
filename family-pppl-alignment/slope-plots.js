"use strict";

// Equal distances on the color key represent these labeled slopes.
const slopeColors = [
  {value:-0.4,    color:"#d99aff"},
  {value:-0.01,   color:"#c277f2"},
  {value:-0.001,  color:"#a25ad3"},
  {value:-0.0003, color:"#8c66b2"},
  {value:0,       color:"#788492"},
  {value:0.0003,  color:"#3d967f"},
  {value:0.001,   color:"#26af93"},
  {value:0.01,    color:"#25d2ae"},
  {value:0.4,     color:"#68ebbf"}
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
  const segments = [];
  for (const family of families) {
    const points = models.map(model => family.points.find(p => p.model === model.key));
    // Raw alignment is stored as a float for an integer overlap count out of n × k.
    const denominator = family.n * k;
    for (let i = 1; i < points.length; i++) {
      const left = points[i-1], right = points[i];
      const dx = right.x - left.x;
      if (dx === 0) throw new Error("Vertical segment for " + family.name);
      const dy = (Math.round(right.y * denominator) - Math.round(left.y * denominator)) / denominator;
      const slope = dy / dx;
      segments.push({
        type:"scatter", mode:"lines", name:family.name,
        x:[left.x, right.x], y:[left.y, right.y],
        meta:[family.name, models[i-1].key, models[i].key, slope],
        line:{color:colorForSlope(slope), width:families.length === 1 ? 3.5 : 2, simplify:false},
        hovertemplate:"<b>%{meta[0]}</b><br>%{meta[1]} → %{meta[2]}<br>Segment slope " +
          (slope === 0 ? "0" : slope.toPrecision(4)) + "<extra></extra>"
      });
    }
  }
  const markers = markerTraces.map(trace => ({
    ...trace, marker:{...trace.marker, size:families.length === 1 ? 11 : 6}
  }));
  return renderZoomableSlopeLines([...segments, ...markers], layout);
}

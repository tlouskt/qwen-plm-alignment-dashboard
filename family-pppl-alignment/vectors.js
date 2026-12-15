"use strict";

function prepareFamilyVectors(families, k) {
  const changes = families.map(family => {
    const first = family.points.find(p => p.model === "ProtT5-XL UniRef50");
    const last = family.points.find(p => p.model === "ESM2-8M");
    // Restore the integer counts of shared neighbors before taking their difference.
    const denominator = family.n * k;
    const sharedChange = Math.round(last.y * denominator) - Math.round(first.y * denominator);
    return {family:family.name, dx:last.x - first.x, dy:sharedChange / denominator};
  }).sort((a,b) => a.dy - b.dy || a.family.localeCompare(b.family));

  const xMin = 2 * Math.floor(Math.min(0, ...changes.map(row => row.dx)) / 2);
  const xMax = 2 * Math.ceil(Math.max(0, ...changes.map(row => row.dx)) / 2);
  const yMax = Math.ceil(100 * Math.max(...changes.map(row => Math.abs(row.dy)))) / 100;
  const stops = [
    [-yMax,"#388eff"], [-0.02,"#609ce4"], [-0.005,"#829cb7"], [0,"#959595"],
    [0.005,"#b48a91"], [0.02,"#e07880"], [yMax,"#ff626e"]
  ];
  const scale = document.querySelector("#family-vectors .vector-scale");
  scale.querySelector(".vector-gradient").style.background =
    "linear-gradient(to right, " + stops.map(([,color]) => color).join(", ") + ")";
  scale.querySelector(".vector-ticks").replaceChildren(...stops.map(([value], i) => {
    const tick = document.createElement("span");
    tick.style.left = (100 * i / (stops.length - 1)) + "%";
    tick.textContent = value < 0 ? "−" + Math.abs(value) : value > 0 ? "+" + value : "0";
    return tick;
  }));

  function alignmentColor(value) {
    const upper = stops.findIndex(([v]) => v >= value);
    if (upper < 0) return stops[stops.length - 1][1];
    if (upper === 0 || stops[upper][0] === value) return stops[upper][1];
    const [lo, lowColor] = stops[upper - 1], [hi, highColor] = stops[upper];
    const weight = (value - lo) / (hi - lo);
    const channels = [1,3,5].map(start => {
      const a = parseInt(lowColor.slice(start, start + 2), 16);
      const b = parseInt(highColor.slice(start, start + 2), 16);
      return Math.round(a + (b - a) * weight);
    });
    return "rgb(" + channels.join(",") + ")";
  }

  const plot = document.getElementById("family-vector-overlay");
  const key = document.getElementById("vector-positive-key");
  const gains = changes.filter(d => d.dy > 0).sort((a,b) => a.dx - b.dx);
  key.replaceChildren(...gains.map(d => {
    const item = document.createElement("li");
    item.textContent = d.family;
    return item;
  }));
  const right = changes.filter(d => d.dx > 0).length, down = changes.filter(d => d.dy < 0).length;
  const summary = right + " of " + changes.length + " families move right. Alignment falls in " + down +
    " and rises in " + gains.length + ".";
  const xRange = [xMin - 0.45, xMax];
  const yRange = [-yMax, Math.ceil(100 * Math.max(...changes.map(d => d.dy))) / 100 + 0.025];
  const ctx = document.createElement("canvas").getContext("2d");
  ctx.font = "12px system-ui";

  function gainLabels(compact, width, height) {
    const span = xRange[1] - xRange[0], ySpan = yRange[1] - yRange[0];
    const placed = [];
    return gains.map((d, i) => {
      // Only the label moves to make room; the leader stays anchored at the measured tip.
      const words = (compact ? String(i + 1) : d.family).split(" ");
      const rows = [""];
      for (const word of words) {
        const last = rows.length - 1, line = rows[last] ? rows[last] + " " + word : word;
        if (rows[last] && line.length > 26) rows.push(word);
        else rows[last] = line;
      }
      const w = Math.max(...rows.map(t => ctx.measureText(t).width)) + 10;
      const h = 16 * rows.length + 4;
      const cx = Math.max(3 + w/2, Math.min(width - 3 - w/2, (d.dx - xRange[0]) * width / span));
      const leftX = xRange[0] + (cx - w/2) * span / width;
      const rightX = xRange[0] + (cx + w/2) * span / width;
      const nearby = gains.filter(other => other.dx >= leftX);
      const topY = Math.max(d.dy, ...nearby.map(other => other.dy * Math.min(rightX, other.dx) / other.dx));
      let cy = (yRange[1] - topY) * height / ySpan - h/2 - 12;
      for (;;) {
        const hits = placed.filter(p => Math.abs(cx-p.x) < (w+p.w)/2 + 5 && Math.abs(cy-p.y) < (h+p.h)/2 + 3);
        if (!hits.length) break;
        cy = Math.min(...hits.map(p => p.y - (p.h+h)/2 - 5));
      }
      placed.push({x:cx,y:cy,w,h});
      return {x:d.dx,y:d.dy,xref:"x",yref:"y",
        ax:xRange[0] + cx * span / width,ay:yRange[1] - cy * ySpan / height,axref:"x",ayref:"y",
        xanchor:"center",yanchor:"middle",text:rows.join("<br>"),align:"center",showarrow:true,
        arrowhead:0,arrowwidth:0.9,arrowcolor:"#ba8992",standoff:4,bgcolor:"#1c232b",borderpad:1,
        font:{size:12,color:"#ffd0d2"},captureevents:false};
    });
  }

  let selectedName = null, renderedWidth = 0;
  function draw() {
    renderedWidth = plot.clientWidth;
    const compact = renderedWidth < 730;
    key.hidden = !compact;
    const margin = {l:compact ? 58 : 77, r:compact ? 13 : 20, t:12, b:compact ? 59 : 62};
    const order = selectedName ? changes.filter(d=>d.family!==selectedName).concat(changes.filter(d=>d.family===selectedName)) : changes;
    const traces = order.map(d => {
      const active = d.family === selectedName, color = alignmentColor(d.dy);
      return {type:"scatter", mode:"lines+markers", name:d.family,
        x:[0,d.dx],y:[0,d.dy],meta:[d.family,d.dx,d.dy],
        line:{color,width:active ? 3 : 1.5, simplify:false},
        marker:{symbol:"arrow",angleref:"previous",size:[0,active ? 15 : 10],color,line:{width:0}},
        opacity:selectedName && !active ? 0.36 : 1, showlegend:false,
        hovertemplate:"<b>%{meta[0]}</b><br>Δ median pseudoperplexity %{meta[1]:+.3f}<br>Δ raw alignment %{meta[2]:+.5f}<extra></extra>"};
    });
    document.getElementById("vector-summary").textContent = summary +
      (selectedName ? " Highlighted family: " + selectedName + "." : "");
    const axis = {color:"#c2ced9",gridcolor:"#35414b",zeroline:true,zerolinecolor:"#8998a7",zerolinewidth:1.3,fixedrange:true};
    return Plotly.react(plot, traces, {
      autosize:true,margin,showlegend:false,hovermode:"closest",hoverdistance:14,
      paper_bgcolor:"#1c232b",plot_bgcolor:"#1c232b",font:{family:"system-ui, sans-serif",size:compact ? 11 : 13,color:"#edf3fa"},
      xaxis:{...axis,range:xRange.slice(),title:{text:"Δ median sequence pseudoperplexity",standoff:12},dtick:compact ? 4 : 2},
      yaxis:{...axis,range:yRange.slice(),title:{text:"Δ mKNN alignment with Qwen3-14B (k=10)",standoff:9},dtick:0.02,tickformat:".2f"},
      annotations:gainLabels(compact, plot.clientWidth - margin.l - margin.r, plot.clientHeight - margin.t - margin.b)
    },{displayModeBar:false,responsive:true});
  }
  new ResizeObserver(() => {
    if (renderedWidth && plot.clientWidth !== renderedWidth) draw();
  }).observe(plot);
  return function showFamilyVectors(family) {
    selectedName = family;
    return draw();
  };
}

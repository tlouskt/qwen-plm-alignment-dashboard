"use strict";

function markAxisStarts(plot) {
  const {xaxis, yaxis} = plot._fullLayout;
  const origin = xaxis.range[0] === 0 && yaxis.range[0] === 0;
  for (const tick of plot.querySelectorAll(".xtick text")) {
    tick.style.visibility = origin && tick.textContent === "0" ? "hidden" : "";
  }

  // Redraw in pixels so the slashes keep their size after zooming or resizing.
  const svg = plot.querySelector("svg.main-svg");
  svg.querySelectorAll(".axis-start").forEach(node => node.remove());
  const x = xaxis._offset - 0.5, y = yaxis._offset + yaxis._length + 0.5;
  for (const [key, axis] of [["x", xaxis], ["y", yaxis]]) {
    if (axis.range[0] <= 0) continue;
    const horizontal = key === "x";
    const ticks = plot.querySelectorAll("." + key + "tick text");
    // Keep the cut clear of a tick that lands very near the corner.
    let offset = 11;
    for (const tick of ticks) {
      const pos = tick.getCTM();
      const distance = horizontal ? pos.e - x : y - pos.f;
      if (Math.abs(distance - offset) < 7) offset = distance + 8;
    }
    const start = document.createElementNS(svg.namespaceURI, "g");
    start.setAttribute("class", "axis-start");
    start.setAttribute("aria-hidden", "true");
    start.setAttribute("pointer-events", "none");
    start.setAttribute("transform", horizontal ? `translate(${x+offset},${y})` : `translate(${x},${y-offset})`);
    start.innerHTML = `<path d="${horizontal ? "M-5,0H5" : "M0,-5V5"}" stroke="#1c232b" stroke-width="3"/>
      <path class="axis-break ${key}" d="${horizontal ? "M-5,4l4,-8 M1,4l4,-8" : "M-4,-1l8,-4 M-4,5l8,-4"}"
        fill="none" stroke="#edf3fa" stroke-width="1.6"/>`;
    svg.append(start);
  }
}

async function renderZoomableLines(plot, traces, layout) {
  const card = plot.closest(".card");
  const expand = card.querySelector(".zoom-expand");
  const reset = card.querySelector(".zoom-reset");
  layout.dragmode = "zoom";
  for (const axis of [layout.xaxis, layout.yaxis]) {
    Object.assign(axis, {showline:true, linecolor:"#8899a7", ticks:"outside", ticklen:4,
      tickcolor:"#8899a7", ticklabelstandoff:2});
    axis.fixedrange = false;
    axis.tickmode = "auto";
    delete axis.dtick;
    delete axis.tickformat;
  }
  if (window.matchMedia("(max-width:420px)").matches) {
    layout.xaxis.title.text = "Median sequence<br>pseudoperplexity";
    layout.margin.b = 65;
  }
  layout.margin.l += 6;
  layout.margin.b += 7;
  await Plotly.react(plot, traces, layout, {displayModeBar:false, responsive:true, doubleClick:false, showTips:false});
  if (!plot.markStarts) {
    plot.markStarts = () => markAxisStarts(plot);
    plot.on("plotly_afterplot", plot.markStarts);
  }
  plot.markStarts();

  // Autorange depends on the selected family's six coordinates.
  const homeX = plot._fullLayout.xaxis.range.slice();
  const homeY = plot._fullLayout.yaxis.range.slice();
  reset.onclick = () => Plotly.relayout(plot, {"xaxis.range":homeX.slice(), "yaxis.range":homeY.slice()});
  expand.onclick = () => {
    const expanded = card.classList.toggle("expanded");
    expand.setAttribute("aria-pressed", String(expanded));
    expand.textContent = expanded ? "Standard size" : "Larger axes";
    Plotly.Plots.resize(plot);
  };
}

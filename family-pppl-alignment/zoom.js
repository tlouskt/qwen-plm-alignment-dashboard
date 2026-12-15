"use strict";

async function renderZoomableLines(plot, traces, layout) {
  const card = plot.closest(".card");
  const expand = card.querySelector(".zoom-expand");
  const reset = card.querySelector(".zoom-reset");
  layout.dragmode = "zoom";
  for (const axis of [layout.xaxis, layout.yaxis]) {
    axis.fixedrange = false;
    axis.tickmode = "auto";
    delete axis.dtick;
    delete axis.tickformat;
  }
  if (window.matchMedia("(max-width:420px)").matches) {
    layout.xaxis.title.text = "Median sequence<br>pseudoperplexity";
    layout.margin.b = 65;
  }
  await Plotly.react(plot, traces, layout, {displayModeBar:false, responsive:true, doubleClick:false});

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

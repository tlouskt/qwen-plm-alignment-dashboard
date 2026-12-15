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
  const unitsX = 158 / (xMax - xMin);
  const unitsY = 33 / yMax;
  const x0 = 10 - xMin * unitsX, y0 = 40;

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
    const percentHigh = 100 * (value - lo) / (hi - lo);
    return 'color-mix(in srgb, ' + lowColor + ', ' + highColor + ' ' + percentHigh + '%)';
  }

  function signed(value, digits) {
    return (value < 0 ? "−" : value > 0 ? "+" : "") + Math.abs(value).toFixed(digits);
  }

  const template = document.getElementById("vector-tile");
  const tiles = changes.map(({family, dx, dy}) => {
    const tile = template.content.firstElementChild.cloneNode(true);
    tile.dataset.family = family;
    tile.querySelector(".vector-name").textContent = family;
    tile.querySelector(".vector-values").textContent = "(" + signed(dx, 2) + ", " + signed(dy, 5) + ")";
    const x = x0 + dx * unitsX, y = y0 - dy * unitsY;
    const color = alignmentColor(dy);
    tile.querySelector(".vector-origin").setAttribute("cx", x0);
    tile.querySelector(".vector-axes").setAttribute("d", "M" + x0 + " 3V77 M5 40H172");
    const shaft = tile.querySelector(".vector-shaft");
    shaft.setAttribute("x1", x0);
    shaft.setAttribute("y1", y0);
    shaft.setAttribute("x2", x);
    shaft.setAttribute("y2", y);
    shaft.setAttribute("stroke", color);
    const length = Math.hypot(x - x0, y - y0);
    if (length > 0) {
      const ux = (x - x0) / length, uy = (y - y0) / length;
      const tip = Math.min(7, length);
      const bx = x - tip * ux, by = y - tip * uy;
      const side = 0.48 * tip;
      const head = tile.querySelector(".vector-head");
      head.setAttribute("points", [[x,y],[bx-side*uy,by+side*ux],[bx+side*uy,by-side*ux]].map(p=>p.join(",")).join(" "));
      head.setAttribute("fill", color);
    }
    return tile;
  });
  const higherPPPL = changes.filter(row => row.dx > 0).length;
  const down = changes.filter(row => row.dy < 0).length;
  const up = changes.filter(row => row.dy > 0).length;
  const overall = higherPPPL + " of " + changes.length + " families move right. Alignment falls in " + down + " and rises in " + up + ".";
  const grid = document.getElementById("vector-grid");
  grid.replaceChildren(...tiles);
  return function showFamilyVectors(selectedName) {
    for (const tile of tiles) tile.hidden = selectedName !== null && tile.dataset.family !== selectedName;
    document.getElementById("vector-summary").textContent = selectedName || overall;
  };
}

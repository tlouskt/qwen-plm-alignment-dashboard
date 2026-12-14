"use strict";

const models = [
  ["ESM2-8M", "ESM2-8M", "#79cbb9"],
  ["ESM2-35M", "ESM2-35M", "#a9cf77"],
  ["ESM2-150M", "ESM2-150M", "#c7a9ee"],
  ["ESM2-650M", "ESM2-650M", "#d3cc86"],
  ["ESM3 small open", "ESM3 small open (1.4B)", "#8cbdf5"],
  ["ProtT5-XL UniRef50", "ProtT5-XL UniRef50 (≈3B)", "#f3ae77"]
];
const examples = ["Rhodopsin-family GPCRs", "LIM domain", "Ephrin cysteine rich domain"];
const modes = ["level", "slope", "examples"];

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return (sorted[middle] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2;
}

function summarize(family) {
  const points = models.map(([key]) => family.points.find(point => point.model === key));
  if (family.n !== 2048 || family.points.length !== models.length ||
      !points.every(p => p && Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 1 && p.y >= 0 && p.y <= 1)) {
    throw new Error("Expected six matched scores for " + family.name);
  }
  const meanX = points.reduce((total, p) => total + p.x, 0) / points.length;
  const meanY = points.reduce((total, p) => total + p.y, 0) / points.length;
  const xVariation = points.reduce((total, p) => total + (p.x - meanX) ** 2, 0);
  if (xVariation === 0) throw new Error("Undefined slope for " + family.name);
  const slope = points.reduce((total, p) => total + (p.x - meanX) * (p.y - meanY), 0) / xVariation;
  return {name:family.name, points, slope, level:median(points.map(p => p.y))};
}

function slopeLabel(number) {
  return (number < 0 ? "−" : "+") + Math.abs(number).toFixed(5);
}

async function start() {
  const response = await fetch("points.json?v=six-family-models-20261208");
  if (!response.ok) throw new Error("Could not load family scores.");
  const data = await response.json();
  if (data.reference !== "Qwen3-14B" || data.k !== 10 || data.families.length !== 58 ||
      new Set(data.families.map(f => f.name)).size !== data.families.length) {
    throw new Error("Unexpected family roster.");
  }
  const families = data.families.map(summarize).sort((a, b) => a.name.localeCompare(b.name, "en"));
  const cutoff = median(families.filter(f => f.slope < 0).map(f => f.slope));
  const groups = {
    level: [
      {title:"Lower alignment", note:"Median alignment < 0.05", members:families.filter(f => f.level < 0.05)},
      {title:"Middle alignment", note:"0.05 ≤ median alignment < 0.10", members:families.filter(f => f.level >= 0.05 && f.level < 0.10)},
      {title:"Higher alignment", note:"Median alignment ≥ 0.10", members:families.filter(f => f.level >= 0.10)}
    ],
    slope: [
      {title:"Steeper downward", note:"Lower half of negative slopes", members:families.filter(f => f.slope < cutoff)},
      {title:"Shallower downward", note:"Upper half of negative slopes", members:families.filter(f => f.slope >= cutoff && f.slope < 0)},
      {title:"Level or upward", note:"Fitted slope ≥ 0", members:families.filter(f => f.slope >= 0)}
    ],
    examples: examples.map(name => ({title:name, members:families}))
  };
  const descriptions = {
    level:"Groups use each family’s median alignment across six models. With k = 10, an alignment of 0.10 means one shared neighbor per protein on average.",
    slope:"One straight line is fitted to each family’s six dots. Its slope is the change in raw alignment per +1 pseudoperplexity. The negative slopes are split at their median (" + slopeLabel(cutoff) + ").",
    examples:"Select any three families to compare their six scores on identical axes."
  };
  const mobile = window.matchMedia("(max-width:910px)");
  const legend = document.getElementById("legend");
  for (const [, name, color] of models) {
    const item = document.createElement("span"), dot = document.createElement("i");
    dot.style.background = color;
    item.append(dot, name);
    legend.append(item);
  }
  const panels = [0, 1, 2].map(i => {
    const article = document.createElement("article");
    article.innerHTML = `<header><h2 id="heading-${i}"></h2><p class="detail"></p><label class="sr" for="family-${i}">Family in panel ${i+1}</label><select id="family-${i}"></select></header>
      <div class="plot" id="chart-${i}" role="img"></div>
      <details class="roster" open><summary></summary><ul id="roster-${i}"></ul></details>`;
    article.setAttribute("aria-labelledby", "heading-" + i);
    document.getElementById("panels").append(article);
    const select = article.querySelector("select"), roster = article.querySelector("ul");
    select.addEventListener("change", () => draw(i));
    roster.addEventListener("click", event => {
      const button = event.target.closest("button[data-family]");
      if (!button) return;
      select.value = select.value === button.dataset.family ? "__all__" : button.dataset.family;
      draw(i);
      const chart = panels[i].chart;
      if (chart.getBoundingClientRect().bottom < 0) {
        select.focus({preventScroll: true});
        article.scrollIntoView({block:"start"});
      }
    });
    return {article, select, roster, chart:article.querySelector(".plot")};
  });

  let mode;
  function changeMode() {
    const hash = location.hash.slice(1);
    const next = modes.includes(hash) ? hash : "level";
    if (mode === next) return;
    mode = next;
    document.getElementById("explain").textContent = descriptions[mode];
    for (const key of modes) document.getElementById("mode-" + key).setAttribute("aria-pressed", String(key === mode));
    panels.forEach(({article, select, roster}, i) => {
      const group = groups[mode][i];
      select.replaceChildren();
      roster.replaceChildren();
      article.querySelector("details").hidden = mode === "examples";
      article.querySelector("summary").textContent = "Families in this group (" + group.members.length + ")";
      if (mode !== "examples") select.add(new Option("All " + group.members.length + " families in this group", "__all__"));
      for (const family of group.members) {
        select.add(new Option(family.name, family.name));
        if (mode === "examples") continue;
        const li = document.createElement("li"), button = document.createElement("button");
        button.type = "button";
        button.dataset.family = family.name;
        button.textContent = family.name;
        li.append(button);
        roster.append(li);
      }
      select.value = mode === "examples" ? examples[i] : "__all__";
      draw(i);
    });
  }

  function draw(i) {
    const {article, select, roster, chart} = panels[i], group = groups[mode][i];
    const name = select.value, all = name === "__all__";
    const shown = all ? group.members : group.members.filter(f => f.name === name);
    const single = shown.length === 1, title = mode === "examples" ? name : group.title;
    article.querySelector("h2").textContent = title;
    article.querySelector("label").textContent = "Choose a family in " + title;
    article.querySelector(".detail").textContent = mode === "examples"
      ? "Median alignment " + shown[0].level.toFixed(3) + " · slope " + slopeLabel(shown[0].slope)
      : group.note + " · " + group.members.length + " families";
    for (const button of roster.querySelectorAll("button")) button.setAttribute("aria-pressed", String(button.dataset.family === name));
    const path = shown.flatMap(f => [...f.points, null]);
    const traces = [{
      type:"scatter", mode:"lines", x:path.map(p => p?.x ?? null), y:path.map(p => p?.y ?? null),
      line:{color:single ? "#b7c9d4" : "rgba(193,208,220,0.47)", width:single ? 1.9 : 1, simplify:false},
      connectgaps:false, hoverinfo:"skip"
    }];
    models.forEach(([, label, color], j) => traces.push({
      type:"scatter", mode:"markers", name:label,
      x:shown.map(f => f.points[j].x), y:shown.map(f => f.points[j].y),
      customdata:shown.map(f => [f.name, f.slope, f.level]),
      marker:{size:single ? 10 : 7, color, opacity:single ? 1 : 0.9, line:{color:"#18232b",width:0.55}},
      hovertemplate:"<b>%{customdata[0]}</b><br>" + label + "<br>Median pseudoperplexity %{x:.3f}<br>Raw alignment %{y:.5f}<br>Family slope %{customdata[1]:+.5f}<extra></extra>"
    }));
    const axis = {fixedrange:true, gridcolor:"#36424c", linecolor:"#566672", zeroline:false, showline:true, tickfont:{size:11}, tickcolor:"#566672", ticks:"outside", ticklen:3};
    const yTitle = i === 0 || mobile.matches;
    chart.setAttribute("aria-label", (all ? title : name) + ". " + shown.length + " family lines. Median pseudoperplexity versus raw mKNN alignment with Qwen3-14B at k=10.");
    Plotly.react(chart, traces, {
      showlegend:false, autosize:true, paper_bgcolor:"#1c232b", plot_bgcolor:"#1c232b",
      font:{family:"system-ui,sans-serif",size:12,color:"#d6e0e9"}, margin:{l:yTitle ? 64 : 40,r:12,b:48,t:12},
      xaxis:{...axis,range:[0,18],dtick:3,title:{text:"Median sequence pseudoperplexity",standoff:10,font:{size:12}}},
      yaxis:{...axis,range:[0,.30],dtick:.05,tickformat:".2f",title:{text:yTitle ? "mKNN alignment with Qwen3-14B (k=10)" : "",standoff:6,font:{size:11}}},
      hovermode:"closest",hoverlabel:{font:{size:12}}
    }, {responsive:true,displayModeBar:false});
  }
  for (const key of modes) {
    const button = document.getElementById("mode-" + key);
    button.disabled = false;
    button.addEventListener("click", () => { location.hash = key; });
  }
  window.addEventListener("hashchange", changeMode);
  mobile.addEventListener("change", () => panels.forEach((_, i) => draw(i)));
  changeMode();
}

start().catch(() => {
  document.getElementById("explain").textContent = "Could not load the family groups. Reload the page to try again.";
});

"use strict";

const protT5Model = {key:"ProtT5-XL UniRef50", label:"ProtT5-XL UniRef50 (≈3B total)", color:"#f3ae77", symbol:"circle"};
const esm3Model = {key:"ESM3 small open", label:"ESM3 small open (1.4B)", color:"#8cbdf5", symbol:"diamond"};
const pairedModels = [protT5Model, esm3Model];
// The family scatter and its legend follow increasing checkpoint size.
const models = [
  {key:"ESM2-8M", label:"ESM2-8M", color:"#79cbb9"},
  {key:"ESM2-35M", label:"ESM2-35M", color:"#a9cf77"},
  {key:"ESM2-150M", label:"ESM2-150M", color:"#c7a9ee"},
  {key:"ESM2-650M", label:"ESM2-650M", color:"#d3cc86"},
  esm3Model, protT5Model
];

function centeredRanks(values) {
  // Counting smaller and larger values gives twice the centered midrank, including ties.
  return values.map(value => values.reduce((sum, other) => sum + Math.sign(value - other), 0));
}

function familyTrend(family, k) {
  const pppl = family.points.map(point => point.x);
  const shared = family.points.map(point => {
    // Raw alignment is an integer number of shared neighbors divided by n × k.
    const count = point.y * family.n * k;
    const nearest = Math.round(count);
    if (Math.abs(count - nearest) > 0.01) throw new Error("Unexpected neighbor count for " + family.name);
    return nearest;
  });
  const x = centeredRanks(pppl), y = centeredRanks(shared);
  const length = Math.hypot(...x) * Math.hypot(...y);
  const rho = length ? x.reduce((sum, rank, i) => sum + rank * y[i], 0) / length : null;
  let inverse = 0, tied = 0, pairs = 0;
  for (let i = 0; i < pppl.length; i++) {
    for (let j = 0; j < i; j++) {
      const direction = Math.sign(pppl[i] - pppl[j]) * Math.sign(shared[i] - shared[j]);
      if (direction < 0) inverse++;
      if (direction === 0) tied++;
      pairs++;
    }
  }
  return {rho, inverse, tied, pairs};
}

async function start() {
  const res = await fetch("points.json?v=six-family-models-20261208");
  if (!res.ok) throw new Error("Could not load verified family scores.");
  const data = await res.json();
  const families = data.families;
  const validFamily = f => f.n === 2048 && f.points.length === models.length &&
    models.every(m => f.points.some(p => p.model === m.key && Number.isFinite(p.x) && p.x >= 1 && p.y >= 0 && p.y <= 1 && Number.isFinite(p.y)));
  if (data.reference !== "Qwen3-14B" || data.k !== 10 || families.length !== 58 ||
      new Set(families.map(f => f.name)).size !== 58 || !families.every(validFamily)) {
    throw new Error("Unexpected family roster or score count.");
  }
  const selector = document.getElementById("family");
  const chart = document.getElementById("chart");
  const pairedChart = document.getElementById("paired-chart");
  const directChart = document.getElementById("direct-neighbor-chart");
  const nameChart = document.getElementById("name-diversity-chart");
  const small = window.matchMedia("(max-width: 600px)");
  const allPoints = families.flatMap(f => f.points);
  const familyTrends = new Map(families.map(f => [f.name, familyTrend(f, data.k)]));
  const coefficients = Array.from(familyTrends.values(), trend => trend.rho);
  const inverseFamilies = coefficients.filter(rho => rho < 0).length;
  const oppositeFamilies = coefficients.filter(rho => rho > 0).length;
  const zeroFamilies = coefficients.filter(rho => rho === 0).length;
  const undefinedFamilies = coefficients.filter(rho => rho === null).length;
  const esm2SizeOrder = ["ESM2-8M","ESM2-35M","ESM2-150M","ESM2-650M"];
  const trends = families.map(f => {
    const scores = esm2SizeOrder.map(key => f.points.find(p => p.model === key));
    const steps = scores.slice(1);
    return {name:f.name,lower: scores[3].x < scores[0].x,higher: scores[3].y > scores[0].y,
      falling:steps.filter((p,i)=>p.x<scores[i].x).length,rising:steps.filter((p,i)=>p.y>scores[i].y).length};
  });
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
  const nameYMax = Math.ceil(Math.max(...pairs.map(p => Math.max(p.prott5, p.esm3))) * 1.13 / 0.05) * 0.05;
  const directResponse = await fetch("direct-neighbors.json?v=direct-neighbors-20261204");
  if (!directResponse.ok) throw new Error("Could not load verified direct neighbor overlap.");
  const directData = await directResponse.json();
  const directFamilies = directData.families;
  if (!Array.isArray(directFamilies) || directFamilies.length !== 58 || directFamilies.length !== pairs.length ||
      new Set(directFamilies.map(f => f.family)).size !== directFamilies.length ||
      new Set(directFamilies.map(f => f.pfam_id)).size !== directFamilies.length) {
    throw new Error("Unexpected direct neighbor overlap family roster.");
  }
  for (const f of directFamilies) {
    const paired = pairs.find(p => p.name === f.family);
    if (!paired || !/^PF[0-9]{5}$/.test(f.pfam_id) ||
        !Number.isInteger(f.unique_names) || f.unique_names < 1 || f.unique_names > 2048 ||
        ![f.prott5_esm3,f.prott5_qwen,f.esm3_qwen].every(score => Number.isFinite(score) && score >= 0 && score <= 1) ||
        paired.prott5 !== f.prott5_qwen || paired.esm3 !== f.esm3_qwen) {
      throw new Error("Direct overlap scores do not match verified family scores for " + f.family);
    }
  }
  const directMax = Math.min(1, Math.ceil(Math.max(...directFamilies.flatMap(f =>
    [f.prott5_esm3,f.prott5_qwen,f.esm3_qwen])) * 1.04 / 0.05) * 0.05);
  const nameMax = Math.ceil(Math.max(...directFamilies.map(f => f.unique_names)) * 1.08 / 200) * 200;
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
      ? rows.length + " points · 58 families × 6 models. Select a family to see its six points on their own axes."
      : selector.value + " · 6 models · the same 2,048 proteins. Axes fit this family’s scores.";
    document.getElementById("table-caption").textContent = showAll
      ? "Values for all " + families.length + " families (" + rows.length + " model points)"
      : "Values for " + selector.value;
    const trend = trends.find(t => t.name === selector.value);
    const selectedTrend = familyTrends.get(selector.value);
    const caption = document.getElementById("family-trend");
    if (showAll) {
      caption.textContent = `Across all six models, lower median pseudoperplexity tends to go with higher Qwen3-14B alignment in ${inverseFamilies} of ${families.length} families. The within-family Spearman correlation is positive in ${oppositeFamilies} (opposite trend) and zero in ${zeroFamilies}.`
        + (undefinedFamilies ? ` Rank correlation is undefined in ${undefinedFamilies} families with constant scores.` : "");
    } else {
      const {rho, inverse, pairs, tied} = selectedTrend;
      const coefficient = rho === null ? "undefined" : rho.toFixed(2).replace("-", "−");
      caption.textContent = `${selector.value} · Spearman ρ = ${coefficient} across the six models. In ${inverse} of ${pairs} model pairs, the model with lower pseudoperplexity has higher alignment with Qwen3-14B.`
        + (tied ? ` ${tied} model ${tied === 1 ? "pair ties" : "pairs tie"} on at least one score.` : "");
    }
    document.getElementById("esm2-trend").textContent = showAll
      ? `From ESM2-8M to ESM2-650M, pseudoperplexity falls in ${trends.filter(t=>t.lower).length} of ${families.length} families and alignment rises in ${trends.filter(t=>t.higher).length}. Both trends hold at every size increase in ${trends.filter(t=>t.falling===3 && t.rising===3).length} families.`
      : `Across the three ESM2 size increases in this family, pseudoperplexity falls at ${trend.falling} of 3 steps and alignment rises at ${trend.rising} of 3.`;
    chart.setAttribute("aria-label", title + ". Median sequence pseudoperplexity on the x-axis and mKNN alignment with Qwen3-14B (k=10) on the y-axis. Each line connects one protein family's models in order of parameter count.");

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
      marker.className = "marker circle";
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

    document.getElementById("model-legend").replaceChildren(...models.map(s => {
      const li = document.createElement("li");
      const mark = document.createElement("span");
      mark.className = "marker circle";
      mark.style.setProperty("--color",s.color);
      mark.setAttribute("aria-hidden","true");
      li.append(mark,document.createTextNode(s.label));
      if (!showAll) {
        const p = tableRows.find(p => p.model === s.key);
        const coords = document.createElement("small");
        coords.textContent = "(" + p.x.toFixed(2) + ", " + p.y.toFixed(4) + ")";
        li.append(coords);
      }
      return li;
    }));
    const visibleFamilies = showAll ? families : families.filter(f => f.name === selector.value);
    const linePoints = visibleFamilies.flatMap(f => [
      ...models.map(model => f.points.find(p => p.model === model.key)),
      null // Break the path before the next protein family.
    ]);
    const familyLines = {
      type:"scatter", mode:"lines", name:"Within-family connections",
      x:linePoints.map(p => p?.x ?? null), y:linePoints.map(p => p?.y ?? null),
      line:{color:"#becbd6",width:showAll ? 1 : 2,simplify:false},
      opacity:showAll ? 0.32 : 0.85, connectgaps:false, hoverinfo:"skip", showlegend:false
    };
    const traces = models.map(s => {
      const points = tableRows.filter(p => p.model === s.key);
      return {
        type:"scatter", mode:"markers", name:s.label,
        x:points.map(p => p.x), y:points.map(p => p.y),
        customdata:points.map(p => [p.family, s.label, p.n]),
        marker:{size:showAll ? 8 : 12,opacity:showAll ? 0.84 : 1,
          color:s.color,symbol:"circle",line:{width:0.8,color:"#12191f"}},
        hovertemplate:"<b>%{customdata[0]}</b><br>%{customdata[1]}<br>%{customdata[2]:,} proteins<br>(%{x:.4f}, %{y:.4f})<extra></extra>"
      };
    });
    const axis = {color:"#bdc9d4",gridcolor:"#35414b",zeroline:false,fixedrange:true};
    const ppplDraw = Plotly.react(chart, [familyLines, ...traces], {
      autosize:true,paper_bgcolor:"#1c232b",plot_bgcolor:"#1c232b",
      font:{family:"system-ui, sans-serif",color:"#edf3fa",size:small.matches ? 11 : 13},
      margin:{l:small.matches ? 65 : 72,r:small.matches ? 14 : 18,t:12,b:52},showlegend:false,
      xaxis:{...axis,title:{text:"Median sequence pseudoperplexity",standoff:12},...(showAll ? {range:[0,xMax],dtick:small.matches ? 5 : 2} : {autorange:true,nticks:6})},
      yaxis:{...axis,title:{text:"mKNN alignment with Qwen3-14B (k=10)",font:{size:small.matches ? 11 : 13},standoff:12},...(showAll ? {range:[0,yMax],dtick:0.05,tickformat:".2f"} : {autorange:true,nticks:6})},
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
    document.getElementById("direct-neighbor-coverage").textContent = showAll
      ? directFamilies.length + " families · " + (directFamilies.length * 2) + " model points. Hover for all three scores and mean shared neighbors out of 10."
      : selector.value + " is highlighted in both series. Hover for all three scores and mean shared neighbors out of 10.";
    const directTraces = pairedModels.map((model,i) => {
      const points = [...directFamilies];
      const selected = p => p.family === selector.value;
      if (!showAll) points.sort((a,b) => Number(selected(a)) - Number(selected(b)));
      return {
        type:"scatter",mode:"markers",name:model.label + " ↔ Qwen3-14B",
        x:points.map(p => p.prott5_esm3),y:points.map(p => i === 0 ? p.prott5_qwen : p.esm3_qwen),
        customdata:points.map(p => [p.family,p.pfam_id,String(p.prott5_esm3),String(p.prott5_qwen),String(p.esm3_qwen),
          (10*p.prott5_esm3).toFixed(6),(10*p.prott5_qwen).toFixed(6),(10*p.esm3_qwen).toFixed(6)]),
        marker:{color:model.color,symbol:model.symbol,
          size:showAll ? 9 : points.map(p => selected(p) ? 15 : 8),
          opacity:showAll ? 0.9 : points.map(p => selected(p) ? 1 : 0.35),
          line:{color:"#12191f",width:1}},
        hovertemplate:"<b>%{customdata[0]}</b> · %{customdata[1]}<br>" + model.label + " ↔ Qwen3-14B<br>2,048 sequences · k=10" +
          "<br><br>Direct ProtT5–ESM3: %{customdata[2]}<br>Mean shared neighbors: %{customdata[5]} / 10" +
          "<br>ProtT5–Qwen3-14B: %{customdata[3]}<br>Mean shared neighbors: %{customdata[6]} / 10" +
          "<br>ESM3–Qwen3-14B: %{customdata[4]}<br>Mean shared neighbors: %{customdata[7]} / 10<extra></extra>"
      };
    });
    const directAxis = {...axis,range:[0,directMax],dtick:directMax > 0.5 ? 0.1 : 0.05,tickformat:".2f",constrain:"domain"};
    const directDraw = Plotly.react(directChart,directTraces,{
      autosize:true,paper_bgcolor:"#1c232b",plot_bgcolor:"#1c232b",
      font:{family:"system-ui, sans-serif",color:"#edf3fa",size:small.matches ? 11 : 13},
      margin:{l:small.matches ? 65 : 85,r:18,t:small.matches ? 90 : 65,b:small.matches ? 69 : 85},
      legend:{orientation:"h",x:0,y:small.matches ? 1.3 : 1.2,font:{size:small.matches ? 10 : 12},itemclick:false,itemdoubleclick:false},
      xaxis:{...directAxis,title:{text:"Direct ProtT5–ESM3 raw mKNN<br>(k=10, within family)",standoff:10}},
      yaxis:{...directAxis,scaleanchor:"x",scaleratio:1,title:{text:"mKNN alignment with<br>Qwen3-14B (k=10)",standoff:10}},
      shapes:[{type:"line",x0:0,y0:0,x1:directMax,y1:directMax,layer:"below",line:{color:"#a6b4c0",width:1.5,dash:"dash"}}],
      hovermode:"closest"
    },{displayModeBar:false,responsive:true});
    document.getElementById("name-diversity-coverage").textContent = showAll
      ? directFamilies.length + " families · " + (directFamilies.length * 2) + " model points. Hover for the exact name count and raw alignment scores."
      : selector.value + " is highlighted in both series. Hover for the exact name count and raw alignment scores.";
    const nameTraces = pairedModels.map((model,i) => {
      const points = [...directFamilies];
      const selected = p => p.family === selector.value;
      if (!showAll) points.sort((a,b) => Number(selected(a)) - Number(selected(b)));
      return {
        type:"scatter",mode:"markers",name:model.label + " ↔ Qwen3-14B",
        x:points.map(p => p.unique_names),y:points.map(p => i === 0 ? p.prott5_qwen : p.esm3_qwen),
        customdata:points.map(p => [p.family,p.pfam_id,p.unique_names,String(p.prott5_qwen),String(p.esm3_qwen)]),
        marker:{color:model.color,symbol:model.symbol,
          size:showAll ? 9 : points.map(p => selected(p) ? 15 : 8),
          opacity:showAll ? 0.9 : points.map(p => selected(p) ? 1 : 0.35),
          line:{color:"#12191f",width:1}},
        hovertemplate:"<b>%{customdata[0]}</b> · %{customdata[1]}<br>" + model.label + " ↔ Qwen3-14B" +
          "<br>Distinct exact protein names: %{customdata[2]:,}<br>2,048 input sequences · k=10" +
          "<br>ProtT5–Qwen3-14B: %{customdata[3]}<br>ESM3–Qwen3-14B: %{customdata[4]}<extra></extra>"
      };
    });
    const nameDraw = Plotly.react(nameChart,nameTraces,{
      autosize:true,paper_bgcolor:"#1c232b",plot_bgcolor:"#1c232b",
      font:{family:"system-ui, sans-serif",color:"#edf3fa",size:small.matches ? 11 : 13},
      margin:{l:small.matches ? 62 : 76,r:20,t:small.matches ? 80 : 48,b:70},
      legend:{orientation:"h",x:0,y:small.matches ? 1.25 : 1.15,font:{size:small.matches ? 10 : 12},itemclick:false,itemdoubleclick:false},
      xaxis:{...axis,title:{text:"Distinct exact protein names in 2,048 inputs",standoff:12},range:[0,nameMax],dtick:200,tickformat:",d"},
      yaxis:{...axis,title:{text:"mKNN alignment with Qwen3-14B (k=10)",standoff:12},range:[0,nameYMax],dtick:0.05,tickformat:".2f"},
      annotations:directFamilies.filter(f => ["LIM domain","Olfactory receptor"].includes(f.family) && (showAll || f.family === selector.value)).map(f => ({
        x:f.unique_names,y:f.prott5_qwen,text:f.family,showarrow:true,ax:small.matches ? 4 : 18,ay:-22,
        xanchor:small.matches ? "center" : "left",arrowhead:0,arrowcolor:"#b7c2cc",font:{size:small.matches ? 10 : 12,color:"#edf3fa"}
      })),
      hovermode:"closest"
    },{displayModeBar:false,responsive:true});
    return Promise.all([ppplDraw,pairedDraw,directDraw,nameDraw]);
  }
  selector.addEventListener("change", () => draw().catch(showError));
  small.addEventListener("change", () => draw().catch(showError));
  await draw();
}

function showError() {
  document.getElementById("coverage").textContent = "The verified chart could not be loaded. Reload this page to try again.";
  document.getElementById("direct-neighbor-coverage").textContent = "The verified direct overlap chart could not be loaded. Reload this page to try again.";
  document.getElementById("name-diversity-coverage").textContent = "The verified name-count chart could not be loaded. Reload this page to try again.";
}

start().catch(showError);

"use strict";

const weightedToggle=document.getElementById("show-weighted");
const weightedAnchor=()=>["#weighted","#weighted-pppl","#breakdown"].includes(location.hash);
function showWeightedAnchor() {
  if (!weightedAnchor()) return;
  weightedToggle.checked=true;
  document.body.classList.add("show-weighted");
  document.querySelector(location.hash).scrollIntoView();
}
weightedToggle.onchange=()=>{
  document.body.classList.toggle("show-weighted",weightedToggle.checked);
  if (!weightedToggle.checked && weightedAnchor()) {
    history.replaceState(null,"",location.hash==="#weighted-pppl"?"#pppl":"#shared");
  }
};
window.addEventListener("hashchange",showWeightedAnchor);
showWeightedAnchor();

const modelTicks = {"ESM3 small open":["ESM3","1.4B"], "ProtT5-XL UniRef50":["ProtT5-XL","≈3B"],
  "ProteinGLM-1B-MLM":["ProteinGLM","1B"]};

function watchComparisonWidth(node,draw) {
  node.observer?.disconnect();
  let width=node.clientWidth;
  draw();
  node.observer=new ResizeObserver(()=>{
    if (node.clientWidth!==width) {
      width=node.clientWidth;
      draw();
    }
  });
  node.observer.observe(node);
}

function comparisonTick(model,x,baseline,narrow) {
  const parts=modelTicks[model] || model.split("-");
  const ty=baseline+(narrow?14:23);
  return narrow ?
    `<text class="tick x" x="${x}" y="${ty}" transform="rotate(-58 ${x} ${ty})" text-anchor="end">${parts.join(" ")}</text>` :
    `<text class="tick x" x="${x}" y="${ty}" text-anchor="middle">${parts[0]}<tspan x="${x}" dy="16">${parts[1]}</tspan></text>`;
}

function bindComparison(g,show,pin,onSelect) {
  const model=g.dataset.model;
  g.onpointerenter=g.onfocus=()=>show(model);
  g.onpointerleave=g.onblur=()=>show();
  g.onclick=()=>{pin(model);onSelect?.(model);};
  g.onkeydown=e=>{
    if (e.key==="Enter" || e.key===" ") { e.preventDefault(); g.onclick(); }
  };
}

function commonCharts(points,checkpoint,onSelect) {
  const root=document.getElementById("common");
  const rows=points.slice().sort((a,b)=>sizes.get(a.plm)-sizes.get(b.plm));
  const metrics=["mean","median"];
  let active="ESM2-150M";

  function show(model=active) {
    const p=rows.find(row=>row.plm===model);
    for (const point of root.querySelectorAll(".common-point")) {
      point.setAttribute("aria-pressed",String(point.dataset.model===active));
      point.classList.toggle("lit",point.dataset.model===model);
    }
    for (const metric of metrics) {
      root.querySelector("#common-"+metric+" .common-readout").innerHTML=
        `<strong>${checkpoint} × ${model}</strong>
         <span class="common-q">Qwen3 full 10 <b>${p["qwen_bio_matched_"+metric].toFixed(5)}</b></span>
         <span class="common-p">PLM full 10 <b>${p["plm_bio_matched_"+metric].toFixed(5)}</b></span>
         <span class="common-s">Shared <b>${p["shared_bio_cond_"+metric].toFixed(5)}</b></span>`;
    }
    root.querySelector("#common-detail").innerHTML=`<strong>${checkpoint} × ${model}</strong>${countsHTML(p)}`;
  }
  function pin(model) { active=model; show(); }

  function draw(chart,metric) {
    const label=metric==="mean"?"Mean":"Median";
    const w=Math.max(280,chart.clientWidth), narrow=w<600;
    const left=narrow?68:76, right=w-(narrow?12:16), top=18, bottom=narrow?325:355;
    const height=bottom+(narrow?121:80);
    const hi=gpcr?1:.8, y=v=>bottom-v/hi*(bottom-top);
    const step=(right-left)/rows.length;
    const out=[];
    for (let t=0;t<=hi*10;t++) {
      const py=y(t/10);
      out.push(`<path class="grid y" d="M${left} ${py}H${right}"/>
        <text class="tick y" x="${left-7}" y="${py}" dominant-baseline="middle" text-anchor="end">${(t/10).toFixed(1)}</text>`);
    }
    out.push(`<path class="axis" fill="none" d="M${left} ${top}V${bottom}H${right}"/>
      <text class="axis-label y" transform="translate(${narrow?16:17} ${(top+bottom)/2}) rotate(-90)" text-anchor="middle">
        <tspan x="0">${label} biological similarity </tspan><tspan x="0" dy="16">(weighted GO MF/BP + EC)</tspan></text>
      <text class="axis-label x" x="${w/2}" y="${height-9}" text-anchor="middle">Protein model and size</text>`);
    const coords=rows.map((row,i)=>({
      row,x:left+(i+.5)*step,qwen:row["qwen_bio_matched_"+metric],
      full:row["plm_bio_matched_"+metric],shared:row["shared_bio_cond_"+metric]
    }));
    for (const [key,style] of [["qwen","q"],["full","p"],["shared","s"]]) {
      const d=coords.map((p,i)=>(i?"L":"M")+p.x+" "+y(p[key])).join("");
      out.push(`<path class="common-line common-${style}" data-series="${key}" d="${d}"/>`);
    }
    for (const p of coords) {
      const model=p.row.plm, radius=narrow?4:5;
      const aria=`${checkpoint} × ${model}, ${label.toLowerCase()} biological similarity. Qwen3 full top 10 ${p.qwen.toFixed(5)}, PLM full top 10 ${p.full.toFixed(5)}, shared ${p.shared.toFixed(5)}. ${p.row.n_scored_cond} starting proteins scored.`;
      out.push(`<g class="common-point" tabindex="0" role="button" data-model="${model}" aria-label="${aria}">
        <path class="common-guide" d="M${p.x} ${top}V${bottom}"/>
        <circle class="common-full common-p" cx="${p.x}" cy="${y(p.full)}" r="${radius+1}"/>
        <circle class="common-qwen common-q" cx="${p.x}" cy="${y(p.qwen)}" r="${radius-1}"/>
        <circle class="common-shared common-s" cx="${p.x}" cy="${y(p.shared)}" r="${radius}"/>
        ${comparisonTick(model,p.x,bottom,narrow)}
        <rect class="hit" x="${p.x-step/2}" width="${step}" y="${top-5}" height="${bottom-top+8}"/>
      </g>`);
    }
    chart.innerHTML=`<svg class="${narrow?"compact":""}" viewBox="0 0 ${w} ${height}" role="group"
      aria-label="${label} biological similarity with ${checkpoint} on the scorable starting proteins for each model pair">${out.join("")}</svg>`;
    for (const g of chart.querySelectorAll(".common-point")) bindComparison(g,show,pin,onSelect);
    show();
  }
  for (const metric of metrics) {
    const chart=root.querySelector("#common-"+metric+" .common-chart");
    watchComparisonWidth(chart,()=>draw(chart,metric));
  }
  return pin;
}

function barChart(data,checkpoint,onSelect) {
  const panel=document.getElementById("bars");
  const order=(a,b)=>sizes.get(a.model)-sizes.get(b.model);
  const series={
    full:data.plms.slice().sort(order),qwen:data.qwen.slice().sort(order),
    shared:data.points.map(p=>({model:p.plm,n:p.n_scored_cond,mean:p.shared_bio_cond_mean,point:p})).sort(order)
  };
  const names={"ESM3 small open":["ESM3","1.4B"],"ProtT5-XL UniRef50":["ProtT5","XL · 3B"],
    "ProteinGLM-1B-MLM":["Protein","GLM-1B"]};
  const headings={full:"PLM full top 10",qwen:"Qwen3 full top 10",shared:"Neighbors shared with "+checkpoint};
  const categories={full:"Protein model",qwen:"Qwen3 model size",shared:"PLM paired with "+checkpoint};
  let selected=["shared","ESM2-150M"];
  function pin(model) { selected=["shared",model]; show(); }
  function show(id=selected[0],model=selected[1]) {
    const p=series[id].find(p=>p.model===model);
    for (const g of panel.querySelectorAll(".bar")) {
      const plot=g.closest(".bar-panel").dataset.plot;
      g.setAttribute("aria-pressed",String(plot===selected[0] && g.dataset.model===selected[1]));
      g.classList.toggle("highlight",plot===id && g.dataset.model===model);
    }
    panel.querySelector("figcaption").innerHTML=
      `<span>${headings[id]}</span><strong style="color:${colors.get(model)}">${model}</strong>
      <span>Mean <b>${p.mean.toFixed(5)}</b></span>`+
      (id==="shared"?countsHTML(p.point):`<span>${p.n.toLocaleString("en-US")} proteins scored</span>`);
  }
  function drawBars(node) {
    const id=node.dataset.plot, values=series[id], width=Math.max(276,node.clientWidth);
    // Keep category names and scores horizontal, even with eight bars on a phone.
    const horizontal=width<72+43*values.length || window.innerWidth<=550;
    const left=horizontal?106:67, right=width-(horizontal?50:5), top=24;
    const bottom=horizontal?top+values.length*43:346;
    const step=(horizontal?bottom-top:right-left)/values.length;
    const thickness=Math.min(horizontal?24:66,step*.68);
    const max=.8, divisions=horizontal && right-left<265 ? Math.round(max*5) : Math.round(max*10);
    const axis=horizontal?"x":"y";
    const grid=Array.from({length:divisions+1},(_,i)=>{
      const at=horizontal ? left+(right-left)*i/divisions : bottom-(bottom-top)*i/divisions;
      const line=horizontal?`M${at} ${top}V${bottom}`:`M${left} ${at}H${right}`;
      return `<path class="grid ${axis}" d="${line}"/><text class="tick ${axis}" x="${horizontal?at:left-8}"
        y="${horizontal?bottom+19:at+4}" text-anchor="${horizontal?"middle":"end"}">${(max*i/divisions).toFixed(1)}</text>`;
    }).join("");
    const labels = horizontal ?
      `<text class="axis-label y" transform="translate(15 ${(top+bottom)/2}) rotate(-90)" text-anchor="middle">${categories[id]}</text>
       <text class="axis-label x" transform="translate(${width/2} ${bottom+45})" text-anchor="middle">${scoreLines(17)}</text>` :
      `<text class="axis-label y" transform="translate(14 ${(top+bottom)/2}) rotate(-90)" text-anchor="middle">${scoreLines(17)}</text>
       <text class="axis-label x" x="${(left+right)/2}" y="${bottom+62}" text-anchor="middle">${categories[id]}</text>`;
    const marks=values.map((p,i)=>{
      const parts=id==="qwen"?[p.model.replace("Qwen3-","")] : names[p.model] || p.model.split("-");
      const center=(horizontal?top:left)+step*(i+.5);
      const w=horizontal?(right-left)*p.mean/max:thickness, h=horizontal?thickness:(bottom-top)*p.mean/max;
      const x=horizontal?left:center-w/2, y=horizontal?center-h/2:bottom-h;
      const labelX=horizontal?left-8:center, labelY=horizontal?center+4-(parts.length-1)*7:bottom+19;
      return `<g class="bar" role="button" tabindex="0" data-model="${p.model}" style="color:${colors.get(p.model)}"
        aria-label="${headings[id]}, ${p.model}, ${scoreTitle} ${p.mean.toFixed(5)}, ${p.n} starting proteins">
        <rect class="fill-bar" x="${x}" y="${y}" width="${w}" height="${h}" rx="2.5" fill="currentColor"/>
        <text class="bar-value" x="${horizontal?x+w+5:center}" y="${horizontal?center+4:y-9}" text-anchor="${horizontal?"start":"middle"}">${p.mean.toFixed(4)}</text>
        <text class="bar-name" x="${labelX}" y="${labelY}" text-anchor="${horizontal?"end":"middle"}">${parts.map((s,j)=>
          `<tspan x="${labelX}" dy="${j?15:0}">${s}</tspan>`).join("")}</text></g>`;
    }).join("");
    node.querySelector("svg")?.remove();
    node.insertAdjacentHTML("beforeend",`<svg class="${horizontal?"horizontal":"vertical"} ${horizontal||step<50?"dense":"wide"}"
      viewBox="0 0 ${width} ${bottom+79}" role="group" aria-label="${headings[id]} · ${scoreTitle}">
      ${grid}<path class="axis" fill="none" d="M${left} ${top}V${bottom}H${right}"/>${labels}${marks}</svg>`);
    for (const g of node.querySelectorAll(".bar")) {
      g.onfocus=g.onpointerenter=()=>show(id,g.dataset.model);
      g.onblur=g.onpointerleave=()=>show();
      g.onclick=()=>{
        selected=[id,g.dataset.model];
        show();
        if (id==="shared") onSelect?.(g.dataset.model);
      };
      g.onkeydown=e=>{if(e.key==="Enter" || e.key===" "){e.preventDefault();g.onclick();}};
    }
    show();
  }
  for (const node of panel.querySelectorAll(".bar-panel")) {
    watchComparisonWidth(node,()=>drawBars(node));
  }
  return pin;
}

function breakdownChart(rows,checkpoint,onSelect) {
  const panel=document.getElementById("weighted"), chart=panel.querySelector(".chart");
  const keys=["mknn_bio","mknn_dissim","mknn_unscored"];
  let active;
  function show(model=active) {
    if (!model) return;
    const p=rows.find(row=>row.plm===model);
    for (const mark of chart.querySelectorAll(".stack")) {
      mark.setAttribute("aria-pressed",String(mark.dataset.model===active));
      mark.classList.toggle("lit",mark.dataset.model===model);
    }
    panel.querySelector("figcaption").innerHTML=`<strong>${checkpoint} × ${model}</strong>
      <span>Bio-weighted <b>${p.mknn_bio.toFixed(5)}</b></span>
      <span>Biological mismatch <b>${p.mknn_dissim.toFixed(5)}</b></span>
      <span>Unscored overlap <b>${p.mknn_unscored.toFixed(5)}</b></span>
      <span>Raw mKNN <b>${p.global_mknn.toFixed(5)}</b></span>${countsHTML(p)}`;
  }
  function pin(model) { active=model; show(); }
  watchComparisonWidth(chart,()=>{
    if (!chart.clientWidth) return;
    const w=Math.max(280,chart.clientWidth), compact=w<580;
    const left=compact?55:68, right=w-8, step=(right-left)/rows.length;
    const angled=step<66, thickness=Math.min(74,step*.76);
    const top=step<42?49:24, bottom=angled?401:444;
    const y=value=>bottom-(bottom-top)*value/.30;
    const out=[];
    for (let j=0;j<=6;j++) {
      const value=j/20, py=y(value);
      out.push(`<path class="grid y" d="M${left} ${py}H${right}"/>
        <text class="tick y" x="${left-7}" y="${py+4}" text-anchor="end">${value.toFixed(2)}</text>`);
    }
    out.push(`<path class="axis" fill="none" d="M${left} ${top}V${bottom}H${right}"/>
      <text class="axis-label x" x="${(left+right)/2}" y="511" text-anchor="middle">Protein model and size</text>
      <text class="axis-label y" transform="translate(${compact?12:18} ${(top+bottom)/2}) rotate(-90)" text-anchor="middle">Raw mKNN with ${checkpoint}</text>`);
    const dots=rows.map((p,i)=>({x:left+(i+.5)*step, y:y(p.mknn_bio)}));
    rows.forEach((p,i)=>{
      const cx=dots[i].x, x=cx-thickness/2;
      const description=`${checkpoint} × ${p.plm}, bio-weighted mKNN ${p.mknn_bio.toFixed(5)}, biological mismatch ${p.mknn_dissim.toFixed(5)}, unscored overlap ${p.mknn_unscored.toFixed(5)}, raw mKNN ${p.global_mknn.toFixed(5)}`;
      let sum=0;
      const bars=keys.map(key=>{
        const base=y(sum);
        sum+=p[key];
        return `<rect data-key="${key}" x="${x}" y="${y(sum)}" width="${thickness}" height="${base-y(sum)}"/>`;
      }).join("");
      const barTop=y(p.global_mknn), vertical=thickness<49;
      // Leave room for the line as it slopes across the label's width.
      const drop=Math.max(0,...[dots[i-1],dots[i+1]].filter(Boolean).map(d=>d.y-dots[i].y));
      const labelY=dots[i].y+(vertical?35:20)+drop*(vertical?8:24)/step;
      const totalLabel=step<42 ? `transform="translate(${cx+4} ${barTop-6}) rotate(-90)"` :
        `x="${cx}" y="${barTop-8}" text-anchor="middle"`;
      out.push(`<g class="stack" data-model="${p.plm}" role="button" tabindex="0" aria-label="${description}" style="color:${colors.get(p.plm)}">
        ${bars}
        <rect class="stack-outline" x="${x}" y="${barTop}" width="${thickness}" height="${bottom-barTop}"/>
        <text class="stack-score" transform="translate(${cx} ${labelY}) rotate(${vertical?-90:0})" y="4" text-anchor="middle">${p.mknn_bio.toFixed(4)}</text>
        <text class="bar-value" ${totalLabel}>${p.global_mknn.toFixed(4)}</text>
        ${comparisonTick(p.plm,cx,bottom,angled)}</g>`);
    });
    const path=dots.map((d,i)=>(i?"L":"M")+d.x+" "+d.y).join("");
    out.push(`<g class="bio-overlay" aria-hidden="true">
      <path class="bio-outline" d="${path}"/><path class="bio-line" d="${path}"/>
      ${dots.map((d,i)=>`<circle class="bio-dot" data-model="${rows[i].plm}" cx="${d.x}" cy="${d.y}" r="${compact?4.5:5.5}"/>`).join("")}
      </g>`);
    chart.innerHTML=`<svg class="${compact?"compact":""}" viewBox="0 0 ${w} 523" role="group"
      aria-label="Contributions to mKNN alignment with ${checkpoint} by protein model">${out.join("")}</svg>`;
    for (const mark of chart.querySelectorAll(".stack")) bindComparison(mark,show,pin,onSelect);
    show();
  });
  return pin;
}

function comparisons({qwen,plms,points,pppl}) {
  plms=plms.slice().sort((a,b)=>sizes.get(a.model)-sizes.get(b.model));
  const headers={"ProteinGLM-1B-MLM":"ProteinGLM-<wbr>1B-MLM", "ESM3 small open":"ESM3-sm-open-v1<br>1.4B",
    "ProtT5-XL UniRef50":"ProtT5-XL<br>UniRef50 · ≈3B"};
  const matrix = document.getElementById("matrix");
  const checkpoint = document.getElementById("checkpoint");
  const rows = qwen.slice().sort((a,b)=>sizes.get(a.model)-sizes.get(b.model));
  const fmt = value => value.toFixed(4);
  const count = n => n.toLocaleString("en-US");
  const key = (q,p) => q+"|"+p;
  const byPair = new Map(points.map(p=>[key(p.qwen,p.plm),p]));
  if (byPair.size !== 40 || points.some(p=>!p.n_scored_cond || !Number.isFinite(p.shared_bio_cond_mean) ||
      p.n_scored_cond+p.n_unscored_overlap+p.n_zero_overlap!==2048 ||
      ![p.mknn_bio,p.mknn_dissim,p.mknn_unscored,p.global_mknn].every(v=>Number.isFinite(v) && v>=0 && v<=1) ||
      Math.abs(p.mknn_bio+p.mknn_dissim+p.mknn_unscored-p.global_mknn)>=1e-12 ||
      Math.abs(p.global_mknn-p.n_shared_edges/20480)>1e-12))
    throw Error("Invalid comparison data");
  let active = "ESM2-150M";
  const bounds = gpcr ? [.69,.75] : [.48,.61];
  // Use one scale for all 40 shared means within a cohort. Full-list margins are gray.
  const ramp = [[53,45,105],[40,89,145],[20,135,151],[72,187,161],[222,234,137]];
  const color = score => {
    const t = Math.min(1,Math.max(0,(score-bounds[0])/(bounds[1]-bounds[0])))*(ramp.length-1);
    const i = Math.min(ramp.length-2,Math.floor(t));
    const rgb = ramp[i].map((c,j)=>Math.round(c+(t-i)*(ramp[i+1][j]-c)));
    const lum = rgb.reduce((sum,v,j)=>sum+[.2126,.7152,.0722][j]*((v/255+.055)/1.055)**2.4,0);
    return "background:rgb("+rgb.join(",")+");color:"+(lum>.179?"#000":"#fff");
  };
  matrix.querySelector(".scale").innerHTML = bounds[0].toFixed(2)+'<i></i>'+bounds[1].toFixed(2);
  matrix.querySelector(".scale i").style.background =
    "linear-gradient(to right,"+ramp.map(c=>"rgb("+c.join(",")+")").join(",")+")";
  checkpoint.innerHTML = rows.slice().reverse().map(q=>`<option>${q.model}</option>`).join("");
  const marginal = ({n,mean,model})=>`<td class="margin" title="${model} full top 10 · ${scoreTitle} ${fmt(mean)} · ${count(n)} starting proteins">${fmt(mean)}</td>`;
  const heads = plms.map(p=>`<th scope="col" title="${p.model}">${headers[p.model] || p.model}</th>`).join("");
  const body = rows.map(q=>{
    const cells = plms.map(p=>{
      const item=byPair.get(key(q.model,p.model)), score=item.shared_bio_cond_mean;
      const title=`${q.model} × ${p.model} · scorable shared neighbors · ${scoreTitle} ${fmt(score)} · mKNN ${item.global_mknn.toFixed(5)} · ${count(item.n_scored_cond)} starting proteins`;
      return `<td><button type="button" data-q="${q.model}" data-p="${p.model}" aria-label="${title}" title="${title}" style="${color(score)}">${fmt(score)}</button></td>`;
    }).join("");
    return `<tr><th scope="row">${q.model}</th>${marginal(q)}${cells}</tr>`;
  }).join("");
  matrix.querySelector(".table-wrap").innerHTML=`<table aria-label="${scoreTitle} by model pair">
    <thead><tr class="matrix-axes"><th colspan="2">Qwen3 checkpoint ↓</th><th scope="colgroup" colspan="8">Protein language model (PLM) →</th></tr>
      <tr><th>Model size</th><th>Qwen3<br>full 10</th>${heads}</tr></thead>
    <tbody>${body}</tbody><tfoot><tr><th scope="row" colspan="2">PLM full 10</th>${plms.map(marginal).join("")}</tr></tfoot>
    </table>`;

  function describe(model) {
    const q=checkpoint.value, p=byPair.get(key(q,model));
    matrix.querySelector("figcaption").innerHTML=
      `<strong>${q} × ${model}</strong><span>Shared mean <b>${p.shared_bio_cond_mean.toFixed(5)}</b></span>
       <span>mKNN <b>${p.global_mknn.toFixed(5)}</b></span>${countsHTML(p)}`;
    for (const button of matrix.querySelectorAll("button")) {
      const here=button.dataset.q===q && button.dataset.p===model;
      button.setAttribute("aria-pressed",String(here));
      button.classList.toggle("highlight",here);
    }
  }
  const mode=document.getElementById("overlap-mode");
  let pins, metricPins, series;
  function select(model) {
    active=model;
    describe(model);
    for (const pin of [...pins,...metricPins]) pin(model);
  }
  function renderMetrics() {
    const reference=mode.value==="all";
    document.getElementById("mode-note").textContent=reference ?
      "Reference view. Both charts include every shared neighbor, even when biological annotations cannot be compared. The biological scores stay the same." :
      "Each point uses exactly the starting proteins and shared neighbors used for biological similarity. The full lists use the same starting proteins and all ten neighbors.";
    metricPins=["sequence","name"].map(id=>plot(id,series,active,select));
  }
  function render() {
    const q=checkpoint.value;
    for (const el of document.querySelectorAll("[data-checkpoint]")) el.textContent=q;
    const group=plms.map(p=>byPair.get(key(q,p.model)));
    series={points:group,pppl,plms,qwen};
    const ys=group.map(p=>p.shared_bio_cond_mean);
    yLimits.shared=[10*Math.floor(Math.min(...ys)*100-.5),10*Math.ceil(Math.max(...ys)*100+.5),5];
    pins=["shared","pppl","weighted-pppl"].map(id=>plot(id,series,active,select));
    pins.push(breakdownChart(group,q,select),commonCharts(group,q,select),barChart(series,q,select));
    renderMetrics();
    select(active);
  }
  for (const button of matrix.querySelectorAll("button")) {
    button.onclick=()=>{
      if (checkpoint.value===button.dataset.q) select(button.dataset.p);
      else {
        active=button.dataset.p;
        checkpoint.value=button.dataset.q;
        render();
      }
    };
  }
  checkpoint.onchange=render;
  mode.onchange=renderMetrics;
  for (const link of document.querySelectorAll('a[href="#point-math"]')) {
    link.onclick=()=>{document.getElementById("point-math").open=true;};
  }
  render();
}

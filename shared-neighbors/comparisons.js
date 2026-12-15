"use strict";

function commonCharts(panel) {
  const root=document.getElementById("common");
  const models=Object.keys(panel.models).sort((a,b)=>sizes.get(a)-sizes.get(b));
  const names={"ESM3 small open":["ESM3","1.4B"], "ProtT5-XL UniRef50":["ProtT5-XL","≈3B"],
    "ProteinGLM-1B-MLM":["ProteinGLM","1B"]};
  const metrics=["mean","median"];
  const count=n=>n.toLocaleString("en-US");
  let active="ESM2-150M";

  function show(model=active) {
    const m=panel.models[model];
    for (const point of root.querySelectorAll(".common-point")) {
      point.setAttribute("aria-pressed",String(point.dataset.model===active));
      point.classList.toggle("lit",point.dataset.model===model);
    }
    for (const metric of metrics) {
      root.querySelector("#common-"+metric+" .common-readout").innerHTML=
        `<strong>${model}</strong><span class="common-p">PLM full 10 <b>${m.full[metric].toFixed(5)}</b></span>
         <span class="common-s">Shared <b>${m.shared[metric].toFixed(5)}</b></span>
         <span class="common-q">Qwen3-14B <b>${panel.qwen[metric].toFixed(5)}</b></span>`;
    }
    document.getElementById("common-detail").innerHTML=
      `<strong>${model} × Qwen3-14B</strong><span>Shared mean <b>${m.shared.mean.toFixed(5)}</b></span>
       <span>Median <b>${m.shared.median.toFixed(5)}</b></span>
       <span>${count(panel.n)} proteins</span><span>${count(m.empty)} with no overlap</span>
       <span>${count(m.measuredZero)} with comparable annotations but no matching terms</span>`;
  }

  function draw(chart,metric) {
    const label=metric==="mean"?"Mean":"Median";
    const w=Math.max(280,chart.clientWidth), narrow=w<555;
    const left=narrow?74:82, right=w-(narrow?18:12), top=18, bottom=narrow?325:355;
    const baseline=bottom+(gpcr?12:0), height=baseline+(narrow?121:80);
    const lo=gpcr?30:0, hi=gpcr?65:40;
    const y=v=>bottom-(100*v-lo)/(hi-lo)*(bottom-top);
    const step=(right-left)/models.length, x=i=>left+(i+.5)*step;
    const out=[];
    for (let t=lo;t<=hi;t+=5) {
      const py=y(t/100);
      out.push(`<path class="grid y" d="M${left} ${py}H${right}"/>
        <text class="tick y" x="${left-7}" y="${py}" dominant-baseline="middle" text-anchor="end">${(t/100).toFixed(2)}</text>`);
    }
    const stem=gpcr?`V${bottom+1}M${left} ${bottom+10}`:"";
    out.push(`<path class="axis" fill="none" d="M${left} ${top}${stem}V${baseline}H${right}"/>
      <text class="axis-label y" transform="translate(${narrow?16:17} ${(top+bottom)/2}) rotate(-90)" text-anchor="middle">
        <tspan x="0">${label} biological similarity </tspan><tspan x="0" dy="16">(weighted GO MF/BP + EC)</tspan></text>
      <text class="axis-label x" x="${w/2}" y="${height-9}" text-anchor="middle">Protein model and size</text>`);
    if (gpcr) out.push(`<path class="axis-break y" d="M${left-4} ${bottom+5}l8 -4m-8 9l8 -4"/>`);
    const coords=models.map((model,i)=>{
      const m=panel.models[model];
      return {model,x:x(i),qwen:y(panel.qwen[metric]),full:y(m.full[metric]),shared:y(m.shared[metric])};
    });
    for (const [key,style] of [["qwen","q"],["full","p"],["shared","s"]]) {
      const d=coords.map((p,i)=>(i?"L":"M")+p.x+" "+p[key]).join("");
      out.push(`<path class="common-line common-${style}" data-series="${key}" d="${d}"/>`);
    }
    for (const p of coords) {
      const m=panel.models[p.model], parts=names[p.model] || p.model.split("-");
      const ty=baseline+(narrow?14:23);
      const tick=narrow ? `<text class="tick x" x="${p.x}" y="${ty}" transform="rotate(-58 ${p.x} ${ty})" text-anchor="end">${parts.join(" ")}</text>`
        : `<text class="tick x" x="${p.x}" y="${ty}" text-anchor="middle">${parts[0]}<tspan x="${p.x}" dy="16">${parts[1]}</tspan></text>`;
      const radius=Math.min(narrow?4:5,Math.abs(p.full-p.shared)*.42);
      const aria=`${p.model}, ${label} biological similarity. PLM full top 10 ${m.full[metric].toFixed(5)}, shared ${m.shared[metric].toFixed(5)}, Qwen3-14B ${panel.qwen[metric].toFixed(5)}. ${m.empty} with no overlap.`;
      out.push(`<g class="common-point" tabindex="0" role="button" data-model="${p.model}" aria-label="${aria}">
        <path class="common-guide" d="M${p.x} ${top}V${bottom}"/>
        <circle class="common-full common-p" cx="${p.x}" cy="${p.full}" r="${radius}"/>
        <circle class="common-shared common-s" cx="${p.x}" cy="${p.shared}" r="${radius}"/>
        ${tick}<rect class="hit" x="${p.x-step/2}" width="${step}" y="${top-5}" height="${baseline-top+8}"/>
      </g>`);
    }
    chart.innerHTML=`<svg class="${narrow?"compact":""}" viewBox="0 0 ${w} ${height}" role="group"
      aria-label="${label} biological similarity by protein model, ${count(panel.n)} starting proteins">${out.join("")}</svg>`;
    for (const point of chart.querySelectorAll(".common-point")) {
      point.onpointerenter=point.onfocus=()=>show(point.dataset.model);
      point.onpointerleave=point.onblur=()=>show();
      point.onclick=()=>{active=point.dataset.model;show();};
      point.onkeydown=e=>{
        if (e.key==="Enter" || e.key===" ") { e.preventDefault(); point.onclick(); }
      };
    }
    show();
  }
  for (const metric of metrics) {
    const chart=root.querySelector("#common-"+metric+" .common-chart");
    let width=chart.clientWidth;
    draw(chart,metric);
    new ResizeObserver(()=>{
      if (width!==chart.clientWidth) {width=chart.clientWidth;draw(chart,metric);}
    }).observe(chart);
  }
}

function barChart(data) {
  const panel=document.getElementById("bars");
  const order=(a,b)=>sizes.get(a.model)-sizes.get(b.model);
  const series={
    full:data.plms.slice().sort(order),qwen:data.qwen.slice().sort(order),
    shared:data.points.filter(p=>p.qwen==="Qwen3-14B")
      .map(p=>({model:p.plm,n:p.pair[0].n,mean:p.pair[0].s})).sort(order)
  };
  const names={"ESM3 small open":["ESM3","1.4B"],"ProtT5-XL UniRef50":["ProtT5","XL · 3B"],
    "ProteinGLM-1B-MLM":["Protein","GLM-1B"]};
  const headings={full:"PLM full top 10",qwen:"Qwen3 full top 10",shared:"Neighbors shared with Qwen3-14B"};
  const categories={full:"Protein model",qwen:"Qwen3 model size",shared:"PLM paired with Qwen3-14B"};
  let selected=["shared","ESM2-150M"];
  function show(id=selected[0],model=selected[1]) {
    const p=series[id].find(p=>p.model===model);
    for (const g of panel.querySelectorAll(".bar")) {
      const plot=g.closest(".bar-panel").dataset.plot;
      g.setAttribute("aria-pressed",String(plot===selected[0] && g.dataset.model===selected[1]));
      g.classList.toggle("highlight",plot===id && g.dataset.model===model);
    }
    panel.querySelector("figcaption").innerHTML=
      `<span>${headings[id]}</span><strong style="color:${colors.get(model)}">${model}</strong>
      <span>Mean <b>${p.mean.toFixed(5)}</b></span><span>${p.n.toLocaleString("en-US")} proteins scored</span>`;
  }
  function drawBars(node) {
    const id=node.dataset.plot, values=series[id], width=Math.max(276,node.clientWidth);
    // Keep category names and scores horizontal, even with eight bars on a phone.
    const horizontal=width<72+43*values.length || window.innerWidth<=550;
    const left=horizontal?106:67, right=width-(horizontal?50:5), top=24;
    const bottom=horizontal?top+values.length*43:346;
    const step=(horizontal?bottom-top:right-left)/values.length;
    const thickness=Math.min(horizontal?24:66,step*.68);
    const max=gpcr ? .8 : .6, divisions=horizontal && right-left<265 ? Math.round(max*5) : Math.round(max*10);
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
      g.onclick=()=>{selected=[id,g.dataset.model];show();};
      g.onkeydown=e=>{if(e.key==="Enter" || e.key===" "){e.preventDefault();g.onclick();}};
    }
    show();
  }
  for (const node of panel.querySelectorAll(".bar-panel")) {
    let width=node.clientWidth;
    drawBars(node);
    new ResizeObserver(()=>{if (width!==node.clientWidth){ width=node.clientWidth; drawBars(node); }}).observe(node);
  }
}

// All three series use the original metric-specific shared means.
function trendChart(data,checkpoint,select) {
  const root=document.getElementById("trends");
  const plotArea=root.querySelector(".trend-plot"), table=root.querySelector(".trend-table");
  const q=root.querySelector("#trend-qwen"), filter=root.querySelector("#trend-models");
  const spacing=root.querySelector("#trend-spacing"), note=root.querySelector("#trend-explain");
  q.innerHTML=checkpoint.innerHTML;
  const metrics=["Biological similarity","Sequence identity","Name similarity"];
  const classes=["bio","seq","names"];
  const names={"ESM3 small open":"ESM3","ProtT5-XL UniRef50":"ProtT5-XL","ProteinGLM-1B-MLM":"ProteinGLM"};
  const name=p=>names[p.plm] || "ESM2";
  const size=p=>sizes.get(p.plm)<1000?sizes.get(p.plm)+"M":sizes.get(p.plm)/1000+"B";
  const count=n=>n.toLocaleString("en-US");
  const ordered=()=>spacing.value==="order";
  let points=[], active;
  function display(model=active) {
    const p=points.find(p=>p.plm===model) || points[0];
    for (const el of root.querySelectorAll("[data-model]")) {
      el.classList.toggle("lit",el.dataset.model===p.plm);
      if (el.tagName==="BUTTON") el.setAttribute("aria-pressed",String(el.dataset.model===active));
    }
    const a=p.pair;
    root.querySelector("figcaption").innerHTML=
      `<strong>${q.value} × ${p.plm}</strong><span class="bio">Biological ${a[0].s.toFixed(5)} · n = ${count(a[0].n)}</span>
       <span class="seq">Sequence ${a[1].s.toFixed(5)} · n = ${count(a[1].n)}</span>
       <span class="names">Name ${a[2].s.toFixed(5)} · n = ${count(a[2].n)}</span>`;
  }
  function bind(target) {
    for (const el of target.querySelectorAll("button,.trend-dot,td[data-model]")) {
      const model=el.dataset.model;
      el.onpointerenter=el.onfocus=()=>display(model);
      el.onpointerleave=el.onblur=()=>display();
      el.onclick=()=>select(model);
    }
  }
  function draw() {
    const even=ordered(), compact=plotArea.clientWidth<620;
    const w=Math.max(even?(points.length*83+100):278,plotArea.clientWidth);
    const left=compact?52:71, right=w-(even?48:22), top=18, bottom=compact?362:420;
    const lo=gpcr?40:25, hi=gpcr?90:70;
    const y=v=>bottom-(v*100-lo)/(hi-lo)*(bottom-top);
    const lineStart=left+(even?41:12);
    const x=(p,i)=>lineStart+(right-lineStart)*(even?i/(points.length-1):sizes.get(p.plm)/3000);
    const out=[];
    for (let t=lo;t<=hi;t+=5) {
      const py=y(t/100);
      out.push(`<path class="grid y" d="M${left} ${py}H${right}"/><text class="tick y" x="${left-8}" y="${py+4}" text-anchor="end">${(t/100).toFixed(2)}</text>`);
    }
    const n=even?points.length:(compact?4:7);
    for(let i=0;i<n;i++) {
      const px=even?x(points[i],i):lineStart+(right-lineStart)*i/(n-1);
      const label=even?`<tspan x="${px}">${name(points[i])}</tspan><tspan x="${px}" dy="16">${size(points[i])}</tspan>`:
        (i===0?"0":(3*i/(n-1))+"B");
      out.push(`<path class="grid x" d="M${px} ${top}V${bottom}"/><text class="tick x" x="${px}" y="${bottom+27}" text-anchor="middle">${label}</text>`);
    }
    const height=bottom+(even?86:68);
    out.push(`<path class="axis" fill="none" d="M${left} ${top}V${bottom+1}M${left} ${bottom+9}H${right}"/>
      <path class="axis-break y" d="M${left-4} ${bottom+4}l8 -4m-8 9l8 -4"/>
      <text class="axis-label y" transform="translate(14 ${(top+bottom)/2}) rotate(-90)" text-anchor="middle">Mean similarity of shared neighbors</text>
      <text class="axis-label x" x="${w/2}" y="${height-13}" text-anchor="middle">${even?"Protein models ordered by size":"PLM size (parameters)"}</text>`);
    metrics.forEach((metric,k)=>{
      const coords=points.map((p,i)=>[x(p,i),y(p.pair[k].s)]);
      let path="";
      const dots=points.map((p,i)=>{
        const [cx,cy]=coords[i];
        // Both nominal 3B checkpoints follow 1.4B on the linear size axis.
        if (!even && i>1 && cx===coords[i-1][0]) path+="M"+coords[i-2].join(" ");
        path+=(i?"L":"M")+cx+" "+cy;
        const dist=Math.min(...coords.map(([a,b],j)=>j===i?Infinity:Math.hypot(a-cx,b-cy)));
        const radius=Math.max(2.4,Math.min(compact?4.4:5.5,dist*.43));
        const open=!even && p.plm==="ProtT5-XL UniRef50";
        return `<circle class="trend-dot${open?" open":""}" data-model="${p.plm}" cx="${cx}" cy="${cy}" r="${radius}">
          <title>${p.plm} · ${metric} ${p.pair[k].s.toFixed(5)} · ${count(p.pair[k].n)} proteins</title></circle>`;
      });
      out.push(`<g class="series ${classes[k]}" data-metric="${k}" aria-label="${metric}"><path class="trend-line" d="${path}"/>${dots.join("")}</g>`);
    });
    plotArea.innerHTML=`<svg viewBox="0 0 ${w} ${height}" style="min-width:${w}px" role="group" aria-label="Mean shared-neighbor similarity with ${q.value}">${out.join("")}</svg>`;
    note.textContent=even ?
      "Each checkpoint has equal space. The order follows the nominal parameter count." :
      "The first few models are close together on a linear axis. Choose evenly spaced models to separate them.";
    if (filter.value==="all") note.textContent+=even?
      " ESM2-3B and ProtT5-XL are tied at approximately 3B parameters.":
      " At 3B, filled dots show ESM2-3B and open dots show ProtT5-XL. Both connect to ESM3 at 1.4B.";
    bind(plotArea);
    display();
  }
  function render(model) {
    q.value=checkpoint.value;
    points=data.filter(p=>p.qwen===q.value && (filter.value==="all" || p.plm.startsWith("ESM2-")))
      .sort((a,b)=>sizes.get(a.plm)-sizes.get(b.plm));
    active=points.some(p=>p.plm===model)?model:points[0].plm;
    const heads=points.map(p=>`<th scope="col"><button type="button" data-model="${p.plm}" title="${p.plm}">${name(p)}<br>${size(p)}</button></th>`).join("");
    const rows=metrics.map((label,k)=>`<tr><th scope="row" class="${classes[k]}">${label}</th>${points.map(p=>
      `<td data-model="${p.plm}">${p.pair[k].s.toFixed(4)}</td>`).join("")}</tr>`).join("");
    table.innerHTML=`<table><thead><tr><th>Protein model</th>${heads}</tr></thead><tbody>${rows}</tbody></table>`;
    bind(table);
    draw();
  }
  q.onchange=()=>{checkpoint.value=q.value;checkpoint.dispatchEvent(new Event("change"));};
  filter.onchange=()=>{render(active);select(active);};
  spacing.onchange=draw;
  let width=plotArea.clientWidth;
  new ResizeObserver(()=>{if(width!==plotArea.clientWidth){width=plotArea.clientWidth;draw();}}).observe(plotArea);
  return {render,highlight(model) {
    if (!points.some(p=>p.plm===model)) {filter.value="all";render(model);}
    else {active=model;display();}
  }};
}

function comparisons({qwen,plms,points}) {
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
  if (byPair.size !== 40 || points.some(p=>p.pair.some(m=>!m.n || !Number.isFinite(m.s))))
    throw Error("Invalid comparison data");
  let active = "ESM2-150M";
  const bounds = gpcr ? [.45,.57] : [.31,.39];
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
      const item=byPair.get(key(q.model,p.model)), m=item.pair[0];
      const title=`${q.model} × ${p.model} · shared neighbors · ${scoreTitle} ${fmt(m.s)} · mKNN ${item.x.toFixed(5)} · ${count(m.n)} starting proteins`;
      return `<td><button type="button" data-q="${q.model}" data-p="${p.model}" aria-label="${title}" title="${title}" style="${color(m.s)}">${fmt(m.s)}</button></td>`;
    }).join("");
    return `<tr><th scope="row">${q.model}</th>${marginal(q)}${cells}</tr>`;
  }).join("");
  matrix.querySelector(".table-wrap").innerHTML=`<table aria-label="${scoreTitle} by model pair">
    <thead><tr class="matrix-axes"><th colspan="2">Qwen3 checkpoint ↓</th><th scope="colgroup" colspan="8">Protein language model (PLM) →</th></tr>
      <tr><th>Model size</th><th>Qwen3<br>full 10</th>${heads}</tr></thead>
    <tbody>${body}</tbody><tfoot><tr><th scope="row" colspan="2">PLM full 10</th>${plms.map(marginal).join("")}</tr></tfoot>
    </table>`;

  function describe(model) {
    const q=checkpoint.value, item=byPair.get(key(q,model)), m=item.pair[0];
    const label = `<strong>${q} × ${model}</strong>`;
    matrix.querySelector("figcaption").innerHTML = label+
      `<span>Mean biological similarity <b>${m.s.toFixed(5)}</b></span><span>mKNN <b>${item.x.toFixed(5)}</b></span><span>${count(m.n)} starting proteins</span>
      <span>${m.empty} with no overlap</span><span>${2048-m.n} excluded for annotation gaps</span>`;
    for (const button of matrix.querySelectorAll("button")) {
      const here = button.dataset.q === q;
      button.setAttribute("aria-pressed", String(here && button.dataset.p===active));
      button.classList.toggle("highlight", here && button.dataset.p===model);
    }
  }
  const trends=trendChart(points,checkpoint,select);
  let readings;
  function select(model) {
    active=model;
    trends.highlight(model);
    describe(model);
    for (const show of readings) show(model,true);
  }
  function render() {
    const group = plms.map(p=>byPair.get(key(checkpoint.value,p.model)));
    trends.render(active);
    readings = ["sequence","name"].map(id=>plot(id,{points:group},checkpoint.value,active,select));
    document.getElementById("metric-checkpoint").textContent=checkpoint.value;
    describe(active);
  }
  for (const button of matrix.querySelectorAll("button")) {
    button.onclick=()=>{
      active=button.dataset.p;
      if (!active.startsWith("ESM2-")) document.getElementById("trend-models").value="all";
      checkpoint.value=button.dataset.q;
      render();
    };
  }
  checkpoint.onchange=render;
  document.querySelector('a[href="#point-math"]').onclick=()=>{document.getElementById("point-math").open=true;};
  render();
}

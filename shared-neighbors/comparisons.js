"use strict";

const modelTicks = {"ESM3 small open":["ESM3","1.4B"], "ProtT5-XL UniRef50":["ProtT5-XL","≈3B"],
  "ProteinGLM-1B-MLM":["ProteinGLM","1B"]};

function commonCharts(panel) {
  const root=document.getElementById("common");
  const models=Object.keys(panel.models).sort((a,b)=>sizes.get(a)-sizes.get(b));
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
      const m=panel.models[p.model], parts=modelTicks[p.model] || p.model.split("-");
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
  let showSequence;
  function select(model) {
    active=model;
    describe(model);
    showSequence(model,true);
  }
  function render() {
    const group = plms.map(p=>byPair.get(key(checkpoint.value,p.model)));
    showSequence=plot("sequence",{points:group},checkpoint.value,active,select);
    document.getElementById("metric-checkpoint").textContent=checkpoint.value;
    describe(active);
  }
  for (const button of matrix.querySelectorAll("button")) {
    button.onclick=()=>{
      active=button.dataset.p;
      checkpoint.value=button.dataset.q;
      render();
    };
  }
  checkpoint.onchange=render;
  document.querySelector('a[href="#point-math"]').onclick=()=>{document.getElementById("point-math").open=true;};
  render();
}

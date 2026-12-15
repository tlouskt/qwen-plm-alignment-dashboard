"use strict";

function barChart(data) {
  const panel=document.getElementById("bars");
  const order=(a,b)=>sizes.get(a.model)-sizes.get(b.model);
  const series={
    full:data.plms.slice().sort(order),qwen:data.qwen.slice().sort(order),
    shared:data.points.filter(p=>p.qwen==="Qwen3-14B")
      .map(p=>({model:p.plm,n:p.pair[0].n,mean:p.pair[0].s})).sort(order)
  };
  const names={"ESM3 small open":"ESM3","ProtT5-XL UniRef50":"ProtT5-XL","ProteinGLM-1B-MLM":"ProteinGLM"};
  const headings={full:"PLM full top 10",qwen:"Qwen3 full top 10",shared:"Shared with Qwen3-14B"};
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
    const left=36, bottom=291, top=38, step=(width-left-6)/values.length;
    const ticks=gpcr?8:7, y=m=>bottom-(bottom-top)*(10*m/ticks);
    const narrow=step<45, barWidth=Math.min(58,step*.72);
    const grid=Array.from({length:ticks+1},(_,i)=>
      `<path class="grid y" d="M${left} ${y(i/10)}H${width-6}"/>
      <text class="tick y" x="${left-6}" y="${y(i/10)+4}" text-anchor="end">${(i/10).toFixed(1)}</text>`).join("");
    const marks=values.map((p,i)=>{
      const px=left+step*(i+.5),py=y(p.mean),label=names[p.model] || p.model.replace("Qwen3-","");
      const value=narrow ? `transform="translate(${px+4} ${py-6}) rotate(-90)" text-anchor="start"` :
        `x="${px}" y="${py-8}" text-anchor="middle"`;
      return `<g class="bar" role="button" tabindex="0" data-model="${p.model}" style="color:${colors.get(p.model)}"
        aria-label="${headings[id]}, ${p.model}, mean ${p.mean.toFixed(5)}, ${p.n} starting proteins">
        <rect class="fill-bar" x="${px-barWidth/2}" y="${py}" width="${barWidth}" height="${bottom-py}" rx="2" fill="currentColor"/>
        <text class="bar-value" ${value}>${p.mean.toFixed(4)}</text>
        <text class="bar-name" transform="translate(${px+3} ${bottom+14}) rotate(-53)" text-anchor="end">${label}</text></g>`;
    }).join("");
    node.querySelector("svg")?.remove();
    node.insertAdjacentHTML("beforeend",`<svg viewBox="0 0 ${width} 378" role="group" aria-label="${headings[id]} · Mean weighted GO MF/BP + EC">${grid}${marks}</svg>`);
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
  const matrix = document.getElementById("matrix");
  const checkpoint = document.getElementById("checkpoint");
  const rows = qwen.slice().reverse();
  const short = name => ({"ESM3 small open":"ESM3", "ProtT5-XL UniRef50":"ProtT5-XL",
    "ProteinGLM-1B-MLM":"ProteinGLM"})[name] || name;
  const fmt = value => value.toFixed(4);
  const count = n => n.toLocaleString("en-US");
  const key = (q,p) => q+"|"+p;
  const byPair = new Map(points.map(p=>[key(p.qwen,p.plm),p]));
  if (byPair.size !== 40 || points.some(p=>!p.lowid.n || !p.pair[0].n ||
      !Number.isFinite(p.lowid.score) || !(p.lowid.identity < .30))) throw Error("Invalid comparison data");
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
  checkpoint.innerHTML = rows.map(q=>`<option>${q.model}</option>`).join("");
  const marginal = ({n,mean,model})=>`<td class="margin" title="${model} full top 10 · ${count(n)} starting proteins">${fmt(mean)}</td>`;
  const heads = plms.map(p=>`<th scope="col" title="${p.model}">${short(p.model)}</th>`).join("");
  const body = rows.map(q=>{
    const cells = plms.map(p=>{
      const item=byPair.get(key(q.model,p.model)), m=item.pair[0];
      const title=`${q.model} × ${p.model} · shared ${fmt(m.s)} · mKNN ${item.x.toFixed(5)} · ${count(m.n)} starting proteins`;
      return `<td><button type="button" data-q="${q.model}" data-p="${p.model}" aria-label="${title}" title="${title}" style="${color(m.s)}">${fmt(m.s)}</button></td>`;
    }).join("");
    return `<tr><th scope="row">${q.model}</th>${marginal(q)}${cells}</tr>`;
  }).join("");
  matrix.querySelector(".table-wrap").innerHTML=`<table aria-label="Mean weighted GO MF/BP + EC by model pair">
    <thead><tr><th>Qwen3</th><th>Qwen3<br>full 10</th>${heads}</tr></thead>
    <tbody>${body}</tbody><tfoot><tr><th scope="row" colspan="2">PLM full 10</th>${plms.map(marginal).join("")}</tr></tfoot>
    </table>`;

  function drawRows(id,group) {
    const low = id==="lowid";
    const [lo,hi] = low ? (gpcr?[.20,.70]:[.15,.40]) : (gpcr?[.40,.80]:[.15,.65]);
    const pos = v => ((v-lo)/(hi-lo)*100).toFixed(6)+"%";
    const steps = gpcr && !low ? 4 : 5;
    const ticks = Array.from({length:steps+1},(_,i)=>lo+(hi-lo)*i/steps);
    const tickHTML = ticks.map(v=>`<span style="left:${pos(v)}">${v.toFixed(2)}</span>`).join("");
    const title = low ? "Mean score or sequence identity" : "Mean weighted GO MF/BP + EC";
    const buttons=group.map(p=>{
      const vals = low ? {identity:p.lowid.identity,s:p.lowid.score} : p.pair[0];
      const n = low ? p.lowid.n : vals.n;
      const desc = low ? `weighted score ${fmt(vals.s)}, sequence identity ${fmt(vals.identity)}` :
        `Qwen3 full ${fmt(vals.q)}, PLM full ${fmt(vals.p)}, shared ${fmt(vals.s)}`;
      const marks = (low?["identity","s"]:["q","p","s"]).map(k=>
        `<i class="symbol ${k}" style="left:${pos(vals[k])}"></i>`).join("");
      const start = low ? "" : `<i class="connector" style="left:${pos(Math.min(vals.q,vals.p,vals.s))};right:${100-parseFloat(pos(Math.max(vals.q,vals.p,vals.s)))}%"></i>`;
      const label=`${p.qwen} × ${p.plm}, ${desc}, ${count(n)} starting proteins`;
      return `<button type="button" class="compare-row" data-p="${p.plm}" title="${label}" aria-label="${label}">
        <span class="model-name" style="color:${colors.get(p.plm)}">${short(p.plm)}</span>
        <span class="track" style="--spacing:${100/steps}%">${start}${marks}</span>
        <span class="n">${count(n)}</span></button>`;
    }).join("");
    document.querySelector("#"+id+" .rows").innerHTML=`<div class="row-axis"><b>PLM</b><div>${tickHTML}</div><b>Proteins</b></div>${buttons}<div class="row-title">${title}</div>`;
  }

  function describe(model) {
    const q=checkpoint.value, item=byPair.get(key(q,model)), m=item.pair[0], l=item.lowid;
    const label = `<strong>${q} × ${model}</strong>`;
    matrix.querySelector("figcaption").innerHTML = label+
      `<span>Shared <b>${m.s.toFixed(5)}</b></span><span>mKNN <b>${item.x.toFixed(5)}</b></span><span>${count(m.n)} starting proteins</span>`;
    document.querySelector("#matched figcaption").innerHTML = label+
      `<span class="q">○ Qwen3 ${fmt(m.q)}</span><span class="p">□ PLM ${fmt(m.p)}</span><span class="s">◆ Shared ${fmt(m.s)}</span>`;
    document.querySelector("#lowid figcaption").innerHTML = label+
      `<span class="s">◆ Score ${fmt(l.score)}</span><span class="identity">● Identity ${fmt(l.identity)}</span><span>${count(l.edges)} pairs</span>`;
    for (const button of document.querySelectorAll("#comparisons button")) {
      const here = !button.dataset.q || button.dataset.q === q;
      button.setAttribute("aria-pressed", String(here && button.dataset.p===active));
      button.classList.toggle("highlight", here && button.dataset.p===model);
    }
  }
  let readings;
  function select(model) {
    active=model;
    describe(model);
    for (const show of readings) show(model,true);
  }
  function render() {
    const group = plms.map(p=>byPair.get(key(checkpoint.value,p.model)));
    for (const id of ["matched","lowid"]) drawRows(id,group);
    readings = ["sequence","name"].map(id=>plot(id,{points:group},checkpoint.value,active,select));
    document.getElementById("metric-checkpoint").textContent=checkpoint.value;
    for (const btn of document.querySelectorAll(".compare-row")) {
      btn.onpointerenter = btn.onfocus = ()=>describe(btn.dataset.p);
      btn.onpointerleave = btn.onblur = ()=>describe(active);
      btn.onclick = ()=>select(btn.dataset.p);
    }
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

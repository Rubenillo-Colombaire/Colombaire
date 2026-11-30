import { applyScale, appendParts, scales } from "./escalas.js";

function appendTerm(label, parts, list) {
  const item = document.createElement("div");
  const term = document.createElement("dt");
  const reading = document.createElement("dd");
  term.textContent = label;
  appendParts(reading,parts);
  item.append(term,reading);
  list.append(item);
}

export function renderTechnicalTable(body, hours, chosen, options) {
  const { number,direction,codeIcon,iconRoot,threshold,pick,timeLabel } = options;
  const table = body.closest("table");
  const scroll = table.closest(".table-scroll");
  const before = scroll.scrollLeft;
  const headings = table.tHead.rows[0];
  const first = document.createElement("th");
  first.scope="col";
  first.textContent="Hora";
  headings.replaceChildren(first);
  hours.forEach((data,index)=>{
    const col = document.createElement("th");
    col.scope="col";
    col.classList.toggle("picked",index===chosen);
    const time = document.createElement("button");
    time.type="button";
    time.dataset.hour=index;
    time.textContent=timeLabel(data.stamp);
    time.setAttribute("aria-pressed",String(index===chosen));
    time.addEventListener("click",()=>pick(index,"table"));
    col.append(time);
    headings.append(col);
  });

  body.replaceChildren();
  function addRow(label, unit, fill) {
    const row = body.insertRow();
    const heading = document.createElement("th");
    heading.scope="row";
    heading.textContent=label;
    if(unit) {
      const suffix=document.createElement("small");
      suffix.textContent=unit;
      heading.append(suffix);
    }
    row.append(heading);
    hours.forEach((item,i)=>{
      const cell=row.insertCell();
      cell.classList.toggle("picked",i===chosen);
      fill(cell,item);
    });
  }

  addRow("Cielo","",(cell,item)=>{
    const img=document.createElement("img");
    const [icon,label]=codeIcon(item.code,item.daylight===1,item.precip);
    img.src=iconRoot+icon+".webp";
    img.alt=label;
    img.title=label;
    img.width=32;
    img.height=32;
    cell.classList.toggle("sky-night",item.daylight===0);
    cell.append(img);
  });

  const metricRows = [
    ["Temperatura","°C","temperature","temperature"],["Sensación","°C","feels","temperature"],
    ["Humedad","%","humidity","humidity"],["Precipitación 1 h","mm","precip","precip"],
    ["Prob. precipitación","%","pop","pop"],["Viento","km/h","wind","wind"],
    ["Rachas","km/h","gust","wind"],["Presión","hPa","pressure","pressure"],
    ["Nubosidad","%","clouds","clouds"],
  ];
  for (const [label,unit,field,scale] of metricRows) {
    addRow(label,unit,(cell,item)=>{
      const value=item[field];
      cell.textContent=number(value);
      cell.title=Number.isFinite(value) ? number(value," "+unit) : "Sin dato";
      applyScale(cell,scale,value);
      if (field==="gust" && value>=threshold) {
        cell.classList.add("reference-hit");
        cell.title+=" · Alcanza la referencia";
      }
    });
  }

  addRow("Dirección","",(cell,item)=>{
    cell.textContent=Number.isFinite(item.bearing)?direction(item.bearing).split(" hacia ")[0]:"—";
    if (Number.isFinite(item.bearing)) {
      const heading=document.createElement("small");
      heading.textContent=number(item.bearing,"°");
      cell.append(heading);
      cell.title=direction(item.bearing);
    }
  });
  scroll.scrollLeft=before;
  if (scroll.dataset.selectedHour !== String(chosen)) {
    const active=headings.children[chosen+1];
    const first=headings.children[0].getBoundingClientRect();
    const view=scroll.getBoundingClientRect();
    const position=active?.getBoundingClientRect();
    if (position && view.width && (position.left<first.right || position.right>view.right)) {
      scroll.scrollLeft+=position.left-first.right-(view.width-first.width-position.width)/2;
    }
    scroll.dataset.selectedHour=String(chosen);
  }
}

export function renderScaleLegend(root, number) {
  for (const [key,{name,unit,stops}] of Object.entries(scales)) {
    const item=document.createElement("li");
    const label=document.createElement("span");
    label.textContent=name+" · "+unit;
    const values=document.createElement("div");
    for (const [value] of stops) appendParts(values,[{text:number(value),scale:key,value}]);
    item.append(label,values);
    root.append(item);
  }
}

export function renderTechnicalBlocks(root, hours, chosen, options) {
  const { number,timeLabel,pick,threshold }=options;
  const known = (rows,key) => rows.map(row=>row[key]).filter(Number.isFinite);
  root.replaceChildren();
  for (const [start,label] of [[0,"Madrugada"],[6,"Mañana"],[12,"Tarde"],[18,"Noche"]]) {
    const rows = hours.map((row,index)=>({row,index})).filter(({row})=>{
      const clock=Number(row.stamp.slice(11,13));
      return clock>=start&&clock<start+6;
    });
    if (!rows.length) continue;
    const records=rows.map(item=>item.row);
    const values=Object.fromEntries(["temperature","wind","gust","pop","precip","pressure"].map(key=>[key,known(records,key)]));
    const display=(scale,value,unit="")=>({text:number(value,unit),scale,value});
    const peak=(key,unit,scale=key)=>[display(scale,values[key].length?Math.max(...values[key]):null,unit)];
    const range=(key,unit)=>values[key].length ? [display(key,Math.min(...values[key])),"–",display(key,Math.max(...values[key]),unit)] : ["—"];
    const completePrecip=values.precip.length===records.length&&records.length===6;
    const picked=rows.find(item=>item.index===chosen);
    const target=(picked||rows[0]).index;
    const end=String((start+6)%24).padStart(2,"0")+":00";
    const card=document.createElement("article");
    const title=document.createElement("h3");
    title.textContent=label;
    const time=document.createElement("small");
    time.textContent=String(start).padStart(2,"0")+":00–"+end;
    const details=document.createElement("dl");
    appendTerm("Temperatura",range("temperature"," °C"),details);
    appendTerm("Viento",range("wind"," km/h"),details);
    appendTerm("Racha máx.",peak("gust"," km/h","wind"),details);
    if (values.gust.some(value=>value>=threshold)) details.lastElementChild.classList.add("reference-hit");
    appendTerm("Prob. máx.",peak("pop"," %"),details);
    appendTerm("Precipitación",[display("precip",completePrecip?values.precip.reduce((a,b)=>a+b,0):null," mm")],details);
    appendTerm("Presión",range("pressure"," hPa"),details);
    const button=document.createElement("button");
    button.type="button";
    button.dataset.hour=target;
    button.textContent=picked?timeLabel(picked.row.stamp)+" seleccionada":"Ver "+timeLabel(hours[target].stamp);
    button.setAttribute("aria-label","Ver la hora de "+timeLabel(hours[target].stamp)+" en "+label.toLowerCase());
    button.setAttribute("aria-pressed",String(!!picked));
    button.addEventListener("click",()=>pick(target,"blocks"));
    card.append(title,time,details,button);
    root.append(card);
  }
}

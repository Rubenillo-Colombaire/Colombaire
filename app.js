const seedPigeons=[
 {id:"p-toretto",name:"Toretto",ring:"ESP-2024-01587",owner:"Rubén Vila",color:"Rojo",sex:"Macho",birth:"2024-03-15",father:"TOR_OCONN",mother:"FUEGO",fatherId:"",motherId:"",status:"Activo"},
 {id:"p-bumblebee",name:"Bumblebee",ring:"ESP-2023-00842",owner:"Rubén Vila",color:"Mascarado Plomes",sex:"Macho",birth:"2023-04-08",father:"Desconocido",mother:"Desconocida",fatherId:"",motherId:"",status:"Activo"},
 {id:"p-brisa",name:"Brisa",ring:"ESP-2024-02111",owner:"Rubén Vila",color:"Azul",sex:"Hembra",birth:"2024-02-22",father:"Norte",mother:"Luna",fatherId:"",motherId:"",status:"Activo"}
];
const makeId=(prefix="x")=>prefix+"-"+Date.now()+"-"+Math.random().toString(36).slice(2,7);
const defaultTraits=["Perseguidor","Constante","Fuerte","Ágil","Inteligente","Buen cierre","Buen reproductor"];
let pigeons=JSON.parse(localStorage.getItem("colombaire_pigeons")||"null")||[];
pigeons=pigeons.map(p=>({...p,id:p.id||makeId("p"),fatherId:p.fatherId||"",motherId:p.motherId||""}));
let pairs=JSON.parse(localStorage.getItem("colombaire_pairs")||"[]");
let currentId=null,currentPairId=null,currentClutchId=null,currentChickId=null;
let currentPage="inicio";
let navigationHistory=[];
const breedingSettings=JSON.parse(localStorage.getItem("colombaire_breeding_settings")||"null")||{ringStartDay:6,ringCriticalDay:10};
localStorage.setItem("colombaire_breeding_settings",JSON.stringify(breedingSettings));
const pages=[...document.querySelectorAll(".page")],$=s=>document.querySelector(s);
function save(){localStorage.setItem("colombaire_pigeons",JSON.stringify(pigeons));localStorage.setItem("colombaire_pairs",JSON.stringify(pairs))}
const cbHistKey='colombaire_field_history_v1';
function cbHist(){try{return JSON.parse(localStorage.getItem(cbHistKey)||'{}')}catch{return {}}}
function cbRemember(){const history=cbHist();for(const [key,field] of [['owners','owner'],['colors','color']]){history[key]=[...new Set([...(history[key]||[]),...pigeons.map(p=>p[field]).filter(Boolean)])].sort((a,b)=>a.localeCompare(b,'es'));}localStorage.setItem(cbHistKey,JSON.stringify(history));}
function cbSuggestions(){cbRemember();const history=cbHist();for(const [key,id] of [['owners','cb-owners'],['colors','cb-colors']]){const datalist=document.getElementById(id);if(datalist)datalist.replaceChildren(...(history[key]||[]).map(value=>new Option(value,value)));}}
function cbStatusClass(s){return 'cb-status-'+({Activo:'activo',Fallecido:'fallecido',Cedido:'cedido',Baja:'baja'}[s]||'activo')}

save();
function byId(id){return pigeons.find(p=>p.id===id)}
function pairById(id){return pairs.find(p=>p.id===id)}
function fmtDate(v){if(!v)return"Sin registrar";if(!/^\d{4}-\d{2}-\d{2}$/.test(v))return v;const[y,m,d]=v.split("-");return`${d}/${m}/${y}`}
function ageDays(value) {
 const born = dayNumber(value);
 return born === null ? null : dayNumber(localDateKey()) - born;
}
function displayPigeonName(p){const n=String(p.name||'').trim();return (!n||/^(sin|sin nombre)$/i.test(n))?(p.ring||'Sin nombre'):n;}
function parentDisplay(p,type){const linked=byId(p[type+'Id']);if(linked){const n=displayPigeonName(linked);return n===linked.ring?n:n+' · '+(linked.ring||'Anilla no registrada');}return parentName(p,type);}
function parentName(p,type){const id=p[type+"Id"];if(id&&byId(id))return displayPigeonName(byId(id));return p[type]||(type==="father"?"Desconocido":"Desconocida")}
function showPage(id){
 document.querySelectorAll(".cb-pelaje-panel").forEach(el=>el.hidden=true);
 document.querySelectorAll(".cb-pelaje-toggle").forEach(b=>b.setAttribute("aria-expanded","false"));
 pages.forEach(p=>p.classList.toggle("active",p.id===id));
 document.querySelectorAll("nav button").forEach(b=>b.classList.toggle("selected",b.dataset.go===id||(["ficha","palmares","descendientes","palomosConcursando"].includes(id)&&b.dataset.go==="palomar")));
 if(id==="cria")renderBreeding();
 if(id==="breedingAgenda")renderBreedingAgenda();
 if(id==="pairDetail")renderPairDetail();
 if(id==="palomar")render();
 if(id==="palomosConcursando")CBDeporte.renderCompetitions();
 if(id==="inicio")renderHomeBreeding();
 currentPage=id;
 window.scrollTo(0,0);
}
function go(id,opts={}){
 if(!id||id===currentPage)return;
 if(!opts.replace&&!opts.fromBack)navigationHistory.push(currentPage);
 showPage(id);
}
function goBack(){
 const previous=navigationHistory.pop();
 if(previous)showPage(previous);
 else showPage("inicio");
}
document.addEventListener("click",e=>{
 const back=e.target.closest(".app-back");
 if(back){e.preventDefault();goBack();return;}
 const g=e.target.closest("[data-go]");
 if(g)go(g.dataset.go);
});
document.querySelectorAll("nav [data-go]").forEach(btn=>btn.addEventListener("click",()=>{navigationHistory=[];}));

// MI PALOMAR
function render(list=CBDeporte.filteredPigeons()){
 const box=$("#pigeonList");
 $("#pigeonCount").textContent=`${pigeons.length} palomo${pigeons.length===1?"":"s"} registrado${pigeons.length===1?"":"s"}`;
 document.getElementById("cb-pigeons-fold-count")?.replaceChildren(document.createTextNode(`(${list.length})`));
 box.innerHTML=list.map(p=>{
  const sx=p.sex==="Macho"?"♂":p.sex==="Hembra"?"♀":"?";
  const sexClass=p.sex==="Macho"?"cb-sex-male":p.sex==="Hembra"?"cb-sex-female":"cb-sex-unknown";
  return `<div class="list-card cb-list-photo-card" data-id="${cbEscape(p.id)}" tabindex="0">${CBDeporte.photoMarkup(p)}<div class="cb-list-photo-info"><b>${cbEscape(displayPigeonName(p))}</b><small>${cbEscape(p.ring||"Sin anilla")} · ${cbEscape(CBDeporte.colorLabel(p.color))}</small><small>Padre: ${cbEscape(parentDisplay(p,"father"))} · Madre: ${cbEscape(parentDisplay(p,"mother"))}</small><span class="status-pill ${cbStatusClass(p.status)}">${cbEscape(p.status||"Activo")}</span></div><div class="sex ${sexClass}">${sx}</div></div>`;
 }).join("");
 box.querySelectorAll(".list-card").forEach(c=>{
  c.onclick=e=>{if(!e.target.closest("button"))openPigeon(c.dataset.id)};
  c.onkeydown=e=>{if(e.target===c&&(e.key==="Enter"||e.key===" ")){e.preventDefault();openPigeon(c.dataset.id)}};
 });
 CBDeporte.updateCount();
}
function openPigeon(id){currentId=id;const p=byId(id);if(!p)return;$("#f-name").textContent=displayPigeonName(p);$("#f-ring").textContent=p.ring||"Sin anilla";["ring","owner","sex"].forEach(k=>$("#d-"+k).textContent=p[k]||"Sin registrar");$("#d-color").textContent=CBDeporte.colorLabel(p.color);$("#d-birth").textContent=fmtDate(p.birth);$("#d-father").textContent=parentDisplay(p,"father");$("#d-mother").textContent=parentDisplay(p,"mother");const status=document.getElementById('d-status');status.textContent=p.status||'Activo';status.className='status-pill '+cbStatusClass(p.status);document.getElementById('d-sport').textContent=p.sport||'Sin indicar';document.getElementById('d-breeder').textContent=p.breeder||'Sin indicar';cbRenderDesc(p);const fosterBox=$("#cb-ficha-foster");fosterBox.hidden=!p.fosterPairId;fosterBox.textContent=p.fosterPairId?"🥚 Nodriza: "+(p.fosterPairLabel||fosterLabel(p.fosterPairId)):"";CBDeporte.renderProfile(p);go("ficha")}

// DESCENDENCIA: los vínculos confirmados dependen exclusivamente de IDs.
function cbRenderDesc(parent){
 const container=document.getElementById('cb-desc-body'),counter=document.getElementById('cb-desc-count');
 if(!container||!parent)return;
 container.replaceChildren();
 const children=pigeons.filter(c=>c.id!==parent.id&&(c.fatherId===parent.id||c.motherId===parent.id));
 counter.textContent=children.length+' cría'+(children.length===1?'':'s')+' vinculada'+(children.length===1?'':'s')+' · Ver descendientes';
 const groups=new Map();
 for(const c of children){
  const isFather=c.fatherId===parent.id,otherId=isFather?c.motherId:c.fatherId;
  const other=otherId?byId(otherId):null;
  const label=other?(displayPigeonName(other))+' · '+(other.ring||'Sin anilla'):(isFather?c.mother:c.father)||'Pareja sin registrar';
  const key=otherId||'texto:'+label;
  if(!groups.has(key))groups.set(key,{label,items:[],other});
  groups.get(key).items.push(c);
 }
 const norm=t=>String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es').replace(/[^a-z0-9]/g,'');
 const aliases=[parent.name,parent.ring];if(norm(parent.ring)==='al461755')aliases.push('Bumblebee','Bulblebee');
 const candidates=pigeons.filter(c=>{
  if(c.id===parent.id||children.includes(c))return false;
  const field=parent.sex==='Hembra'?c.mother:parent.sex==='Macho'?c.father:'';
  const n=norm(field);
  return aliases.some(alias=>{const a=norm(alias);return a.length>=6&&n.includes(a)});
 });
 const mk=(tag,cl,txt)=>{const e=document.createElement(tag);if(cl)e.className=cl;if(txt!==undefined)e.textContent=txt;return e};
 const sexClass=p=>p.sex==='Macho'?'male':p.sex==='Hembra'?'female':'unknown';
 const sexIcon=p=>p.sex==='Macho'?'♂':p.sex==='Hembra'?'♀':'?';
 const card=(c,pending)=>{
  const btn=mk('button','cb-lineage-child '+(pending?'is-pending':''));btn.type='button';
  const symbol=mk('span','cb-lineage-sex '+sexClass(c),sexIcon(c));
  const details=mk('span','cb-lineage-child-info');
  details.append(mk('strong','',displayPigeonName(c)),mk('small','',(c.ring||'Sin anilla')+' · '+(c.color||'Pelaje sin registrar')));
  const end=mk('span','cb-lineage-child-end',pending?'Revisar':'Ver ficha');
  btn.append(symbol,details,end);
  btn.addEventListener('click',()=>pending?openForm(c.id):openPigeon(c.id));
  return btn;
 };
 if(!groups.size)container.append(mk('p','cb-lineage-empty','Todavía no hay crías vinculadas a este ejemplar.'));
 for(const group of groups.values()){
  const wrap=mk('details','cb-lineage-group');wrap.open=true;
  const summary=mk('summary','cb-lineage-group-title');
  const icon=mk('span','cb-lineage-pair-symbol','♡');
  const title=mk('span','cb-lineage-pair-name','Con '+group.label);
  const count=mk('span','cb-lineage-group-count',group.items.length+' cría'+(group.items.length===1?'':'s'));
  const chevron=mk('span','cb-lineage-chevron cb-ui-chevron','');
  summary.append(icon,title,count,chevron);wrap.append(summary);
  const body=mk('div','cb-lineage-children');
  group.items.forEach(c=>body.append(card(c,false)));wrap.append(body);container.append(wrap);
 }
 if(candidates.length){
  const wrap=mk('details','cb-lineage-pending');
  const sum=mk('summary','');
  sum.append(mk('span','','◷  Históricos por revisar'),mk('span','cb-lineage-pending-count',String(candidates.length)));
  wrap.append(sum,mk('p','cb-lineage-pending-note','Coincidencias de texto, NO parentescos confirmados. Revisa los progenitores en la ficha. Nada se modifica hasta guardar.'));
  const body=mk('div','cb-lineage-children');candidates.forEach(c=>body.append(card(c,true)));wrap.append(body);container.append(wrap);
 }
 const set=(id,value)=>{const el=document.getElementById(id);if(el)el.textContent=value};
 set('cb-lineage-name',displayPigeonName(parent));set('cb-lineage-ring',parent.ring||'Sin anilla');
 set('cb-lineage-meta',(parent.sex||'Sexo sin determinar')+' · '+(parent.color||'Pelaje sin registrar')+' · '+(parent.status||'Activo'));
 const photo=document.getElementById('cb-lineage-photo'),placeholder=document.getElementById('cb-lineage-photo-placeholder');if(photo&&placeholder){const src=CBDeporte.photo(parent);photo.hidden=!src;photo.removeAttribute('src');if(src)photo.src=src;placeholder.hidden=!!src;}

 const profile=document.querySelector('.cb-lineage-profile');
 if(profile){profile.classList.toggle('is-female',parent.sex==='Hembra');profile.classList.toggle('is-male',parent.sex==='Macho')}
 const summary=document.getElementById('cb-lineage-summary');summary.replaceChildren();
 for(const [symbol,num,label] of [['◈',children.length,'Crías confirmadas'],['♡',groups.size,'Parejas registradas'],['◷',candidates.length,'Históricos por revisar']]){
  const b=mk('div','cb-lineage-metric');
  b.append(mk('span','cb-lineage-metric-icon',symbol),mk('strong','',String(num)),mk('span','cb-lineage-metric-label',label));
  summary.append(b);
 }
 const males=children.filter(c=>c.sex==='Macho').length;
 const females=children.filter(c=>c.sex==='Hembra').length;
 const unknown=children.length-males-females;
 const stats=document.getElementById('cb-lineage-stats');stats.replaceChildren();
 const rows=[['Crías totales',children.length],['♂ Machos',males],['♀ Hembras',females],['? Sexo sin indicar',unknown],['Parejas',groups.size]];
 for(const [label,value] of rows){const r=mk('div','cb-lineage-stat');r.append(mk('span','',label),mk('strong','',String(value)));stats.append(r)}
}

function cbOpenLineage(){const p=byId(currentId);if(!p)return;cbRenderDesc(p);go('descendientes')}
document.getElementById('cb-desc-entry')?.addEventListener('click',cbOpenLineage);
document.getElementById('cb-desc-tab')?.addEventListener('click',cbOpenLineage);
document.getElementById('cb-lineage-edit')?.addEventListener('click',()=>{if(currentId)openForm(currentId)});
// Una única fotografía, compartida en lista, ficha, descendencia y concursos.
document.getElementById('cb-photo-button')?.addEventListener('click',()=>CBDeporte.showPhoto(currentId));

function fillParentSelects(editId){const f=$("#p-father"),m=$("#p-mother");f.innerHTML='<option value="">Desconocido / no registrado</option>';m.innerHTML='<option value="">Desconocida / no registrada</option>';pigeons.filter(p=>p.id!==editId&&p.sex==="Macho").forEach(p=>f.add(new Option(`${displayPigeonName(p)} · ${p.ring||"sin anilla"}`,p.id)));pigeons.filter(p=>p.id!==editId&&p.sex==="Hembra").forEach(p=>m.add(new Option(`${displayPigeonName(p)} · ${p.ring||"sin anilla"}`,p.id)))}
// Sugerencias de progenitores: sin alterar el guardado de identificadores existente.
function cbInitParentAutocomplete(){
 for(const [type,sex] of [['father','Macho'],['mother','Hembra']]){
  const input=document.getElementById('p-'+type+'-text'),select=document.getElementById('p-'+type),box=document.getElementById('cb-'+type+'-suggestions');
  if(!input||!select||!box)return;
  const close=()=>{box.hidden=true;input.setAttribute('aria-expanded','false')};
  const update=()=>{
   const q=input.value.trim().toLocaleLowerCase('es');box.replaceChildren();
   if(!q){close();return}
   const matches=pigeons.filter(p=>p.id!==document.getElementById('p-index').value&&p.sex===sex&&([p.name,p.ring].some(v=>String(v||'').toLocaleLowerCase('es').includes(q)))).slice(0,8);
   for(const p of matches){const b=document.createElement('button');b.type='button';b.setAttribute('role','option');b.textContent=displayPigeonName(p)+' · '+(p.ring||'sin anilla');b.addEventListener('mousedown',e=>e.preventDefault());b.addEventListener('click',()=>{select.value=p.id;input.value='';close();select.dispatchEvent(new Event('change'))});box.append(b)}
   box.hidden=!matches.length;input.setAttribute('aria-expanded',String(!!matches.length));
  };
  input.addEventListener('input',()=>{select.value='';update()});input.addEventListener('focus',update);
  input.addEventListener('keydown',e=>{if(e.key==='Escape')close();if(e.key==='ArrowDown'&&!box.hidden){e.preventDefault();box.querySelector('button')?.focus()}});
  select.addEventListener('change',()=>{if(select.value)input.value='';close()});
  input.addEventListener('blur',()=>setTimeout(close,160));
 }
}
cbInitParentAutocomplete();
function openForm(id=null){cbSuggestions();currentId=id;const p=id?byId(id):{name:"",ring:"",owner:"",color:"",sex:"",birth:"",father:"",mother:"",fatherId:"",motherId:"",status:"Activo"};$("#formTitle").textContent=id?"EDITAR PALOMO":"NUEVO PALOMO";$("#p-index").value=id||"";["name","ring","owner","color","sex","birth","status"].forEach(k=>$("#p-"+k).value=p[k]||"");$('#p-sport').value=p.sport||'Sin indicar';$('#p-breeder').value=p.breeder||'Sin indicar';$('#p-father-text').value=p.fatherId?'':(p.father&&p.father!=='Desconocido'?p.father:'');$('#p-mother-text').value=p.motherId?'':(p.mother&&p.mother!=='Desconocida'?p.mother:'');fillParentSelects(id);$("#p-father").value=p.fatherId||"";$("#p-mother").value=p.motherId||"";$("#deletePigeon").style.display=id?"inline-block":"none";$("#pigeonForm button[type=submit]").textContent=id?"Guardar cambios":"Guardar palomo";go("palomoForm")}
for(const role of ["father","mother"]){document.getElementById("p-"+role).addEventListener("change",e=>{if(e.target.value)document.getElementById("p-"+role+"-text").value="";});document.getElementById("p-"+role+"-text").addEventListener("input",e=>{if(e.target.value.trim())document.getElementById("p-"+role).value="";});}
$("#addPigeon").onclick=()=>openForm();$("#editPigeon").onclick=()=>openForm(currentId);
$("#pigeonForm").addEventListener("submit",e=>{e.preventDefault();const id=$("#p-index").value,old=id?byId(id):{},p={...old,id:id||makeId("p")};["name","ring","owner","color","sex","birth","status"].forEach(k=>p[k]=$("#p-"+k).value.trim());p.sport=$('#p-sport').value;p.breeder=$('#p-breeder').value;p.fatherId=$("#p-father").value;p.motherId=$("#p-mother").value;p.father=p.fatherId&&byId(p.fatherId)?byId(p.fatherId).name:($('#p-father-text').value.trim()||old.father||"Desconocido");p.mother=p.motherId&&byId(p.motherId)?byId(p.motherId).name:($('#p-mother-text').value.trim()||old.mother||"Desconocida");if(id)pigeons=pigeons.map(x=>x.id===id?p:x);else pigeons.unshift(p);save();cbSuggestions();render();openPigeon(p.id)});
$("#deletePigeon").onclick=()=>{const p=byId(currentId);if(!p)return;$("#deleteTitle").textContent=`¿Eliminar a ${p.name}?`;$("#deleteModal").classList.add("show")};$("#cancelDelete").onclick=closeModal;function closeModal(){$("#deleteModal").classList.remove("show")}$("#confirmDelete").onclick=()=>{const doomed=currentId;pigeons=pigeons.filter(p=>p.id!==doomed).map(p=>({...p,fatherId:p.fatherId===doomed?"":p.fatherId,motherId:p.motherId===doomed?"":p.motherId}));save();render();closeModal();go("palomar")};
$("#search").addEventListener("input",()=>render());
document.querySelectorAll("#palomar .filters button[data-pigeon-filter]").forEach(btn=>btn.addEventListener("click",()=>{
 document.querySelectorAll("#palomar .filters button[data-pigeon-filter]").forEach(b=>b.classList.remove("selected"));
 btn.classList.add("selected");render();
}));
CBDeporte.init();

// CRÍA
const cbAgendaTypes={lay:{icon:"🥚",label:"Primera puesta"},hatch:{icon:"🐣",label:"Eclosión"},ring:{icon:"💍",label:"Anillado"},wean:{icon:"🕊️",label:"Destete"}};
function cbAgendaTaskText(task){
 const type=cbAgendaTypes[task.kind];
 const title=task.kind==="hatch"?`Eclosión · huevo ${task.eggNumber}`:task.kind==="ring"&&task.urgent?"Anillado urgente":type.label;
 let detail=task.bird?displayPigeonName(task.bird):breedingPairLabel(task.pair,pigeons);
 if(task.bird&&task.pair)detail+=" · "+breedingPairLabel(task.pair,pigeons);
 const foster=task.clutch?.fosterPairId||task.bird?.fosterPairId;
 if(foster)detail+=" · Nodriza: "+fosterLabel(foster);
 return {title,detail,icon:type.icon};
}
function cbOpenAgendaTask(task){
 if(task.bird){openChick(task.bird.id);return;}
 if(!task.pair)return;
 if(currentPage==="pairDetail"&&currentPairId!==task.pair.id){openBreedingPath(task.pair.id,task.clutch?.id||"");}
 else{openPair(task.pair.id);if(task.clutch)openClutch(task.clutch.id);}
 if(task.kind==="lay")openClutchForm();
}
function cbAgendaTaskButton(task){
 const {title,detail,icon}=cbAgendaTaskText(task);
 const button=document.createElement("button");button.type="button";button.className="cb-agenda-task "+(task.urgent||task.remaining<0?"cb-agenda-urgent":task.alert?"cb-agenda-due":"cb-agenda-future");
 const pict=document.createElement("span");pict.className="cb-agenda-task-icon";pict.textContent=icon;pict.setAttribute("aria-hidden","true");
 const main=document.createElement("span");main.className="cb-agenda-task-main";
 const name=document.createElement("b");name.textContent=title;
 const desc=document.createElement("small");desc.textContent=detail;main.append(name,desc);
 const timing=document.createElement("span");timing.className="cb-agenda-task-date";
 const date=document.createElement("b");date.textContent=fmtDate(task.date);
 const status=document.createElement("small");status.textContent=task.remaining===0?"Hoy":task.remaining>0?`En ${task.remaining} día${task.remaining===1?"":"s"}`:task.kind==="ring"&&!task.urgent?"Pendiente":`Hace ${-task.remaining} día${task.remaining===-1?"":"s"}`;
 timing.append(date,status);button.append(pict,main,timing);
 button.onclick=()=>cbOpenAgendaTask(task);
 return button;
}
function cbRenderAgendaList(container,tasks,empty="No hay tareas de cría pendientes."){
 container.replaceChildren();
 if(!tasks.length){const message=document.createElement("div");message.className="alert-ok";message.textContent=empty;container.append(message);return;}
 for(const [label,group] of [["Pendientes de revisar",tasks.filter(t=>t.remaining<0)],["Hoy",tasks.filter(t=>t.remaining===0)],["Próximamente",tasks.filter(t=>t.remaining>0)]]){
  if(!group.length)continue;
  const section=document.createElement("section");section.className="cb-agenda-group";
  const heading=document.createElement("h4");heading.textContent=label;section.append(heading,...group.map(cbAgendaTaskButton));container.append(section);
 }
}
function cbAgendaSummary(tasks){
 const alerts=tasks.filter(t=>t.alert).length;
 return `${alerts} aviso${alerts===1?"":"s"} · ${tasks.length} tarea${tasks.length===1?"":"s"} en seguimiento`;
}
function renderBreedingAgenda(){
 const tasks=breedingTaskPlan(pairs,pigeons,breedingSettings);
 $("#cb-agenda-date").textContent=fmtDate(localDateKey())+" · "+cbAgendaSummary(tasks);
 for(const kind of Object.keys(cbAgendaTypes))$(`#cb-agenda-${kind}`).textContent=tasks.filter(t=>t.kind===kind).length;
 const kind=$("#cb-agenda-filter").value;
 cbRenderAgendaList($("#cb-agenda-list"),tasks.filter(t=>kind==="all"||t.kind===kind),"No hay tareas pendientes de este tipo.");
}
$("#cb-agenda-filter").onchange=renderBreedingAgenda;
function renderHomeBreeding() {
 const panel = $("#cb-home-today");
 if (!panel) return;
 const summary = breedingOverview(pairs, pigeons, breedingSettings);
 const totals = {
  pairs: summary.activePairs.length,
  eggs: summary.eggs,
  hatch: summary.hatching.length,
  chicks: summary.chicks.length,
  ring: summary.ringing.length,
 };
 for (const [kind, value] of Object.entries(totals)) {
  panel.querySelector(`[data-loft-count="${kind}"]`).textContent = value;
 }
 const alerts=summary.tasks.filter(t=>t.alert);
 const count=alerts.length;
 $("#cb-home-agenda-summary").textContent=cbAgendaSummary(summary.tasks);
 $("#cb-home-alert-count").textContent = count === 1 ? "1 aviso de cría" : `${count} avisos de cría`;

 const pairName = pair => breedingPairLabel(pair,pigeons);
 const visitClutch = (pair, clutch) => openBreedingPath(pair.id,clutch.id);
 const line = (label, detail, action) => {
  const button = document.createElement("button");
  const name = document.createElement("strong");
  const extra = document.createElement("small");
  button.type = "button";
  name.textContent = label;
  extra.textContent = detail;
  button.append(name, extra);
  button.addEventListener("click", action);
  return button;
 };

 const warnings = $("#cb-home-breeding-alerts");
 warnings.hidden = count === 0;
 $("#cb-home-breeding-items").replaceChildren(...alerts.map(cbAgendaTaskButton));

 const activity = $("#cb-home-diary-items");
 activity.replaceChildren(...summary.recent.slice(0, 8).map(event => {
  const date = fmtDate(event.date);
  if (event.type === "pair") return line("Pareja registrada", `${date} · ${pairName(event.pair)}`,
   () => openBreedingPath(event.pair.id));
  if (event.type === "egg") return line(`Huevo ${event.eggNumber} registrado`, `${date} · ${pairName(event.pair)}`,
   () => visitClutch(event.pair, event.clutch));
  return line(event.type === "birth" ? "Nacimiento registrado" : event.type === "wean" ? "Destete registrado" : "Anillado registrado",
   `${date} · ${displayPigeonName(event.bird)}`, () => openChick(event.bird.id));
 }));
 if (!activity.childElementCount) {
  const empty = document.createElement("p");
  empty.className = "cb-diary-empty";
  empty.textContent = "Todavía no hay actividad de cría registrada.";
  activity.append(empty);
 }
}

function breedingParentsMarkup(p){
 const firstSex=p.firstSex==="Hembra"?"♀ HEMBRA 1":"♂ MACHO", secondSex=p.firstSex==="Hembra"?"♀ HEMBRA 2":"♀ HEMBRA";
 const member=(side,label)=>{
  const bird=breedingMember(p,side,pigeons);
  return `<div><small>${label}</small><b>${cbEscape(breedingMemberLabel(bird,"Sin registrar"))}</b><small>${cbEscape([bird?.ring,bird?.color].filter(Boolean).join(" · "))}</small></div>`;
 };
 return member("male",firstSex)+"<strong>×</strong>"+member("female",secondSex);
}
function fosterLabel(id){return id?breedingPairLabel(pairById(id),pigeons):"Padres biológicos";}
function renderBreeding(){
 const active=pairs.filter(p=>p.status!=="Finalizada");
 const repro=active.filter(p=>!breedingIsFoster(p)), nurses=active.filter(breedingIsFoster), finished=pairs.filter(p=>p.status==="Finalizada");
 const summary=breedingOverview(pairs,pigeons,breedingSettings);
 $("#pairCount").textContent=summary.activePairs.length;
 $("#eggCount").textContent=summary.eggs;
 $("#chickCount").textContent=summary.chicks.length;
 $("#cb-cria-agenda-summary").textContent=cbAgendaSummary(summary.tasks);
 const alerts=summary.tasks.filter(t=>t.alert);
 const alertBox=$("#breedingAlerts");alertBox.replaceChildren();
 if(alerts.length)alertBox.append(...alerts.map(cbAgendaTaskButton));
 else{const empty=document.createElement("div");empty.className="alert-ok";empty.textContent="Sin avisos pendientes de cría.";alertBox.append(empty);}
 const nurseStates=new Map(nurses.map(n=>[n.id,breedingFosterOccupancy(n,pairs,pigeons)]));
 $("#cb-nurse-availability").hidden=!nurses.length;
 $("#cb-nurse-free").textContent=[...nurseStates.values()].filter(n=>n.available).length;
 $("#cb-nurse-busy").textContent=[...nurseStates.values()].filter(n=>n.occupied).length;
 $("#cb-nurse-rest").textContent=[...nurseStates.values()].filter(n=>!n.available&&!n.occupied).length;
 const card=p=>{
  const nurse=breedingIsFoster(p), occupancy=nurse?(nurseStates.get(p.id)||breedingFosterOccupancy(p,pairs,pigeons)):null;
  const meta=nurse?`${occupancy.pending} huevos pendientes · ${occupancy.chicks} pichones sin destetar`:`${(p.clutches||[]).length} puesta(s) registrada(s)`;
  return `<div class="breeding-pair ${nurse?"cb-nurse-pair":""}" data-pair="${cbEscape(p.id)}" tabindex="0" role="button"><div class="cb-breed-card-label">${p.reference?`<b>${cbEscape(p.reference)}</b>`:""}${nurse?`<span class="cb-nurse-occupancy ${occupancy.key}">${cbEscape(occupancy.label)}</span>`:""}</div><div class="pair-head">${breedingParentsMarkup(p)}</div><div class="pair-meta">${meta} · ${cbEscape(p.status||"Activa")}</div></div>`;
 };
 $("#cb-reproductoras-count").textContent=`${repro.length} registradas`;
 $("#cb-nodrizas-count").textContent=`${nurses.length} registradas`;
 $("#noPairs").hidden=!!repro.length;$("#noNurses").hidden=!!nurses.length;
 $("#pairList").innerHTML=repro.map(card).join("");
 $("#nursePairList").innerHTML=nurses.map(card).join("");
 $("#finishedPairSection").hidden=!finished.length;$("#finishedPairCount").textContent=finished.length;
 $("#finishedPairList").innerHTML=finished.map(card).join("");
 document.querySelectorAll("[data-pair]").forEach(x=>{x.onclick=()=>openPair(x.dataset.pair);x.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();x.click();}}});
}
let pairModes={Male:"loft",Female:"loft"},editingPairId=null,pairFormFirstSex="Macho";
function setPairMode(slot,mode){
 pairModes[slot]=mode;
 const loft=mode==="loft";
 $(`#pair${slot}Loft`).hidden=!loft;$(`#pair${slot}Manual`).hidden=loft;
 $(`#pair${slot}`).disabled=!loft;$(`#pair${slot}`).required=loft;
 for(const suffix of ["Name","Ring"])$(`#pair${slot}${suffix}`).disabled=loft;
 document.querySelectorAll(`[data-pair-source^="${slot}:"]`).forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.pairSource===slot+":"+mode)));
 $("#pairFormError").hidden=true;
}
function firstPairSex(){return $("#pairKind").value==="nodriza"&&$("#pairComposition").value==="two-females"?"Hembra":"Macho";}
function originalPairMember(slot,sex){
 const old=pairById(editingPairId),side=slot.toLowerCase(),id=old?.[side+"Id"]||"";
 if(!id)return null;
 const oldSex=side==="male"?(old.firstSex||"Macho"):"Hembra";
 if(oldSex!==sex)return null;
 return {id,bird:breedingMember(old,side,pigeons)||{name:"Ejemplar anterior",ring:"",sex}};
}
function fillPairChoices(){
 const nurse=$("#pairKind").value==="nodriza";
 $("#pairCompositionWrap").hidden=!nurse;
 if(!nurse)$("#pairComposition").value="mixed";
 const firstSex=firstPairSex();
 if(firstSex!==pairFormFirstSex){
  for(const suffix of ["","Name","Ring"])$(`#pairMale${suffix}`).value="";
  pairFormFirstSex=firstSex;
 }
 $("#pairMaleLabel").textContent=firstSex==="Hembra"?"♀ Hembra 1":"♂ Macho";
 $("#pairFemaleLabel").textContent=firstSex==="Hembra"?"♀ Hembra 2":"♀ Hembra";
 for(const [slot,sex] of [["Male",firstSex],["Female","Hembra"]]){
  const select=$(`#pair${slot}`),old=select.value;
  select.replaceChildren(new Option(`Seleccionar ${sex.toLowerCase()}`,""));
  pigeons.filter(b=>b.sex===sex&&(b.status||"Activo")==="Activo").forEach(b=>select.add(new Option(breedingMemberLabel(b,"Sin nombre",true),b.id)));
  const prior=originalPairMember(slot,sex);
  if(prior&&!Array.from(select.options).some(o=>o.value===prior.id))select.add(new Option(breedingMemberLabel(prior.bird,"Ejemplar anterior",true)+" · Actual de la pareja",prior.id));
  if(Array.from(select.options).some(o=>o.value===old))select.value=old;
 }
}
function openPairForm(kind="reproductora",pairId=null){
 const old=pairId?pairById(pairId):null;
 if(pairId&&(!old||old.replacedBy))return;
 editingPairId=old?.id||null;
 $("#newPairForm").reset();$("#pairKind").value=old?.kind||kind;$("#pairComposition").value=old?.firstSex==="Hembra"?"two-females":"mixed";
 $("#pairDate").value=old?old.date||"":localDateKey();$("#pairStatus").value=old?.status||"Activa";$("#pairReference").value=old?.reference||"";
 $("#pairFormTitle").textContent=old?"EDITAR PAREJA":"NUEVA PAREJA";
 $("#pairFormSubtitle").textContent=old?"Cambia el tipo, los ejemplares o sus datos":"Mi Palomar o registro manual";
 $("#pairFormSubmit").textContent=old?"Guardar cambios":"Crear pareja";
 const hasHistory=old&&breedingPairHasHistory(old,pairs,pigeons);
 $("#pairEditHint").hidden=!hasHistory;
 $("#pairEditHint").textContent=hasHistory?"Se conserva el historial: si cambias de ejemplar o de tipo de pareja, la anterior quedará finalizada y se creará otra pareja. Si no cambias la fecha, la nueva empezará hoy. Las puestas y los pichones continuarán vinculados a la anterior.":"";
 pairFormFirstSex=firstPairSex();fillPairChoices();
 for(const slot of ["Male","Female"]){
  const side=slot.toLowerCase(),bird=old?breedingMember(old,side,pigeons):null;
  const mode=old?(old[side+"Id"]?"loft":"manual"):(kind==="nodriza"?"manual":"loft");
  $(`#pair${slot}`).value=old?.[side+"Id"]||"";
  $(`#pair${slot}Name`).value=mode==="manual"?bird?.name||"":"";
  $(`#pair${slot}Ring`).value=mode==="manual"?bird?.ring||"":"";
  setPairMode(slot,mode);
 }
 go("pairForm");
}
$("#addPair").onclick=()=>openPairForm();$("#addBreederPair").onclick=()=>openPairForm();$("#addNursePair").onclick=()=>openPairForm("nodriza");
$("#editPairBtn").onclick=()=>{const p=pairById(currentPairId);if(p)openPairForm(p.kind||"reproductora",p.id);};
$("#pairKind").onchange=fillPairChoices;$("#pairComposition").onchange=fillPairChoices;
document.querySelectorAll("[data-pair-source]").forEach(b=>b.onclick=()=>setPairMode(...b.dataset.pairSource.split(":")));
function readPairMember(slot,sex){
 if(pairModes[slot]==="loft"){
  const id=$(`#pair${slot}`).value,b=byId(id),prior=originalPairMember(slot,sex);
  const valid=b&&b.sex===sex&&(b.status||"Activo")==="Activo";
  if(!valid&&(!prior||prior.id!==id))throw Error("Selecciona un ejemplar de Mi Palomar.");
  const bird=valid?b:prior.bird;
  return {id,manual:null,snapshot:{name:bird.name||"",ring:bird.ring||"",sex,color:bird.color||"",owner:bird.owner||""}};
 }
 const name=$(`#pair${slot}Name`).value.trim(),ring=$(`#pair${slot}Ring`).value.trim();
 if(!name&&!ring)throw Error("Indica el nombre o la anilla de ambos ejemplares.");
 return {id:"",manual:{name,ring,sex},snapshot:null};
}
$("#newPairForm").addEventListener("submit",e=>{
 e.preventDefault();
 try{
  const kind=$("#pairKind").value,firstSex=firstPairSex(),male=readPairMember("Male",firstSex),female=readPairMember("Female","Hembra");
  const normalize=r=>String(r||"").toUpperCase().replace(/[^\p{L}\p{N}]/gu,"");
  const a=normalize((male.manual||male.snapshot).ring),b=normalize((female.manual||female.snapshot).ring);
  if((male.id&&male.id===female.id)||(a&&a===b))throw Error("Los dos ejemplares deben ser distintos.");
  const draft={kind,firstSex,reference:$("#pairReference").value.trim(),maleId:male.id,femaleId:female.id,maleManual:male.manual,femaleManual:female.manual,maleSnapshot:male.snapshot,femaleSnapshot:female.snapshot,date:$("#pairDate").value,status:$("#pairStatus").value};
  if(editingPairId){
   const old=pairById(editingPairId);
   if(!old)throw Error("La pareja ya no está disponible.");
   if(breedingPairChanged(old,draft)&&breedingPairHasHistory(old,pairs,pigeons)){
    const pending=breedingEditPending(old,pairs);
    const unweaned=breedingIsFoster(old)?breedingFosterOccupancy(old,pairs,pigeons).chicks:0;
    const warning=(pending?" Hay "+pending+" huevo(s) potencialmente pendientes a cargo de la pareja anterior; seguirán vinculados a ella. Revisa su incubación.":"")+(unweaned?" También tiene "+unweaned+" pichón(es) sin destetar, que conservarán su nodriza registrada.":"");
    if(!confirm("La pareja anterior tiene historial. Se finalizará y se creará la modificada sin cambiar las puestas ni la genealogía."+warning+" ¿Continuar?"))return;
   }
   const result=breedingApplyPairEdit(pairs,pigeons,editingPairId,draft,makeId("pair"));
   editingPairId=null;save();openBreedingPath(result.pair.id);
  }else{
   pairs.unshift({id:makeId("pair"),...draft,clutches:[]});
   save();renderBreeding();goBack();
  }
 }catch(err){$("#pairFormError").textContent=err.message;$("#pairFormError").hidden=false;}
});
function openBreedingPath(id,clutchId=""){
 if(!pairById(id))return;
 navigationHistory=["inicio"];showPage("cria");openPair(id);if(clutchId)openClutch(clutchId);
}
function openPair(id){
 const p=pairById(id);if(!p)return;
 currentPairId=id;renderPairDetail();go("pairDetail");
}
function renderPairDetail(){
 const p=pairById(currentPairId);if(!p)return;
 const nurse=breedingIsFoster(p),finished=p.status==="Finalizada";
 $("#pairTitle").textContent=p.reference||breedingPairLabel(p,pigeons,false);
 $("#pairSubtitle").textContent=`${nurse?"Nodriza":"Reproductora"} · Desde ${fmtDate(p.date)} · ${p.status||"Activa"}`;
 $("#pairParents").innerHTML=breedingParentsMarkup(p);
 $("#editPairBtn").hidden=!!p.replacedBy;
 const relatedId=p.replacedBy||p.replacesPairId;
 const note=$("#pairReplacementNote");note.hidden=!relatedId;note.replaceChildren();
 if(relatedId){
  const text=document.createElement("div");
  text.textContent=p.replacedBy?"Pareja anterior · Historial conservado"+(p.replacedOn?" · "+fmtDate(p.replacedOn):"")+". Las puestas y nacimientos anteriores permanecen aquí.":"Pareja creada al modificar una anterior. Su historial anterior permanece por separado.";
  note.append(text);
  if(pairById(relatedId)){
   const btn=document.createElement("button");btn.type="button";btn.className="secondary";btn.textContent=p.replacedBy?"Ver nueva pareja ›":"Ver pareja anterior ›";btn.onclick=()=>openBreedingPath(relatedId);note.append(btn);
  }
 }

 $("#pairDetailState").hidden=finished;$("#pairDetailStatus").value=p.status==="Descanso"?"Descanso":"Activa";
 $("#newClutchBtn").hidden=nurse||finished;$("#newClutchBtn2").hidden=nurse||finished;$("#finishPairBtn").hidden=finished;
 $("#pairReproContent").hidden=nurse;$("#pairNurseContent").hidden=!nurse;
 cbRenderAgendaList($("#cb-pair-agenda-list"),breedingPairTasks(breedingTaskPlan(pairs,pigeons,breedingSettings),p.id),"Sin próximas tareas registradas para esta pareja.");
 if(nurse){
  const received=breedingFosterAssignments(pairs,p.id), counts=breedingFosterCounts(received);
  const occupancy=breedingFosterOccupancy(p,pairs,pigeons);
  $("#cb-nurse-detail-state").innerHTML=`<b><span class="cb-nurse-occupancy ${occupancy.key}">${cbEscape(occupancy.label)}</span></b><small>${occupancy.pending} huevos pendientes · ${occupancy.chicks} pichones sin destetar</small>`;
  $("#nurseEggCount").textContent=counts.eggs;$("#nursePendingCount").textContent=occupancy.pending;$("#nurseBirthCount").textContent=counts.births;
  $("#nurseReceivedList").innerHTML=received.map(({pair,clutch,index})=>`<button type="button" class="clutch-card cb-nurse-clutch" data-nurse-source="${cbEscape(pair.id)}" data-nurse-clutch="${cbEscape(clutch.id)}"><b>${cbEscape(breedingPairLabel(pair,pigeons))}</b><small>Puesta ${index+1} · ${cbEscape(fmtDate(clutch.date))} · ${breedingFosterCounts([{clutch}]).eggs} huevos · ${Number(clutch.births)||0} nacimientos</small><span>Ver puesta ›</span></button>`).join("")||'<div class="alert-ok">Todavía no tiene puestas asignadas.</div>';
  $("#nurseReceivedList").querySelectorAll("[data-nurse-source]").forEach(b=>b.onclick=()=>openBreedingPath(b.dataset.nurseSource,b.dataset.nurseClutch));
  return;
 }
 $("#clutchList").innerHTML=(p.clutches||[]).map((c,i)=>{
  const present=clutchEggs(c).filter(e=>e.date),due=present.map(incubationDue).filter(Boolean).sort()[0];
  return `<div class="clutch-card" data-clutch="${cbEscape(c.id)}"><b>Puesta ${i+1} · ${breedingFosterCounts([{clutch:c}]).eggs} huevo(s)</b><small>${present.map((e,j)=>cbEscape(`H${j+1}: ${fmtDate(e.date)} · Fecundado: ${e.fert||"Pendiente"}`)).join(" · ")}</small>${c.incubationClosedDate?`<small>Incubación cerrada: ${cbEscape(fmtDate(c.incubationClosedDate))}</small>`:due?`<small>Eclosión orientativa: ${cbEscape(fmtDate(due))}</small>`:""}${c.fosterPairId?`<small class="cb-foster-line">🥚 Incuba: ${cbEscape(fosterLabel(c.fosterPairId))}</small>`:""}</div>`;
 }).join("")||'<div class="alert-ok">Aún no hay puestas registradas.</div>';
 $("#clutchList").querySelectorAll("[data-clutch]").forEach(x=>x.onclick=()=>openClutch(x.dataset.clutch));
 const chicks=pigeons.filter(x=>x.sourcePairId===p.id);
 $("#pairChicks").innerHTML=chicks.map(c=>`<div class="chick-link" data-chick="${cbEscape(c.id)}"><b>${cbEscape(c.name||"Pichón")} · ${cbEscape(c.ring||"Sin anilla")}</b><small>Nacido ${cbEscape(fmtDate(c.birth))} · ${cbEscape(c.sex||"")}</small>${c.fosterPairId?`<small class="cb-foster-line">Nodriza: ${cbEscape(c.fosterPairLabel||fosterLabel(c.fosterPairId))}</small>`:""}${c.weanedDate?`<small>Destetado: ${cbEscape(fmtDate(c.weanedDate))}</small>`:""}</div>`).join("")||'<div class="alert-ok">Aún no hay pichones registrados.</div>';
 $("#pairChicks").querySelectorAll("[data-chick]").forEach(x=>x.onclick=()=>openChick(x.dataset.chick));
}
$("#pairDetailStatus").onchange=()=>{const p=pairById(currentPairId);if(!p||p.status==="Finalizada")return;p.status=$("#pairDetailStatus").value;save();renderBreeding();renderPairDetail();};
function fillFosterSelect(select,source,current=""){
 const active=breedingActiveFosters(pairs,source.id);
 select.replaceChildren(new Option("Con los padres biológicos",""));
 active.map(n=>({n,state:breedingFosterOccupancy(n,pairs,pigeons)})).sort((a,b)=>Number(b.state.available)-Number(a.state.available)).forEach(({n,state})=>select.add(new Option(state.label+" · "+breedingPairLabel(n,pigeons),n.id)));
 if(current&&!active.some(n=>n.id===current)){const n=pairById(current);select.add(new Option(fosterLabel(current)+" · "+(n?.status||"No disponible"),current));}
 select.value=current||"";
}
function openClutchForm(){
 const p=pairById(currentPairId);if(!p||breedingIsFoster(p)||p.status==="Finalizada")return;
 $("#clutchPairName").textContent=breedingPairLabel(p,pigeons);$("#egg1Date").value=localDateKey();$("#egg2Date").value="";$("#egg1Fert").value="Pendiente";$("#egg2Fert").value="Pendiente";
 fillFosterSelect($("#clutchFoster"),p);updatePrediction();go("clutchForm");
}
$("#newClutchBtn").onclick=openClutchForm;$("#newClutchBtn2").onclick=openClutchForm;
function updatePrediction(){
 const dates=[1,2].map(n=>incubationDue({date:$(`#egg${n}Date`).value,fert:$(`#egg${n}Fert`).value})).filter(Boolean);
 $("#hatchPrediction").textContent=dates.length?"Eclosión orientativa · "+dates.map(fmtDate).join(" y "):"Registra un huevo para ver su fecha orientativa de eclosión.";
}
for(const field of ["#egg1Date","#egg2Date","#egg1Fert","#egg2Fert"])$(field).addEventListener("change",updatePrediction);
$("#newClutchForm").addEventListener("submit",e=>{
 e.preventDefault();const p=pairById(currentPairId);if(!p||breedingIsFoster(p)||p.status==="Finalizada")return;
 const eggData=[{date:$("#egg1Date").value,fert:$("#egg1Fert").value},{date:$("#egg2Date").value,fert:$("#egg2Fert").value}];
 const c={id:makeId("cl"),date:eggData[0].date,eggData,births:0};
 try{breedingAssignFoster(pairs,p,c,$("#clutchFoster").value);}catch(err){alert(err.message);return;}
 (p.clutches||(p.clutches=[])).push(c);save();renderBreeding();renderPairDetail();goBack();
});
function renderFosterCard(p,c){
 $("#clutchFosterCard").hidden=breedingIsFoster(p);
 $("#clutchFosterNow").textContent=fosterLabel(c.fosterPairId);
 fillFosterSelect($("#clutchFosterSelect"),p,c.fosterPairId);
 $("#openFosterPairBtn").hidden=!c.fosterPairId||!pairById(c.fosterPairId);
 $("#openFosterPairBtn").onclick=()=>openBreedingPath(c.fosterPairId);
 $("#clutchFosterSelect").disabled=Number(c.births)>0||!!c.incubationClosedDate;$("#saveFosterBtn").hidden=Number(c.births)>0||!!c.incubationClosedDate;
 $("#clutchFosterMessage").textContent=c.incubationClosedDate?"Incubación cerrada. Reábrela si necesitas registrar o trasladar huevos.":Number(c.births)>0?"Puesta con nacimientos registrados: se conserva la pareja incubadora.":breedingActiveFosters(pairs,p.id).length?"El traslado conserva las fechas, los huevos y sus padres biológicos.":"Puedes crear una pareja nodriza desde Cría para asignarla aquí.";
 const history=Array.isArray(c.fosterHistory)?c.fosterHistory:[];
 $("#clutchFosterHistory").innerHTML=history.length?`<details><summary>Historial de traslados (${history.length})</summary>${history.map(h=>`<small>${cbEscape(fmtDate(h.date))} · ${cbEscape(fosterLabel(h.from))} → ${cbEscape(fosterLabel(h.to))}</small>`).join("")}</details>`:"";
 $("#saveFosterBtn").onclick=()=>{
  try{
   const changed=breedingAssignFoster(pairs,p,c,$("#clutchFosterSelect").value);
   if(changed){save();renderBreeding();openClutch(c.id);}
   $("#clutchFosterMessage").textContent=changed?"Asignación guardada.":"La puesta ya está asignada a esa pareja.";
  }catch(err){$("#clutchFosterMessage").textContent=err.message;}
 };
}
function openClutch(id){
 const p=pairById(currentPairId),c=p?.clutches?.find(x=>x.id===id);if(!c)return;
 currentClutchId=id;
 const eggs=clutchEggs(c),present=eggs.filter(e=>e.date),base=present[0]?.date||c.date,due=present.map(incubationDue).filter(Boolean).sort()[0];
 $("#clutchDetailSub").textContent=`Primer huevo ${fmtDate(base)} · ${breedingPairLabel(p,pigeons)}`;
 $("#clutchInfo").innerHTML=`<h3>PUESTA</h3><div class="detail-grid"><div><small>Huevos registrados</small><b>${breedingFosterCounts([{clutch:c}]).eggs}</b></div><div><small>Eclosión orientativa</small><b>${due?cbEscape(fmtDate(due)):"Sin calcular"}</b></div><div><small>Nacimientos registrados</small><b>${Number(c.births)||0}</b></div></div>`;
 renderFosterCard(p,c);
 const closed=!!c.incubationClosedDate;
 $("#cb-incubation-status").textContent=closed?"Cerrada el "+fmtDate(c.incubationClosedDate):"Abierta · "+breedingFosterCounts([{clutch:c}]).pending+" huevo(s) potencialmente pendientes.";
 $("#cb-incubation-toggle").textContent=closed?"Reabrir incubación":"Cerrar incubación";
 $("#cb-incubation-toggle").onclick=()=>{
  if(!closed&&!confirm("¿Ya no quedan huevos que incubar en esta puesta? Se conservarán todas las fechas, la fecundación y los nacimientos."))return;
  if(closed)delete c.incubationClosedDate;else c.incubationClosedDate=localDateKey();
  save();renderBreeding();openClutch(id);
 };
 $("#registerBirthBtn").hidden=closed;
 $("#eggList").innerHTML=eggs.map((e,i)=>e.date?`<div class="egg-card"><b>🥚 Huevo ${i+1}</b><small>Fecha: ${cbEscape(fmtDate(e.date))}</small><small>Fecundado: <strong>${cbEscape(e.fert||"Pendiente")}</strong></small><div class="fert-actions"><button data-fert="${i}:Sí">Sí</button><button data-fert="${i}:No">No</button><button data-fert="${i}:Pendiente">Pendiente</button></div></div>`:"").join("")||'<div class="alert-ok">No hay huevos registrados.</div>';
 $("#eggList").querySelectorAll("[data-fert]").forEach(b=>b.onclick=()=>{const [i,val]=b.dataset.fert.split(":");c.eggData=c.eggData||eggs;c.eggData[+i].fert=val;save();openClutch(id)});
 go("clutchDetail");
}
$("#registerBirthBtn").onclick=()=>{
 const p=pairById(currentPairId),c=p?.clutches?.find(x=>x.id===currentClutchId);if(!c||c.incubationClosedDate)return;
 $("#birthDate").value=localDateKey();$("#birthSex").value="Sin determinar";$("#birthName").value="";$("#birthColor").value="";$("#birthRing").value="";
 $("#birthFosterInfo").hidden=!c.fosterPairId;$("#birthFosterInfo").textContent="Incubado por: "+fosterLabel(c.fosterPairId);
 go("birthForm");
};
$("#newBirthForm").addEventListener("submit",e=>{
 e.preventDefault();
 const pair=pairById(currentPairId),c=pair?.clutches?.find(x=>x.id===currentClutchId);if(!c||c.incubationClosedDate)return;
 const male=breedingMember(pair,"male",pigeons),female=breedingMember(pair,"female",pigeons);
 const chick={id:makeId("p"),name:$("#birthName").value.trim()||"Pichón",ring:$("#birthRing").value.trim(),owner:male?.owner||female?.owner||"",color:$("#birthColor").value.trim(),sex:$("#birthSex").value,birth:$("#birthDate").value,father:breedingMemberLabel(male,"Desconocido",!pair.maleId),mother:breedingMemberLabel(female,"Desconocida",!pair.femaleId),fatherId:pair.maleId||"",motherId:pair.femaleId||"",status:"Activo",ringDate:"",breedingStage:$("#birthRing").value.trim()?"Anillado":"Pichón en nido",source:"breeding",sourcePairId:pair.id,sourceClutchId:c.id,fosterPairId:c.fosterPairId||"",fosterPairLabel:c.fosterPairId?fosterLabel(c.fosterPairId):""};
 pigeons.unshift(chick);c.births=(Number(c.births)||0)+1;save();render();renderBreeding();
 goBack();openClutch(c.id);openChick(chick.id);
});
$("#finishPairBtn").onclick=()=>{
 const p=pairById(currentPairId);if(!p)return;
 const occupancy=breedingIsFoster(p)?breedingFosterOccupancy(p,pairs,pigeons):null;
 if(confirm("¿Finalizar esta pareja de cría? Su historial se conservará."+(occupancy?.occupied?" Todavía tiene huevos pendientes o pichones sin destetar; seguirán vinculados a ella.":""))){p.status="Finalizada";save();renderBreeding();navigationHistory=["inicio"];showPage("cria");}
};

function ringingState(p){
 const a=ageDays(p.birth);
 if(p.ring)return{cls:"ring-ok",icon:"✓",title:"Anillado",text:`Anillado ${p.ringDate?fmtDate(p.ringDate):""}`};
 if(a===null)return{cls:"ring-normal",icon:"🐣",title:"Pichón en seguimiento",text:"Edad sin calcular"};
 if(a<breedingSettings.ringStartDay)return{cls:"ring-normal",icon:"🐣",title:"Pichón en nido",text:`${a} día${a===1?"":"s"} · aún no entra en aviso de anillado`};
 if(a===breedingSettings.ringStartDay)return{cls:"ring-soon",icon:"💍",title:"Próximo a anillar",text:`Día ${a} · comienza el periodo configurado de anillado`};
 if(a<breedingSettings.ringCriticalDay)return{cls:"ring-recommended",icon:"💍",title:"Anillado recomendado",text:`Día ${a} · pendiente de anillar`};
 if(a===breedingSettings.ringCriticalDay)return{cls:"ring-critical",icon:"⚠️",title:"ANILLADO URGENTE",text:`Día ${a} · el tamaño del pichón puede dificultar el anillado`};
 return{cls:"ring-critical",icon:"⚠️",title:"REVISAR ANILLADO",text:`Día ${a} · supera el límite crítico configurado (${breedingSettings.ringCriticalDay})`};
}
function openChick(id){
 currentChickId=id;const p=byId(id);if(!p)return;
 const st=ringingState(p),a=ageDays(p.birth);
 $("#chickDetailSub").textContent=`${parentName(p,"father")} × ${parentName(p,"mother")} · ${a===null?"Edad sin calcular":a+" días"}`;
 $("#chickStatusCard").innerHTML=`<h3>${cbEscape(p.name||"Pichón")}</h3><div class="detail-grid"><div><small>Nacimiento</small><b>${cbEscape(fmtDate(p.birth))}</b></div><div><small>Padre</small><b>${cbEscape(parentDisplay(p,"father"))}</b></div><div><small>Madre</small><b>${cbEscape(parentDisplay(p,"mother"))}</b></div><div><small>Anilla</small><b>${cbEscape(p.ring||"Pendiente")}</b></div>${p.fosterPairId?`<div><small>Pareja nodriza</small><b>${cbEscape(p.fosterPairLabel||fosterLabel(p.fosterPairId))}</b></div>`:""}</div>`;
 $("#ringingAlertBox").innerHTML=`<div class="ring-status ${st.cls}"><span>${st.icon}</span><div><b>${st.title}</b><small>${st.text}</small></div></div>`;
 const due=breedingDatePlus(p.birth,35),today=localDateKey(),weaned=!!p.weanedDate;
 $("#cb-weaning-card").hidden=!breedingIsChick(p);
 $("#cb-weaning-status").textContent=weaned?"Destetado el "+fmtDate(p.weanedDate):due?(due<=today?"Ha llegado la fecha orientativa de destete: ":"Destete previsto a partir del ")+fmtDate(due):"Registra la fecha de nacimiento para calcular el destete.";
 $("#cb-weaning-form").hidden=weaned||!due||due>today;
 $("#cb-weaning-date").min=due;$("#cb-weaning-date").max=today;$("#cb-weaning-date").value=today;
 $("#cb-weaning-undo").hidden=!weaned;$("#cb-weaning-message").textContent="";
 $("#cb-weaning-save").onclick=()=>{
  try{const date=$("#cb-weaning-date").value;if(!date)throw Error("Selecciona la fecha del destete.");breedingSetWeaned(p,date);save();renderBreeding();openChick(id);$("#cb-weaning-message").textContent="Destete registrado.";}
  catch(err){$("#cb-weaning-message").textContent=err.message;}
 };
 $("#cb-weaning-undo").onclick=()=>{if(confirm("¿Anular el destete y volver a incluir al pichón en seguimiento?")){breedingSetWeaned(p,"");save();renderBreeding();openChick(id);}};
 $("#ringChickBtn").style.display=p.ring?"none":"inline-block";
 $("#openChickPigeonBtn").style.display=p.ring?"inline-block":"none";
 go("chickDetail");
}
$("#ringChickBtn").onclick=()=>{
 const p=byId(currentChickId);if(!p)return;
 $("#ringFormSub").textContent=`${parentName(p,"father")} × ${parentName(p,"mother")} · nacido ${fmtDate(p.birth)}`;
 $("#ringNumber").value=p.ring||"";$("#ringDate").value=localDateKey();$("#ringName").value=p.name==="Pichón"?"":(p.name||"");$("#ringColor").value=p.color||"";$("#ringSex").value=p.sex||"Sin determinar";go("ringForm");
};
$("#ringFormData").addEventListener("submit",e=>{
 e.preventDefault();const p=byId(currentChickId);if(!p)return;
 p.ring=$("#ringNumber").value.trim();p.ringDate=$("#ringDate").value;p.name=$("#ringName").value.trim()||p.name||"Pichón";p.color=$("#ringColor").value.trim();p.sex=$("#ringSex").value;p.breedingStage="Anillado";
 save();render();renderBreeding();goBack();openChick(p.id);
});
$("#openChickPigeonBtn").onclick=()=>openPigeon(currentChickId);

// OBSERVACIONES
function openObservations(){
 const p=byId(currentId); if(!p)return;
 $("#obsPigeonName").textContent=`OBSERVACIONES · ${p.name||"Sin nombre"}`;
 $("#observationText").value=p.observations||"";
 renderTraitChips(); go("observations");
}
function renderTraitChips(){
 const p=byId(currentId); if(!p)return;
 const traits=[...new Set([...defaultTraits,...(p.customTraits||[]),...(p.traits||[])])];
 const selected=new Set(p.traits||[]);
 $("#traitChips").innerHTML=traits.map((t,i)=>`<button type="button" class="trait-chip ${selected.has(t)?"selected":""}" data-trait-index="${i}">${t}</button>`).join("");
 [...document.querySelectorAll("#traitChips .trait-chip")].forEach((b,i)=>b.onclick=()=>b.classList.toggle("selected"));
}
$("#observationsTab").onclick=openObservations;
$("#addTraitBtn").onclick=()=>{
 const value=$("#customTrait").value.trim(),p=byId(currentId); if(!value||!p)return;
 p.customTraits=[...new Set([...(p.customTraits||[]),value])];
 p.traits=[...new Set([...(p.traits||[]),value])];
 $("#customTrait").value=""; save(); renderTraitChips();
};
$("#saveObservations").onclick=()=>{
 const p=byId(currentId); if(!p)return;
 const all=[...new Set([...defaultTraits,...(p.customTraits||[]),...(p.traits||[])])];
 p.observations=$("#observationText").value.trim();
 p.traits=[...document.querySelectorAll("#traitChips .trait-chip.selected")].map(b=>all[Number(b.dataset.traitIndex)]);
 save(); openPigeon(currentId);
};



// SALUD · GUÍA DE ENFERMEDADES
const diseases=[
 {id:"coccidiosis",name:"Coccidiosis",type:"Protozoos",agent:"Eimeria spp.",transmission:"Fecal-oral · ingestión de ooquistes esporulados",organ:"Intestino",susceptible:"Especialmente jóvenes; también adultos según carga e inmunidad",carriers:"Sí · pueden existir infecciones subclínicas",feces:"Orientan, pero no confirman",home:"Sí · flotación fecal / microscopía / McMaster",sample:"Heces frescas",method:"Flotación fecal y recuento; correlacionar con clínica",target:"Ooquistes de coccidios",quant:"Sí · ooquistes por gramo (OPG)",exact:"Morfología/esporulación y técnicas de laboratorio si se requiere especie",signs:"Diarrea o heces alteradas, pérdida de peso, apatía y caída de rendimiento. La presencia de ooquistes por sí sola no demuestra que sean la causa del cuadro.",diagnosis:"La microscopía fecal permite detectar ooquistes. La cantidad debe interpretarse junto con signos, edad, manejo y evolución.",warning:"No tratar una cifra aislada como diagnóstico clínico. Una infección subclínica puede coexistir con otra causa de bajo rendimiento."},
 {id:"tricomoniasis",name:"Tricomoniasis",type:"Protozoos",agent:"Trichomonas gallinae / T. stableri",transmission:"Contacto directo, leche de buche y agua/alimento contaminados",organ:"Boca · faringe · esófago · buche; ocasionalmente otros órganos",susceptible:"Pichones y aves expuestas a cepas virulentas",carriers:"Sí",feces:"No",home:"Sí · muestra fresca observada rápidamente al microscopio",sample:"Moco/material de garganta o lesión",method:"Preparación en fresco; PCR/cultivo para confirmación o tipado",target:"Tricomonas móviles",quant:"No de rutina",exact:"PCR permite caracterización genética",signs:"Pérdida de peso, dificultad para tragar, regurgitación y lesiones caseosas blanco-amarillentas; puede existir infección sin lesiones llamativas.",diagnosis:"La confirmación práctica se basa en visualizar tricomonas móviles en una muestra fresca. Las lesiones por sí solas no son patognomónicas.",warning:"La muestra debe ser fresca; un negativo mal tomado o examinado tarde no descarta por sí solo la infección."},
 {id:"salmonelosis",name:"Salmonelosis",type:"Bacterianas",agent:"Salmonella enterica (serovares diversos)",transmission:"Principalmente fecal-oral; contaminación ambiental, agua y alimento",organ:"Intestino · sistémico; articulaciones y otros órganos en cuadros invasivos",susceptible:"Jóvenes, debilitados y situaciones de estrés",carriers:"Sí",feces:"No · pueden orientar",home:"No para confirmación fiable",sample:"Heces/hisopos o tejidos según cuadro",method:"Cultivo bacteriano y/o PCR",target:"Salmonella spp.",quant:"No suele ser el objetivo principal",exact:"Cultivo + identificación/serotipado o PCR",signs:"Cuadro variable: apatía, adelgazamiento, alteraciones digestivas y, en formas sistémicas, signos articulares o neurológicos.",diagnosis:"La sospecha clínica debe confirmarse mediante laboratorio. La excreción puede ser intermitente, por lo que el diseño del muestreo importa.",warning:"Importante en colectividades y concursos. Evitar conclusiones únicamente por el aspecto de las heces."},
 {id:"ecoli",name:"E. coli / Colibacilosis",type:"Bacterianas",agent:"Escherichia coli · cepas oportunistas o patógenas",transmission:"Fecal-oral y contaminación ambiental",organ:"Intestino; puede hacerse sistémica",susceptible:"Especialmente jóvenes, inmunodeprimidos o con daño intestinal previo",carriers:"Sí · E. coli también forma parte de la microbiota",feces:"No",home:"No permite distinguir cepa comensal de patógena",sample:"Heces, contenido intestinal o tejidos según cuadro",method:"Cultivo + identificación; antibiograma; PCR de factores de virulencia cuando proceda",target:"E. coli y, si procede, marcadores de virulencia",quant:"Según objetivo",exact:"Requiere caracterización adicional",signs:"Diarrea, apatía, adelgazamiento y enfermedad sistémica en cuadros graves. Puede actuar como complicación secundaria de daño intestinal.",diagnosis:"Aislar E. coli no basta por sí solo para demostrar causalidad, porque puede estar presente en aves sanas. Hay que interpretar localización, carga, lesiones y contexto.",warning:"Este punto será importante para el futuro módulo Adeno-Coli: asociación no equivale automáticamente a causalidad primaria."},
 {id:"micoplasmosis",name:"Micoplasmosis",type:"Bacterianas",agent:"Mycoplasma spp.",transmission:"Contacto estrecho y secreciones respiratorias; posible transmisión vertical según especie",organ:"Aparato respiratorio",susceptible:"Aves sometidas a estrés, hacinamiento o coinfecciones",carriers:"Sí",feces:"No",home:"No",sample:"Hisopos respiratorios/choanales según protocolo",method:"PCR y técnicas de laboratorio",target:"ADN de Mycoplasma",quant:"Posible con qPCR",exact:"PCR específica/cultivo especializado",signs:"Estornudos, secreción, respiración ruidosa, menor tolerancia al esfuerzo y caída del rendimiento; puede complicarse con otros agentes.",diagnosis:"Los signos respiratorios son inespecíficos. La confirmación requiere pruebas dirigidas y valoración de coinfecciones.",warning:"No atribuir todo cuadro respiratorio a Mycoplasma sin diferenciar clamidiosis y otros procesos."},
 {id:"clamidiosis",name:"Ornitosis / Clamidiosis",type:"Bacterianas",agent:"Chlamydia psittaci (y otras Chlamydiaceae en el diferencial)",transmission:"Secreciones respiratorias y material fecal contaminado",organ:"Respiratorio · sistémico",susceptible:"Variable; pueden existir aves infectadas sin signos",carriers:"Sí",feces:"No",home:"No para confirmación",sample:"Hisopos conjuntival, coanal y cloacal combinados según caso",method:"PCR ± serología; cultivo en laboratorio especializado",target:"ADN de Chlamydiaceae/C. psittaci",quant:"Según ensayo",exact:"PCR específica y contexto diagnóstico",signs:"Desde ausencia de signos hasta anorexia, disnea, secreciones y heces verdosas. La presentación es variable.",diagnosis:"La PCR es una herramienta principal, pero debe interpretarse con clínica y muestreo adecuado; la serología aislada no demuestra necesariamente infección activa.",warning:"ZOONOSIS: C. psittaci puede infectar a personas. Ante sospecha, extremar precauciones y consultar a un veterinario/médico según corresponda.",zoonosis:true},
 {id:"pmv",name:"Paramixovirus (PMV-1)",type:"Víricas",agent:"Avian orthoavulavirus 1 (PMV-1 / APMV-1)",transmission:"Contacto con secreciones y excreciones contaminadas",organ:"Neurológico · digestivo · renal; variable según cepa",susceptible:"No vacunados y aves susceptibles",carriers:"La excreción y persistencia dependen del cuadro",feces:"No",home:"No",sample:"Hisopos orofaríngeos/cloacales o tejidos",method:"RT-PCR y aislamiento/confirmación de laboratorio",target:"ARN viral",quant:"Posible con RT-qPCR",exact:"Caracterización molecular en laboratorio",signs:"Poliuria/heces muy acuosas, alteraciones neurológicas, tortícolis, incoordinación y dificultad para comer o beber; la expresión clínica es variable.",diagnosis:"Los signos neurológicos orientan pero tienen diferenciales. La confirmación es laboratorial.",warning:"La vacunación y la bioseguridad son pilares preventivos. La ficha completa separará inmunidad, vacunación y recuperación clínica."},
 {id:"viruela",name:"Viruela (Pigota)",type:"Víricas",agent:"Avipoxvirus",transmission:"Contacto con lesiones/costras y vectores mecánicos como mosquitos",organ:"Piel y mucosas según forma",susceptible:"Aves sin inmunidad; riesgo ligado a exposición a vectores",carriers:"Persistencia ambiental en costras contaminadas",feces:"No",home:"Inspección orienta; no confirmación etiológica",sample:"Lesión/costra o biopsia",method:"Histopatología y/o PCR",target:"Lesiones compatibles / ADN viral",quant:"No de rutina",exact:"PCR/histopatología",signs:"Nódulos y costras en zonas sin pluma en la forma cutánea; la forma diftérica afecta mucosas y puede comprometer alimentación o respiración.",diagnosis:"Las lesiones pueden ser muy características, pero la confirmación etiológica se realiza con laboratorio cuando es necesaria.",warning:"No arrancar costras de forma traumática. Valorar infecciones secundarias y afectación de mucosas."},
 {id:"circovirus",name:"Circovirus",type:"Víricas",agent:"Pigeon circovirus (PiCV)",transmission:"Probable vía fecal-oral y exposición ambiental",organ:"Sistema inmunitario · tejidos linfoides",susceptible:"Principalmente jóvenes",carriers:"Sí / infecciones subclínicas posibles",feces:"No",home:"No",sample:"Tejidos, sangre o hisopos según protocolo",method:"PCR + histopatología cuando proceda",target:"ADN de PiCV",quant:"Posible mediante qPCR",exact:"PCR/secuenciación",signs:"Cuadros inespecíficos en jóvenes: pérdida de condición, apatía y mayor susceptibilidad a coinfecciones.",diagnosis:"Un PCR positivo debe interpretarse con lesiones, edad y clínica; detectar el virus no siempre explica por sí solo todos los signos.",warning:"Especialmente importante separar infección detectada de enfermedad atribuible al virus."},
 {id:"rotavirus",name:"Rotavirus",type:"Víricas",agent:"Rotavirus de palomas (incluidos rotavirus A según cepa)",transmission:"Fecal-oral",organ:"Digestivo · posible afectación sistémica según cepa/cuadro",susceptible:"Jóvenes especialmente; adultos también pueden afectarse",carriers:"Posible",feces:"No",home:"No",sample:"Heces/tejidos según fase",method:"RT-PCR/PCR específica y estudio de lesiones",target:"Genoma viral",quant:"Posible con técnicas cuantitativas",exact:"Tipado/secuenciación",signs:"Apatía, vómitos/regurgitación, pérdida de peso, plumaje erizado y heces verdes o acuosas; la gravedad es variable.",diagnosis:"Los signos se solapan con adenovirus y procesos bacterianos. La confirmación requiere laboratorio.",warning:"La velocidad de evolución puede orientar en el palomar, pero no debe usarse sola para distinguir Rota de Adeno."},
 {id:"adenovirus",name:"Adenovirus",type:"Víricas",agent:"Adenovirus aviares asociados a distintos síndromes",transmission:"Horizontal y, para algunos adenovirus, posible vertical",organ:"Digestivo · hígado y otros tejidos según virus/síndrome",susceptible:"Jóvenes con frecuencia; adultos no quedan excluidos",carriers:"Posible",feces:"No",home:"No",sample:"Heces, hisopos o tejidos según cuadro",method:"PCR + histopatología/necropsia según caso",target:"ADN viral y lesiones compatibles",quant:"Posible con qPCR",exact:"PCR/secuenciación",signs:"Apatía, vómitos, pérdida rápida de condición, plumaje erizado y heces verdes; pueden aparecer coinfecciones bacterianas.",diagnosis:"Debe diferenciarse de rotavirus, E. coli y otros procesos entéricos/sistémicos mediante laboratorio y contexto clínico.",warning:"La futura ficha Adeno-Coli distinguirá claramente virus primario, daño intestinal y posible sobrecrecimiento/invasión secundaria por E. coli."}
];
let currentDiseaseType="Todas";
function renderDiseases(){
 const q=(document.querySelector("#healthSearch")?.value||"").toLowerCase();
 const list=diseases.filter(d=>(currentDiseaseType==="Todas"||d.type===currentDiseaseType)&&Object.values(d).join(" ").toLowerCase().includes(q));
 $("#diseaseList").innerHTML=list.map(d=>`<div class="disease-card" data-disease="${d.id}"><div><b>${d.name}</b><small>${d.agent}</small><small>Órgano principal: ${d.organ}</small></div><span class="disease-type">${d.type}</span></div>`).join("")||'<div class="empty-state"><b>Sin resultados</b><small>Prueba con otro término.</small></div>';
 document.querySelectorAll("[data-disease]").forEach(c=>c.onclick=()=>openDisease(c.dataset.disease));
}
function healthIcon(kind){
 const icons={
  transmission:`<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M14 25c8-8 17-8 25 0M25 17l14 8-9 13"/><circle cx="15" cy="42" r="7"/><circle cx="48" cy="42" r="7"/></svg>`,
  young:`<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="31" cy="25" r="12"/><path d="M22 38c-7 6-7 15 2 18h18c7-5 5-15-2-19M43 22l10 4-10 4"/></svg>`,
  carrier:`<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M12 42c8-19 30-24 40-7-4 15-20 20-40 7Z"/><circle cx="42" cy="31" r="2"/><path d="M49 34l8 3-8 3"/></svg>`,
  feces:`<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M18 48c0-7 7-9 11-9-2-7 3-12 8-12 6 0 10 5 8 11 7 1 10 5 9 10H18Z"/><path d="M24 54h26"/></svg>`,
  microscope:`<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M25 10h13v8H25zM29 18l-5 18M36 18l-5 19M19 38c1 10 8 15 18 15h13M38 45h12v8M14 56h42"/></svg>`,
  sample:`<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M22 9h20M26 9v13L17 49c-1 4 2 7 6 7h18c4 0 7-3 6-7L38 22V9"/><path d="M22 41h21"/></svg>`,
  quantify:`<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M11 52h44M16 47V31h8v16M29 47V21h8v26M42 47V12h8v35"/></svg>`,
  exact:`<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="29" cy="29" r="17"/><path d="M42 42l12 12M21 29h16M29 21v16"/></svg>`,
  symptoms:`<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M13 43c7-20 30-26 40-7-4 15-21 20-40 7Z"/><circle cx="42" cy="32" r="2"/><path d="M50 35l7 3-7 3M23 48l-3 8M35 48l2 8"/></svg>`,
  diagnosis:`<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="28" cy="27" r="16"/><path d="M40 39l14 14M20 27h16M28 19v16"/></svg>`
 };
 return icons[kind]||icons.exact;
}
function renderCoccidiosisMaster(d){
 const ico=(k)=>healthIcon(k);
 return `<article class="poster-health">
  <header class="poster-head">
   
   <div class="poster-title-row">
    <div class="poster-title"><h2>COCCIDIOSIS</h2><p>Eimeria spp.</p></div>
   </div>
  </header>
  <section class="poster-quick">
   <div><span class="poster-qicon">${ico("exact")}</span><p><b>TIPO</b>${d.type}</p></div>
   <div><span class="poster-qicon intestine">${ico("sample")}</span><p><b>ÓRGANO PRINCIPAL</b>${d.organ}</p></div>
   <div><span class="poster-qphoto"><img src="https://upload.wikimedia.org/wikipedia/commons/5/50/Piskl%C4%99_go%C5%82%C4%99bia_miejskiego_5_dni_po_wykluciu.jpg" alt="Pichón de palomo"></span><p><b>AFECTA MÁS A</b>${d.susceptible}</p></div>
  </section>
  <section class="poster-feature">
   <div class="poster-what">
    <h3><span>${ico("exact")}</span> ¿QUÉ ES?</h3>
    <p>Enfermedad intestinal causada por protozoos del género <i>Eimeria</i>. Los parásitos se multiplican en el intestino y, cuando la carga es elevada, pueden alterar la digestión, la absorción de nutrientes y la condición del palomo.</p>
   </div>
   <div class="poster-cocci-process">
  <h4>¿QUÉ OCURRE?</h4>
  <div class="process-step"><b>1</b><span>Ooquistes de <i>Eimeria</i></span></div>
  <i class="process-arrow">↓</i>
  <div class="process-step"><b>2</b><span>Invasión del epitelio intestinal</span></div>
  <i class="process-arrow">↓</i>
  <div class="process-step"><b>3</b><span>Multiplicación y lesión de vellosidades</span></div>
  <i class="process-arrow">↓</i>
  <div class="process-step final"><b>4</b><span>Inflamación y peor absorción</span></div>
</div>
   <div class="poster-organ-box real-intestine"><h3>INTESTINO</h3>
<img src="https://commons.wikimedia.org/wiki/Special:Redirect/file/PigeonAnatomy_cropped_1.png" alt="Ilustración anatómica de las vísceras de una paloma, con su sistema digestivo" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.style.display='block'">
<div class="intestine-fallback" style="display:none">Fotografía anatómica no disponible en este dispositivo. El intestino es donde <i>Eimeria</i> se multiplica y puede lesionar el epitelio intestinal.</div>
<small>ILUSTRACIÓN ANATÓMICA DE PALOMA · SHIPLEY (1901), DOMINIO PÚBLICO</small><b>Órgano principal</b><span>${d.organ}</span></div>
  </section>
  <section class="poster-three">
   <div class="poster-panel green"><h3>${ico("transmission")} TRANSMISIÓN</h3><p>${d.transmission}</p></div>
   <div class="poster-panel rust"><h3>${ico("symptoms")} SÍNTOMAS</h3><p>${d.signs}</p></div>
   <div class="poster-panel brown"><h3>${ico("feces")} HECES</h3><div class="feces-visual">${ico("feces")}</div><p>${d.feces}</p></div>
  </section>
  <section class="poster-two">
   <div class="poster-panel blue"><h3>${ico("diagnosis")} DIAGNÓSTICO</h3><img class="panel-photo microscope-photo" src="https://images.unsplash.com/photo-1727091506038-5451111dc2fb?auto=format&fit=crop&w=900&q=80" alt="Microscopio de laboratorio"><p>${d.diagnosis}</p></div>
   <div class="poster-panel teal"><h3>${ico("microscope")} MICROSCOPÍA</h3><img class="panel-photo micro-photo" src="https://www.frontiersin.org/files/Articles/1392238/xml-images/fvets-11-1392238-g001.webp" alt="Ooquiste de Eimeria labbeana-like al microscopio"><p>${d.target}. ${d.quant}</p></div>
  </section>
  <section class="poster-two lower">
   <div class="poster-panel green"><h3>${ico("sample")} DETECCIÓN / MUESTRA</h3><p><b>${d.sample}</b><br>${d.method}<br>${d.home}</p></div>
   <div class="poster-panel amber"><h3><span class="bang">!</span> IMPORTANTE</h3><p>${d.warning}</p></div>
  </section>
  <section class="poster-performance"><h3>${ico("quantify")} IMPACTO EN EL RENDIMIENTO</h3><p>Una carga elevada puede reducir el aprovechamiento del alimento, retrasar el crecimiento de los pichones y deteriorar la condición física. La importancia real depende de la carga parasitaria y del estado general del palomo.</p></section>
  <footer class="poster-note">FICHA ORIENTATIVA · COLOMBICULTURA DEPORTIVA · LA CONFIRMACIÓN PUEDE REQUERIR DIAGNÓSTICO VETERINARIO</footer>
 </article>`;
}
function renderDiseaseMaster(d){
 const ico=k=>healthIcon(k);
 const safe=s=>String(s??"No especificado");
 const fact=(title,value)=>`<div class="disease-master-fact"><b>${title}</b><p>${safe(value)}</p></div>`;
 return `<article class="poster-health disease-master">
 <header class="poster-head">
 <div class="poster-title-row"><div class="poster-title"><h2>${safe(d.name).toUpperCase()}</h2><p>${safe(d.agent)}</p></div></div></header>
 <section class="poster-quick">
 <div><span class="poster-qicon">${ico("exact")}</span><p><b>TIPO</b>${safe(d.type)}</p></div>
 <div><span class="poster-qicon">${ico("sample")}</span><p><b>ÓRGANO PRINCIPAL</b>${safe(d.organ)}</p></div>
 <div><span class="poster-qicon">${ico("young")}</span><p><b>AFECTA MÁS A</b>${safe(d.susceptible)}</p></div></section>
 ${d.zoonosis?'<div class="sheet-alert"><b>⚠ ZOONOSIS</b><span>Puede afectar a personas. Consultar a un veterinario y adoptar medidas de protección.</span></div>':''}
 <section class="disease-master-intro"><h3>¿QUÉ DEBEMOS SABER?</h3><p>${safe(d.signs)}</p></section>
 <section class="poster-three">
 <div class="poster-panel green"><h3>${ico("transmission")} TRANSMISIÓN</h3><p>${safe(d.transmission)}</p></div>
 <div class="poster-panel rust"><h3>${ico("symptoms")} SIGNOS Y SÍNTOMAS</h3><p>${safe(d.signs)}</p></div>
 <div class="poster-panel brown"><h3>${ico("feces")} HECES</h3><p>${safe(d.feces)}</p></div></section>
 <section class="poster-two">
 <div class="poster-panel blue"><h3>${ico("diagnosis")} DIAGNÓSTICO</h3><p>${safe(d.diagnosis)}</p></div>
 <div class="poster-panel teal"><h3>${ico("microscope")} DETECCIÓN</h3><p>${safe(d.method)}</p><p>${safe(d.target)}</p></div></section>
 <section class="poster-two lower">
 <div class="poster-panel green"><h3>${ico("sample")} MUESTRA Y CONFIRMACIÓN</h3><p><b>Muestra:</b> ${safe(d.sample)}</p><p><b>Detección doméstica:</b> ${safe(d.home)}</p><p><b>Identificación exacta:</b> ${safe(d.exact)}</p></div>
 <div class="poster-panel amber"><h3><span class="bang">!</span> IMPORTANTE</h3><p>${safe(d.warning)}</p></div></section>
 ${d.id==='trichomoniasis'?`<section class="disease-visual-section"><h3>IMAGEN REAL · MICROSCOPÍA</h3><figure><img src="https://commons.wikimedia.org/wiki/Special:Redirect/file/Scanning_electronmicrograph_of_Trichomonas_gallinae.jpg" loading="lazy" alt="Micrografía electrónica de Trichomonas gallinae" onerror="this.closest('figure').style.display='none';this.closest('section').querySelector('.visual-unavailable').hidden=false"><figcaption><i>Trichomonas gallinae</i>, micrografía electrónica de un aislado de ave silvestre (no de palomo). Fuente: Robinson y colaboradores, PLOS ONE (2010), CC BY-SA 4.0. Imagen del parásito, no diagnóstico por fotografía.</figcaption></figure><p class="visual-unavailable" hidden>La imagen no está disponible con esta conexión. Puedes consultar la fuente en Wikimedia Commons.</p></section>`:''}
 <section class="poster-two lower disease-carriers-quant"><div class="poster-panel teal disease-carriers-quant-panel"><h3>${ico("quantify")} PORTADORES ASINTOMÁTICOS Y CUANTIFICACIÓN</h3><div class="carriers-quant-content"><p><b>Portadores asintomáticos</b><span>${safe(d.carriers)}</span></p><p><b>Cuantificación</b><span>${safe(d.quant)}</span></p></div></div></section>
 <footer class="poster-note">FICHA ORIENTATIVA · COLOMBICULTURA DEPORTIVA · NO SUSTITUYE EL DIAGNÓSTICO VETERINARIO</footer>
 </article>`;
}
function openDisease(id){
 const d=diseases.find(x=>x.id===id);if(!d)return;
 $("#diseaseTitle").closest(".title-row")?.classList.remove("cocci-hide-generic");
 $("#diseaseTitle").textContent=d.name.toUpperCase();$("#diseaseSubtitle").textContent=d.agent;
 if(id==="coccidiosis"){
   $("#diseaseTitle").closest(".title-row")?.classList.add("cocci-hide-generic");
   $("#diseaseDetailBody").innerHTML=renderCoccidiosisMaster(d);
   go("diseaseDetail");return;
 }
 $("#diseaseTitle").closest(".title-row")?.classList.add("cocci-hide-generic");
 $("#diseaseDetailBody").innerHTML=renderDiseaseMaster(d);
 go("diseaseDetail");
}
$("#healthSearch").addEventListener("input",renderDiseases);
document.querySelectorAll(".health-actions button").forEach(b=>b.onclick=()=>{document.querySelectorAll(".health-actions button").forEach(x=>x.classList.remove("selected"));b.classList.add("selected");currentDiseaseType=b.textContent;renderDiseases()});
renderDiseases();

render();renderBreeding();renderHomeBreeding();
document.addEventListener("visibilitychange", () => {
 if(!document.hidden){if(currentPage==="inicio")renderHomeBreeding();else if(currentPage==="cria")renderBreeding();else if(currentPage==="breedingAgenda")renderBreedingAgenda();else if(currentPage==="pairDetail")renderPairDetail();}
});

// CONCURSOS v0.9: tabla demostrativa basada en captura facilitada por el usuario.
// No implica conexión automática ni acceso a información privada.
const cbContestDemoRows = [[1, "VAMOS", "VAIO", "AL439456", "FRANCISCO VTE. ROSELLO LLACER", "VILLALONGA - LA AMISTAD", [240, 227, 231, 204, 238, 240], 1380], [2, "FACILET", "TOSCAT", "AK706929", "PEÑA VITALI", "LLUTXENT", [240, 225, 231, 194, 218, 240], 1348], [3, "TORMENTO", "ROIG", "AL359249", "ELISEO MASCARELL SIGNES", "PALMA DE GANDIA - LA MURTERA", [240, 146, 248, 212, 238, 240], 1324], [4, "FLORINATA", "FABAT", "AM145518", "OSCAR ESCRIVA MARTI", "VILLALONGA - LA AMISTAD", [240, 166, 231, 204, 238, 240], 1319], [5, "A MI MANERA", "MORATXO", "V071001", "PEÑA VITALI", "LLUTXENT", [240, 150, 231, 194, 238, 240], 1293], [6, "DOGMA DE FE", "ROIG", "AL735330", "PEÑA LA GOMA", "OLIVA", [240, 136, 231, 204, 238, 240], 1289], [7, "MAUI", "VAIO", "AL582599", "PEÑA PORRA Y TOLES", "ALMOINES", [240, 136, 231, 204, 238, 240], 1289], [8, "TORETTO", "VAIO", "AL467653", "PEÑA PORRA Y TOLES", "ALMOINES", [208, 159, 231, 204, 238, 240], 1280], [9, "GAMEIRO", "TOSCAT", "AL716588", "OSCAR ESCRIVA MARTI", "VILLALONGA - LA AMISTAD", [240, 88, 231, 204, 238, 240], 1241], [10, "PISTAXO", "TENAT", "AM301981", "PENYA COSTA CALIDA EL PLA", "VILLALONGA", [240, 72, 231, 204, 245, 240], 1232], [11, "AROMA CITRICO", "FUMAT", "AL582868", "PEÑA LA GOMA", "OLIVA", [240, 72, 236, 204, 238, 240], 1230], [12, "FULLERACA", "VAIO", "E870618", "VALENTIN GALERA HERNANDEZ", "ALQUERIA DE LA CONDESA - SANT PERE I SANT PAU", [240, 72, 231, 204, 238, 240], 1225], [13, "REY DEL CORTIJO", "TOSCAT", "AL325395", "PEÑA DEMA MES", "RAFELCOFER", [240, 72, 231, 204, 238, 240], 1225], [14, "EVAN", "VAIO", "AL532259", "PEDRO JAVIER VERDU PARDO", "ALQUERIA DE LA CONDESA - SANT PERE I SANT PAU", [240, 72, 231, 204, 238, 240], 1225]];
let cbContestRows = cbContestDemoRows;
let cbImported = false;
let cbTestCount = 6;
const cbStarStorageKey="colombaire_contest_starred_rings_v1";
let cbStarred;
try { cbStarred=JSON.parse(localStorage.getItem(cbStarStorageKey)||"[]"); if(!Array.isArray(cbStarred))cbStarred=[]; }
catch {cbStarred=[];}
function cbEscape(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function cbRenderContest(){
 const target=document.getElementById("cb-contest-rows");if(!target)return;
 target.innerHTML=cbContestRows.map(([pos,name,color,ring,owner,club,scores,total])=>{
 const starred=cbStarred.includes(ring);
 return `<tr class="${starred?"cb-starred":""}"><td class="cb-rank">${pos}º</td><td><button type="button" class="cb-star-button ${starred?"active":""}" data-ring="${cbEscape(ring)}" aria-label="${starred?"Quitar destacado de":"Destacar a"} ${cbEscape(name)}" aria-pressed="${starred}">${starred?"★":"☆"}</button></td><td class="cb-name">${cbEscape(name)}</td><td>${cbEscape(color)}</td><td>${cbEscape(ring)}</td><td>${cbEscape(owner)}</td><td>${cbEscape(club)}</td>${scores.map(v=>`<td class="cb-num">${v}</td>`).join("")}<td class="cb-total">${total}</td></tr>`;
 }).join("");
 document.getElementById("cb-visible-count").textContent=cbContestRows.length;
 document.getElementById("cb-test-count").textContent=cbTestCount;
 document.getElementById("cb-star-count").textContent=cbStarred.length;
}
document.getElementById("cb-contest-rows")?.addEventListener("click",e=>{
 const btn=e.target.closest("button[data-ring]");if(!btn)return;
 const ring=btn.dataset.ring;
 cbStarred=cbStarred.includes(ring)?cbStarred.filter(r=>r!==ring):[...cbStarred,ring];
 localStorage.setItem(cbStarStorageKey,JSON.stringify(cbStarred));cbRenderContest();
});
document.getElementById("cb-reset-stars")?.addEventListener("click",()=>{
 cbStarred=[];localStorage.setItem(cbStarStorageKey,"[]");cbRenderContest();
});
cbRenderContest();


// Diagnóstico FCCV v0.9b. Consulta manual, sin recopilar datos personales ni alterar clasificaciones.
(()=>{
 const btn=document.getElementById('cb-test-fccv');
 const result=document.getElementById('cb-test-result');
 if(!btn||!result)return;
 btn.addEventListener('click',async()=>{
   btn.disabled=true;
   btn.textContent='Comprobando…';
   result.className='cb-test-result';
   result.textContent='Consultando la clasificación pública de la FCCV…';
   const endpoint='https://colombiculturacv.es/estaticas/competiciones/ajax/ajax_clasificacion.php?ano=2026&cam=90';
   const controller=new AbortController();
   const timeout=setTimeout(()=>controller.abort(),12000);
   try{
     const response=await fetch(endpoint,{method:'GET',mode:'cors',credentials:'omit',cache:'no-store',signal:controller.signal});
     if(!response.ok)throw new Error('El servidor ha respondido con HTTP '+response.status);
     const html=await response.text();
     const doc=new DOMParser().parseFromString(html,'text/html');
     const rows=[...doc.querySelectorAll('tr')];
     const names=rows.map(row=>row.textContent||'').filter(text=>/\b(?:VAMOS|TORETTO|MAUI)\b/i.test(text));
     if(rows.length<2)throw new Error('La respuesta llegó, pero no contiene una tabla reconocible.');
     result.className='cb-test-result cb-test-ok';
     result.textContent='✓ ¡Conexión correcta! HTTP '+response.status+'. Filas HTML encontradas: '+rows.length+'. '+(names.length?'Coincidencias de ejemplo: '+names.length+'. ':'')+'Podemos estudiar la importación directa.';
   }catch(error){
     result.className='cb-test-result cb-test-fail';
     const msg=error&&error.name==='AbortError'?'Tiempo de espera agotado (12 segundos).':String(error&&error.message||error);
     result.textContent='✕ No hemos podido leer los datos desde COLOMBAIRE. '+msg+'. Si el enlace oficial funciona por separado, podría tratarse de CORS; este resultado por sí solo no confirma la causa.';
   }finally{clearTimeout(timeout);btn.disabled=false;btn.textContent='Repetir comprobación';}
 });
})();


// FCCV HTML local importer v0.9d
(()=>{
 const input=document.getElementById('cb-import-file');
 const status=document.getElementById('cb-import-status');
 const table=document.querySelector('.cb-contest-table');
 if(!input||!status||!table)return;
 const getText=el=>(el?.textContent||'').replace(/\s+/g,' ').trim();
 const normalized=t=>t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 const demoHeader=table.querySelector('thead tr').innerHTML;
 function parse(html){
   const doc=new DOMParser().parseFromString(html,'text/html');
   const tables=[...doc.querySelectorAll('table')];
   const candidate=tables.find(t=>/nombre\s*palomo|plumaje|anilla|propietario/i.test(getText(t.querySelector('thead')||t.querySelector('tr')))) || tables.find(t=>t.querySelectorAll('tr').length>5);
   if(!candidate)throw Error('No hay una tabla reconocible. Guarda la página de clasificación completa en formato HTML.');
   const all=[...candidate.querySelectorAll('tr')];
   const header=all.find(r=>/palomo|plumaje|anilla/i.test(getText(r)))||all[0];
   const headers=[...header.querySelectorAll('th,td')].map(getText);
   const find=(pattern,defaultIndex)=>{let i=headers.findIndex(h=>pattern.test(normalized(h)));return i<0?defaultIndex:i;};
   const ix={rank:find(/^#|puesto|posic/,0),name:find(/nombre|palomo/,1),color:find(/plumaje|pelaje/,2),ring:find(/anilla/,3),owner:find(/propietario/,4),club:find(/club/,5),total:find(/^total$/, -1)};
   let scores=headers.map((h,i)=>/^\d{1,2}\s*[ªºao]?$/.test(h.trim())?i:-1).filter(i=>i>=0);
   if(!scores.length && ix.total>ix.club)scores=Array.from({length:ix.total-ix.club-1},(_,i)=>ix.club+1+i);
   if(!scores.length||scores.length>40)throw Error('No se han identificado las columnas de las pruebas.');
   const rows=[];
   for(const r of all){
     if(r===header)continue;
     const cells=[...r.children].filter(e=>/^(TD|TH)$/.test(e.tagName)).map(getText);
     if(cells.length<=Math.max(ix.name,ix.ring,...scores))continue;
     const rank=Number.parseInt(cells[ix.rank],10), name=cells[ix.name],ring=cells[ix.ring];
     if(!Number.isFinite(rank)||!name||!ring)continue;
     const values=scores.map(i=>cells[i]??'');
     const total=ix.total>=0?cells[ix.total]??'':'';
     rows.push([rank,name,cells[ix.color]||'',ring,cells[ix.owner]||'',cells[ix.club]||'',values,total]);
   }
   if(!rows.length)throw Error('No se reconocieron participantes en el archivo.');
   if(rows.length>1000)throw Error('Demasiados participantes para esta prueba.');
   return {rows,scoreHeaders:scores.map((i,k)=>headers[i]||String(k+1)+'ª')};
 }
 input.addEventListener('change',async()=>{
   const file=input.files?.[0];if(!file)return;
   status.className='cb-import-status';
   status.textContent='Leyendo '+file.name+'…';
   if(file.size>3*1024*1024){status.textContent='El archivo supera el límite de 3 MB.';return;}
   try{
     const parsed=parse(await file.text());
     cbContestRows=parsed.rows;cbTestCount=parsed.scoreHeaders.length;
     table.querySelector('thead tr').innerHTML=['Puesto','★','Palomo','Pelaje','Anilla','Propietario','Club',...parsed.scoreHeaders,'Total'].map(x=>'<th>'+cbEscape(x)+'</th>').join('');
     cbRenderContest();
     document.getElementById('cb-source-label').textContent='Clasificación importada.';
     document.getElementById('cb-source-note').textContent=' Archivo local: '+file.name+'. No es una actualización automática; consulta la fuente oficial para verificar los resultados.';
     status.className='cb-import-status cb-import-success';
     status.textContent='✓ '+parsed.rows.length+' participantes y '+parsed.scoreHeaders.length+' pruebas importados correctamente.';
   }catch(e){
     status.className='cb-import-status cb-import-error';
     status.textContent='No se pudo importar: '+e.message;
   }
 });
 document.getElementById('cb-import-demo')?.addEventListener('click',()=>{
   cbContestRows=cbContestDemoRows;cbTestCount=6;
   table.querySelector('thead tr').innerHTML=demoHeader;
   cbRenderContest();input.value='';
   document.getElementById('cb-source-label').textContent='Vista de demostración.';
   document.getElementById('cb-source-note').textContent=' Datos de la captura compartida; no se actualizan automáticamente.';
   status.className='cb-import-status';status.textContent='Demostración restaurada.';
 });
})();


// v0.9g: biblioteca de concursos con migración no destructiva de A y B.
(()=>{
 const $=id=>document.getElementById(id),KEY='colombaire_championship_library_v2',OLD='colombaire_dual_championships_v1';
 const list=$('cb-library-list'),detail=$('cb-library-detail');if(!list||!detail)return;
 const escape=typeof cbEscape==='function'?cbEscape:(v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])));
 const tx=e=>(e?.textContent||'').replace(/\s+/g,' ').trim();
 const norm=s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 const parse=html=>{
   const doc=new DOMParser().parseFromString(html,'text/html'),tables=[...doc.querySelectorAll('table')];
   const t=tables.find(t=>/nombre\s*palomo|plumaje|anilla|propietario/i.test(tx(t.querySelector('thead')||t.querySelector('tr'))))||tables.find(t=>t.querySelectorAll('tr').length>5);
   if(!t)throw Error('No se ha encontrado una tabla de clasificación.');
   const trs=[...t.querySelectorAll('tr')],header=trs.find(r=>/palomo|plumaje|anilla/i.test(tx(r)))||trs[0],h=[...header.querySelectorAll('th,td')].map(tx);
   const find=(p,d)=>{let i=h.findIndex(v=>p.test(norm(v)));return i<0?d:i;};
   const ix={rank:find(/^#|puesto|posic/,0),name:find(/nombre|palomo/,1),color:find(/plumaje|pelaje/,2),ring:find(/anilla/,3),owner:find(/propietario/,4),club:find(/club/,5),total:find(/^total$/,-1)};
   let scores=h.map((v,i)=>/^\d{1,2}\s*[ªºao]?$/.test(v.trim())?i:-1).filter(i=>i>=0);
   if(!scores.length&&ix.total>ix.club)scores=Array.from({length:ix.total-ix.club-1},(_,i)=>ix.club+1+i);
   if(!scores.length||scores.length>40)throw Error('No se reconocen las columnas de puntuaciones.');
   const rows=[];
   for(const tr of trs){if(tr===header)continue;const cells=[...tr.children].filter(c=>/^(TH|TD)$/.test(c.tagName)).map(tx);if(cells.length<=Math.max(ix.rank,ix.name,ix.ring,...scores))continue;
     const pos=parseInt(cells[ix.rank],10),name=cells[ix.name],ring=cells[ix.ring];if(!Number.isFinite(pos)||!name||!ring)continue;
     rows.push([pos,name,cells[ix.color]||'',ring,cells[ix.owner]||'',cells[ix.club]||'',scores.map(i=>cells[i]||''),ix.total>=0?cells[ix.total]||'':'']);}
   if(!rows.length||rows.length>1000)throw Error('No hay participantes válidos o el archivo es demasiado grande.');
   return {rows,headings:scores.map((i,j)=>h[i]||String(j+1)+'ª')};
 };
 const id=()=>String(Date.now())+'-'+Math.random().toString(36).slice(2,8);
 const yearFromName=name=>{const m=String(name||'').match(/20\d{2}/);return m?Number(m[0]):new Date().getFullYear();};
 let library=[];let selected=null;let changed=false;
 try{const raw=JSON.parse(localStorage.getItem(KEY)||'[]');if(Array.isArray(raw))library=raw.filter(c=>c&&typeof c.id==='string'&&Array.isArray(c.versions));}catch(e){}
 // Migrar sin borrar la clave anterior: si el usuario vuelve a la versión antigua, aún tendrá A y B.
 try{const old=JSON.parse(localStorage.getItem(OLD)||'{}');for(const [k,fallback] of [['a','Rafelcofer'],['b','Villalonga']]){const c=old[k];if(c&&Array.isArray(c.rows)&&Array.isArray(c.headings)&&!library.some(x=>x.legacy===k)){
   library.push({id:id(),legacy:k,name:c.name||fallback,year:yearFromName(c.name),versions:[{rows:c.rows,headings:c.headings,savedAt:c.savedAt||new Date().toISOString(),source:'Importación anterior'}]});changed=true;
 }}}catch(e){}
 const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(library));return true;}catch(e){$('cb-library-status').textContent='⚠ Sin espacio para guardar. Exporta una copia de seguridad; los cambios podrían perderse.';return false;}};
 if(changed)save();
 function years(){const sel=$('cb-year-filter'),before=sel.value;const yrs=[...new Set(library.map(c=>c.year))].sort((a,b)=>b-a);sel.innerHTML='<option value="all">Todos los años</option>'+yrs.map(y=>'<option value="'+y+'">'+y+'</option>').join('');sel.value=yrs.includes(Number(before))?before:'all';}
 function renderList(){years();const y=$('cb-year-filter').value;const filtered=library.filter(c=>y==='all'||String(c.year)===y);const expanded=[...list.querySelectorAll('details[open]')].map(d=>d.dataset.year);list.innerHTML='';const groups=[...new Set(filtered.map(c=>String(c.year)))].sort((a,b)=>Number(b)-Number(a));for(const year of groups){const d=document.createElement('details');d.className='cb-year-group';d.dataset.year=year;d.open=expanded.length?expanded.includes(year):year===groups[0];const summary=document.createElement('summary');summary.textContent='📅 '+year+' · '+filtered.filter(c=>String(c.year)===year).length+' campeonato(s)';d.appendChild(summary);for(const c of filtered.filter(c=>String(c.year)===year)){const btn=document.createElement('button');btn.type='button';btn.className='cb-champ-tab'+(selected===c.id?' cb-champ-tab-active':'');btn.setAttribute('aria-pressed',String(selected===c.id));btn.textContent='🏆 '+c.name;btn.addEventListener('click',()=>{selected=selected===c.id?null:c.id;renderList();renderDetail();});d.appendChild(btn);}list.appendChild(d);}if(!filtered.length)list.textContent='No hay campeonatos en este año. Pulsa «Añadir campeonato».';}
 function renderDetail(){const c=library.find(x=>x.id===selected);detail.hidden=!c;if(!c)return;
  $('cb-library-name').value=c.name;$('cb-library-year').value=c.year;
  const selector=$('cb-library-snapshot');selector.innerHTML='';c.versions.forEach((v,i)=>{const o=document.createElement('option');o.value=String(i);o.textContent='Versión '+(i+1)+' · '+new Date(v.savedAt).toLocaleString('es-ES');selector.appendChild(o);});selector.value=String(c.versions.length-1);renderTable();}
 function renderTable(){const c=library.find(x=>x.id===selected);if(!c)return;const v=c.versions[Number($('cb-library-snapshot').value)];const table=$('cb-library-table'),thead=table.querySelector('thead'),tbody=table.querySelector('tbody');
  if(!v){thead.innerHTML='';tbody.innerHTML='';$('cb-library-detail-status').textContent='Todavía no hay clasificación importada.';return;}
  const heads=['Puesto','Palomo','Pelaje','Anilla','Propietario','Club',...v.headings,'Total'];thead.innerHTML='<tr>'+heads.map(x=>'<th>'+escape(x)+'</th>').join('')+'</tr>';
  tbody.innerHTML=v.rows.map(([p,n,col,r,o,cl,s,t])=>'<tr>'+[p,n,col,r,o,cl,...s,t].map(x=>'<td>'+escape(x)+'</td>').join('')+'</tr>').join('');
  $('cb-library-detail-status').textContent=v.rows.length+' participantes · '+v.headings.length+' pruebas · '+c.versions.length+' versiones conservadas';
 }
 $('cb-add-champ').addEventListener('click',()=>{const c={id:id(),name:'Nuevo campeonato',year:new Date().getFullYear(),versions:[]};library.push(c);if(!save()){library.pop();return;}selected=c.id;renderList();renderDetail();});
 $('cb-year-filter').addEventListener('change',()=>{selected=null;renderList();renderDetail();});
 $('cb-library-save').addEventListener('click',()=>{const c=library.find(x=>x.id===selected);if(!c)return;const y=Number($('cb-library-year').value);if(!Number.isInteger(y)||y<1900||y>2100){$('cb-library-detail-status').textContent='Introduce un año válido.';return;}c.name=$('cb-library-name').value.trim()||c.name;c.year=y;save();renderList();renderDetail();});
 $('cb-library-snapshot').addEventListener('change',renderTable);
 $('cb-library-file').addEventListener('change',async e=>{const c=library.find(x=>x.id===selected),f=e.target.files?.[0];if(!c||!f)return;if(f.size>3*1024*1024){$('cb-library-detail-status').textContent='Archivo demasiado grande (máximo 3 MB).';return;}
  try{const v=parse(await f.text());v.savedAt=new Date().toISOString();v.source=f.name;c.versions.push(v);if(c.name==='Nuevo campeonato'){c.name=f.name.replace(/\.html?$/i,'');c.year=yearFromName(c.name);}if(!save()){c.versions.pop();return;}renderList();renderDetail();$('cb-library-detail-status').textContent='✓ Importados '+v.rows.length+' participantes. Versión histórica guardada ('+c.versions.length+').';}
  catch(err){$('cb-library-detail-status').textContent='Error al importar: '+err.message;}e.target.value='';});
 $('cb-library-delete').addEventListener('click',()=>{const c=library.find(x=>x.id===selected);if(!c||!confirm('¿Eliminar «'+c.name+'» y todas sus versiones de este dispositivo? Exporta una copia antes si quieres conservarlo.'))return;const before=library;library=library.filter(x=>x.id!==selected);if(!save()){library=before;return;}selected=null;renderList();renderDetail();});
 $('cb-backup-champ').addEventListener('click',()=>{const data=JSON.stringify({format:'colombaire-championships-v2',exportedAt:new Date().toISOString(),championships:library},null,2);const url=URL.createObjectURL(new Blob([data],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='COLOMBAIRE_concursos_copia_'+localDateKey()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);});
 $('cb-restore-champ').addEventListener('change',async e=>{const f=e.target.files?.[0];if(!f)return;try{if(f.size>10*1024*1024)throw Error('Copia demasiado grande.');const data=JSON.parse(await f.text());if(data.format!=='colombaire-championships-v2'||!Array.isArray(data.championships))throw Error('No es una copia de concursos compatible.');
  if(!confirm('¿Restaurar la copia? Los concursos que tengan el mismo identificador se sustituirán por los de la copia; los demás se conservarán.'))return;
  const old=library;const merged=new Map(library.map(c=>[c.id,c]));for(const c of data.championships){if(!c||typeof c.id!=='string'||typeof c.name!=='string'||!Array.isArray(c.versions))throw Error('La copia contiene registros incorrectos.');merged.set(c.id,c);}library=[...merged.values()];if(!save()){library=old;return;}selected=null;renderList();renderDetail();$('cb-library-status').textContent='✓ Copia restaurada.';
 }catch(err){$('cb-library-status').textContent='No se pudo restaurar: '+err.message;}e.target.value='';});
 renderList();renderDetail();
})();

// Importación privada Coloms — no incluye datos personales en el código publicado.
(()=>{
 const fileInput=document.getElementById('colomsFile'),msg=document.getElementById('colomsStatus');
 if(!fileInput||!msg)return;
 fileInput.addEventListener('change',async()=>{
  const file=fileInput.files?.[0];if(!file)return;
  try{
   if(file.size>2*1024*1024)throw Error('Archivo demasiado grande.');
   const payload=JSON.parse(await file.text());
   if(payload.format!=='colombaire-coloms-v1'||!Array.isArray(payload.pigeons))throw Error('Formato de importación no reconocido.');
   const seen=new Set(pigeons.map(p=>p.id));let added=0;
   for(const r of payload.pigeons){
    if(!r||typeof r.id!=='string'||!r.id.startsWith('coloms-')||seen.has(r.id))continue;
    if(typeof r.ring!=='string'||typeof r.color!=='string')continue;
    const p={id:r.id,name:String(r.name||r.ring).slice(0,100),ring:r.ring.slice(0,100),owner:String(r.owner||'').slice(0,100),color:r.color.slice(0,100),sex:['Macho','Hembra'].includes(r.sex)?r.sex:'Sin determinar',birth:'',father:String(r.father||'Desconocido').slice(0,150),mother:String(r.mother||'Desconocida').slice(0,150),fatherId:'',motherId:'',status:'Histórico',source:'coloms-import',sourceRow:String(r.sourceRow||''),normalizedColor:String(r.normalizedColor||''),whitePattern:String(r.whitePattern||'')};
    pigeons.push(p);seen.add(p.id);added++;
   }
   save();render();
   msg.textContent='✓ '+added+' registros históricos añadidos. Total en Mi Palomar: '+pigeons.length+'. Los ya importados no se duplican.';
  }catch(err){msg.textContent='⚠ No se pudo importar: '+err.message;}
  fileInput.value='';
 });
})();

// v0.9j: color de sexo en la ficha; no altera registros.
(function(){const el=document.getElementById('d-sex');if(!el)return;const observer=new MutationObserver(()=>{el.classList.toggle('cb-sex-male',el.textContent.trim()==='Macho');el.classList.toggle('cb-sex-female',el.textContent.trim()==='Hembra')});observer.observe(el,{childList:true,characterData:true,subtree:true});})();

// Copia de seguridad local: exportación de todas las claves propias de COLOMBAIRE.
document.getElementById('cb-backup-export')?.addEventListener('click',()=>{
 try{
  const data={format:'colombaire-backup-v1',exportedAt:new Date().toISOString(),storage:{}};
  for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(key&&key.startsWith('colombaire_'))data.storage[key]=localStorage.getItem(key);}
  const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='COLOMBAIRE_copia_'+localDateKey()+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
 }catch(err){alert('No se pudo crear la copia: '+err.message)}
});

// Restauración explícita de copias colombaire-backup-v1 en el navegador de pruebas.
document.getElementById('cb-restore-palomar')?.addEventListener('change',async function(e){
 const file=e.target.files?.[0];if(!file)return;
 const status=document.getElementById('cb-restore-status');
 try{
  const data=JSON.parse(await file.text());
  if(data?.format!=='colombaire-backup-v1'||!data.storage||typeof data.storage!=='object'||Array.isArray(data.storage))throw Error('El archivo no es una copia completa de COLOMBAIRE.');
  const entries=Object.entries(data.storage);
  if(!entries.length||entries.some(([key,val])=>!key.startsWith('colombaire_')||typeof val!=='string'))throw Error('Estructura de copia no válida.');
  const list=JSON.parse(data.storage.colombaire_pigeons||'null');
  if(!Array.isArray(list)||list.some(x=>!x||typeof x!=='object'||typeof x.id!=='string'))throw Error('La copia no contiene fichas de palomos válidas.');
  if(!confirm('ATENCIÓN: se sustituirán los datos COLOMBAIRE de ESTE navegador ('+list.length+' fichas en la copia). ¿Has descargado primero una copia de seguridad de los datos actuales?'))return;
  // Prevalidación y rollback si falla la escritura.
  const old={};for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(key?.startsWith('colombaire_'))old[key]=localStorage.getItem(key)}
  try{for(const key of Object.keys(old))localStorage.removeItem(key);for(const [key,val] of entries)localStorage.setItem(key,val)}catch(err){for(const key of Object.keys(localStorage)){if(key.startsWith('colombaire_'))localStorage.removeItem(key)}for(const [key,val] of Object.entries(old))localStorage.setItem(key,val);throw err}
  location.reload();
 }catch(err){status.textContent='⚠ No se restauró: '+err.message}
 finally{e.target.value=''}
});


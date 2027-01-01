const DAY_MS = 86400000;

function localDateKey(date = new Date()) {
  const pad = number => String(number).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function dayNumber(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value
    ? time / DAY_MS
    : null;
}

function clutchEggs(clutch) {
  if (Array.isArray(clutch.eggData)) return clutch.eggData;
  return Array.from({length: Number(clutch.eggs) || 0}, (_, index) => ({
    date: index === 0 ? clutch.date : "",
    fert: "Pendiente",
  }));
}

function incubationDue(egg) {
  const laid = dayNumber(egg.date);
  return laid === null || egg.fert === "No"
    ? ""
    : new Date((laid + 18) * DAY_MS).toISOString().slice(0, 10);
}

function breedingOverview(pairs, pigeons, settings, today = localDateKey()) {
  const currentDay = dayNumber(today);
  const started = date => dayNumber(date) !== null && date <= today;
  const chicks = pigeons.filter(bird => bird.source === "breeding" || bird.sourcePairId);
  const activePairs = pairs.filter(pair =>
    (!pair.status || pair.status === "Activa") && (!pair.date || started(pair.date)));
  const recent = [];
  const addEvent = (type, date, data) => {
    if (started(date)) recent.push({type, date, ...data});
  };
  const ringing = [];
  for (const bird of chicks) {
    addEvent("birth", bird.birth, {bird});
    if (bird.ring) addEvent("ring", bird.ringDate, {bird});
    if (bird.weanedDate) addEvent("wean", bird.weanedDate, {bird});
    const age = started(bird.birth) ? currentDay - dayNumber(bird.birth) : null;
    if (age !== null && !bird.ring && (!bird.status || bird.status === "Activo")
        && age >= settings.ringStartDay) {
      ringing.push({bird, age, urgent: age >= settings.ringCriticalDay});
    }
  }

  let eggs = 0;
  const tasks = breedingTaskPlan(pairs,pigeons,settings,today);
  const hatching = tasks.filter(t=>t.kind==="hatch"&&t.alert);
  for (const pair of pairs) {
    addEvent("pair", pair.date, {pair});
    for (const [index, clutch] of (pair.clutches || []).entries()) {
      const records = clutchEggs(clutch);
      for (const [eggIndex, egg] of records.entries()) {
        if (started(egg.date)) {
          eggs += 1;
          addEvent("egg", egg.date, {pair, clutch, eggNumber: eggIndex + 1});
        } else if (!Array.isArray(clutch.eggData) && !egg.date) {
          eggs += 1;
        }
      }

    }
  }
  const priority = {wean:0, ring: 1, birth: 2, egg: 3, pair: 4};
  return {
    tasks, laying:tasks.filter(t=>t.kind==="lay"&&t.alert), weaning:tasks.filter(t=>t.kind==="wean"&&t.alert), activePairs, eggs, chicks: chicks.filter(bird => started(bird.birth)),
    hatching: hatching.sort((a, b) => a.date.localeCompare(b.date)),
    ringing: ringing.sort((a, b) => b.age - a.age),
    recent: recent.sort((a, b) => b.date.localeCompare(a.date) || priority[a.type] - priority[b.type]),
  };
}


// A manual member is local to the pair. Registered members retain their stable
// Mi Palomar ID and a fallback identity snapshot, without copying birds.
function breedingIsFoster(pair) { return pair?.kind === "nodriza"; }
function breedingMember(pair, side, pigeons) {
  if (!pair) return null;
  const id = pair[side + "Id"];
  return (id && pigeons.find(b => b.id === id)) || pair[side + "Manual"] || pair[side + "Snapshot"] || null;
}
function breedingMemberLabel(bird, fallback = "Sin registrar", includeRing = false) {
  if (!bird) return fallback;
  const name = String(bird.name || "").trim();
  const ring = String(bird.ring || "").trim();
  const title = !name || /^(sin|sin nombre)$/i.test(name) ? (ring || fallback) : name;
  return includeRing && ring && ring !== title ? title + " · " + ring : title;
}
function breedingPairLabel(pair, pigeons, includeReference = true) {
  if (!pair) return "Pareja no disponible";
  const first = breedingMemberLabel(breedingMember(pair, "male", pigeons), pair.firstSex === "Hembra" ? "Hembra 1" : "Macho", true);
  const second = breedingMemberLabel(breedingMember(pair, "female", pigeons), "Hembra", true);
  const names = first + " × " + second;
  return includeReference && pair.reference ? pair.reference + " · " + names : names;
}
function breedingActiveFosters(pairs, excludeId = "") {
  return pairs.filter(p => p.id !== excludeId && breedingIsFoster(p) && (!p.status || p.status === "Activa"));
}
function breedingFosterAssignments(pairs, fosterId) {
  return pairs.flatMap(pair => (pair.clutches || []).flatMap((clutch,index) =>
    clutch.fosterPairId === fosterId ? [{pair,clutch,index}] : []));
}
function breedingFosterCounts(records) {
  return records.reduce((totals, {clutch}) => {
    const eggs = clutchEggs(clutch).filter(e=>e.date);
    const count = eggs.length || Number(clutch.eggs) || 0;
    const valid = eggs.length ? eggs.filter(e=>e.fert!=="No").length : count;
    const births = Number(clutch.births) || 0;
    return {eggs:totals.eggs+count,births:totals.births+births,pending:totals.pending+(clutch.incubationClosedDate?0:Math.max(0,valid-births))};
  },{eggs:0,births:0,pending:0});
}
function breedingAssignFoster(pairs, pair, clutch, nextId, today = localDateKey()) {
  const prior = clutch.fosterPairId || "";
  const next = nextId || "";
  if (breedingIsFoster(pair)) throw Error("Las puestas deben pertenecer a la pareja reproductora.");
  if (prior === next) return false;
  if (clutch.incubationClosedDate) throw Error("Reabre la incubación antes de trasladar esta puesta.");
  if (Number(clutch.births) > 0) throw Error("Esta puesta ya tiene nacimientos registrados; no se puede trasladar completa.");
  if (next && !breedingActiveFosters(pairs,pair.id).some(p => p.id === next)) throw Error("Selecciona una pareja nodriza activa.");
  clutch.fosterPairId = next;
  clutch.fosterHistory = Array.isArray(clutch.fosterHistory) ? clutch.fosterHistory : [];
  clutch.fosterHistory.push({from:prior,to:next,date:today});
  return true;
}

// A pair that has already produced or received clutches is historical evidence.
// Replacing one of its members or its role starts a new pair without rewriting it.
function breedingPairHasHistory(pair,pairs,pigeons) {
  if (!pair) return false;
  return !!((pair.clutches||[]).length ||
    pigeons.some(b=>b.sourcePairId===pair.id||b.fosterPairId===pair.id) ||
    pairs.some(p=>(p.clutches||[]).some(c=>c.fosterPairId===pair.id||
      (Array.isArray(c.fosterHistory)&&c.fosterHistory.some(h=>h.from===pair.id||h.to===pair.id)))));
}
function breedingPairMemberChanged(previous,next,side) {
  const priorId=previous[side+"Id"]||"",nextId=next[side+"Id"]||"";
  if(priorId||nextId)return priorId!==nextId;
  const before=previous[side+"Manual"]||previous[side+"Snapshot"]||{};
  const after=next[side+"Manual"]||next[side+"Snapshot"]||{};
  const normalizeRing=r=>String(r||"").toUpperCase().replace(/[^\p{L}\p{N}]/gu,"");
  const normalizeName=n=>String(n||"").trim().toLocaleLowerCase("es");
  const oldRing=normalizeRing(before.ring),newRing=normalizeRing(after.ring);
  if(oldRing||newRing)return oldRing!==newRing;
  return normalizeName(before.name)!==normalizeName(after.name);
}
function breedingPairChanged(previous,next) {
  return (previous.kind||"reproductora")!==(next.kind||"reproductora")||
    (previous.firstSex||"Macho")!==(next.firstSex||"Macho")||
    breedingPairMemberChanged(previous,next,"male")||
    breedingPairMemberChanged(previous,next,"female");
}
function breedingEditPending(pair,pairs) {
  const records=breedingIsFoster(pair)?breedingFosterAssignments(pairs,pair.id):
    (pair.clutches||[]).filter(c=>!c.fosterPairId).map(clutch=>({clutch}));
  return breedingFosterCounts(records).pending;
}
function breedingApplyPairEdit(pairs,pigeons,pairId,draft,newId,today=localDateKey()) {
  const previous=pairs.find(p=>p.id===pairId);
  if(!previous)throw Error("La pareja ya no está disponible.");
  if(previous.replacedBy)throw Error("Esta pareja conserva un historial cerrado. Edita su pareja nueva.");
  const split=breedingPairChanged(previous,draft)&&breedingPairHasHistory(previous,pairs,pigeons);
  const fields={...draft};delete fields.id;delete fields.clutches;
  if(!split){Object.assign(previous,fields);return {pair:previous,replaced:false};}
  if(!newId||pairs.some(p=>p.id===newId))throw Error("No se pudo crear la nueva pareja.");
  const date=fields.date&&fields.date!==previous.date?fields.date:today;
  const next={...fields,id:newId,date,clutches:[],replacesPairId:previous.id};
  previous.status="Finalizada";
  previous.replacedOn=today;
  previous.replacedBy=next.id;
  pairs.unshift(next);
  return {pair:next,replaced:true};
}

// Planning dates are estimates, never automatic records of births or weaning.
function breedingDatePlus(date,days) {
  const d=dayNumber(date);
  return d===null?"":new Date((d+days)*DAY_MS).toISOString().slice(0,10);
}
function breedingIsChick(bird){return bird.source==="breeding"||!!bird.sourcePairId;}
function breedingBirdActive(bird){return !bird.status||bird.status==="Activo";}
function breedingBornCount(clutch,pigeons) {
  return Math.max(Number(clutch.births)||0,pigeons.filter(b=>b.sourceClutchId===clutch.id&&dayNumber(b.birth)!==null).length);
}
function breedingTaskPlan(pairs,pigeons,settings,today=localDateKey()) {
  const day=dayNumber(today),tasks=[],byPair=new Map(pairs.map(p=>[p.id,p]));
  const add=(task)=>{
    const date=dayNumber(task.date);if(date===null)return;
    const remaining=date-day;
    const alert=task.kind==="hatch"?remaining<=3:remaining<=0;
    tasks.push({...task,remaining,alert});
  };
  const tracked=p=>p&&(!p.status||p.status==="Activa"||p.status==="Descanso"||p.replacedBy);
  for(const pair of pairs){
    if(!breedingIsFoster(pair)&&(!pair.status||pair.status==="Activa")&&
        !(pair.clutches||[]).some(c=>dayNumber(c.date)!==null||clutchEggs(c).some(e=>dayNumber(e.date)!==null))){
      add({kind:"lay",date:breedingDatePlus(pair.date,7),pair});
    }
    for(const clutch of pair.clutches||[]){
      if(clutch.incubationClosedDate||(!tracked(pair)&&!tracked(byPair.get(clutch.fosterPairId))))continue;
      const eggs=clutchEggs(clutch).map((egg,i)=>({eggNumber:i+1,date:incubationDue(egg)}))
        .filter(e=>e.date).sort((a,b)=>a.date.localeCompare(b.date));
      for(const egg of eggs.slice(breedingBornCount(clutch,pigeons))){
        add({kind:"hatch",pair,clutch,...egg});
      }
    }
  }
  for(const bird of pigeons){
    if(!breedingIsChick(bird)||!breedingBirdActive(bird)||dayNumber(bird.birth)===null||bird.birth>today)continue;
    const pair=byPair.get(bird.sourcePairId);
    if(!bird.ring)add({kind:"ring",date:breedingDatePlus(bird.birth,Number(settings.ringStartDay)||6),pair,bird,urgent:day-dayNumber(bird.birth)>=(Number(settings.ringCriticalDay)||10)});
    if(!bird.weanedDate)add({kind:"wean",date:breedingDatePlus(bird.birth,35),pair,bird});
  }
  const priority={ring:0,hatch:1,wean:2,lay:3};
  return tasks.sort((a,b)=>a.date.localeCompare(b.date)||priority[a.kind]-priority[b.kind]);
}
function breedingPairTasks(tasks,id){
  return tasks.filter(t=>t.pair?.id===id||t.clutch?.fosterPairId===id||t.bird?.fosterPairId===id);
}
function breedingFosterOccupancy(pair,pairs,pigeons,today=localDateKey()){
  const records=breedingFosterAssignments(pairs,pair.id);
  const pending=records.reduce((n,{clutch})=>{
    if(clutch.incubationClosedDate)return n;
    const eggs=clutchEggs(clutch).filter(e=>dayNumber(e.date)!==null&&e.date<=today);
    const valid=Array.isArray(clutch.eggData)?eggs.filter(e=>e.fert!=="No").length:Number(clutch.eggs)||eggs.length;
    return n+Math.max(0,valid-breedingBornCount(clutch,pigeons));
  },0);
  const chicks=pigeons.filter(b=>b.fosterPairId===pair.id&&breedingBirdActive(b)&&dayNumber(b.birth)!==null&&b.birth<=today&&!b.weanedDate);
  const occupied=pending>0||chicks.length>0;
  let key=occupied?"occupied":"free",label=occupied?"Ocupada":"Disponible";
  if(pair.status==="Finalizada"){key="inactive";label=occupied?"Finalizada · ocupada":"Finalizada";}
  else if(pair.status==="Descanso"){key="inactive";label=occupied?"Descanso · ocupada":"Descanso";}
  else if(dayNumber(pair.date)!==null&&pair.date>today){key="inactive";label="Programada";}
  return {key,label,pending,chicks:chicks.length,occupied,available:key==="free"};
}
function breedingSetWeaned(bird,date,today=localDateKey()){
  if(!breedingIsChick(bird))throw Error("Este ejemplar no pertenece a una puesta registrada.");
  if(!date){delete bird.weanedDate;return;}
  const due=breedingDatePlus(bird.birth,35);
  if(!due||dayNumber(date)===null||date<due||date>today)throw Error("Indica una fecha real de destete a partir del día 35 y no posterior a hoy.");
  bird.weanedDate=date;
}

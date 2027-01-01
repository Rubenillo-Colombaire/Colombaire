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
  const activeIds = new Set(activePairs.map(pair => pair.id));
  const birthsByClutch = new Map();
  const recent = [];
  const addEvent = (type, date, data) => {
    if (started(date)) recent.push({type, date, ...data});
  };
  const ringing = [];
  for (const bird of chicks) {
    if (bird.sourceClutchId && started(bird.birth)) {
      birthsByClutch.set(bird.sourceClutchId, (birthsByClutch.get(bird.sourceClutchId) || 0) + 1);
    }
    addEvent("birth", bird.birth, {bird});
    if (bird.ring) addEvent("ring", bird.ringDate, {bird});
    const age = started(bird.birth) ? currentDay - dayNumber(bird.birth) : null;
    if (age !== null && !bird.ring && (!bird.status || bird.status === "Activo")
        && age >= settings.ringStartDay) {
      ringing.push({bird, age, urgent: age >= settings.ringCriticalDay});
    }
  }

  let eggs = 0;
  const hatching = [];
  for (const pair of pairs) {
    addEvent("pair", pair.date, {pair});
    for (const [index, clutch] of (pair.clutches || []).entries()) {
      const records = clutchEggs(clutch);
      const possible = [];
      for (const [eggIndex, egg] of records.entries()) {
        if (started(egg.date)) {
          eggs += 1;
          addEvent("egg", egg.date, {pair, clutch, eggNumber: eggIndex + 1});
        } else if (!Array.isArray(clutch.eggData) && !egg.date) {
          eggs += 1;
        }
        const date = incubationDue(egg);
        if (date && started(egg.date)) possible.push({pair, clutch, index, eggNumber: eggIndex + 1, date});
      }
      if (!activeIds.has(pair.id) && !activeIds.has(clutch.fosterPairId) && !pair.replacedBy && !pairs.some(p=>p.id===clutch.fosterPairId&&p.replacedBy)) continue;
      const births = Math.max(Number(clutch.births) || 0, birthsByClutch.get(clutch.id) || 0);
      // Las puestas anteriores registraban nacimientos por puesta, sin identificar el huevo.
      possible.sort((a, b) => a.date.localeCompare(b.date));
      for (const alert of possible.slice(births)) {
        const remaining = dayNumber(alert.date) - currentDay;
        if (remaining >= 0 && remaining <= 3) hatching.push(alert);
      }
    }
  }
  const priority = {ring: 0, birth: 1, egg: 2, pair: 3};
  return {
    activePairs, eggs, chicks: chicks.filter(bird => started(bird.birth)),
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
    return {eggs:totals.eggs+count,births:totals.births+births,pending:totals.pending+Math.max(0,valid-births)};
  },{eggs:0,births:0,pending:0});
}
function breedingAssignFoster(pairs, pair, clutch, nextId, today = localDateKey()) {
  const prior = clutch.fosterPairId || "";
  const next = nextId || "";
  if (breedingIsFoster(pair)) throw Error("Las puestas deben pertenecer a la pareja reproductora.");
  if (prior === next) return false;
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

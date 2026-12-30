/* COLOMBAIRE · Mi Palomar deportivo. Datos locales, ligados al ID de la ficha. */
const CBDeporte = (() => {
  'use strict';
  const get = id => document.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const norm = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase();
  const ringKey = value => norm(value).replace(/[^A-Z0-9]/g,'');
  const PELAJE=[
    ['Negro','Negre'],['Blanco','Blanc'],['Azul','Blau'],['Azul Mascarado','Mascarat','Mascarado','Mascarada'],
    ['Azul Gotado','Gotat','Gotado','Gotada'],['Ahumado','Fumat'],
    ['Gavino','Gavi','Gabino','Gavina','Gabina'],['Toscado','Toscat','Toscada'],
    ['Magaño','Moratxo','Magaña','Moracho','Moracha'],['Pinto','Pinto'],
    ['Florido','Gallineta / Florit / Favat','Florit','Favat','Gallineta'],
    ['Plata','Plata'],['Tenado','Tenat'],['Rojo','Roig'],['Bayo','Vaio']
  ];
  const MODS=[['Plumas','Plomes','Aliblanca / Curra'],['Pechina','Pechina']];
  const pelajeLabel = item => item[0]+' ('+item[1]+')';
  const matchesPelaje = (item,query) => item.some(v=>norm(v).includes(query));
  const colorLabel = value => {
    const raw=String(value||'').trim();if(!raw)return 'Sin pelaje';
    const match=PELAJE.find(item=>item.some(x=>norm(x)===norm(raw))||norm(pelajeLabel(item))===norm(raw));
    if(match)return pelajeLabel(match);
    // Reconocer modificadores de ala/buche sin reescribir los datos anteriores.
    const re=/\s+(plumas|plomes|aliblanca|curra|pechina)(?=\s|$)/ig;
    const mods=[...raw.matchAll(re)].map(m=>m[1]);const base=raw.replace(re,'').trim();
    if(mods.length&&base&&base!==raw)return colorLabel(base)+' · '+mods.map(m=>norm(m)==='PECHINA'?'Pechina':'Plumas (Plomes)').filter((v,i,a)=>a.indexOf(v)===i).join(' · ');
    return raw;
  };
  const SORT_KEY='colombaire_pigeon_sort_v1',SORTS=['registration','az','za','old','young'];
  const collator=new Intl.Collator('es',{sensitivity:'base',numeric:true});
  const validBirth=p=>{
    const v=String(p.birth||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(v))return null;
    const n=Date.parse(v+'T00:00:00Z');
    return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===v&&v<=today()?n:null;
  };
  let sortMode='registration';try{const remembered=localStorage.getItem(SORT_KEY);if(SORTS.includes(remembered))sortMode=remembered;}catch{}
  function sortPigeons(list,mode=sortMode) {
    const byName=(a,b)=>collator.compare(displayPigeonName(a),displayPigeonName(b));
    if(mode==='az'||mode==='za')return [...list].sort((a,b)=>(mode==='az'?1:-1)*byName(a,b));
    if(mode==='old'||mode==='young')return [...list].sort((a,b)=>{
      const x=validBirth(a),y=validBirth(b);
      if(x===null||y===null)return x===y?byName(a,b):x===null?1:-1;
      return (mode==='old'?x-y:y-x)||byName(a,b);
    });
    return list;
  }
  const MANUAL_PIGEON='__cb_manual_pigeon__',EXTERNAL_KEY='colombaire_competition_external_pigeons_v1';
  const externalPigeons=()=>{
    try {
      const data=JSON.parse(localStorage.getItem(EXTERNAL_KEY)||'[]');
      return Array.isArray(data)?data.filter(p=>p&&typeof p.id==='string'&&typeof p.name==='string'&&typeof p.ring==='string').map(p=>({...p,external:true})):[];
    }catch{return [];}
  };
  const participants=()=>[...pigeons,...externalPigeons()];
  const participantById=id=>byId(id)||externalPigeons().find(p=>p.id===id);
  function saveExternal(p,patch) {
    const items=externalPigeons(),next={...p,...patch,external:true};
    const updated=items.some(x=>x.id===p.id)?items.map(x=>x.id===p.id?next:x):[...items,next];
    localStorage.setItem(EXTERNAL_KEY,JSON.stringify(updated));return next;
  }
  const labels = {active:'Concursando',finished:'Finalizado',qualified:'Clasificado',withdrawn:'Retirado'};
  const today = () => { const d = new Date(); return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'); };
  const dateLabel = value => /^\d{4}-\d{2}-\d{2}/.test(String(value||'')) ? String(value).slice(0,10).split('-').reverse().join('/') : 'Sin fecha';
  const records = p => Array.isArray(p?.cbCompetitionHistory) ? p.cbCompetitionHistory.filter(r => r && typeof r.id==='string' && typeof r.name==='string' && Object.hasOwn(labels,r.status)) : [];
  const active = p => records(p).filter(r => r.status==='active');
  const all = () => participants().flatMap(p => records(p).filter(r=>r.source!=='palmares').map(r => ({p,r})));
  const photo = p => typeof p?.photo==='string' && /^data:image\/(?:jpeg|jpg|png|webp|gif|avif);base64,[A-Za-z0-9+/=\s]+$/i.test(p.photo) ? p.photo : '';
  const championships = () => {
    try {
      const entries = JSON.parse(localStorage.getItem('colombaire_championship_library_v2') || '[]');
      return Array.isArray(entries) ? entries.filter(c => c && typeof c.id === 'string' && typeof c.name === 'string' && Array.isArray(c.versions)) : [];
    } catch { return []; }
  };
  const contestTitle = r => {
    const c = championships().find(c => c.id===r.contestId);
    return c ? c.name + (c.year ? ' · '+c.year : '') : r.name;
  };
  function resultFor(p,r) {
    if(r.status!=='active') return r.finalResult || null;
    const c = championships().find(c => c.id===r.contestId);
    const v = c?.versions?.at(-1);
    const key = ringKey(p.ring);
    if (!key || !Array.isArray(v?.rows)) return null;
    // Los históricos admiten anillas duplicadas: no atribuir resultados a una ficha ambigua.
    if (participants().filter(x=>ringKey(x.ring)===key).length!==1) return null;
    const found = v.rows.filter(row=>Array.isArray(row)&&ringKey(row[3])===key);
    if(found.length!==1) return null;
    const row = found[0];
    return {position:row[0],points:row[7],date:v.savedAt || ''};
  }
  function savePatch(id, patch) {
    const found=participantById(id);if(!found)throw Error('La ficha ya no existe.');
    if(found.external)return saveExternal(found,patch);
    const next = pigeons.map(p=>p.id===id?{...p,...patch}:p);
    // Guardar primero; si falla por cuota el estado anterior permanece íntegro.
    localStorage.setItem('colombaire_pigeons',JSON.stringify(next));
    pigeons = next;
    return byId(id);
  }
  function filteredPigeons() {
    const mode = document.querySelector('#palomar .filters button.selected[data-pigeon-filter]')?.dataset.pigeonFilter || 'Todos';
    const query = norm(get('search')?.value);
    return sortPigeons(pigeons.filter(p=>(mode==='Todos'||(mode==='Machos'&&p.sex==='Macho')||(mode==='Hembras'&&p.sex==='Hembra')||(mode==='Activos'&&(p.status||'Activo')==='Activo')) &&
      (!query || [p.name,p.ring,p.color,colorLabel(p.color),p.owner,p.sex,p.father,p.mother,p.status].some(v=>norm(v).includes(query)))));
  }
  function updateCount() {
    const count = participants().filter(p=>active(p).length).length;
    const el = get('cb-comp-count');
    if(el) el.textContent = count ? ' · '+count : '';
  }
  function photoMarkup(p) {
    const src = photo(p), name = displayPigeonName(p);
    return '<button type="button" class="cb-pigeon-photo'+(src?' has-photo':'')+'" data-cb-photo="'+esc(p.id)+'" aria-label="'+esc((src?'Ver fotografía de ':'Añadir fotografía de ')+name)+'" title="'+(src?'Ver o cambiar fotografía':'Añadir fotografía')+'">'+
      (src?'<img src="'+esc(src)+'" alt="" loading="lazy">':'<span aria-hidden="true">+</span>')+'</button>';
  }
  const msg = (text,error=false) => {
    const el = get('cb-photo-status');
    el.textContent=text; el.classList.toggle('is-error',error);
    const notice=get('cb-palomar-notice');notice.textContent=text;notice.classList.toggle('is-error',error);notice.hidden=!text;
    if(currentPage==='palomosConcursando') { const x=get('cb-comp-notice');x.textContent=text;x.classList.toggle('is-error',error);x.hidden=!text; }
  };
  let targetPhoto=null, photoBusy=false, viewPhoto=null;
  function choosePhoto(id) {
    if(!participantById(id)||photoBusy)return;
    targetPhoto=id; const input=get('cb-pigeon-photo-input');
    input.value='';input.click();
  }
  function showPhoto(id) {
    const p=participantById(id);if(!p)return;
    if(!photo(p)){choosePhoto(id);return;}
    viewPhoto=id;
    get('cb-photo-title').textContent=displayPigeonName(p);
    get('cb-photo-preview').src=photo(p);
    get('cb-photo-status').textContent='';
    const dialog=get('cb-photo-dialog');
    if(!dialog.open)dialog.showModal();
  }
  function closePhoto() {
    get('cb-photo-dialog').close();
    get('cb-photo-preview').removeAttribute('src'); viewPhoto=null;
  }
  async function decodeImage(file) {
    if(typeof createImageBitmap==='function') {
      try { return await createImageBitmap(file,{imageOrientation:'from-image'}); } catch {}
    }
    const url=URL.createObjectURL(file);
    try {
      const img=new Image();
      await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('Formato de imagen no compatible.'));img.src=url;});
      return img;
    } finally { URL.revokeObjectURL(url); }
  }
  async function compress(file) {
    if(file.size>35*1024*1024)throw Error('La imagen supera 35 MB.');
    if(file.type && !/^image\//i.test(file.type))throw Error('Selecciona una fotografía.');
    const img=await decodeImage(file);
    try {
      const w=img.naturalWidth||img.width,h=img.naturalHeight||img.height;
      if(!w||!h)throw Error('Imagen vacía o dañada.');
      const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
      for(const size of [640,480,360,240]) {
        const scale=Math.min(1,size/Math.max(w,h));
        canvas.width=Math.max(1,Math.round(w*scale)); canvas.height=Math.max(1,Math.round(h*scale));
        ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
        for(const q of [.84,.72,.60,.48]) {
          const value=canvas.toDataURL('image/jpeg',q);
          if(value.startsWith('data:image/jpeg;base64,')&&value.length<=90000)return value;
        }
      }
      throw Error('No se pudo comprimir la foto.');
    } finally { if(typeof img.close==='function')img.close(); }
  }
  function refresh(id) {
    render(); updateCount(); renderCompetitions();
    const p=byId(id);
    if(p&&currentId===id){renderProfile(p); if(currentPage==='descendientes')cbRenderDesc(p);}
    if(p&&currentPage==='palmares'&&palmaresId===id)renderPalmares(p);
  }
  function renderProfile(p) {
    const el=get('cb-ficha-photo'); if(!el)return;
    const a=active(p);
    el.innerHTML=photoMarkup(p)+'<div class="cb-ficha-photo-info"><strong>'+esc(displayPigeonName(p))+'</strong><small>'+esc(p.ring||'Sin anilla')+'</small>'+
      (a.length?'<span class="cb-comp-tag">'+a.length+' concurso'+(a.length===1?' activo':'s activos')+'</span><small>'+esc(a.map(contestTitle).join(' · '))+'</small>':'<small>Sin concursos activos</small>')+
      '<button class="cb-comp-link" type="button" data-cb-assign="'+esc(p.id)+'">＋ Asignar concurso</button>'+ (records(p).some(r=>r.source!=='palmares')?'<button class="cb-comp-link" type="button" data-cb-history="'+esc(p.id)+'">Ver participaciones e historial</button>':'')+'</div>';
    renderPalmaresEntry(p);
  }
  // PALMARÉS · resultados por ID de ficha; los resultados de concursos se conservan una sola vez.
  const PAL_TYPES=['Comarcal','Intercomarcal','Provincial','Autonómico','Nacional','Local','Otro'];
  const PAL_QUAL=['Intercomarcal','Provincial','Autonómico','Nacional'];
  const positionNumber=value=>{const s=String(value??'').trim();if(!/^\d{1,5}\s*(?:[.º°ª])?$/.test(s))return null;const n=parseInt(s,10);return n>0?n:null;};
  const seasonNumber=value=>{const n=Number(value);return Number.isInteger(n)&&n>=1900&&n<=2100?n:null;};
  function palaceMeta(r) {
    const c=championships().find(x=>x.id===r.contestId),name=String(c?.name||r.name||'').trim(),m=r.palmares||{};
    const match=name.match(/\b(19\d{2}|20\d{2}|2100)\b/);
    const type=PAL_TYPES.includes(m.type)?m.type:PAL_TYPES.find(x=>norm(name).startsWith(norm(x)+' ')||norm(name)===norm(x))||'Otro';
    const place=typeof m.place==='string'&&m.place.trim()?m.place.trim():type==='Otro'?name.replace(/\s*[·-]?\s*(?:19\d{2}|20\d{2}|2100)\s*$/,'').trim():name.replace(new RegExp('^'+type+'(?:\\s+de)?\\s*','i'),'').replace(/\s*[·-]?\s*(?:19\d{2}|20\d{2}|2100)\s*$/,'').trim();
    const year=seasonNumber(m.year)||seasonNumber(c?.year)||seasonNumber(match?.[1])||seasonNumber(String(r.endedAt||'').slice(0,4));
    return {type,place:place||name,year,qualification:PAL_QUAL.includes(m.qualification)?m.qualification:'',note:typeof m.note==='string'?m.note:''};
  }
  function palmaresEntries(p) {
    return records(p).filter(r=>['finished','qualified'].includes(r.status)&&!r.palmaresHidden&&positionNumber(r.finalResult?.position)!==null)
      .map(r=>({r,position:positionNumber(r.finalResult.position),...palaceMeta(r)}))
      .sort((a,b)=>(b.year||0)-(a.year||0)||String(b.r.endedAt||'').localeCompare(String(a.r.endedAt||''))||a.position-b.position||collator.compare(a.place,b.place));
  }
  let palmaresId='',palmaresEditId='';
  function renderPalmares(p) {
    const hero=get('cb-pal-identity');if(!hero||!p)return;
    const entries=palmaresEntries(p),best=entries.length?Math.min(...entries.map(x=>x.position)):null,podiums=entries.filter(x=>x.position<=3).length;
    hero.innerHTML=(photo(p)?photoMarkup(p):'<div class="cb-pal-emblem" aria-hidden="true">🏆</div>')+'<div class="cb-pal-hero-copy"><span class="cb-pal-kicker">PALMARÉS DEPORTIVO</span><h3>'+esc(displayPigeonName(p))+'</h3><p>'+esc(p.ring||'Sin anilla')+' · '+esc(colorLabel(p.color))+'</p><span class="cb-pal-status">'+esc(p.sport&&p.sport!=='Sin indicar'?p.sport:p.status||'Activo')+'</span></div>';
    get('cb-pal-stats').innerHTML=[['Mejor resultado',best===null?'—':best+'º','best'],['Concursos',entries.length,''],['Podios',podiums,'']].map(([label,n,cls])=>'<div class="cb-pal-stat '+cls+'"><strong>'+esc(n)+'</strong><span>'+label+'</span></div>').join('');
    const list=get('cb-pal-seasons');
    if(!entries.length){list.innerHTML='<div class="cb-pal-empty"><span aria-hidden="true">🏅</span><strong>Tu palmarés empieza aquí</strong><p>Añade un resultado de cualquier temporada. Los concursos finalizados con clasificación también aparecerán aquí.</p></div>';return;}
    const years=[...new Set(entries.map(x=>x.year||0))];
    list.innerHTML=years.map(year=>'<section class="cb-pal-season"><h3>'+ (year?'Temporada '+year:'Temporada sin indicar')+' <small>'+entries.filter(x=>(x.year||0)===year).length+' resultado'+(entries.filter(x=>(x.year||0)===year).length===1?'':'s')+'</small></h3>'+entries.filter(x=>(x.year||0)===year).map(x=>{
      const medal=x.position===1?'gold':x.position===2?'silver':x.position===3?'bronze':'other',qualification=x.qualification?'Clasificado para '+x.qualification:x.r.status==='qualified'?'Clasificado para la siguiente fase':'';
      const points=x.r.finalResult?.points;
      return '<article class="cb-pal-result"><span class="cb-pal-place '+medal+'" aria-label="Puesto '+x.position+'">'+x.position+'º</span><div class="cb-pal-result-info"><strong>'+esc(x.type==='Otro'?'Concurso':x.type)+'</strong><span>'+esc(x.place)+(x.year?' · '+x.year:'')+'</span>'+(qualification?'<span class="cb-pal-distinction">✦ '+esc(qualification)+'</span>':'')+(points!==undefined&&points!==null&&String(points).trim()!==''?'<small>'+esc(points)+' puntos</small>':'')+(x.note?'<small>'+esc(x.note)+'</small>':'')+'</div><div class="cb-pal-result-actions">'+(x.position<=3?'<span class="cb-pal-medal" aria-hidden="true">'+(x.position===1?'🥇':x.position===2?'🥈':'🥉')+'</span>':'')+'<button type="button" class="cb-pal-edit" data-cb-pal-edit="'+esc(x.r.id)+'" aria-label="Editar resultado de '+esc(x.place)+'">Editar</button><button type="button" class="cb-pal-remove" data-cb-pal-remove="'+esc(x.r.id)+'" aria-label="Eliminar resultado de '+esc(x.place)+'">Eliminar</button></div></article>';
    }).join('')+'</section>').join('');
  }
  function openPalmares(id) {
    const p=byId(id);if(!p)return;
    palmaresId=id;renderPalmares(p);get('cb-pal-notice').hidden=true;go('palmares');
  }
  function editPalmares(recordId='') {
    const p=byId(palmaresId);if(!p)return;
    const r=recordId?records(p).find(r=>r.id===recordId):null;if(recordId&&!r)return;
    palmaresEditId=recordId;
    const m=r?palaceMeta(r):{};
    get('cb-pal-dialog-title').textContent=r?'Editar resultado':'Añadir resultado';
    get('cb-pal-type').value=m.type||'Comarcal';get('cb-pal-town').value=m.place||'';get('cb-pal-year').value=m.year||new Date().getFullYear();
    get('cb-pal-position').value=r?positionNumber(r.finalResult?.position)||'':'';
    get('cb-pal-qualification').value=m.qualification||'';get('cb-pal-note').value=m.note||'';
    get('cb-pal-error').textContent='';get('cb-pal-dialog').showModal();
  }
  function savePalmares(e){
    e.preventDefault();const p=byId(palmaresId);if(!p)return;
    const old=records(p).find(r=>r.id===palmaresEditId),type=get('cb-pal-type').value,place=get('cb-pal-town').value.trim(),year=seasonNumber(get('cb-pal-year').value),position=positionNumber(get('cb-pal-position').value),qualification=get('cb-pal-qualification').value,note=get('cb-pal-note').value.trim(),error=get('cb-pal-error');
    if(!PAL_TYPES.includes(type)||!place||!year||!position||qualification&&!PAL_QUAL.includes(qualification)){error.textContent='Introduce el tipo de concurso, municipio o nombre, temporada y puesto válido.';return;}
    const duplicate=palmaresEntries(p).some(x=>x.r.id!==old?.id&&x.type===type&&norm(x.place)===norm(place)&&x.year===year);
    if(duplicate){error.textContent='Ya hay un resultado de ese concurso y temporada. Puedes editarlo.';return;}
    const now={...old,id:old?.id||makeId('palmares'),name:old?.contestId?old.name:type+' '+place+' '+year,contestId:old?.contestId||'',status:qualification||(old?.status==='qualified'&&old.source!=='palmares')?'qualified':'finished',startedAt:old?.startedAt||'',endedAt:old?.endedAt||'',source:old?old.source:'palmares',palmares:{type,place,year,qualification,note},palmaresHidden:false,finalResult:{...old?.finalResult,position}};
    try{const saved=savePatch(p.id,{cbCompetitionHistory:[...records(p).filter(r=>r.id!==now.id),now]});get('cb-pal-dialog').close();refresh(p.id);renderPalmares(saved);get('cb-pal-notice').textContent='Resultado guardado.';get('cb-pal-notice').hidden=false;}
    catch{error.textContent='No se ha podido guardar el resultado. Los datos anteriores se conservan.';}
  }
  function removePalmares(recordId){
    const p=byId(palmaresId),r=records(p).find(r=>r.id===recordId);if(!p||!r||!confirm('¿Eliminar este resultado del palmarés?'+(r.source==='palmares'?'':' La participación original permanece en el historial de concursos.')))return;
    try{const next=r.source==='palmares'?records(p).filter(x=>x.id!==recordId):records(p).map(x=>x.id===recordId?{...x,palmaresHidden:true}:x);const saved=savePatch(p.id,{cbCompetitionHistory:next});refresh(p.id);renderPalmares(saved);get('cb-pal-notice').textContent='Resultado eliminado del palmarés.';get('cb-pal-notice').hidden=false;}
    catch{get('cb-pal-notice').textContent='No se pudo eliminar; el resultado anterior se conserva.';get('cb-pal-notice').hidden=false;}
  }
  function renderPalmaresEntry(p){
    const button=get('cb-pal-entry'),count=get('cb-pal-entry-count');if(!button||!count)return;
    const entries=palmaresEntries(p);button.dataset.cbPalOpen=p.id;count.textContent=entries.length?entries.length+' resultado'+(entries.length===1?'':'s')+' · Mejor: '+Math.min(...entries.map(x=>x.position))+'º':'Consultar o añadir resultados';
    for(const role of ['father','mother']){
      const b=get('cb-pal-parent-'+role),parent=byId(p[role+'Id']);if(!b)continue;
      b.hidden=!parent;if(parent)b.dataset.cbPalOpen=parent.id;
    }
  }
  function resultMarkup(p,r) {
    const result=resultFor(p,r);
    if(!result) return '<small class="cb-comp-result-note">'+(r.status==='active'?'Sin clasificación vinculada':'Sin resultado registrado')+'</small>';
    const has=(v)=>v!==undefined&&v!==null&&String(v).trim()!=='';
    return '<div class="cb-comp-metrics"><div><small>Posición</small><strong>'+ (has(result.position)?esc(result.position)+'º':'—')+'</strong></div><div><small>Puntuación</small><strong>'+ (has(result.points)?esc(result.points):'—')+'</strong></div></div>'+
      (result.date?'<small class="cb-comp-result-note">Clasificación importada: '+esc(dateLabel(result.date))+'</small>':'');
  }
  function card(p,r) {
    const status = labels[r.status], isActive=r.status==='active';
    const linked=championships().some(c=>c.id===r.contestId);
    const identity=p.external?'<strong class="cb-comp-name">'+esc(displayPigeonName(p))+'</strong>':'<button type="button" class="cb-comp-name" data-cb-open-pigeon="'+esc(p.id)+'">'+esc(displayPigeonName(p))+'</button>';
    return '<article class="cb-comp-card"><div class="cb-comp-card-head">'+photoMarkup(p)+'<div class="cb-comp-identity">'+identity+'<small>'+esc(p.ring||'Sin anilla')+' · '+(p.external?'Palomo añadido manualmente':esc(colorLabel(p.color)))+'</small><span class="cb-comp-tag '+(isActive?'':'is-complete')+'">'+esc(status)+'</span></div></div>'+
      '<div class="cb-comp-contest"><strong>'+esc(contestTitle(r))+'</strong><small>'+ (linked?'Vinculado a Mis concursos':r.contestId?'Concurso no disponible · nombre conservado':'Registro manual')+'</small></div>'+
      (isActive&&r.nextRelease?'<p class="cb-comp-next">Próxima suelta: <strong>'+esc(dateLabel(r.nextRelease))+'</strong></p>':'')+
      (!isActive&&r.endedAt?'<small class="cb-comp-result-note">Finalizado el '+esc(dateLabel(r.endedAt))+'</small>':'')+
      resultMarkup(p,r)+
      '<div class="cb-comp-card-actions"><button type="button" class="secondary" data-cb-edit-comp="'+esc(r.id)+'" data-pigeon-id="'+esc(p.id)+'">'+(isActive?'Editar / finalizar':'Ver / editar historial')+'</button>'+(p.external?'':'<button type="button" class="secondary" data-cb-open-pigeon="'+esc(p.id)+'">Ver ficha</button>')+'</div></article>';
  }
  function renderCompetitions() {
    const box=get('cb-comp-active'),hist=get('cb-comp-history');if(!box||!hist)return;
    const entries=all(), picker=get('cb-comp-pigeon-filter'), selected=picker.value;
    const ids=new Set(entries.map(x=>x.p.id));
    picker.replaceChildren(new Option('Todos los palomos',''));
    sortPigeons(participants().filter(p=>ids.has(p.id)),'az').forEach(p=>picker.add(new Option(displayPigeonName(p)+' · '+(p.ring||'Sin anilla')+(p.external?' (manual)':''),p.id)));
    picker.value=ids.has(selected)?selected:'';
    const visible=picker.value?entries.filter(x=>x.p.id===picker.value):entries;
    const a=visible.filter(x=>x.r.status==='active'),h=visible.filter(x=>x.r.status!=='active').sort((x,y)=>String(y.r.endedAt||'').localeCompare(String(x.r.endedAt||'')));
    const n=new Set(a.map(x=>x.p.id)).size;
    get('cb-comp-summary').textContent=n+' palomo'+(n===1?'':'s')+' · '+a.length+' '+(a.length===1?'participación activa':'participaciones activas');
    get('cb-comp-history-count').textContent='('+h.length+')';
    box.innerHTML=a.length?a.map(({p,r})=>card(p,r)).join(''):'<div class="cb-comp-empty"><strong>No hay palomos concursando en esta vista</strong><small>Pulsa Añadir participación para asignar un palomo a un concurso.</small></div>';
    hist.innerHTML=h.length?h.map(({p,r})=>card(p,r)).join(''):'<p class="cb-comp-empty">Todavía no hay concursos finalizados.</p>';
    updateCount();
  }
  let edit=null;
  function updateManual() {
    const manual=get('cb-comp-contest').value==='manual';
    get('cb-comp-manual-wrap').hidden=!manual;get('cb-comp-manual').required=manual;
  }
  function updateManualPigeon() {
    const id=get('cb-comp-pigeon').value,p=participantById(id);
    const visible=id===MANUAL_PIGEON||!!(edit&&p?.external);
    get('cb-comp-manual-pigeon-wrap').hidden=!visible;
    get('cb-comp-manual-name').required=visible;
    get('cb-comp-manual-ring').required=visible;
  }
  function startEdit(pigeonId='',recordId='') {
    const p=participantById(pigeonId),r=recordId?records(p).find(x=>x.id===recordId):null;
    if(recordId&&!r)return;
    edit=r?{pigeonId,recordId}:null;
    get('cb-comp-dialog-title').textContent=r?'Editar participación':'Añadir participación';
    const select=get('cb-comp-pigeon');select.replaceChildren(new Option('Selecciona un palomo',''));
    const available = r ? [p] : sortPigeons(participants(),'az');
    available.forEach(p=>select.add(new Option(displayPigeonName(p)+' · '+(p.ring||'Sin anilla')+(p.external?' (manual)':''),p.id)));
    if(!r)select.add(new Option('Introducir nombre y anilla manualmente',MANUAL_PIGEON));
    select.value=pigeonId;select.disabled=!!r;
    get('cb-comp-manual-name').value=r&&p.external?p.name:'';
    get('cb-comp-manual-ring').value=r&&p.external?p.ring:'';
    updateManualPigeon();
    const picker=get('cb-comp-contest');picker.disabled=!!r&&r.status!=='active';picker.replaceChildren(new Option('Selecciona un concurso',''));
    championships().forEach(c=>picker.add(new Option(c.name+(c.year?' · '+c.year:''),'id:'+c.id)));
    if(r?.contestId&&!championships().some(c=>c.id===r.contestId)) picker.add(new Option(r.name+' (no disponible)','id:'+r.contestId));
    picker.add(new Option('Otro concurso (nombre manual)','manual'));
    picker.value=r?.contestId?'id:'+r.contestId:r?'manual':'';
    get('cb-comp-manual').value=r&&!r.contestId?r.name:'';
    get('cb-comp-manual').disabled=!!r&&r.status!=='active';
    get('cb-comp-date').value=r?.nextRelease||'';
    get('cb-comp-state').value=r?.status||'active';
    get('cb-comp-state-wrap').hidden=!r;
    get('cb-comp-error').textContent='';
    updateManual();
    get('cb-comp-dialog').showModal();
  }
  function saveParticipation(e) {
    e.preventDefault();
    let id=get('cb-comp-pigeon').value,p=participantById(id),choice=get('cb-comp-contest').value;
    if(!choice)return;
    const error=get('cb-comp-error'), isNewManual=id===MANUAL_PIGEON, isEditingManual=!!(edit&&p?.external);
    if(isNewManual||isEditingManual){
      const name=get('cb-comp-manual-name').value.trim(),ring=get('cb-comp-manual-ring').value.trim();
      const key=ringKey(ring);if(!name||!key){error.textContent='Introduce el nombre y la anilla del palomo.';return;}
      const known=participants().filter(x=>x.id!==p?.id&&ringKey(x.ring)===key);
      if(known.length){error.textContent='Esa anilla ya está registrada. Selecciona el palomo existente en el desplegable.';return;}
      if(isNewManual){id=makeId('manual-pigeon');p={id,name,ring,external:true};}
      else p={...p,name,ring};
    }
    if(!p)return;
    const old=edit?records(p).find(r=>r.id===edit.recordId):null;
    const contestId=choice.startsWith('id:')?choice.slice(3):'';
    const c=championships().find(x=>x.id===contestId);
    const name=contestId?(c?c.name+(c.year?' · '+c.year:''):old?.name||''):get('cb-comp-manual').value.trim();
    const status=old?get('cb-comp-state').value:'active';
    if(!name){error.textContent='Introduce el nombre del concurso.';return;}
    const match=r=>contestId?r.contestId===contestId:!r.contestId&&norm(r.name)===norm(name);
    if(status==='active'&&active(p).some(r=>r.id!==old?.id&&match(r))){error.textContent='Este palomo ya está asignado a ese concurso.';return;}
    const next={...old,id:old?.id||makeId('comp'),name,contestId,status,nextRelease:get('cb-comp-date').value,startedAt:old?.startedAt||today()};
    if(status!=='active') {
      next.endedAt=old?.endedAt||today();
      next.finalResult=old?.status==='active'?resultFor(p,{...next,status:'active'}):old?.finalResult||null;
    }
    try {
      const patch={cbCompetitionHistory:[...records(p).filter(r=>r.id!==next.id),next]};
      if(p.external)saveExternal(p,patch);else savePatch(id,patch);
      get('cb-comp-dialog').close();
      const filter=get('cb-comp-pigeon-filter');if(filter.value&&filter.value!==id)filter.value='';
      refresh(id);
      if(currentPage!=='palomosConcursando')go('palomosConcursando');
    }catch{error.textContent='No hay espacio suficiente. Conserva una copia de seguridad antes de continuar.';}
  }
  function init() {
    const order=get('cb-pigeon-sort');
    if(order){order.value=sortMode;order.onchange=()=>{sortMode=SORTS.includes(order.value)?order.value:'registration';try{localStorage.setItem(SORT_KEY,sortMode)}catch{}render();};}
    const fields=document.querySelectorAll('[data-cb-pelaje-input]');
    for(const field of fields){
      const wrap=field.closest('.cb-color-field'),panel=wrap.querySelector('.cb-pelaje-panel'),toggle=wrap.querySelector('.cb-pelaje-toggle');
      const list=wrap.querySelector('.cb-pelaje-options');
      const draw=(query='')=>{
        const search=norm(query),items=PELAJE.filter(item=>!search||matchesPelaje(item,search));
        list.innerHTML=items.map(item=>'<button type="button" data-cb-pelaje="'+esc(item[0])+'">'+esc(pelajeLabel(item))+'</button>').join('')+
          (!items.length?'<p class="cb-pelaje-note">Sin coincidencias en el catálogo. Puedes guardar tu propio texto.</p>':'')+
          '<div class="cb-pelaje-mod-title">Marcas complementarias</div>'+MODS.map(item=>'<button type="button" data-cb-pelaje-mod="'+esc(item[0])+'">'+esc(pelajeLabel(item))+(item[2]?' · '+esc(item[2]):'')+'</button>').join('');
      };
      const open=(query='')=>{panel.hidden=false;toggle.setAttribute('aria-expanded','true');draw(query);};
      const close=()=>{panel.hidden=true;toggle.setAttribute('aria-expanded','false');};
      field.addEventListener('focus',()=>open());
      field.addEventListener('input',()=>open(field.value));
      toggle.addEventListener('click',()=>panel.hidden?open():close());
      list.addEventListener('click',e=>{
        const b=e.target.closest('button');if(!b)return;
        if(b.dataset.cbPelaje){field.value=b.dataset.cbPelaje;close();}
        if(b.dataset.cbPelajeMod){const mod=b.dataset.cbPelajeMod;if(!norm(field.value).includes(norm(mod)))field.value=[field.value.trim(),mod].filter(Boolean).join(' ');close();}
      });
      field.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
    }
    const input=get('cb-pigeon-photo-input');
    input.addEventListener('change',async()=>{
      const file=input.files?.[0],id=targetPhoto;input.value='';
      if(!file||!id||photoBusy)return;
      photoBusy=true;msg('Procesando fotografía…');
      try {
        const value=await compress(file);
        savePatch(id,{photo:value});
        refresh(id);msg('Fotografía guardada.');
        if(viewPhoto===id&&get('cb-photo-dialog').open)get('cb-photo-preview').src=value;
      } catch(err) {msg(err.name==='QuotaExceededError'?'No hay espacio para guardar la foto. La anterior se conserva.':('No se pudo guardar la foto: '+err.message),true);alert(get('cb-photo-status').textContent);}
      finally{photoBusy=false;targetPhoto=null;}
    });
    document.addEventListener('click',e=>{
      const b=e.target.closest('button');
      if(!b)return;
      if(b.hasAttribute('data-cb-photo')){e.stopPropagation();showPhoto(b.dataset.cbPhoto);}
      else if(b.hasAttribute('data-cb-open-pigeon'))openPigeon(b.dataset.cbOpenPigeon);
      else if(b.hasAttribute('data-cb-assign'))startEdit(b.dataset.cbAssign);
      else if(b.hasAttribute('data-cb-history')){renderCompetitions();get('cb-comp-pigeon-filter').value=b.dataset.cbHistory;go('palomosConcursando');get('cb-comp-history').closest('details').open=true;}
      else if(b.hasAttribute('data-cb-edit-comp'))startEdit(b.dataset.pigeonId,b.dataset.cbEditComp);
      else if(b.hasAttribute('data-cb-pal-open'))openPalmares(b.dataset.cbPalOpen);
      else if(b.hasAttribute('data-cb-pal-edit'))editPalmares(b.dataset.cbPalEdit);
      else if(b.hasAttribute('data-cb-pal-remove'))removePalmares(b.dataset.cbPalRemove);
    });
    get('cb-photo-close').onclick=closePhoto;
    get('cb-photo-dialog').addEventListener('close',()=>{get('cb-photo-preview').removeAttribute('src');viewPhoto=null;});
    get('cb-photo-replace').onclick=()=>choosePhoto(viewPhoto);
    get('cb-photo-remove').onclick=()=>{
      if(photoBusy||!viewPhoto||!confirm('¿Eliminar la fotografía de este palomo?'))return;
      try{const id=viewPhoto;savePatch(id,{photo:''});closePhoto();refresh(id);msg('Fotografía eliminada.');}catch{msg('No se pudo eliminar la fotografía.',true);}
    };
    get('cb-add-comp').onclick=()=>startEdit(get('cb-comp-pigeon-filter').value);
    get('cb-comp-pigeon-filter').onchange=renderCompetitions;
    document.querySelector('#palomar [data-go="palomosConcursando"]').addEventListener('click',()=>{get('cb-comp-pigeon-filter').value='';});
    get('cb-comp-contest').onchange=updateManual;
    get('cb-comp-pigeon').onchange=updateManualPigeon;
    get('cb-comp-form').addEventListener('submit',saveParticipation);
    get('cb-comp-cancel').onclick=()=>get('cb-comp-dialog').close();
    get('cb-comp-close').onclick=()=>get('cb-comp-dialog').close();
    get('cb-pal-add').onclick=()=>editPalmares();
    get('cb-pal-close').onclick=get('cb-pal-cancel').onclick=()=>get('cb-pal-dialog').close();
    get('cb-pal-form').addEventListener('submit',savePalmares);
    window.addEventListener('storage',e=>{if(e.key==='colombaire_championship_library_v2')renderCompetitions();});
  }
  return {init,photo,photoMarkup,choosePhoto,showPhoto,filteredPigeons,updateCount,renderCompetitions,renderProfile,colorLabel,sortPigeons,palmaresEntries,openPalmares,renderPalmares};
})();

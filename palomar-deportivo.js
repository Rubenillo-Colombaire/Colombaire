/* COLOMBAIRE · Mi Palomar deportivo. Datos locales, ligados al ID de la ficha. */
const CBDeporte = (() => {
  'use strict';
  const get = id => document.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const norm = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase();
  const ringKey = value => norm(value).replace(/[^A-Z0-9]/g,'');
  const labels = {active:'Concursando',finished:'Finalizado',qualified:'Clasificado',withdrawn:'Retirado'};
  const today = () => { const d = new Date(); return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'); };
  const dateLabel = value => /^\d{4}-\d{2}-\d{2}/.test(String(value||'')) ? String(value).slice(0,10).split('-').reverse().join('/') : 'Sin fecha';
  const records = p => Array.isArray(p?.cbCompetitionHistory) ? p.cbCompetitionHistory.filter(r => r && typeof r.id==='string' && typeof r.name==='string' && Object.hasOwn(labels,r.status)) : [];
  const active = p => records(p).filter(r => r.status==='active');
  const all = () => pigeons.flatMap(p => records(p).map(r => ({p,r})));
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
    if (pigeons.filter(x=>ringKey(x.ring)===key).length!==1) return null;
    const found = v.rows.filter(row=>Array.isArray(row)&&ringKey(row[3])===key);
    if(found.length!==1) return null;
    const row = found[0];
    return {position:row[0],points:row[7],date:v.savedAt || ''};
  }
  function savePatch(id, patch) {
    if (!byId(id)) throw Error('La ficha ya no existe.');
    const next = pigeons.map(p=>p.id===id?{...p,...patch}:p);
    // Guardar primero; si falla por cuota el estado anterior permanece íntegro.
    localStorage.setItem('colombaire_pigeons',JSON.stringify(next));
    pigeons = next;
    return byId(id);
  }
  function filteredPigeons() {
    const mode = document.querySelector('#palomar .filters button.selected[data-pigeon-filter]')?.dataset.pigeonFilter || 'Todos';
    const query = norm(get('search')?.value);
    return pigeons.filter(p=>(mode==='Todos'||(mode==='Machos'&&p.sex==='Macho')||(mode==='Hembras'&&p.sex==='Hembra')||(mode==='Activos'&&(p.status||'Activo')==='Activo')) &&
      (!query || [p.name,p.ring,p.color,p.owner,p.sex,p.father,p.mother,p.status].some(v=>norm(v).includes(query))));
  }
  function updateCount() {
    const count = pigeons.filter(p=>active(p).length).length;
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
    if(!byId(id)||photoBusy)return;
    targetPhoto=id; const input=get('cb-pigeon-photo-input');
    input.value='';input.click();
  }
  function showPhoto(id) {
    const p=byId(id);if(!p)return;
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
  }
  function renderProfile(p) {
    const el=get('cb-ficha-photo'); if(!el)return;
    const a=active(p);
    el.innerHTML=photoMarkup(p)+'<div class="cb-ficha-photo-info"><strong>'+esc(displayPigeonName(p))+'</strong><small>'+esc(p.ring||'Sin anilla')+'</small>'+
      (a.length?'<span class="cb-comp-tag">'+a.length+' concurso'+(a.length===1?' activo':'s activos')+'</span><small>'+esc(a.map(contestTitle).join(' · '))+'</small>':'<small>Sin concursos activos</small>')+
      '<button class="cb-comp-link" type="button" data-cb-assign="'+esc(p.id)+'">＋ Asignar concurso</button>'+ (records(p).length?'<button class="cb-comp-link" type="button" data-cb-history="'+esc(p.id)+'">Ver participaciones e historial</button>':'')+'</div>';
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
    return '<article class="cb-comp-card"><div class="cb-comp-card-head">'+photoMarkup(p)+'<div class="cb-comp-identity"><button type="button" class="cb-comp-name" data-cb-open-pigeon="'+esc(p.id)+'">'+esc(displayPigeonName(p))+'</button><small>'+esc(p.ring||'Sin anilla')+' · '+esc(p.color||'Sin pelaje')+'</small><span class="cb-comp-tag '+(isActive?'':'is-complete')+'">'+esc(status)+'</span></div></div>'+
      '<div class="cb-comp-contest"><strong>'+esc(contestTitle(r))+'</strong><small>'+ (linked?'Vinculado a Mis concursos':r.contestId?'Concurso no disponible · nombre conservado':'Registro manual')+'</small></div>'+
      (isActive&&r.nextRelease?'<p class="cb-comp-next">Próxima suelta: <strong>'+esc(dateLabel(r.nextRelease))+'</strong></p>':'')+
      (!isActive&&r.endedAt?'<small class="cb-comp-result-note">Finalizado el '+esc(dateLabel(r.endedAt))+'</small>':'')+
      resultMarkup(p,r)+
      '<div class="cb-comp-card-actions"><button type="button" class="secondary" data-cb-edit-comp="'+esc(r.id)+'" data-pigeon-id="'+esc(p.id)+'">'+(isActive?'Editar / finalizar':'Ver / editar historial')+'</button><button type="button" class="secondary" data-cb-open-pigeon="'+esc(p.id)+'">Ver ficha</button></div></article>';
  }
  function renderCompetitions() {
    const box=get('cb-comp-active'),hist=get('cb-comp-history');if(!box||!hist)return;
    const entries=all(), picker=get('cb-comp-pigeon-filter'), selected=picker.value;
    const ids=new Set(entries.map(x=>x.p.id));
    picker.replaceChildren(new Option('Todos los palomos',''));
    pigeons.filter(p=>ids.has(p.id)).forEach(p=>picker.add(new Option(displayPigeonName(p)+' · '+(p.ring||'Sin anilla'),p.id)));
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
  function startEdit(pigeonId='',recordId='') {
    const p=byId(pigeonId),r=recordId?records(p).find(x=>x.id===recordId):null;
    if(recordId&&!r)return;
    edit=r?{pigeonId,recordId}:null;
    get('cb-comp-dialog-title').textContent=r?'Editar participación':'Añadir participación';
    const select=get('cb-comp-pigeon');select.replaceChildren(new Option('Selecciona un palomo',''));
    const available = r ? [p] : pigeons;
    available.forEach(p=>select.add(new Option(displayPigeonName(p)+' · '+(p.ring||'Sin anilla'),p.id)));
    select.value=pigeonId;select.disabled=!!r;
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
    const id=get('cb-comp-pigeon').value,p=byId(id),choice=get('cb-comp-contest').value;
    if(!p||!choice)return;
    const old=edit?records(p).find(r=>r.id===edit.recordId):null;
    const contestId=choice.startsWith('id:')?choice.slice(3):'';
    const c=championships().find(x=>x.id===contestId);
    const name=contestId?(c?c.name+(c.year?' · '+c.year:''):old?.name||''):get('cb-comp-manual').value.trim();
    const status=old?get('cb-comp-state').value:'active';
    const error=get('cb-comp-error');
    if(!name){error.textContent='Introduce el nombre del concurso.';return;}
    const match=r=>contestId?r.contestId===contestId:!r.contestId&&norm(r.name)===norm(name);
    if(status==='active'&&active(p).some(r=>r.id!==old?.id&&match(r))){error.textContent='Este palomo ya está asignado a ese concurso.';return;}
    const next={id:old?.id||makeId('comp'),name,contestId,status,nextRelease:get('cb-comp-date').value,startedAt:old?.startedAt||today()};
    if(status!=='active') {
      next.endedAt=old?.endedAt||today();
      next.finalResult=old?.status==='active'?resultFor(p,{...next,status:'active'}):old?.finalResult||null;
    }
    try {
      savePatch(id,{cbCompetitionHistory:[...records(p).filter(r=>r.id!==next.id),next]});
      get('cb-comp-dialog').close();
      const filter=get('cb-comp-pigeon-filter');if(filter.value&&filter.value!==id)filter.value='';
      refresh(id);
      if(currentPage!=='palomosConcursando')go('palomosConcursando');
    }catch{error.textContent='No hay espacio suficiente. Conserva una copia de seguridad antes de continuar.';}
  }
  function init() {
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
    get('cb-comp-form').addEventListener('submit',saveParticipation);
    get('cb-comp-cancel').onclick=()=>get('cb-comp-dialog').close();
    get('cb-comp-close').onclick=()=>get('cb-comp-dialog').close();
    window.addEventListener('storage',e=>{if(e.key==='colombaire_championship_library_v2')renderCompetitions();});
  }
  return {init,photo,photoMarkup,choosePhoto,showPhoto,filteredPigeons,updateCount,renderCompetitions,renderProfile};
})();

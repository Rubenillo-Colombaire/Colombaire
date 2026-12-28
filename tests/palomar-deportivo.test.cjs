/* node --test tests/palomar-deportivo.test.cjs
 * Pruebas independientes con datos ficticios y DOM/Canvas simulados.
 * No usa credenciales, datos reales, red ni almacenamiento del usuario. */
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const root=process.env.COLOMBAIRE_TEST_ROOT||path.join(__dirname,'..');
const source=fs.readFileSync(path.join(root,'palomar-deportivo.js'),'utf8');
class Element {
  constructor(){this.value='';this.innerHTML='';this.textContent='';this.hidden=false;this.open=false;this.files=[];this.handlers={};this.options=[];this.dataset={};this.classList={toggle(){}}}
  addEventListener(type,fn){this.handlers[type]=fn}
  setAttribute(name,value){this[name]=value}
  querySelector(s){return this.children?.[s]}
  replaceChildren(...opts){this.options=opts;this.value=opts[0]?.value??''}
  add(opt){this.options.push(opt)}
  showModal(){this.open=true}
  close(){this.open=false;this.handlers.close?.()}
  click(){this.clicked=true}
  removeAttribute(key){delete this[key]}
  closest(){return this.parent||(this.parent=new Element())}
}
const samples=[
 {id:'p1',name:'Ejemplar Uno',ring:'AB123456',color:'Azul',sex:'Macho',status:'Activo'},
 {id:'p2',name:'Ejemplar Dos',ring:'CD456789',color:'Toscada',sex:'Hembra',status:'Activo'},
 {id:'p3',name:'Ejemplar Tres',ring:'CD456789',color:'Rojo',sex:'Macho',status:'Activo'}];
const contests=[{id:'c1',name:'Comarcal de Prueba',year:2027,versions:[{rows:[[7,'Ejemplar Uno','Azul','AB-123456','','',[],1420],[3,'Ejemplar Dos','Toscada','CD456789','','',[],1600]],savedAt:'2026-12-28T15:00:00Z'}]}];
function setup(seed=samples,cs=contests){
  const elements=new Map(),storage=new Map(),listeners={};
  const get=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id)};
  storage.set('colombaire_pigeons',JSON.stringify(seed));
  storage.set('colombaire_championship_library_v2',JSON.stringify(cs));
  let serial=0,quota=false;
  const mode={dataset:{pigeonFilter:'Todos'}};
  const field=get('p-color'),wrap=field.closest(),panel=new Element(),toggle=new Element(),pelajeOptions=new Element();
  panel.hidden=true;wrap.children={'.cb-pelaje-panel':panel,'.cb-pelaje-toggle':toggle,'.cb-pelaje-options':pelajeOptions};
  const document={
    getElementById:get,
    querySelector(s){return s.includes('data-pigeon-filter')?mode:get('nav-button')},
    querySelectorAll(s){return s==='[data-cb-pelaje-input]'?[field]:[]},
    addEventListener(type,fn){listeners[type]=fn},
    createElement(tag){assert.equal(tag,'canvas');return {getContext:()=>({fillRect(){},drawImage(){}}),toDataURL:()=> 'data:image/jpeg;base64,AAAA'};}
  };
  const ctx=vm.createContext({
    document,pigeons:structuredClone(seed),currentId:null,currentPage:'palomar',
    localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>{if(quota)throw Object.assign(Error('quota'),{name:'QuotaExceededError'});storage.set(k,v)}},
    Option:class{constructor(text,value){this.text=text;this.value=value}},
    window:{addEventListener(){}},
    displayPigeonName:p=>p.name||p.ring,
    makeId:()=> 'record-'+(++serial),
    go:id=>{ctx.currentPage=id;vm.runInContext('CBDeporte.renderCompetitions()',ctx)},
    render(){},cbRenderDesc(){},alert(){},confirm:()=>true,
    createImageBitmap:async()=>({width:1200,height:800,close(){}}),
    console,
  });
  vm.runInContext('function byId(id){return pigeons.find(p=>p.id===id)}',ctx);
  vm.runInContext(source+'\nCBDeporte.init();',ctx);
  function add(pigeonId,choice,manual='',date=''){
    get('cb-add-comp').onclick();get('cb-comp-pigeon').value=pigeonId;get('cb-comp-contest').value=choice;
    get('cb-comp-contest').onchange();get('cb-comp-manual').value=manual;get('cb-comp-date').value=date;
    get('cb-comp-form').handlers.submit({preventDefault(){}});
  }
  function click(attrs){
    const button={dataset:attrs,hasAttribute:k=>({'data-cb-photo':'cbPhoto','data-cb-assign':'cbAssign','data-cb-open-pigeon':'cbOpenPigeon','data-cb-edit-comp':'cbEditComp','data-cb-history':'cbHistory','data-cb-pal-open':'cbPalOpen','data-cb-pal-edit':'cbPalEdit','data-cb-pal-remove':'cbPalRemove'})[k] in attrs};
    listeners.click({target:{closest:()=>button},stopPropagation(){}});
  }
  return {ctx,get,mode,add,click,panel,toggle,pelajeOptions,storage,stored:()=>JSON.parse(storage.get('colombaire_pigeons')),external:()=>JSON.parse(storage.get('colombaire_competition_external_pigeons_v1')||'[]'),quota:v=>{quota=v},render:()=>vm.runInContext('CBDeporte.renderCompetitions()',ctx)};
}
test('filtro y búsqueda combinados, no buscan en foto base64',()=>{
 const t=setup();t.mode.dataset.pigeonFilter='Hembras';assert.equal(vm.runInContext('CBDeporte.filteredPigeons().length',t.ctx),1);
 t.get('search').value='Uno';assert.equal(vm.runInContext('CBDeporte.filteredPigeons().length',t.ctx),0);
 t.mode.dataset.pigeonFilter='Todos';assert.equal(vm.runInContext('CBDeporte.filteredPigeons()[0].id',t.ctx),'p1');
});
test('asignación, clasificación exacta, duplicados, anillas ambiguas y registro manual',()=>{
 const t=setup();t.add('p1','id:c1','','2027-01-03');let html=t.get('cb-comp-active').innerHTML;
 assert.match(html,/7º/);assert.match(html,/1420/);assert.match(html,/03\/01\/2027/);assert.match(html,/Vinculado a Mis concursos/);
 t.add('p1','id:c1');assert.match(t.get('cb-comp-error').textContent,/ya está asignado/);assert.equal(t.stored()[0].cbCompetitionHistory.length,1);
 t.add('p2','id:c1');html=t.get('cb-comp-active').innerHTML;assert.match(html,/Ejemplar Dos/);assert.doesNotMatch(html,/1600/);
 t.add('p1','manual','Concurso manual de prueba');assert.match(t.get('cb-comp-active').innerHTML,/Registro manual/);
 assert.equal(t.get('cb-comp-count').textContent,' · 2');
});
test('finalización conserva posición y puntuación, sin conservar participación activa; recarga',()=>{
 const t=setup();t.add('p1','id:c1');const id=t.stored()[0].cbCompetitionHistory[0].id;
 t.click({cbEditComp:id,pigeonId:'p1'});t.get('cb-comp-state').value='qualified';
 t.get('cb-comp-form').handlers.submit({preventDefault(){}});
 const saved=t.stored();assert.equal(saved[0].cbCompetitionHistory[0].status,'qualified');
 assert.equal(saved[0].cbCompetitionHistory[0].finalResult.points,1420);
 assert.doesNotMatch(t.get('cb-comp-active').innerHTML,/Ejemplar Uno/);
 assert.match(t.get('cb-comp-history').innerHTML,/Clasificado/);
 const restored=setup(saved,[]);restored.render();assert.match(restored.get('cb-comp-history').innerHTML,/1420/);
});
test('foto común a lista, ficha, competiciones; reemplazo, cuota y eliminación',async()=>{
 const t=setup();t.add('p1','id:c1');
 t.click({cbPhoto:'p1'});assert.equal(t.get('cb-pigeon-photo-input').clicked,true);
 t.get('cb-pigeon-photo-input').files=[{size:1024,type:'image/png'}];await t.get('cb-pigeon-photo-input').handlers.change();
 const saved=t.stored();assert.equal(saved[0].photo,'data:image/jpeg;base64,AAAA');assert.equal(saved.length,3);
 assert.match(t.get('cb-comp-active').innerHTML,/data:image\/jpeg;base64,AAAA/);
 assert.match(vm.runInContext('CBDeporte.photoMarkup(byId("p1"))',t.ctx),/data:image\/jpeg;base64,AAAA/);
 vm.runInContext('CBDeporte.renderProfile(byId("p1"))',t.ctx);
 assert.match(t.get('cb-ficha-photo').innerHTML,/data:image\/jpeg;base64,AAAA/);
 t.click({cbPhoto:'p1'});assert.equal(t.get('cb-photo-dialog').open,true);
 t.get('cb-photo-replace').onclick();t.quota(true);t.get('cb-pigeon-photo-input').files=[{size:1024,type:'image/png'}];await t.get('cb-pigeon-photo-input').handlers.change();
 assert.equal(t.stored()[0].photo,saved[0].photo);assert.match(t.get('cb-photo-status').textContent,/No hay espacio/);
 t.quota(false);t.get('cb-photo-remove').onclick();assert.equal(t.stored()[0].photo,'');
 assert.equal(t.stored()[0].cbCompetitionHistory.length,1);assert.equal(t.stored().length,3);
});
test('cuota de almacenamiento no altera participación existente',()=>{
 const t=setup();t.quota(true);t.add('p1','id:c1');
 assert.equal(t.stored()[0].cbCompetitionHistory,undefined);assert.match(t.get('cb-comp-error').textContent,/No hay espacio/);
 assert.equal(vm.runInContext('byId("p1").cbCompetitionHistory',t.ctx),undefined);
});
test('validación de foto antigua y HTML/textos escapados',()=>{
 const t=setup([{...samples[0],name:'<img onerror=alert(1)>',photo:'data:image/png;base64,AAAA'},{...samples[1],photo:'javascript:alert(1)'}]);
 assert.match(vm.runInContext('CBDeporte.photoMarkup(byId("p1"))',t.ctx),/&lt;img/);
 assert.match(vm.runInContext('CBDeporte.photoMarkup(byId("p1"))',t.ctx),/data:image\/png/);
 assert.doesNotMatch(vm.runInContext('CBDeporte.photoMarkup(byId("p2"))',t.ctx),/javascript:/);
});
test('integración con HTML, almacenamiento y caché PWA',()=>{
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8'),app=fs.readFileSync(path.join(root,'app.js'),'utf8'),sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
 for(const id of ['cb-comp-active','cb-comp-history','cb-comp-pigeon-filter','cb-comp-pigeon','cb-pigeon-photo-input','cb-photo-dialog','cb-ficha-photo','palomosConcursando'])
  assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 assert.ok(html.indexOf('src="palomar-deportivo.js?v=3"')<html.indexOf('src="app.js?v=3.9-palmares"'));
 assert.match(app,/CBDeporte\.init\(\)/);assert.match(app,/CBDeporte\.renderProfile\(p\)/);
 assert.match(sw,/palomar-deportivo\.js\?v=3/);assert.match(sw,/palomar-deportivo\.css\?v=3/);assert.match(sw,/app\.js\?v=3\.9-palmares/);
});

test('orden alfabético y por edad: sin fecha o fecha inválida quedan al final',()=>{
 const t=setup([{...samples[0],name:'Zeta',birth:'2023-02-15'},{...samples[1],name:'Alfa',birth:'2026-03-10'},{...samples[2],name:'Beta',birth:'2026-02-31'}]);
 const ids=()=>vm.runInContext('CBDeporte.filteredPigeons().map(p=>p.id).join(",")',t.ctx);
 for(const [sort,expected] of [['az','p2,p3,p1'],['za','p1,p3,p2'],['old','p1,p2,p3'],['young','p2,p1,p3']]){
  t.get('cb-pigeon-sort').value=sort;t.get('cb-pigeon-sort').onchange();assert.equal(ids(),expected);
 }
 assert.equal(t.storage.get('colombaire_pigeon_sort_v1'),'young');
 assert.equal(t.stored().map(p=>p.id).join(','),'p1,p2,p3');
});
test('catálogo bilingüe de 13 pelajes y modificadores, admite alias, no pierde texto antiguo',()=>{
 const t=setup();
 t.get('p-color').handlers.focus();assert.equal(t.panel.hidden,false);
 for(const name of ['Azul (Blau)','Gavino (Gavi)','Toscado (Toscat)','Magaño (Moratxo)','Florido (Gallineta / Florit / Favat)','Plumas (Plomes)','Pechina (Pechina)'])assert.ok(t.pelajeOptions.innerHTML.includes(name),name);
 assert.equal((t.pelajeOptions.innerHTML.match(/data-cb-pelaje="/g)||[]).length,13);
 t.get('p-color').value='favat';t.get('p-color').handlers.input();assert.match(t.pelajeOptions.innerHTML,/Florido/);
 t.pelajeOptions.handlers.click({target:{closest:()=>({dataset:{cbPelaje:'Florido'}})}});
 assert.equal(t.get('p-color').value,'Florido');assert.equal(t.panel.hidden,true);
 t.pelajeOptions.handlers.click({target:{closest:()=>({dataset:{cbPelajeMod:'Plumas'}})}});
 assert.equal(t.get('p-color').value,'Florido Plumas');
 assert.equal(vm.runInContext('CBDeporte.colorLabel("Gabino")',t.ctx),'Gavino (Gavi)');
 assert.equal(vm.runInContext('CBDeporte.colorLabel("Mascarado plomes")',t.ctx),'Azul Mascarado (Mascarat) · Plumas (Plomes)');
 assert.equal(vm.runInContext('CBDeporte.colorLabel("Otro nombre histórico")',t.ctx),'Otro nombre histórico');
 t.get('search').value='Roig';assert.equal(vm.runInContext('CBDeporte.filteredPigeons()[0].id',t.ctx),'p3');
});
test('palomo manual vive en registros deportivos, con anilla única, foto e historial',async()=>{
 const data=structuredClone(contests);data[0].versions[0].rows.push([4,'Visitante','','EX1234','','',[],1500]);
 const t=setup(samples,data);
 t.get('cb-add-comp').onclick();t.get('cb-comp-pigeon').value='__cb_manual_pigeon__';t.get('cb-comp-pigeon').onchange();
 assert.equal(t.get('cb-comp-manual-pigeon-wrap').hidden,false);
 t.get('cb-comp-manual-name').value='Visitante';t.get('cb-comp-manual-ring').value='EX-1234';t.get('cb-comp-contest').value='id:c1';
 t.get('cb-comp-form').handlers.submit({preventDefault(){}});
 assert.equal(t.stored().length,3);assert.equal(t.external().length,1);const p=t.external()[0];
 assert.match(t.get('cb-comp-active').innerHTML,/Visitante/);assert.match(t.get('cb-comp-active').innerHTML,/1500/);
 t.click({cbPhoto:p.id});t.get('cb-pigeon-photo-input').files=[{size:1024,type:'image/png'}];await t.get('cb-pigeon-photo-input').handlers.change();
 assert.ok(t.external()[0].photo.startsWith('data:image/jpeg;base64,'));
 t.get('cb-add-comp').onclick();assert.ok(t.get('cb-comp-pigeon').options.some(o=>o.value===p.id));
 t.get('cb-comp-pigeon').value='__cb_manual_pigeon__';t.get('cb-comp-pigeon').onchange();
 t.get('cb-comp-manual-name').value='Duplicado';t.get('cb-comp-manual-ring').value='AB123456';t.get('cb-comp-contest').value='id:c1';
 t.get('cb-comp-form').handlers.submit({preventDefault(){}});assert.match(t.get('cb-comp-error').textContent,/ya está registrada/);assert.equal(t.external().length,1);
 t.click({cbEditComp:p.cbCompetitionHistory[0].id,pigeonId:p.id});t.get('cb-comp-state').value='finished';
 t.get('cb-comp-form').handlers.submit({preventDefault(){}});
 assert.equal(t.external()[0].cbCompetitionHistory[0].finalResult.points,1500);assert.equal(t.stored().length,3);
});

function manualResult(t,type,place,year,position,qualification='',note=''){
 t.get('cb-pal-add').onclick();
 t.get('cb-pal-type').value=type;t.get('cb-pal-town').value=place;t.get('cb-pal-year').value=year;t.get('cb-pal-position').value=position;t.get('cb-pal-qualification').value=qualification;t.get('cb-pal-note').value=note;
 t.get('cb-pal-form').handlers.submit({preventDefault(){}});
}
test('palmarés individual: resultados manuales, medallas, temporadas y recarga',()=>{
 const t=setup();t.click({cbPalOpen:'p1'});assert.equal(t.ctx.currentPage,'palmares');assert.match(t.get('cb-pal-identity').innerHTML,/Ejemplar Uno/);assert.match(t.get('cb-pal-seasons').innerHTML,/Tu palmarés empieza aquí/);
 manualResult(t,'Comarcal','Fortaleny',2024,3,'Intercomarcal');manualResult(t,'Intercomarcal','Beneixida',2025,8);
 assert.equal(t.stored()[0].cbCompetitionHistory.length,2);assert.equal(t.stored()[1].cbCompetitionHistory,undefined);
 const html=t.get('cb-pal-seasons').innerHTML;assert.match(html,/Fortaleny/);assert.match(html,/Beneixida/);assert.match(html,/bronze/);assert.match(html,/Clasificado para Intercomarcal/);assert.ok(html.indexOf('Temporada 2025')<html.indexOf('Temporada 2024'));
 assert.match(t.get('cb-pal-stats').innerHTML,/<strong>3º<\/strong>/);assert.match(t.get('cb-pal-stats').innerHTML,/<strong>1<\/strong><span>Podios/);
 assert.equal(t.get('cb-comp-summary').textContent,'0 palomos · 0 participaciones activas');
 const reload=setup(t.stored(),[]);reload.click({cbPalOpen:'p1'});assert.match(reload.get('cb-pal-seasons').innerHTML,/Fortaleny/);reload.click({cbPalOpen:'p2'});assert.doesNotMatch(reload.get('cb-pal-seasons').innerHTML,/Fortaleny/);
});
test('palmarés: valida, evita duplicado manual, edita y borra solo el resultado seleccionado',()=>{
 const t=setup();t.click({cbPalOpen:'p1'});manualResult(t,'Comarcal','Villa',2024,0);assert.match(t.get('cb-pal-error').textContent,/puesto válido/);assert.equal(t.stored()[0].cbCompetitionHistory,undefined);
 manualResult(t,'Comarcal','Villa',2024,2);manualResult(t,'Comarcal','villa',2024,3);assert.match(t.get('cb-pal-error').textContent,/Ya hay un resultado/);
 const id=t.stored()[0].cbCompetitionHistory[0].id;t.click({cbPalEdit:id});assert.equal(t.get('cb-pal-position').value,2);t.get('cb-pal-position').value=1;t.get('cb-pal-form').handlers.submit({preventDefault(){}});assert.match(t.get('cb-pal-seasons').innerHTML,/gold/);assert.equal(t.stored()[0].cbCompetitionHistory.length,1);
 t.click({cbPalRemove:id});assert.equal(t.stored()[0].cbCompetitionHistory.length,0);assert.match(t.get('cb-pal-seasons').innerHTML,/Tu palmarés empieza aquí/);
});
test('concurso finalizado aparece automáticamente, sin atribuir anilla ambigua ni resultado activo',()=>{
 const t=setup();t.add('p1','id:c1');t.click({cbPalOpen:'p1'});assert.match(t.get('cb-pal-seasons').innerHTML,/Tu palmarés empieza aquí/);
 const id=t.stored()[0].cbCompetitionHistory[0].id;t.click({cbEditComp:id,pigeonId:'p1'});t.get('cb-comp-state').value='finished';t.get('cb-comp-form').handlers.submit({preventDefault(){}});
 t.click({cbPalOpen:'p1'});assert.match(t.get('cb-pal-seasons').innerHTML,/7º/);assert.match(t.get('cb-pal-seasons').innerHTML,/1420 puntos/);assert.match(t.get('cb-pal-seasons').innerHTML,/Temporada 2027/);
 t.click({cbPalRemove:id});assert.equal(t.stored()[0].cbCompetitionHistory[0].finalResult.position,7);assert.equal(t.stored()[0].cbCompetitionHistory[0].palmaresHidden,true);assert.match(t.get('cb-comp-history').innerHTML,/1420/);assert.match(t.get('cb-pal-seasons').innerHTML,/Tu palmarés empieza aquí/);
});
test('palmarés de padres solo por ID confirmado, fotografía real o trofeo, escape de texto y cuota',()=>{
 const t=setup([{...samples[0],fatherId:'p2',mother:'Ejemplar Tres'},{...samples[1],photo:'data:image/png;base64,AAAA'},samples[2]]);
 vm.runInContext('CBDeporte.renderProfile(byId("p1"))',t.ctx);assert.equal(t.get('cb-pal-parent-father').hidden,false);assert.equal(t.get('cb-pal-parent-father').dataset.cbPalOpen,'p2');assert.equal(t.get('cb-pal-parent-mother').hidden,true);
 t.click({cbPalOpen:'p1'});assert.match(t.get('cb-pal-identity').innerHTML,/cb-pal-emblem/);assert.doesNotMatch(t.get('cb-pal-identity').innerHTML,/<img/);
 t.click({cbPalOpen:'p2'});assert.match(t.get('cb-pal-identity').innerHTML,/data:image\/png/);
 manualResult(t,'Otro','<img onerror=alert(1)>',2022,2,'','<script>');assert.match(t.get('cb-pal-seasons').innerHTML,/&lt;img/);assert.match(t.get('cb-pal-seasons').innerHTML,/&lt;script&gt;/);
 t.quota(true);manualResult(t,'Comarcal','Villa',2023,1);assert.match(t.get('cb-pal-error').textContent,/anteriores se conservan/);assert.equal(t.stored()[1].cbCompetitionHistory.length,1);
});
test('palmarés integrado en la ficha y página propia, sin imágenes de archivo',()=>{
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8');for(const id of ['cb-pal-entry','palmares','cb-pal-identity','cb-pal-seasons','cb-pal-form','cb-pal-parent-father','cb-pal-parent-mother'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 assert.match(html,/<section id="ficha"[\s\S]*?id="cb-pal-entry"[\s\S]*?<\/section>/);
 assert.doesNotMatch(html.match(/<section id="palmares"[\s\S]*?<\/section>/)[0],/<img/);
});

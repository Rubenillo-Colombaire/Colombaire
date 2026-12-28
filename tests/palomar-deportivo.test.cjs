/* node --test tests/palomar-deportivo.test.cjs
 * Pruebas independientes con datos ficticios y DOM/Canvas simulados.
 * No usa credenciales, datos reales, red ni almacenamiento del usuario. */
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const root=path.join(__dirname,'..');
const source=fs.readFileSync(path.join(root,'palomar-deportivo.js'),'utf8');
class Element {
  constructor(){this.value='';this.innerHTML='';this.textContent='';this.hidden=false;this.open=false;this.files=[];this.handlers={};this.options=[];this.classList={toggle(){}}}
  addEventListener(type,fn){this.handlers[type]=fn}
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
  const document={
    getElementById:get,
    querySelector(s){return s.includes('data-pigeon-filter')?mode:get('nav-button')},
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
    const button={dataset:attrs,hasAttribute:k=>({'data-cb-photo':'cbPhoto','data-cb-assign':'cbAssign','data-cb-open-pigeon':'cbOpenPigeon','data-cb-edit-comp':'cbEditComp','data-cb-history':'cbHistory'})[k] in attrs};
    listeners.click({target:{closest:()=>button},stopPropagation(){}});
  }
  return {ctx,get,mode,add,click,stored:()=>JSON.parse(storage.get('colombaire_pigeons')),quota:v=>{quota=v},render:()=>vm.runInContext('CBDeporte.renderCompetitions()',ctx)};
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
 assert.ok(html.indexOf('src="palomar-deportivo.js?v=1"')<html.indexOf('src="app.js?v=3.7-deporte"'));
 assert.match(app,/CBDeporte\.init\(\)/);assert.match(app,/CBDeporte\.renderProfile\(p\)/);
 assert.match(sw,/palomar-deportivo\.js\?v=1/);assert.match(sw,/palomar-deportivo\.css\?v=1/);assert.match(sw,/app\.js\?v=3\.7-deporte/);
});

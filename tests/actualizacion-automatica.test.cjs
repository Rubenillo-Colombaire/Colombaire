/* node --test tests/actualizacion-automatica.test.cjs */
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=process.env.COLOMBAIRE_TEST_ROOT||path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const version=JSON.parse(fs.readFileSync(path.join(root,'version.json'),'utf8')).version;
const script=html.match(/<script>\s*\(\(\) => \{\s*const CURRENT='[^']+';[\s\S]*?<\/script>/)[0].replace(/^<script>|<\/script>$/g,'');
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function fixture({remote='9.9z-test',page='inicio',modal=false,focused=false,hidden=false,attempt=null}={}){
 const state={remote,page,modal,focused,hidden,now:1000,reloads:[]},listeners={},windowListeners={},timers=new Map(),storage=new Map(),elements=new Map();let handle=0;
 if(attempt)storage.set('colombaire_auto_update_attempt',attempt);
 function el(id){if(!elements.has(id))elements.set(id,{hidden:true,disabled:false,textContent:'',events:{},addEventListener(k,f){this.events[k]=f}});return elements.get(id)}
 const document={get hidden(){return state.hidden},get activeElement(){return {matches:()=>state.focused}},getElementById:el,querySelector(q){return q==='.page.active'?{id:state.page}:state.modal?{}:null},addEventListener(k,f){listeners[k]=f}};
 const ctx=vm.createContext({document,window:{addEventListener(k,f){windowListeners[k]=f}},navigator:{onLine:true},Date:{now:()=>state.now},URL,console,
   sessionStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
   setTimeout:(f,ms)=>{timers.set(++handle,{f,ms});return handle},clearTimeout:id=>timers.delete(id),
   setInterval:f=>{state.tick=f},
   fetch:async()=>({ok:true,json:async()=>({version:state.remote})}),
   location:{href:'https://example.test/Colombaire/index.html',replace:url=>state.reloads.push(url)}});
 vm.runInContext(script,ctx);
 const check=async()=>{await windowListeners.online();await settle()};
 const runTimer=async()=>{state.now+=3000;const items=[...timers.values()];timers.clear();for(const t of items)t.f();await settle()};
 return {state,storage,el,check,runTimer,listeners,windowListeners};
}
test('version.json, CURRENT y caché del service worker coinciden',()=>{
 assert.match(script,new RegExp("CURRENT='"+version.replace('.','\\.')+"'"));
 assert.ok(fs.readFileSync(path.join(root,'sw.js'),'utf8').includes('-'+version+"'"));
});
test('versión actual no provoca recarga ni aviso',async()=>{
 const f=fixture({remote:version});await f.check();await f.runTimer();assert.equal(f.state.reloads.length,0);assert.equal(f.el('cb-update-banner').hidden,true);
});
test('nueva versión se aplica automáticamente en Inicio, en el mismo origen',async()=>{
 const f=fixture();await f.check();assert.equal(f.el('cb-update-banner').hidden,false);await f.runTimer();
 assert.equal(f.state.reloads.length,1);assert.match(f.state.reloads[0],/^https:\/\/example\.test\/Colombaire\/\?actualizacion=/);assert.equal(f.storage.get('colombaire_auto_update_attempt'),'9.9z-test');
});
test('no interrumpe formularios, diálogos, página secundaria ni pestaña oculta',async()=>{
 for(const opt of [{page:'palomoForm'},{modal:true},{focused:true},{hidden:true}]){
  const f=fixture(opt);await f.check();await f.runTimer();assert.equal(f.state.reloads.length,0);assert.equal(f.el('cb-update-banner').hidden,false);
 }
});
test('cuando vuelve a Inicio puede actualizar y mantiene el aviso manual',async()=>{
 const f=fixture({page:'palomoForm'});await f.check();await f.runTimer();assert.equal(f.state.reloads.length,0);
 f.state.page='inicio';await f.check();await f.runTimer();assert.equal(f.state.reloads.length,1);
});
test('un intento por versión evita bucles si el despliegue tarda',async()=>{
 const f=fixture({attempt:'9.9z-test'});await f.check();await f.runTimer();assert.equal(f.state.reloads.length,0);
 await f.el('cb-update-action').events.click();await settle();assert.equal(f.state.reloads.length,1);
});
test('cerrar el aviso pospone la recarga automática',async()=>{
 const f=fixture();await f.check();f.el('cb-update-close').events.click();await f.runTimer();await f.check();await f.runTimer();assert.equal(f.state.reloads.length,0);
});

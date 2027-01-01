// COLOMBAIRE v1.0c — actualización fiable para iOS/iPhone.
const CACHE='colombaire-shell-v3.5.7-1.0t';
const CORE=['./index.html','./style.css?v=3.6-editar-parejas','./accesos-ilustrados.css?v=2','./colomboterra/acceso.css?v=2','./colomboterra/imagenes/acceso-albufera.webp','./imagenes/accesos/maps-relieve.webp','./imagenes/accesos/meteo-claros.webp','./app.js?v=4.1-editar-parejas','./palomar-deportivo.js?v=4','./palomar-deportivo.css?v=3','./cria-resumen.js?v=3','./colombofrecuencia/index.html','./colombofrecuencia/frecuencia.css','./colombofrecuencia/frecuencia.js','./weather.js?v=0.9z','./home-weather.js?v=1.0b','./manifest.webmanifest','./version.json','./ubicacion-compartida.js?v=1','./splash-bienvenida.jpg','./cabecera-colombaire.png','./palomar.jpg','./genetica.jpg','./salud.jpg','./concursos.jpg','./guia.jpg','./calendario.jpg','./NotoSans-Regular.ttf','./icons/icon-192.png','./icons/icon-512.png','./icons/apple-touch-icon.png?v=2'];
self.addEventListener('message',event=>{if(event.data&&event.data.type==='SKIP_WAITING')self.skipWaiting();});
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(CORE)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('colombaire-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin||!url.pathname.startsWith(new URL(self.registration.scope).pathname))return;
  // Navegaciones: red primero y caché como respaldo sin conexión.
  if(url.pathname.endsWith('/version.json')){event.respondWith(fetch(request,{cache:'no-store'}));return;}
  if(request.mode==='navigate'){
    event.respondWith(fetch(request,{cache:'no-store'}).then(response=>{
      if(response.ok){const copy=response.clone();event.waitUntil(caches.open(CACHE).then(c=>c.put(url.pathname === new URL(self.registration.scope).pathname ? './index.html' : url.pathname + url.search,copy)));}
      return response;
    }).catch(()=>caches.match(url.pathname === new URL(self.registration.scope).pathname ? './index.html' : url.pathname + url.search).then(cached=>cached||Response.error())));
    return;
  }
  // Recursos propios: red primero, con copia offline.
  event.respondWith(fetch(request,{cache:'no-store'}).then(response=>{
    if(response.ok){const copy=response.clone();event.waitUntil(caches.open(CACHE).then(c=>c.put(request,copy)));}
    return response;
  }).catch(()=>caches.match(request).then(cached=>cached||Response.error())));
});


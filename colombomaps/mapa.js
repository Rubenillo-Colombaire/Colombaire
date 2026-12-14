
import {createLocalCartography} from "./cartography.js?v=09.3";
import {bindAutomaticLocation, deviceLocation, forecastSelection, selectForecastPlace} from "../ubicacion-compartida.js?v=1";
const get = id => document.getElementById(id);
const originView = new URLSearchParams(location.search).get('origen');
const returnLink = get('map-return');
if (originView === 'meteo') {
  returnLink.href = '../colombometeo/index.html#panel-fotografico';
  returnLink.querySelector('.return-label').textContent = 'Volver a ColomboMeteo';
} else if (originView === 'portada-meteo') {
  returnLink.href = '../index.html#panel-meteo';
}
const manifestUrl = new URL('https://raw.githubusercontent.com/Rubenillo-Colombaire/Colombaire/colombomaps-datos/manifest.json');

async function currentForecast() {
  try {
    const response = await fetch(manifestUrl, {cache:'no-cache', signal:AbortSignal.timeout(6500)});
    if (!response.ok) return null;
    const data = await response.json();
    const dates = data.hours?.map(Date.parse) ?? [];
    if (!/^\d{10}$/.test(data.assetPath) || !Number.isFinite(Date.parse(data.cycle)) ||
        data.grids?.length !== 5 || dates.length < 2 || data.leadHours?.length !== dates.length ||
        data.gustHours?.length !== dates.length || !Array.isArray(data.probabilities) ||
        dates.some((date, i) => !Number.isFinite(date) || (i > 0 && date <= dates[i - 1])) ||
        dates.at(-1) < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}

const liveForecast = await currentForecast();
const forecast = liveForecast || JSON.parse(get('forecast-data').textContent);
const liveAssets = liveForecast ? new URL(liveForecast.assetPath + '/', manifestUrl) : null;
const geometry = JSON.parse(get('geometry-data').textContent);
const hours = forecast.hours.map(hour => new Date(hour));
const loadedAt=Date.now();
const nextForecastHour=hours.findIndex(hour=>+hour>=loadedAt);
const firstMapHour=nextForecastHour<0?0:nextForecastHour;
const initialHour=nextForecastHour<0?hours.length-1:nextForecastHour;
const layers = [
  {name:'Viento', symbol:'↝', unit:'km/h', ticks:[0,10,20,30,45,65,90], colors:['#344577','#365e91','#318d94','#4cb388','#b6ca64','#f0aa55','#e65a71'], hint:'Viento previsto a 10 m. El color indica la velocidad.'},
  {name:'Rachas', symbol:'⇢', unit:'km/h', ticks:[0,15,25,35,50,70,95], colors:['#334677','#4c639c','#387d9c','#43a797','#b9c460','#f69950','#e15c79'], hint:'Racha máxima prevista a 10 m durante el intervalo indicado.'},
  {name:'Prob. de precipitación', symbol:'%', unit:'%', ticks:[0,10,30,50,70,90,100], colors:['#253c52','#335477','#346591','#378eb4','#2bbfb9','#69d2a8','#ebeb91'], hint:'Probabilidad ENS de al menos 1 mm de precipitación total en 24 h.'},
  {name:'Lluvia acumulada', symbol:'◇', unit:'mm', colors:['#233851','#335f86','#328fbd','#3abfc4','#81d2a0','#e9df78','#ee8759'], hint:'Cantidad de lluvia prevista en el intervalo anterior a la hora elegida.'},
  {name:'Temperatura', symbol:'°', unit:'°C', ticks:[-50,-35,-20,-10,0,5,10,15,20,25,30,35,45,50], colors:['#443271','#634996','#5373bb','#428ac7','#4fc6d5','#36a8ab','#48ba86','#a5c94d','#e6ce52','#f4a144','#eb713c','#d94b43','#ad335f','#782952'], continuous:true, legendTicks:[-40,-20,0,10,20,30,50], hint:'Temperatura del aire a 2 m. Escala fija en °C.'},
  {name:'Nubosidad', symbol:'☁', unit:'%', ticks:[0,25,50,75,100], colors:['#30474c','#5c6c6c','#8d9b9c','#c2cacb','#f5f4ee'], continuous:true, hint:'Cobertura prevista. El tono distingue el predominio de nubes bajas, medias o altas.'}
];
const rainTicks = {3:[0,.2,1,2,5,10,20],6:[0,.5,2,5,10,20,35],12:[0,.5,2,5,10,25,50],24:[0,1,5,10,20,40,70]};
const openingView={lon:-2.86,lat:40.45};
const openingPoint={name:'Catarroja',lon:-.405,lat:39.403};
const xFactor = Math.cos(39 * Math.PI / 180);
const windowButtons = Array.from(document.querySelectorAll('[data-window]'));
const map = get('map');
const field = get('field').getContext('2d');
const motion = get('motion').getContext('2d');
const labels = get('labels').getContext('2d');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const number = new Intl.NumberFormat('es-ES',{maximumFractionDigits:1});
const compass = ['N','NE','E','SE','S','SO','O','NO'];
const state = {
  view:{...openingView}, initialView:true, layer:0, duration:3, mesh:false,
  point:{...openingPoint}, timeZone:'Europe/Madrid',
  hour:initialHour,
  playing:null, width:1, height:1, dpr:1, scale:1, minScale:1, vectors:[], particles:[]
};
const formattedHour = () => new Intl.DateTimeFormat('es-ES',{timeZone:state.timeZone,weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(hours[state.hour]);
const localClock = date => new Intl.DateTimeFormat('es-ES',{timeZone:state.timeZone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(date);
const directionAt = angle => compass[Math.round(angle/45)%8];
const parseColor = hex => [1,3,5].map(start => parseInt(hex.slice(start,start+2),16));
layers.forEach(layer => { layer.rgb=layer.colors.map(parseColor); });

const grids=forecast.grids;
const decodeCache=new Map();
const divisors=[10,10,10,40,10,10];
const formatUtc=value=>new Intl.DateTimeFormat('es-ES',{timeZone:'UTC',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(value))+' UTC';

function wrap(lon) {
  return ((lon+180)%360+360)%360-180;
}
async function decompressAsset(name) {
  if(typeof DecompressionStream!=='function') throw new Error('Abre la previsión en un navegador reciente.');
  const weatherAsset=/^(ifs|ens|aspecto|lluvia|probabilidad)-/.test(name);
  const version=weatherAsset?'?pasada='+encodeURIComponent(forecast.cycle)+'&v=2':'';
  const url = weatherAsset && liveAssets ? new URL(name+'.gz',liveAssets) : './datos/'+name+'.gz'+version;
  const response=await fetch(url);
  if(!response.ok||!response.body) throw new Error('No se pudo descargar '+name+'.');
  const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}
function decode(index,isProbability=false) {
  const key=(isProbability?'p':'d')+index;
  if(decodeCache.has(key)){
    const cached=decodeCache.get(key);decodeCache.delete(key);decodeCache.set(key,cached);return cached;
  }
  const blocks=isProbability?['ens-'+index]:['ifs-'+index+'-0','ifs-'+index+'-1'];
  const work=Promise.all(blocks.map(decompressAsset)).then(buffers=>{
    const arrays=buffers.map(buffer=>isProbability?new Uint8Array(buffer):new Int16Array(buffer));
    const offsets=arrays.map(()=>0);
    const loaded=grids.map((grid,i)=>{
      const field=new Map();
      if(isProbability&&i>2) return field;
      const block=i>2?1:0, data=arrays[block];
      for(const slot of isProbability?[0]:grid.fields){
        const size=grid.rows*grid.columns;
        field.set(slot,data.subarray(offsets[block],offsets[block]+size));
        offsets[block]+=size;
      }
      return field;
    });
    if(arrays.some((data,i)=>offsets[i]!==data.length)) throw new Error('Los datos de esta hora están incompletos.');
    return loaded;
  }).catch(error=>{decodeCache.delete(key);throw error;});
  decodeCache.set(key,work);
  if(decodeCache.size>10) decodeCache.delete(decodeCache.keys().next().value);
  return work;
}
function probabilityPeriod(index=state.hour) {
  const date=hours[index];
  const intervals=forecast.probabilities;
  let i=intervals.findLastIndex(period=>new Date(period.start)<=date&&date<=new Date(period.end));
  if(i<0) return null;
  return {...intervals[i],index:i};
}
function formatPeriod(period) {
  const fmt=new Intl.DateTimeFormat('es-ES',{timeZone:state.timeZone,day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  return fmt.format(new Date(period.start))+' → '+fmt.format(new Date(period.end));
}

async function loadFrame(index,duration) {
  const earlier=hours[index].valueOf()-duration*3600000;
  const previous=hours.findIndex(date=>date.valueOf()===earlier);
  const period=probabilityPeriod(index);
  const [now,old,prob,appearance,waterNow,waterOld,wetProbability]=await Promise.all([
    decode(index),previous<0?null:decode(previous),period?decode(period.index,true):null,
    loadAppearance(index),previous<0?null:decodeWet(index,false),
    previous<0?null:decodeWet(previous,false),period?decodeWet(period.index,true):null,
  ]);
  return {
    now,old,prob,appearance,
    wetRain:waterNow&&waterOld?{current:waterNow,old:waterOld}:null,
    wetProbability:wetProbability?{current:wetProbability}:null
  };
}
function transparentBlend(a,b,c) {
  const p=Math.max(0,Math.min(1,(c-a)/(b-a)));return p*p*(3-2*p);
}
function gridMargin(grid,lon,lat) {
  return Math.min(lon-grid.lon,lat-grid.lat,grid.lon+grid.step*(grid.columns-1)-lon,grid.lat+grid.step*(grid.rows-1)-lat);
}
function resolutionWeights(lon,lat,scale=state.scale) {
  const area=lat>=34?1:2;
  const margin=gridMargin(grids[area],lon,lat);
  if(margin<=0||scale<7) return [0,0,0];
  const region=transparentBlend(0,1.2,margin)*transparentBlend(7,26,scale);
  const detail=transparentBlend(0,.52,margin)*transparentBlend(48,94,scale);
  return [area,region,detail];
}
function interpolate(gridIndex,array,lon,lat) {
  return interpolateValues(grids[gridIndex],array,lon,lat,gridIndex===0);
}
function interpolateValues(grid,array,lon,lat,periodic) {
  if(!array||lat<-90||lat>90) return null;
  const gx=(lon-grid.lon)/grid.step,gy=(lat-grid.lat)/grid.step;
  const left=periodic?Math.floor(gx):Math.max(0,Math.min(grid.columns-2,Math.floor(gx)));
  const right=periodic?(left+1)%grid.columns:left+1;
  const bottom=Math.max(0,Math.min(grid.rows-2,Math.floor(gy)));
  const u=Math.max(0,Math.min(1,gx-left)),v=Math.max(0,Math.min(1,gy-bottom));
  const south=bottom*grid.columns,north=south+grid.columns;
  const a=array[south+left],b=array[south+right],c=array[north+left],d=array[north+right];
  if(a===-32768||b===-32768||c===-32768||d===-32768) return null;
  return (a*(1-u)+b*u)*(1-v)+(c*(1-u)+d*u)*v;
}
function weatherValue(grid,lon,lat,slot) {
  const frame=state.frame;
  if(slot===6) return interpolate(grid,frame.prob?.[grid]?.get(0),lon,lat);
  const value=interpolate(grid,frame.now[grid].get(slot),lon,lat);
  if(value===null) return null;
  if(slot!==3) return value/divisors[slot];
  const previous=interpolate(grid,frame.old?.[grid]?.get(slot),lon,lat);
  return previous===null?null:Math.max(0,(value-previous)/divisors[slot]);
}
function mix(value,next,weight) {
  return next===null?value:value===null?next:value+(next-value)*weight;
}
function atWeather(lon,lat,slot,area,weight,detail) {
  let value=weatherValue(0,lon,lat,slot);
  if(weight>0) value=mix(value,weatherValue(area,lon,lat,slot),weight);
  if(detail>0&&(slot===3||slot===4)) value=mix(value,weatherValue(area+2,lon,lat,slot),detail);
  return value;
}
function vector(lon,lat,scale=state.scale) {
  if(!state.frame||lat<-90||lat>90) return null;
  const local=wrap(lon);
  const [area,weight,detail]=resolutionWeights(local,lat,scale);
  const u=atWeather(local,lat,0,area,weight,detail), v=atWeather(local,lat,1,area,weight,detail);
  return u===null||v===null?null:[u,v];
}
function sample(lon,lat,layer,scale=state.scale) {
  if(!state.frame||lat<-90||lat>90) return null;
  if(layer===0){
    const wind=vector(lon,lat,scale);return wind?Math.hypot(wind[0],wind[1]):null;
  }
  const local=wrap(lon);
  const enhanced=layer===2||layer===3?nativeWetValue(local,lat,layer,scale):layer===4||layer===5?enhancedValue(local,lat,layer,scale):null;
  if(enhanced!==null) return enhanced;
  const [area,weight,detail]=resolutionWeights(local,lat,scale);
  const slot=[null,2,6,3,5,4][layer];
  return atWeather(local,lat,slot,area,weight,detail);
}
function project(lon,lat) {
  return [state.width/2+(lon-state.view.lon)*state.scale*xFactor,state.height/2-(lat-state.view.lat)*state.scale];
}
function projectPin(lon,lat) {
  return project(state.view.lon+wrap(lon-state.view.lon),lat);
}
function unproject(x,y) {
  return [state.view.lon+(x-state.width/2)/(state.scale*xFactor),state.view.lat-(y-state.height/2)/state.scale];
}
function visibleGrid() {
  const [area,weight,detail]=resolutionWeights(state.view.lon,state.view.lat);
  const appearance=state.frame.appearance;
  if(state.layer===5&&appearance){
    const [cloudArea,mixWeight]=cloudDetail(state.view.lon,state.view.lat);
    return mixWeight>.5?grids[cloudArea+2]:globalCloud;
  }
  if(visibleWet()){
    if(state.layer===3){
      const [rainArea,weight]=regionalRainDetail(state.view.lon,state.view.lat);
      if(weight>.5) return grids[rainArea+2];
    }
    return rainGrid;
  }
  if(detail>.45&&(state.layer===3||state.layer===5)) return grids[area+2];
  if(state.layer===4&&appearance&&weight<=.25) return globalTemperature;
  return grids[weight>.25?area:0];
}
function updateResolution() {
  if(!state.frame) return;
  const grid=visibleGrid();
  get('resolution').textContent='Malla '+grid.label+(grid.lat===-90?' · mundial':' · centro del mapa');
  get('mesh').disabled=grid.step*state.scale<4;
  get('mesh').title=get('mesh').disabled?'Acerca el mapa para distinguir la malla':'Mostrar la malla';
}
function paintMesh(ctx,west,south,east,north) {
  const grid=visibleGrid();
  ctx.strokeStyle='rgba(224,255,241,.43)';
  ctx.lineWidth=.65;
  const step=grid.step;
  if(grid.step*state.scale<4) return;
  const a=Math.max(south,grid.lat),b=Math.min(north,grid.lat+(grid.rows-1)*step);
  const l=grid.lat===-90?west:Math.max(west,grid.lon);
  const r=grid.lat===-90?east:Math.min(east,grid.lon+(grid.columns-1)*step);
  if(l>r||a>b) return;
  ctx.beginPath();
  for(let x=Math.ceil(l/step)*step;x<=r+1e-8;x+=step){
    const [px,top]=project(x,b),[,bottom]=project(x,a);ctx.moveTo(px,top);ctx.lineTo(px,bottom);
  }
  for(let y=Math.ceil(a/step)*step;y<=b+1e-8;y+=step){
    const [left,py]=project(l,y),[right]=project(r,y);ctx.moveTo(left,py);ctx.lineTo(right,py);
  }
  ctx.stroke();
}

const appearanceCache=new Map();
const globalCloud={lon:-180,lat:-90,step:.25,columns:1440,rows:721,label:'0,25°'};
const globalTemperature={lon:-180,lat:-90,step:.5,columns:720,rows:361,label:'0,50°'};
const cloudSize=globalCloud.columns*globalCloud.rows;
const halfDegreeSize=globalTemperature.columns*globalTemperature.rows;

function loadAppearance(hour) {
  if(appearanceCache.has(hour)) return appearanceCache.get(hour);
  const job=decompressAsset('aspecto-'+hour).then(buffer=>{
    if(buffer.byteLength!==cloudSize+3*halfDegreeSize) throw new Error('Longitud de malla inesperada.');
    return {
      coverage:new Uint8Array(buffer,0,cloudSize),
      heights:new Uint8Array(buffer,cloudSize,halfDegreeSize),
      temperature:new Int16Array(buffer,cloudSize+halfDegreeSize,halfDegreeSize)
    };
  }).catch(error=>{appearanceCache.delete(hour);throw error;});
  if(appearanceCache.size>=4) appearanceCache.delete(appearanceCache.keys().next().value);
  appearanceCache.set(hour,job);
  return job;
}
function cloudDetail(lon,lat,scale=state.scale) {
  const area=lat>=34?1:2;
  const margin=gridMargin(grids[area],lon,lat);
  return [area,transparentBlend(0,.65,margin)*transparentBlend(10,36,scale)];
}
function enhancedValue(lon,lat,layer,scale) {
  const appearance=state.frame?.appearance;
  if(layer===5){
    if(!appearance) return null;
    const coarse=interpolateValues(globalCloud,appearance.coverage,lon,lat,true);
    const [area,weight]=cloudDetail(lon,lat,scale);
    if(coarse===null) return null;
    return weight>0?mix(coarse/2,weatherValue(area+2,lon,lat,4),weight):coarse/2;
  }
  if(layer===4&&appearance){
    const coarse=interpolateValues(globalTemperature,appearance.temperature,lon,lat,true);
    const [area,weight]=resolutionWeights(lon,lat,scale);
    if(coarse===null) return null;
    return weight>0?mix(coarse/10,weatherValue(area,lon,lat,5),weight):coarse/10;
  }
  return null;
}
function cloudProfile(lon,lat) {
  const appearance=state.frame?.appearance;
  if(!appearance) return .5;
  return (interpolateValues(globalTemperature,appearance.heights,wrap(lon),lat,true)??100)/200;
}
function paintClouds(bitmap,w,h,step) {
  const coverage=new Float32Array(w*h);
  const elevationTone=new Float32Array(w*h);
  for(let y=0;y<h;y+=1){
    const [west,lat]=unproject(step/2,y*step+step/2);
    const lonStep=step/(state.scale*xFactor);
    for(let x=0;x<w;x+=1){
      const offset=y*w+x;
      const lon=west+x*lonStep;
      const value=sample(lon,lat,5);
      if(value===null||value<=0) continue;
      coverage[offset]=value/100;
      elevationTone[offset]=cloudProfile(lon,lat);
    }
  }
  for(let y=0;y<h;y+=1) for(let x=0;x<w;x+=1){
    const i=y*w+x, p=coverage[i];
    if(p<=0) continue;
    const nw=coverage[Math.max(0,y-2)*w+Math.max(0,x-2)];
    const se=coverage[Math.min(h-1,y+2)*w+Math.min(w-1,x+2)];
    const relief=Math.max(-16,Math.min(20,(se-nw)*42));
    const height=elevationTone[i];
    const light=181+58*Math.sqrt(p)+relief;
    const offset=i*4;
    bitmap.data[offset]=light+9*(1-height);
    bitmap.data[offset+1]=light+5+3*height;
    bitmap.data[offset+2]=light+16*height;
    bitmap.data[offset+3]=Math.round(246*Math.pow(p,.78));
  }
}

const rainGrid={lon:-180,lat:-90,step:.25,columns:1440,rows:721,label:'0,25°'};
const wetCache=new Map();
function decodeWet(index,isProbability) {
  const key=(isProbability?'p':'r')+index;
  if(wetCache.has(key)) return wetCache.get(key);
  const work=decompressAsset((isProbability?"probabilidad-":"lluvia-")+index).then(buffer=>{
    const values=isProbability?new Uint8Array(buffer):new Uint16Array(buffer);
    if(values.length!==rainGrid.rows*rainGrid.columns) throw new Error('Malla de precipitación incompleta.');
    return values;
  }).catch(error=>{wetCache.delete(key);throw error;});
  if(wetCache.size>=8) wetCache.delete(wetCache.keys().next().value);
  wetCache.set(key,work);
  return work;
}
function visibleWet(layer=state.layer) {
  return layer===2?state.frame?.wetProbability:layer===3?state.frame?.wetRain:null;
}
function regionalRainDetail(lon,lat,scale=state.scale) {
  const area=lat>=34?1:2;
  const margin=gridMargin(grids[area],lon,lat);
  return [area,transparentBlend(0,.7,margin)*transparentBlend(15,45,scale)];
}
function nativeWetValue(lon,lat,layer,scale) {
  const data=visibleWet(layer);
  if(!data) return null;
  const now=interpolateValues(rainGrid,data.current,lon,lat,true);
  if(now===null||layer===2) return now;
  const previous=interpolateValues(rainGrid,data.old,lon,lat,true);
  if(previous===null) return null;
  const model=Math.max(0,(now-previous)/20);
  const [area,weight]=regionalRainDetail(lon,lat,scale);
  return weight>0?mix(model,weatherValue(area+2,lon,lat,3),weight):model;
}

let physicalGeometry=null;
let placeBuckets=null;
const baseCartography=createLocalCartography(queueMap);
const maxDetailScale=256*2**17/(180*xFactor);

function loadSupportingMaps() {
  decompressAsset('geografia').then(buffer=>{
    physicalGeometry=JSON.parse(new TextDecoder().decode(buffer));
    queueMap();
  }).catch(error=>console.error('No se pudo cargar la costa de detalle.',error));
  decompressAsset('pueblos').then(buffer=>{
    placeBuckets=JSON.parse(new TextDecoder().decode(buffer));
    drawLabels();
  }).catch(error=>console.error('No se pudieron abrir los topónimos.',error));
}
function paintLocalDetail() {
  const [west,north]=unproject(0,0),[east,south]=unproject(state.width,state.height);
  const status=baseCartography.draw(field,[west,south,east,north],state.width,project);
  get('map-attribution').hidden=status==='off';
  get('detail-status').textContent={
    loading:' · Cargando callejero…',error:' · Callejero temporalmente no disponible'
  }[status]??'';
  return status==='ready';
}

function cartographicShapes(group,viewport) {
  const [west,south,east,north]=viewport;
  const visible=[];
  for(const offset of [-360,0,360]) for(const [b,coordinates] of group){
    if(b[2]+offset<west||b[0]+offset>east||b[3]<south||b[1]>north) continue;
    visible.push([coordinates,offset]);
  }
  return visible;
}
function traceCartographicLine(line,offset,shoreline=false) {
  let previous=null;
  for(const point of line){
    const [x,y]=project(point[0]+offset,point[1]);
    const seam=shoreline&&previous&&(
      (Math.abs(point[0])>=179.999&&Math.abs(previous[0])>=179.999&&point[0]*previous[0]>0)||
      (Math.abs(point[1])>=89.999&&Math.abs(previous[1])>=89.999&&point[1]*previous[1]>0)
    );
    if(!previous||seam) field.moveTo(x,y);
    else field.lineTo(x,y);
    previous=point;
  }
}
function paintCartographicPolygons(visible,outline=false) {
  field.beginPath();
  for(const [rings,offset] of visible) for(const ring of rings){
    traceCartographicLine(ring,offset,outline);
    if(!outline) field.closePath();
  }
  if(outline) field.stroke();else field.fill('evenodd');
}
function paintCartographicLines(lines,viewport) {
  field.beginPath();
  for(const [vertices,offset] of cartographicShapes(lines,viewport)) traceCartographicLine(vertices,offset);
  field.stroke();
}
function clipLocalCoast(local,keepInside) {
  const [west,south,east,north]=local.bounds;
  const [left,top]=project(west,north),[right,bottom]=project(east,south);
  field.beginPath();
  if(!keepInside) field.rect(0,0,state.width,state.height);
  field.rect(left,top,right-left,bottom-top);
  field.clip('evenodd');
}
function drawPhysicalMap() {
  const [west,north]=unproject(0,0),[east,south]=unproject(state.width,state.height);
  const viewport=[west,south,east,north];
  const landColor=state.layer===5?'#56634f':'#243c46';
  const oceanColor=state.layer===5?'#233c49':'#172934';
  const clearCoast=state.layer===4||state.layer===5;
  const geo=physicalGeometry;
  const land=cartographicShapes(state.scale>=13?geo.detail:geo.world,viewport);
  const patch=geo.local;
  const [left,bottom,right,top]=patch.bounds;
  const patchVisible=state.scale>=185&&west<right&&east>left&&south<top&&north>bottom;
  field.fillStyle=oceanColor;
  field.fillRect(0,0,state.width,state.height);
  field.fillStyle=landColor;
  paintCartographicPolygons(land);
  if(patchVisible){
    field.save();
    clipLocalCoast(patch,true);
    field.fillStyle=oceanColor;
    field.fillRect(0,0,state.width,state.height);
    field.fillStyle=landColor;
    paintCartographicPolygons(cartographicShapes(patch.land,viewport));
    field.restore();
  }
  paintWeather();
  if(state.mesh) paintMesh(field,west,south,east,north);
  field.lineJoin='round';
  field.lineCap='round';
  const coastColor=clearCoast?'rgba(19,36,39,.83)':'rgba(196,223,217,.67)';
  field.strokeStyle=coastColor;
  field.lineWidth=state.scale>=13?1.02:.75;
  if(patchVisible){
    field.save();
    clipLocalCoast(patch,false);
    paintCartographicPolygons(land,true);
    field.restore();
    paintCartographicLines(patch.shore,viewport);
  }else paintCartographicPolygons(land,true);
  field.strokeStyle=clearCoast?'rgba(22,39,41,.65)':'rgba(183,210,211,.53)';
  field.lineWidth=state.scale>=13?.79:.57;
  paintCartographicLines(geo.borders,viewport);
  if(state.scale>=23){
    field.strokeStyle=clearCoast?'rgba(22,36,35,.46)':'rgba(171,199,196,.28)';
    field.lineWidth=.58;
    paintCartographicLines(geo.provinces,viewport);
  }
}

function styleColor(value,ticks,palette) {
  if (value<=ticks[0]) return palette[0];
  for(let i=1;i<ticks.length;i+=1) {
    if(value<=ticks[i]) {
      const ratio=(value-ticks[i-1])/(ticks[i]-ticks[i-1]);
      return palette[i].map((channel,j)=>palette[i-1][j]+ratio*(channel-palette[i-1][j]));
    }
  }
  return palette[palette.length-1];
}
function paintRings(context,polygons,offset) {
  context.beginPath();
  for(const ring of polygons) {
    for(let i=0;i<ring.length;i+=1) {
      const [x,y]=project(ring[i][0]+offset,ring[i][1]);
      if(i===0) context.moveTo(x,y); else context.lineTo(x,y);
    }
    context.closePath();
  }
}
const raster=document.createElement('canvas');
const rasterContext=raster.getContext('2d');
function paintWeather(opacity=1) {
  if(!state.frame) return;
  const normal=state.scale>55||state.layer===2||state.layer===3?2:3;
  const budget=state.moving?42000:state.localBase?85000:180000;
  const step=Math.max(normal,Math.ceil(Math.sqrt(state.width*state.height/budget)));
  const w=Math.ceil(state.width/step),h=Math.ceil(state.height/step);
  raster.width=w;raster.height=h;
  const bitmap=rasterContext.createImageData(w,h);
  if(state.layer===5){
    paintClouds(bitmap,w,h,step);
    rasterContext.putImageData(bitmap,0,0);
    field.save();
    field.globalAlpha=opacity;
    field.drawImage(raster,0,0,w*step,h*step);
    field.restore();
    return;
  }
  const layer=layers[state.layer],ticks=layer.ticks??rainTicks[state.duration];
  for(let y=0;y<h;y+=1) {
    const [west,lat]=unproject(step/2,y*step+step/2);
    const lonStep=step/(state.scale*xFactor);
    for(let x=0;x<w;x+=1) {
      const lon=west+x*lonStep;
      const value=sample(lon,lat,state.layer);
      if(value===null) continue;
      const offset=(y*w+x)*4;
      const color=styleColor(value,ticks,layer.rgb);
      bitmap.data[offset]=color[0];bitmap.data[offset+1]=color[1];bitmap.data[offset+2]=color[2];
      bitmap.data[offset+3]=state.layer===4?242:
        state.layer===2?Math.round(239*transparentBlend(0,14,value)):
        state.layer===3?Math.round(242*transparentBlend(0,ticks[1],value)):225;
    }
  }
  rasterContext.putImageData(bitmap,0,0);
  field.save();
  field.globalAlpha=opacity;
  field.drawImage(raster,0,0,w*step,h*step);
  field.restore();
}
function drawMap() {
  field.clearRect(0,0,state.width,state.height);
  state.localBase=paintLocalDetail();
  if(state.localBase){
    const opacity=[.25,.30,.66,.70,.29,.48][state.layer];
    paintWeather(opacity);
    if(state.mesh){
      const [west,north]=unproject(0,0),[east,south]=unproject(state.width,state.height);
      paintMesh(field,west,south,east,north);
    }
  }else if(physicalGeometry) drawPhysicalMap();
  else drawBasicMap();
  drawLabels();updateResolution();
  motion.clearRect(0,0,state.width,state.height);
  state.particles=[];
}
function drawBasicMap() {
  const cloud=state.layer===5, highContrast=cloud||state.layer===4;
  field.fillStyle=cloud?'#233c49':'#172934';
  field.fillRect(0,0,state.width,state.height);
  const detailed=state.scale>=17;
  const localCodes=new Set(geometry.local.map(country=>country.code));
  const countries=detailed?geometry.world.filter(country=>!localCodes.has(country.code)).concat(geometry.local):geometry.world;
  const [west,north]=unproject(0,0),[east,south]=unproject(state.width,state.height);
  const visible=[];
  for(const offset of [-360,0,360]) for(const country of countries) {
    const b=country.bounds;
    if(b[2]+offset<west||b[0]+offset>east||b[3]<south||b[1]>north) continue;
    visible.push([country,offset]);
    paintRings(field,country.rings,offset);
    field.fillStyle=cloud?(country.code==='ESP'?'#59664e':'#505e4f'):(country.code==='ESP'?'#334948':'#243c46');
    field.fill('evenodd');
  }
  paintWeather();
  if(state.mesh) paintMesh(field,west,south,east,north);
  field.lineJoin='round';
  if(detailed&&west<7&&east>-20&&north>26&&south<46){
    paintRings(field,geometry.regions,0);
    field.lineWidth=highContrast?1.16:.65;field.strokeStyle=highContrast?'rgba(16,30,33,.72)':'rgba(12,30,36,.43)';field.stroke();
    if(highContrast){field.lineWidth=.42;field.strokeStyle='rgba(246,245,230,.48)';field.stroke();}
  }
  for(const [country,offset] of visible) {
    paintRings(field,country.rings,offset);
    if(highContrast){
      field.lineWidth=detailed?(country.code==='ESP'?2.65:2.15):1.65;
      field.strokeStyle='rgba(13,26,29,.88)';field.stroke();
      field.lineWidth=detailed?(country.code==='ESP'?1.08:.75):.53;
      field.strokeStyle='rgba(249,244,219,.84)';field.stroke();
    }else{
      field.strokeStyle='rgba(223,244,237,.52)';
      field.lineWidth=country.code==='ESP'?1.05:.67;field.stroke();
    }
  }
}
function placeTier() {
  if(state.scale<=fitSpainScale()*1.04) return -1;
  const span=Math.min(state.width/(state.scale*xFactor),state.height*1.75/state.scale);
  const tiers=[145,55,23,12,7,4.8];
  const tier=tiers.findIndex(limit=>span>limit);
  return tier===-1?tiers.length:tier;
}
function viewportPlaces(tier) {
  if(tier<0||!placeBuckets) return [];
  const [west,north]=unproject(0,0),[east,south]=unproject(state.width,state.height);
  const firstColumn=Math.floor((west+180)/5);
  const lastColumn=Math.min(firstColumn+71,Math.floor((east+180)/5));
  const firstBand=Math.max(0,Math.floor((south+90)/5));
  const lastBand=Math.min(36,Math.floor((north+90)/5));
  const visible=[];
  for(let column=firstColumn;column<=lastColumn;column+=1) {
    const wrapped=((column%72)+72)%72;
    for(let band=firstBand;band<=lastBand;band+=1) {
      for(const entry of placeBuckets[wrapped+':'+band]??[]) {
        if(entry[3]>tier) break;
        if(entry[2]<south||entry[2]>north) continue;
        visible.push(entry);
      }
    }
  }
  return visible.sort((a,b)=>a[3]-b[3]||b[4]-a[4]);
}
function intersects(box,other) {
  return box[0]<other[2]&&box[2]>other[0]&&box[1]<other[3]&&box[3]>other[1];
}
function mapControlBounds() {
  const {left,top}=map.getBoundingClientRect();
  return Array.from(map.querySelectorAll('.panel-float:not([hidden]),.map-attribution:not([hidden])'),element=>{
    const rect=element.getBoundingClientRect();
    return [rect.left-left-4,rect.top-top-4,rect.right-left+4,rect.bottom-top+4];
  });
}
function placeLabel(x,y,width) {
  return [
    {bounds:[x-width/2-3,y-19,x+width/2+3,y-3],x,y:y-6,align:'center'},
    {bounds:[x+3,y-8,x+width+9,y+8],x:x+6,y:y+4,align:'left'},
    {bounds:[x-width-9,y-8,x-3,y+8],x:x-6,y:y+4,align:'right'},
    {bounds:[x-width/2-3,y+3,x+width/2+3,y+19],x,y:y+15,align:'center'}
  ];
}
function drawLabels() {
  labels.clearRect(0,0,state.width,state.height);
  const point=projectPin(state.point.lon,state.point.lat);
  const pointVisible=point[0]>=0&&point[0]<=state.width&&point[1]>=0&&point[1]<=state.height;
  const occupied=mapControlBounds();
  state.visiblePlaces=[];
  let pinLabel=null;
  const pinValue=readingText(sample(state.point.lon,state.point.lat,state.layer,Infinity),state.layer,true);
  const pinText=pinValue?state.point.name+"  "+pinValue:state.point.name;
  if(pointVisible) {
    labels.font='600 12px "Segoe UI", sans-serif';
    const textWidth=labels.measureText(pinText).width;
    const [x,y]=point;
    occupied.push([x-7,y-7,x+7,y+7]);
    const pinCandidates=placeLabel(x,state.localBase?y-9:y,textWidth);
    const priority=state.localBase?[0,1,2,3]:[1,2,0,3];
    pinLabel=priority.map(index=>pinCandidates[index])
      .find(label=>fitsMap(label.bounds)&&!occupied.slice(0,-1).some(other=>intersects(label.bounds,other)));
    if(pinLabel) occupied.push(pinLabel.bounds);
  }
  const tier=placeTier();
  const density=state.localBase?65000:21000;
  const maxLabels=Math.max(state.localBase?3:6,Math.min(state.localBase?20:42,Math.round(state.width*state.height/density)));
  for(const place of viewportPlaces(tier)) {
    const [name,lon,lat,level]=place;
    const [x,y]=projectPin(lon,lat);
    if(x<6||x>state.width-6||y<6||y>state.height-6) continue;
    if(pointVisible){
      const samePlace=name===state.point.name&&Math.hypot(lon-state.point.lon,lat-state.point.lat)<.02;
      if(samePlace||Math.hypot(x-point[0],y-point[1])<8) continue;
    }
    const dot=[x-3,y-3,x+3,y+3];
    if(occupied.some(other=>intersects(dot,other))) continue;
    labels.font=(level<=2?'600 12px':'500 11px')+' "Segoe UI", sans-serif';
    const value=readingText(sample(lon,lat,state.layer,Infinity),state.layer,true);
    if(state.localBase&&!value) continue;
    const text=state.localBase?value:value?name+"  "+value:name;
    const width=labels.measureText(text).width;
    const positions=placeLabel(x,state.localBase?y-9:y,width+(state.localBase?10:0));
    const position=positions.find(label=>fitsMap(label.bounds)&&!occupied.some(other=>intersects(label.bounds,other)));
    if(!position) continue;
    occupied.push(position.bounds,dot);
    if(state.localBase) paintWeatherBadge(text,position,width);
    else{
      labels.fillStyle='#d6eae5';
      labels.beginPath();labels.arc(x,y,level<=2?2:1.5,0,Math.PI*2);labels.fill();
      paintLabel(text,position,level<=2?'#f3fff8':'#dceee9',level<=2?3.1:2.6);
    }
    state.visiblePlaces.push({name,lon,lat,x,y,bounds:position.bounds,value});
    if(state.visiblePlaces.length>=maxLabels) break;
  }
  if(!pointVisible) return;
  const [x,y]=point;
  labels.beginPath();labels.arc(x,y,7,0,Math.PI*2);
  labels.fillStyle='#112e35';labels.fill();labels.strokeStyle='#d6ffe7';labels.lineWidth=1.7;labels.stroke();
  labels.beginPath();labels.arc(x,y,2.7,0,Math.PI*2);labels.fillStyle='#b4efcd';labels.fill();
  if(pinLabel){
    labels.font='600 12px "Segoe UI", sans-serif';
    paintLabel(pinText,pinLabel,'#effff5',3.8);
  }
}
function paintWeatherBadge(value,position,width) {
  const {x,y,align}=position;
  const left=align==='left'?x:align==='right'?x-width:x-width/2;
  labels.fillStyle='#172b35e8';
  labels.beginPath();
  labels.roundRect(left-4,y-11,width+8,15,4);
  labels.fill();
  labels.textAlign=align;
  labels.fillStyle='#f4fff9';
  labels.fillText(value,x,y);
}
function fitsMap(box) {
  return box[0]>=4&&box[1]>=4&&box[2]<=state.width-4&&box[3]<=state.height-4;
}
function paintLabel(name,position,color,outline) {
  labels.lineJoin='round';labels.textAlign=position.align;
  labels.lineWidth=outline;labels.strokeStyle='#142934';
  labels.strokeText(name,position.x,position.y);
  labels.fillStyle=color;labels.fillText(name,position.x,position.y);
}

function windEnabled() {
  return state.layer===0 && Boolean(state.frame) && get('wind-motion').checked;
}
function newParticle() {
  return {x:Math.random()*state.width,y:Math.random()*state.height,life:20+Math.random()*75};
}
function screenWind(lon,lat) {
  const wind=vector(lon,lat);
  if(!wind) return null;
  const longitudeScale=Math.max(.20,Math.cos(lat*Math.PI/180));
  return [wind[0]*xFactor/longitudeScale,wind[1]];
}
function arrow(x,y,dx,dy) {
  motion.moveTo(x-dx*.5,y-dy*.5);motion.lineTo(x+dx*.5,y+dy*.5);
  motion.lineTo(x+dx*.2-dy*.27,y+dy*.2+dx*.27);
  motion.moveTo(x+dx*.5,y+dy*.5);motion.lineTo(x+dx*.2+dy*.27,y+dy*.2-dx*.27);
}
function drawArrows() {
  motion.clearRect(0,0,state.width,state.height);
  if(state.layer!==0) return;
  motion.strokeStyle=state.localBase?'rgba(20,69,82,.70)':'rgba(227,255,247,.55)';motion.lineWidth=1;
  motion.beginPath();
  for(let y=29;y<state.height;y+=43) for(let x=25;x<state.width;x+=43) {
    const [lon,lat]=unproject(x,y);
    const wind=screenWind(lon,lat);
    if(!wind) continue;
    const length=Math.hypot(...wind);
    if(length>=.5) arrow(x,y,wind[0]/length*10,-wind[1]/length*10);
  }
  motion.stroke();
}
let windFrame=0,lastFrame=0;
function animate(frameTime) {
  windFrame=0;
  if(!windEnabled()||document.hidden) return;
  const elapsed=lastFrame?Math.min((frameTime-lastFrame)/16.7,2.5):1;
  if(elapsed<.86){windFrame=requestAnimationFrame(animate);return;}
  lastFrame=frameTime;
  const count=Math.round(Math.min(1500,Math.max(210,state.width*state.height/650)));
  while(state.particles.length<count) state.particles.push(newParticle());
  motion.globalCompositeOperation='destination-in';
  motion.fillStyle='rgba(0,0,0,.91)';motion.fillRect(0,0,state.width,state.height);
  motion.globalCompositeOperation='source-over';
  motion.beginPath();motion.strokeStyle=state.localBase?'rgba(20,69,82,.66)':'rgba(214,255,243,.61)';motion.lineWidth=.9;
  state.particles.forEach((particle,i) => {
    if(particle.life<=0||particle.x<0||particle.x>=state.width||particle.y<0||particle.y>=state.height) {
      state.particles[i]=newParticle();return;
    }
    const wind=screenWind(...unproject(particle.x,particle.y));
    if(!wind||Math.hypot(...wind)<.55){particle.life-=3;return;}
    const pace=elapsed*.086;
    motion.moveTo(particle.x,particle.y);
    particle.x+=wind[0]*pace;particle.y-=wind[1]*pace;particle.life-=elapsed;
    motion.lineTo(particle.x,particle.y);
  });
  motion.stroke();
  windFrame=requestAnimationFrame(animate);
}
function syncWind() {
  if(windEnabled()){
    if(!windFrame&&!document.hidden){lastFrame=0;windFrame=requestAnimationFrame(animate);}
  } else {
    if(windFrame) cancelAnimationFrame(windFrame);
    windFrame=0;
    drawArrows();
  }
}
function updateLegend() {
  const layer=layers[state.layer], ticks=layer.ticks??rainTicks[state.duration];
  const title='<div class="legend-head"><b>'+layer.name+'</b><span>'+layer.unit+'</span></div>';
  if(layer.continuous){
    const minimum=ticks[0],maximum=ticks.at(-1);
    const percent=value=>100*(value-minimum)/(maximum-minimum);
    const stops=layer.colors.map((color,i)=>color+' '+percent(ticks[i])+'%').join(',');
    get('legend').innerHTML=title+'<div class="continuous-ramp" style="background:linear-gradient(90deg,'+stops+')"></div>'
      +'<div class="continuous-labels">'+(layer.legendTicks??ticks).map(value=>'<span style="left:'+percent(value)+'%">'+number.format(value)+'</span>').join('')+'</div>';
    return;
  }
  get('legend').innerHTML=title+'<div class="swatches">'+layer.colors.map(color=>'<i style="background:'+color+'"></i>').join('')+'</div>'
    +'<div class="ticks">'+ticks.map((tick,i)=>'<span>'+(i===ticks.length-1&&state.layer!==2?'≥':'')+number.format(tick)+'</span>').join('')+'</div>';
}
function colorForLayer(value,index) {
  const layer=layers[index];
  return styleColor(value,layer.ticks??rainTicks[state.duration],layer.rgb);
}
function readingText(value,index,compact=false) {
  if(value===null) return compact?'':'Sin datos';
  if(index===2) return number.format(Math.round(value))+' %';
  return number.format(value)+(compact&&index===4?'°':' '+layers[index].unit);
}
function luminance(rgb) {
  const linear=rgb.map(channel=>channel/255).map(value=>value<=.04045?value/12.92:((value+.055)/1.055)**2.4);
  return linear[0]*.2126+linear[1]*.7152+linear[2]*.0722;
}
const rgbText=channels=>'rgb('+channels.map(Math.round).join(',')+')';
function readingColor(rgb) {
  const panel=luminance([20,33,40]);
  let visible=rgb;
  for(let weight=.1;(luminance(visible)+.05)/(panel+.05)<4.6&&weight<=1;weight+=.1) {
    visible=rgb.map(component=>component+(255-component)*weight);
  }
  return rgbText(visible);
}
function updateReadings() {
  get('point-name').textContent=state.point.name;
  const {lat,lon}=state.point;
  get('coordinates').textContent=number.format(Math.abs(lat))+'° '+(lat<0?'S':'N')+' · '+number.format(Math.abs(lon))+'° '+(lon<0?'O':'E')+' · interpolado';
  const wind=vector(lon,lat,Infinity);
  const bearing=wind&&Math.hypot(...wind)>=.55?(Math.atan2(-wind[0],-wind[1])*180/Math.PI+360)%360:null;
  const rows=layers.map((layer,i)=>{
    const value=i===0?(wind&&Math.hypot(...wind)):sample(lon,lat,i,Infinity);
    const direction=i===0&&bearing!==null?' · '+directionAt(bearing):'';
    const name=i===2?'Prob. precip. · 24 h':i===1&&forecast.gustHours[state.hour]?'Racha · '+forecast.gustHours[state.hour]+' h':i===3?'Lluvia · '+state.duration+' h':layer.name;
    const row=document.createElement('div');
    row.classList.toggle('selected',i===state.layer);
    const title=document.createElement('dt');
    const reading=document.createElement('dd');
    title.textContent=name;
    reading.textContent=readingText(value,i)+direction;
    if(value!==null){
      const color=colorForLayer(value,i);
      reading.className='with-value';
      reading.style.setProperty('--scale-color',rgbText(color));
      reading.style.color=readingColor(color);
    }
    row.append(title,reading);
    return row;
  });
  get('readings').replaceChildren(...rows);
  get('point-time').textContent=formattedHour();
  const highlights=[[0,'Viento'],[1,'Rachas'],[3,'Lluvia · '+state.duration+' h']];
  get('point-highlights').replaceChildren(...highlights.map(([index,label])=>{
    const row=rows[index].cloneNode(true);
    row.querySelector('dt').textContent=label;
    if(index===0) row.querySelector('dd').textContent=readingText(wind&&Math.hypot(...wind),0);
    return row;
  }));
}
function updateTime() {
  get('hour').textContent=formattedHour();
  get('time').value=state.hour;get('time').setAttribute('aria-valuetext',formattedHour());
  get('previous').disabled=state.hour===firstMapHour;get('next').disabled=state.hour===hours.length-1;
  const zone=state.timeZone==='Atlantic/Canary'?'Hora canaria':'Hora peninsular';
  get('time-note').textContent=zone+' · Paso '+(forecast.leadHours[state.hour]<=144?'3 h':'6 h')+' · +'+forecast.leadHours[state.hour]+' h';
  for(const button of get('days').children) button.setAttribute('aria-pressed',String(zoneDay(hours[Number(button.dataset.hour)])===zoneDay(hours[state.hour])));
}
function zoneDay(date) {
  return new Intl.DateTimeFormat('es-ES',{timeZone:state.timeZone,day:'numeric',month:'numeric'}).format(date);
}
function makeDays() {
  const unique=new Set();
  get('days').replaceChildren();
  hours.forEach((hour,i) => {
    if(i<firstMapHour) return;
    const date=zoneDay(hour);
    if(unique.has(date)) return;
    unique.add(date);
    const button=document.createElement('button');button.type='button';button.dataset.hour=i;
    button.textContent=new Intl.DateTimeFormat('es-ES',{timeZone:state.timeZone,weekday:'short',day:'numeric'}).format(hour);
    button.addEventListener('click',()=>setHour(i));get('days').append(button);
  });
}
function updateLayer() {
  const layer=layers[state.layer];
  get('map-title').textContent=layer.name;
  const date=hours[state.hour];
  const gustSpan=forecast.gustHours[state.hour];
  const start=new Date(date.valueOf()-(state.layer===3?state.duration:gustSpan)*3600000);
  const rainAvailable=rainWindowAvailable(state.hour,state.duration);
  const period=probabilityPeriod();
  const timeText=zoneDay(start)===zoneDay(date)?localClock(start)+'–'+localClock(date):formatPeriod({start,end:date});
  get('map-subtitle').textContent=state.layer===0?'A 10 m · '+localClock(date):
    state.layer===1?(gustSpan?'Racha máxima · '+gustSpan+' h · '+timeText:'Sin salida de rachas para esta hora'):
    state.layer===2?(period?'≥ 1 mm · '+formatPeriod(period):'Sin intervalo ENS'):
    state.layer===3?(rainAvailable?'Previsión '+state.duration+' h · '+timeText:'Intervalo sin salida del modelo'):
    state.layer===4?'A 2 m · '+localClock(date):'Cobertura prevista · '+localClock(date);
  get('layer-hint').textContent=layer.hint;
  get('mobile-layer-name').textContent=layer.name+' · '+layer.unit;
  get('wind-control').hidden=state.layer!==0;
  get('rain-control').hidden=state.layer!==3;
  for(const button of get('layers').children) button.setAttribute('aria-pressed',String(Number(button.dataset.layer)===state.layer));
  for(const button of windowButtons){
    const span=Number(button.dataset.window);
    button.disabled=!rainWindowAvailable(state.hour,span);
    button.setAttribute('aria-pressed',String(span===state.duration));
  }
  updateLegend();
}
function redraw() {
  drawMap();syncWind();
}
let frameRequest=0;
let requestedHour=state.hour;
let requestedDuration=state.duration;
let initialMapsLoaded=false;
const frameStatus=get('frame-status');
const forecastAge=document.createElement('small');
forecastAge.className=frameStatus.className;
forecastAge.setAttribute('role','status');
frameStatus.before(forecastAge);
function updateForecastAge() {
  const age=Date.now();
  const expired=age>+hours.at(-1);
  forecastAge.hidden=!expired&&age-Date.parse(forecast.cycle)<24*60*60*1000;
  forecastAge.textContent=expired
    ? 'Previsión caducada. Archivo hasta '+formatUtc(hours.at(-1))+'.'
    : 'Previsión de la pasada del '+formatUtc(forecast.cycle)+'.';
}
document.addEventListener('visibilitychange',updateForecastAge);
updateForecastAge();
async function updateFrame(index=requestedHour,duration=requestedDuration) {
  const request=++frameRequest;
  requestedHour=index;
  requestedDuration=duration;
  frameStatus.hidden=false;
  frameStatus.textContent='Cargando previsión…';
  try {
    const result=await loadFrame(index,duration);
    if(request!==frameRequest) return;
    state.frame=result;
    state.hour=index;
    state.duration=duration;
    frameStatus.hidden=true;
    updateTime();updateLayer();updateReadings();redraw();
    if(!initialMapsLoaded){
      initialMapsLoaded=true;
      requestAnimationFrame(loadSupportingMaps);
    }
  } catch(error) {
    if(request!==frameRequest) return;
    requestedHour=state.hour;
    requestedDuration=state.duration;
    updateTime();updateLayer();
    frameStatus.textContent='No se pudo cargar la hora elegida. Vuelve a seleccionarla.';
    console.error(error);
  }
}
function rainWindowAvailable(index,span) {
  return index>0&&hours.some(time=>+time===+hours[index]-span*3600000);
}
function setHour(index) {
  const next=Math.min(hours.length-1,Math.max(firstMapHour,index));
  return updateFrame(next,requestedDuration);
}
function minimumScale() {
  return Math.max(state.width/(360*xFactor),state.height/180);
}
function fitSpainScale() {
  const fit=Math.min((state.width-22)/(17.3*xFactor),(state.height-26)/10.3);
  return Math.max(minimumScale(),fit);
}
function resetView() {
  state.view={...openingView};
  state.initialView=true;
  state.scale=fitSpainScale();
  constrainView();
  redraw();
}
function setCanvasSizes() {
  const rect=map.getBoundingClientRect();
  if(rect.width<64||rect.height<64) return;
  const dpr=Math.min(2,devicePixelRatio||1);
  if(rect.width===state.width&&rect.height===state.height&&dpr===state.dpr) return;
  state.width=rect.width;state.height=rect.height;state.dpr=dpr;
  for(const context of [field,motion,labels]){
    context.canvas.width=Math.round(state.width*dpr);
    context.canvas.height=Math.round(state.height*dpr);
    context.setTransform(dpr,0,0,dpr,0,0);
  }
  state.scale=state.initialView?fitSpainScale():Math.max(minimumScale(),state.scale);
  constrainView();
  redraw();
}
function constrainView() {
  state.view.lon=wrap(state.view.lon);
  const latitudeLimit=Math.max(0,90-state.height/(2*state.scale));
  state.view.lat=Math.min(latitudeLimit,Math.max(-latitudeLimit,state.view.lat));
  get('zoom-out').disabled=state.scale<=minimumScale()*(1+1e-9);
  get('zoom-in').disabled=state.scale>=maxDetailScale;
}
function zoom(factor,x=state.width/2,y=state.height/2,endX=x,endY=y) {
  const [lon,lat]=unproject(x,y);
  const scale=Math.min(maxDetailScale,Math.max(minimumScale(),state.scale*factor));
  if(scale===state.scale&&x===endX&&y===endY) return;
  state.scale=scale;
  const [newLon,newLat]=unproject(endX,endY);
  state.view.lon+=lon-newLon;state.view.lat+=lat-newLat;
  state.initialView=false;
  constrainView();queueMovement();
}
let renderPending=false;
function queueMap() {
  if(renderPending) return;
  renderPending=true;
  requestAnimationFrame(()=>{renderPending=false;redraw();});
}
let movementTimer=0;
function queueMovement() {
  state.moving=true;
  queueMap();
  clearTimeout(movementTimer);
  movementTimer=setTimeout(()=>{state.moving=false;queueMap();},140);
}
function pick(x,y) {
  const [rawLon,lat]=unproject(x,y);
  const lon=wrap(rawLon);
  const nearest=state.visiblePlaces.find(place=>{
    const [left,top,right,bottom]=place.bounds;
    return Math.hypot(x-place.x,y-place.y)<=7||(x>=left&&x<=right&&y>=top&&y<=bottom);
  });
  const precedingPoint=state.point;
  const marker=projectPin(state.point.lon,state.point.lat);
  if(nearest) state.point={name:nearest.name,lon:nearest.lon,lat:nearest.lat};
  else if(Math.hypot(x-marker[0],y-marker[1])>8) state.point={name:'Punto seleccionado',lon,lat};
  if(state.point!==precedingPoint) showLocationStatus('');
  updateReadings();drawLabels();hourlyPointChanged();
}
function position(event) {
  const rect=map.getBoundingClientRect();return [event.clientX-rect.left,event.clientY-rect.top];
}
const pointers=new Map();
let moved=false,anchor=null;
map.addEventListener('dragstart',event=>event.preventDefault());
map.addEventListener('pointerdown',event=>{
  if(event.target.closest('button,a')||event.button!==0||pointers.size>=2) return;
  event.preventDefault();
  const p=position(event);
  pointers.set(event.pointerId,p);
  map.setPointerCapture(event.pointerId);
  if(pointers.size===1){anchor=p;moved=false;}
  else moved=true;
});
map.addEventListener('pointermove',event=>{
  if(!pointers.has(event.pointerId)) return;
  const old=pointers.get(event.pointerId),next=position(event);
  if(!moved&&Math.hypot(next[0]-anchor[0],next[1]-anchor[1])<5) return;
  moved=true;
  map.classList.add('dragging');
  if(pointers.size===2){
    const other=Array.from(pointers.entries()).find(([id])=>id!==event.pointerId)[1];
    const before=Math.hypot(old[0]-other[0],old[1]-other[1]);
    const after=Math.hypot(next[0]-other[0],next[1]-other[1]);
    if(before>0&&after>0){
      zoom(after/before,(old[0]+other[0])/2,(old[1]+other[1])/2,(next[0]+other[0])/2,(next[1]+other[1])/2);
    }
  }else{
    state.initialView=false;
    state.view.lon-=(next[0]-old[0])/(state.scale*xFactor);
    state.view.lat+=(next[1]-old[1])/state.scale;
    constrainView();queueMovement();
  }
  pointers.set(event.pointerId,next);
});
function finishPointer(event){
  if(!pointers.delete(event.pointerId)) return;
  const next=position(event);
  if(event.type==='pointerup'&&!moved&&pointers.size===0&&Math.hypot(next[0]-anchor[0],next[1]-anchor[1])<5){
    pick(...next);
  }
  if(pointers.size===0) map.classList.remove('dragging');
}
for(const type of ['pointerup','pointercancel','lostpointercapture']){
  map.addEventListener(type,finishPointer);
}
map.addEventListener('wheel',event=>{
  if(event.target.closest('a')||!event.deltaY) return;
  event.preventDefault();
  const unit=event.deltaMode===1?16:event.deltaMode===2?state.height:1;
  const delta=Math.max(-210,Math.min(210,event.deltaY*unit));
  zoom(Math.exp(-delta/520),...position(event));
},{passive:false});
map.addEventListener('keydown',event=>{
  if(event.target!==map) return;
  const shifts={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]};
  if(shifts[event.key]){
    const [dx,dy]=shifts[event.key];
    state.initialView=false;
    state.view.lon+=dx*35/(state.scale*xFactor);state.view.lat+=dy*35/state.scale;constrainView();queueMap();
  } else if(event.key==='+'||event.key==='=') zoom(1.3);
  else if(event.key==='-') zoom(1/1.3);
  else if(event.key==='Enter') pick(state.width/2,state.height/2);
  else return;
  event.preventDefault();
});
get('zoom-in').addEventListener('click',()=>zoom(1.32));
get('zoom-out').addEventListener('click',()=>zoom(1/1.32));
get('home').addEventListener('click',resetView);
get('mesh').addEventListener('click',()=>{
  state.mesh=!state.mesh;get('mesh').setAttribute('aria-pressed',String(state.mesh));redraw();
});
const locateButton=get('my-location');
const locationStatus=get('location-status');
let locationNotice;
function showLocationStatus(message,error=false,temporary=false) {
  clearTimeout(locationNotice);
  locationStatus.hidden=!message;
  locationStatus.textContent=message;
  locationStatus.toggleAttribute('data-error',error);
  if(temporary){
    locationNotice=setTimeout(()=>{
      showLocationStatus('');
      drawLabels();
    },4200);
  }
}
async function nameLocation(point){
  let name;
  try{
    const {findMunicipality}=await import('./municipios.js?v=09.4');
    name=await findMunicipality(point.lon,point.lat);
  }catch{
    // The GPS point and its forecast remain usable if the IGN service is unavailable.
  }
  if(state.point!==point) return;
  if(name){
    point.name=name;
    get('municipality-credit').hidden=false;
    showLocationStatus('Ubicación en '+name+'.',false,true);
    updateReadings();
    hourlyPointChanged();
  }else showLocationStatus('Ubicación seleccionada. Municipio sin identificar.',false,true);
  drawLabels();
}
function centerLocation({lat,lon,label}) {
  const point={name:label || 'Mi ubicación',lon,lat};
  state.point=point;
  state.view={lon,lat};
  state.initialView=false;
  state.scale=Math.max(minimumScale(),Math.min(maxDetailScale,Math.min(state.width/(.21*xFactor),state.height/.17)));
  constrainView();
  state.timeZone=lon>=-18.5&&lon<=-13&&lat>=27.3&&lat<=29.6?'Atlantic/Canary':'Europe/Madrid';
  makeDays();updateTime();updateLayer();updateReadings();redraw();hourlyPointChanged();
  if (!label) {
    showLocationStatus('Identificando el municipio…');
    return nameLocation(point);
  }
}

let locationAttempt=0;
async function locateMap(interactive = false) {
  const attempt=++locationAttempt;
  const previousPoint=state.point;
  const previousView=state.view;
  if (interactive) {
    locateButton.disabled=true;
    showLocationStatus('Buscando tu ubicación…');
  }
  try {
    const selected = interactive ? null : forecastSelection();
    const point = selected || await deviceLocation({interactive});
    if (attempt!==locationAttempt || state.point!==previousPoint ||
        (!interactive && (!state.initialView || state.view!==previousView))) return;
    if (!point) return;
    if (interactive) selectForecastPlace(null);
    await centerLocation(point);
  } catch (error) {
    if (!interactive || attempt!==locationAttempt || state.point!==previousPoint) return;
    const message=error.code===1?'Activa el permiso de ubicación para este sitio y vuelve a pulsar.':
      error.code===3?'La ubicación está tardando. Vuelve a intentarlo.':'No se ha podido obtener tu ubicación. Puedes seleccionar un punto en el mapa.';
    showLocationStatus(message,true);
    drawLabels();
  } finally {
    if (interactive && attempt===locationAttempt) locateButton.disabled=false;
  }
}
locateButton.addEventListener('click', () => locateMap(true));
bindAutomaticLocation(get('auto-location'));

get('time').min=firstMapHour;get('time').max=hours.length-1;get('time').step=1;
get('time').addEventListener('input',event=>setHour(Number(event.target.value)));
get('previous').addEventListener('click',()=>setHour(requestedHour-1));
get('next').addEventListener('click',()=>setHour(requestedHour+1));
get('play').addEventListener('click',()=>{
  if(state.playing){clearTimeout(state.playing.timer);state.playing=null;}
  else{
    const playing={timer:null};
    state.playing=playing;
    const advance=async ()=>{
      if(state.playing!==playing) return;
      await setHour(requestedHour===hours.length-1?firstMapHour:requestedHour+1);
      if(state.playing===playing) playing.timer=setTimeout(advance,650);
    };
    playing.timer=setTimeout(advance,650);
  }
  get('play').innerHTML=state.playing?'Ⅱ':'<span class="play-icon" aria-hidden="true"></span>';
  get('play').setAttribute('aria-pressed',String(Boolean(state.playing)));
  get('play').setAttribute('aria-label',state.playing?'Pausar horas':'Reproducir horas');
});
get('wind-motion').checked=!reduceMotion.matches;
get('wind-motion').addEventListener('change',syncWind);
document.addEventListener('visibilitychange',syncWind);
function setLayer(index) {
  state.layer=index;updateLayer();updateReadings();redraw();
}
const layerIcons = [
  'M3 8h11a2.5 2.5 0 1 0-2.5-2.5M2 12h17a2 2 0 1 1-2 2M5 16h6a2 2 0 1 1-2 2',
  'M3 7h9M3 12h17m-4-4 4 4-4 4M3 17h7',
  'M8 3C6 6.8 3.8 8.5 3.8 11a4.2 4.2 0 0 0 6.4 3.55M8 3c1.5 2.7 3.6 4.8 4.15 7M12 20l8-8M14.5 13a1.3 1.3 0 1 1-2.6 0 1.3 1.3 0 1 1 2.6 0M20.2 19a1.3 1.3 0 1 1-2.6 0 1.3 1.3 0 1 1 2.6 0',
  'M12 3c-2.3 3.7-5.2 6.3-5.2 9.4a5.2 5.2 0 0 0 10.4 0C17.2 9.3 14.3 6.7 12 3ZM3 20h4m3 0h4m3 0h4',
  'M10 13.8V6a2 2 0 0 1 4 0v7.8a4 4 0 1 1-4 0ZM12 10v6m0 0a1 1 0 1 0 0 2 1 1 0 0 0 0-2m5-9h2m-2 3h2',
  'M6.5 17a3.6 3.6 0 1 1 .4-7.18A5.1 5.1 0 0 1 16.7 9a4 4 0 1 1 1.1 8Z'
];
function drawLayerIcon(canvas,path){
  const icon=canvas.getContext('2d');
  icon.scale(2,2);
  icon.strokeStyle='#b9f3dc';
  icon.lineWidth=1.6;
  icon.lineCap='round';
  icon.lineJoin='round';
  icon.stroke(new Path2D(path));
}

const mobileLayerToggle=get('mobile-layer');
const mobileLayerPanel=get('mobile-layer-panel');
const mobileLayerBackdrop=get('mobile-layer-backdrop');
const layerPanel=get('layer-panel');

function setLayerMenu(open,restoreFocus=false){
  mobileLayerPanel.hidden=!open;
  mobileLayerBackdrop.hidden=!open;
  mobileLayerToggle.setAttribute('aria-expanded',String(open));
  if(open) mobileLayerPanel.scrollTop=0;
  if(restoreFocus) mobileLayerToggle.focus({preventScroll:true});
}
mobileLayerToggle.addEventListener('click',()=>setLayerMenu(mobileLayerPanel.hidden));
mobileLayerBackdrop.addEventListener('click',()=>setLayerMenu(false,true));
document.addEventListener('click',event=>{
  if(!mobileLayerPanel.hidden&&!get('mobile-layer-wrap').contains(event.target)) setLayerMenu(false);
});
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!mobileLayerPanel.hidden){
    event.preventDefault();
    setLayerMenu(false,true);
  }
});
for(const [i,layer] of layers.entries()){
  const button=document.createElement('button');button.type='button';button.dataset.layer=i;
  button.className='layer-button';
  button.innerHTML='<span class="layer-scene" aria-hidden="true"><span class="layer-motion">'+
    (i<4?'<i></i>'.repeat(6):'')+'</span></span>'+
    '<span class="layer-icon" aria-hidden="true"><canvas width="48" height="48"></canvas></span>'+
    '<span class="layer-name"></span><small class="layer-unit"></small>';
  drawLayerIcon(button.querySelector('canvas'),layerIcons[i]);
  button.querySelector('.layer-name').textContent=layer.name;
  button.querySelector('.layer-unit').textContent=layer.unit;
  if(i===0){
    const windMotion=get('wind-motion');
    const syncCardMotion=()=>button.toggleAttribute('data-motion-off',!windMotion.checked);
    windMotion.addEventListener('change',syncCardMotion);
    syncCardMotion();
  }
  button.addEventListener('click',()=>{
    setLayer(i);
    if(!mobileLayerPanel.hidden) setLayerMenu(false,true);
  });
  get('layers').append(button);
}
for(const button of windowButtons) button.addEventListener('click',()=>{
  const duration=Number(button.dataset.window);
  if(rainWindowAvailable(requestedHour,duration)) updateFrame(requestedHour,duration);
});
const hourlySample=JSON.parse(get('hourly-sample').textContent);
const hourlyPanel=get('hourly-panel');
const hourlyStatus=get('hourly-status');
const hourlyRefresh=get('hourly-refresh');
const hourlyState={request:null,payload:null,source:'',cache:new Map(),day:null,pointKey:null,displayZone:null};
const hourlyRange=72;
const hourlyFields=['wind_speed_10m','wind_direction_10m','wind_gusts_10m','rain','showers','temperature_2m'];

function hourlyKey(point) {
  return point.lat.toFixed(4)+','+point.lon.toFixed(4);
}
function isSamplePoint(point) {
  return hourlyKey(point)===hourlyKey(hourlySample.point);
}
function sumRain(rain,showers) {
  return Number.isFinite(rain)&&Number.isFinite(showers)?rain+showers:null;
}
function makeHourlyRows(deterministic,ensemble,reference,detMeta,ensMeta) {
  const main=deterministic?.hourly;
  const members=ensemble?.hourly;
  const fromHour=Math.ceil(reference/3600000)*3600;
  const hourLength=3600;
  const detRun=detMeta?.last_run_initialisation_time;
  const detEnd=Number.isFinite(detRun)?detRun+90*hourLength:null;
  const ensRun=Date.parse(ensMeta?.reference_time)/1000;
  const ensTimes=new Set((ensMeta?.valid_times??[]).map(time=>Date.parse(time)/1000));
  const memberKeys=members?Object.keys(members).filter(key=>/^rain(?:_member\d+)?$/.test(key)&&Array.isArray(members[key.replace('rain','showers')])):[];
  const ensembleHours=new Map((members?.time??[]).map((stamp,i)=>[stamp,i]));
  const mainHours=new Map((main?.time??[]).map((stamp,i)=>[stamp,i]));
  const timestamps=Array.from(new Set([...mainHours.keys(),...ensembleHours.keys()])).sort((a,b)=>a-b);
  const hasDetHour=stamp=>detEnd!==null&&stamp>detRun&&stamp<=detEnd;
  const hasEnsHour=stamp=>ensTimes.has(stamp)&&ensTimes.has(stamp-hourLength)&&stamp>ensRun;
  return timestamps.filter(stamp=>stamp>=fromHour&&stamp<fromHour+hourlyRange*hourLength&&(hasDetHour(stamp)||hasEnsHour(stamp))).map(stamp=>{
    const i=hasDetHour(stamp)?mainHours.get(stamp):undefined, j=hasEnsHour(stamp)?ensembleHours.get(stamp):undefined;
    const amounts=j===undefined?[]:memberKeys.map(key=>sumRain(members[key]?.[j],members[key.replace('rain','showers')]?.[j])).filter(v=>v!==null);
    const probability=amounts.length>=25?Math.round(100*amounts.filter(mm=>mm>=.1-1e-8).length/amounts.length):null;
    return {stamp,speed:main?.wind_speed_10m?.[i],bearing:main?.wind_direction_10m?.[i],
      gust:main?.wind_gusts_10m?.[i],probability,rain:sumRain(main?.rain?.[i],main?.showers?.[i]),
      temperature:main?.temperature_2m?.[i]};
  });
}
function getHourlyEndpoint(point,isEnsemble,metadata) {
  const hostname=isEnsemble?'ensemble-api.open-meteo.com':'single-runs-api.open-meteo.com';
  const url=new URL('https://'+hostname+'/v1/'+(isEnsemble?'ensemble':'forecast'));
  url.search=new URLSearchParams({
    latitude:String(point.lat),longitude:String(point.lon),timezone:'GMT',timeformat:'unixtime',
    forecast_hours:'91',models:isEnsemble?'ecmwf_ifs_europe_ensemble':'ecmwf_ifs',
    run:(isEnsemble?metadata.reference_time:new Date(metadata.last_run_initialisation_time*1000).toISOString()).slice(0,16),
    hourly:(isEnsemble?['rain','showers']:hourlyFields).join(',')
  }).toString();
  return url;
}
async function loadHourlyMetadata(isEnsemble,signal) {
  const path=isEnsemble?'https://ensemble-api.open-meteo.com/data_run/ecmwf_ifs_europe_ensemble/latest.json':
    'https://api.open-meteo.com/data/ecmwf_ifs/static/meta.json';
  const response=await fetch(path,{signal,cache:'no-cache'});
  if(!response.ok) throw new Error('Sin horario de la pasada.');
  return response.json();
}
async function loadHourlyEndpoint(point,isEnsemble,signal) {
  const metadata=await loadHourlyMetadata(isEnsemble,signal);
  const reference=isEnsemble?Date.parse(metadata.reference_time):metadata.last_run_initialisation_time*1000;
  if(!Number.isFinite(reference)) throw new Error('Pasada sin fecha válida.');
  const response=await fetch(getHourlyEndpoint(point,isEnsemble,metadata),{signal});
  if(!response.ok) throw new Error('La fuente devolvió '+response.status);
  const result=await response.json();
  if(!Array.isArray(result.hourly?.time)||result.hourly.time[0]*1000!==reference) throw new Error('La serie no coincide con la pasada solicitada.');
  return {result,metadata};
}
function hourlyDateFormatter(options) {
  return new Intl.DateTimeFormat('es-ES',{...options,timeZone:hourlyState.displayZone??state.timeZone});
}
function hourlyDay(stamp) {
  return hourlyDateFormatter({weekday:'long',day:'numeric',month:'short',year:'numeric'}).format(new Date(stamp*1000));
}
function hourlyClock(stamp) {
  return hourlyDateFormatter({hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(stamp*1000));
}
function hourlyValue(value,suffix) {
  return Number.isFinite(value)?number.format(value)+(suffix?' '+suffix:''):'—';
}
function showHourlyRows(payload,source) {
  hourlyState.payload=payload;
  hourlyState.source=source;
  hourlyState.displayZone=state.timeZone;
  const groups=Array.from(new Set(payload.rows.map(row=>hourlyDay(row.stamp))));
  if(!groups.includes(hourlyState.day)) hourlyState.day=groups[0];
  get('hourly-days').replaceChildren();
  for(const day of groups){
    const button=document.createElement('button');
    button.type='button';button.textContent=day;
    button.setAttribute('aria-pressed',String(day===hourlyState.day));
    button.addEventListener('click',()=>{hourlyState.day=day;showHourlyRows(payload,source);});
    get('hourly-days').append(button);
  }
  const rows=document.createDocumentFragment();
  for(const row of payload.rows.filter(item=>hourlyDay(item.stamp)===hourlyState.day)){
    const tr=document.createElement('tr');
    const wind=hourlyValue(row.speed,'');
    const direction=Number.isFinite(row.bearing)&&row.speed>=.5?' · '+directionAt(row.bearing):'';
    const hour=hourlyClock(row.stamp);
    const values=[hour,wind+direction,hourlyValue(row.gust,''),hourlyValue(row.probability,'%'),hourlyValue(row.rain,''),hourlyValue(row.temperature,'')];
    values.forEach((value,i)=>{
      const cell=document.createElement(i===0?'th':'td');
      if(i===0) cell.scope='row';
      cell.textContent=value;tr.append(cell);
    });
    rows.append(tr);
  }
  get('hourly-body').replaceChildren(rows);
  get('hourly-results').hidden=groups.length===0;
  const checked=hourlyDateFormatter({day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(payload.checked));
  const zone=state.timeZone==='Atlantic/Canary'?'hora canaria':state.timeZone==='UTC'?'UTC':'hora peninsular';
  get('hourly-runs').textContent=[
    payload.detMeta?'IFS · '+formatUtc(payload.detMeta.last_run_initialisation_time*1000):'',
    payload.ensMeta?'ENS Europa · '+formatUtc(payload.ensMeta.reference_time):''
  ].filter(Boolean).join(' | ');
  hourlyStatus.textContent=(source==='offline'?'Captura de Catarroja · ':'Consultada el ')+checked+' · '+zone+' · '+payload.rows.length+' horas disponibles'+(payload.partial?' · Hay datos sin disponibilidad.':'');
}
function hourlyPointChanged() {
  if(hourlyPanel.hidden) return;
  const key=hourlyKey(state.point);
  get('hourly-point').textContent=state.point.name;
  if(key===hourlyState.pointKey){
    if(hourlyState.payload&&hourlyState.displayZone!==state.timeZone) showHourlyRows(hourlyState.payload,hourlyState.source);
    return;
  }
  hourlyState.request?.abort();
  hourlyState.request=null;hourlyState.pointKey=key;
  hourlyState.payload=null;hourlyState.day=null;
  hourlyRefresh.disabled=false;
  hourlyStatus.textContent='Pulsa «Consultar» para cargar la previsión de este punto.';
  hourlyRefresh.textContent='Consultar';
  get('hourly-results').hidden=true;
}
async function requestHourly(force=false) {
  const point={...state.point};
  if(!Number.isFinite(point.lat)||Math.abs(point.lat)>90){
    hourlyStatus.textContent='Selecciona un punto dentro del mapa.';
    return;
  }
  hourlyPointChanged();
  if(hourlyState.request) return;
  const key=hourlyKey(point);
  const cached=hourlyState.cache.get(key);
  if(!force&&cached&&Date.now()-cached.checked<10*60*1000){
    showHourlyRows(cached,'network');
    hourlyRefresh.textContent='Actualizar';
    return;
  }
  hourlyStatus.textContent='Consultando hasta 72 horas…';
  hourlyRefresh.disabled=true;
  const request=new AbortController();
  hourlyState.request=request;
  const timer=setTimeout(()=>request.abort(),18000);
  try{
    const outcomes=await Promise.allSettled([
      loadHourlyEndpoint(point,false,request.signal),loadHourlyEndpoint(point,true,request.signal)
    ]);
    if(hourlyState.request!==request||hourlyKey(state.point)!==key) return;
    const results=outcomes.map(item=>item.status==='fulfilled'?item.value:null);
    const checked=Date.now();
    const [det,ens]=results;
    const rows=makeHourlyRows(det?.result,ens?.result,checked,det?.metadata,ens?.metadata);
    if(rows.length){
      const data={rows,checked,detMeta:det?.metadata,ensMeta:ens?.metadata,partial:results.some(value=>value===null)||rows.some(row=>row.probability===null||!Number.isFinite(row.gust))};
      hourlyState.cache.set(key,data);
      if(hourlyState.cache.size>12) hourlyState.cache.delete(hourlyState.cache.keys().next().value);
      showHourlyRows(data,'network');
    }else if(cached){
      showHourlyRows(cached,'network');
      hourlyStatus.textContent+=' · La actualización no respondió.';
    }else if(isSamplePoint(point)){
      const sampleRows=makeHourlyRows(hourlySample.deterministic,hourlySample.ensemble,hourlySample.checked,hourlySample.detMeta,hourlySample.ensMeta);
      showHourlyRows({rows:sampleRows,checked:hourlySample.checked,detMeta:hourlySample.detMeta,ensMeta:hourlySample.ensMeta,partial:sampleRows.some(row=>row.probability===null||!Number.isFinite(row.gust))},'offline');
    }else{
      hourlyStatus.textContent='La fuente no respondió para este punto. Puedes volver a consultar.';
      get('hourly-results').hidden=true;
    }
  }finally{
    clearTimeout(timer);
    if(hourlyState.request===request){
      hourlyState.request=null;
      hourlyRefresh.textContent='Actualizar';
      hourlyRefresh.disabled=false;
    }
  }
}
get('open-hourly').addEventListener('click',()=>{
  hourlyPanel.hidden=false;
  hourlyPointChanged();
  hourlyPanel.scrollIntoView({block:'nearest',behavior:reduceMotion.matches?'instant':'smooth'});
  requestHourly();
});
hourlyRefresh.addEventListener('click',()=>requestHourly(true));

get('snapshot').textContent='IFS · '+formatUtc(forecast.cycle)+' | ENS · '+formatUtc(forecast.ensemble);
const mobilePoint=matchMedia('(max-width:810px)');
function updateMobileLayout() {
  get('point-details').open=!mobilePoint.matches;
  setLayerMenu(false);
  if(mobilePoint.matches) mobileLayerPanel.append(layerPanel);
  else get('map-sidebar').prepend(layerPanel);
}
mobilePoint.addEventListener('change',updateMobileLayout);
updateMobileLayout();
makeDays();setCanvasSizes();updateReadings();updateFrame();
new ResizeObserver(setCanvasSizes).observe(map);
locateMap();

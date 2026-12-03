const endpoint = 'https://www.ign.es/wmts/ign-base';
const regions = [
  [-9.7,35.8,4.6,44], [-18.3,27.5,-13.2,29.6],
  [-5.5,35.8,-5.2,36], [-3.1,35.1,-2.8,35.4]
];
const overlap = ([w,s,e,n],[a,b,c,d]) => w<c && e>a && s<d && n>b;
const tileKey = (z,x,y) => z+'/'+x+'/'+y;

function tilesFor(viewport,z) {
  const [west,south,east,north] = viewport;
  const span = 180 / 2**z;
  const left = Math.floor((west+180)/span);
  const top = Math.floor((90-north)/span);
  const right = Math.ceil((east+180)/span);
  const bottom = Math.ceil((90-south)/span);
  const cx = (left+right-1)/2, cy = (top+bottom-1)/2;
  const tiles = [];
  for (let x=left;x<right;x+=1) {
    for (let y=top;y<bottom;y+=1) {
      tiles.push({key:tileKey(z,x,y),z,x,y,span,distance:Math.hypot(x-cx,y-cy)});
    }
  }
  return tiles.sort((a,b)=>a.distance-b.distance);
}

function imageUrl({z,x,y}) {
  const params = new URLSearchParams({
    SERVICE:'WMTS', VERSION:'1.0.0', REQUEST:'GetTile',
    LAYER:'IGNBaseTodo', STYLE:'default', FORMAT:'image/jpeg',
    TILEMATRIXSET:'InspireCRS84Quad', TILEMATRIX:z, TILEROW:y, TILECOL:x
  });
  return endpoint+'?'+params;
}

function loadTile(tile) {
  return new Promise((resolve,reject)=>{
    const image = new Image();
    image.crossOrigin='anonymous';
    image.decoding='async';
    const timeout=setTimeout(()=>{image.src='';finish(null);},10000);
    function finish(result){
      clearTimeout(timeout);
      image.onload=null;
      image.onerror=null;
      if(result) resolve(result);
      else reject(new Error('No se pudo abrir una tesela del IGN.'));
    }
    image.onload=()=>finish(image.naturalWidth>=128?image:null);
    image.onerror=()=>finish(null);
    image.src=imageUrl(tile);
  });
}

export function createLocalCartography(onChange) {
  const cache = new Map();
  let wanted = [];
  let signature = '';
  let timer = 0;
  let pending = 0;

  function loadVisible() {
    for (const tile of wanted) {
      if (pending>=6) break;
      if (cache.has(tile.key)) continue;
      const entry = {};
      cache.set(tile.key,entry);
      pending+=1;
      loadTile(tile)
        .then(image=>{entry.image=image;})
        .catch(()=>{entry.retryAt=Date.now()+18000;})
        .finally(()=>{
          pending-=1;
          const active = new Set(wanted.map(item=>item.key));
          for (const [key,value] of cache) {
            if (cache.size<=120) break;
            if (!active.has(key)&&(value.image||value.retryAt)) cache.delete(key);
          }
          if (active.has(tile.key)) onChange();
          if (!timer) loadVisible();
        });
    }
  }

  function schedule(tiles) {
    const key=tiles.map(tile=>tile.key).join(',');
    if (key===signature) return;
    signature=key;
    wanted=tiles;
    clearTimeout(timer);
    for (const tile of wanted) {
      const entry=cache.get(tile.key);
      if (entry?.retryAt<Date.now()) cache.delete(tile.key);
    }
    timer=wanted.length?setTimeout(()=>{
      timer=0;
      loadVisible();
    },95):0;
  }

  function draw(context,viewport,width,project) {
    const [west,south,east,north] = viewport;
    const span = Math.min(east-west,(north-south)*1.65);
    if (span>.84 || !regions.some(region=>overlap(viewport,region))) {
      schedule([]);
      return 'off';
    }
    const z = Math.max(8,Math.min(17,Math.round(Math.log2(width*180/((east-west)*256)))));
    const target = tilesFor(viewport,z);
    const lower = tilesFor(viewport,z-1);
    schedule([...lower,...target]);
    let ready = [target,lower].find(level=>level.every(tile=>cache.get(tile.key)?.image));
    if (!ready) {
      // Retain a previously loaded coarser view while more detailed tiles arrive.
      for(let ancestor=z-2;ancestor>=Math.max(7,z-4);ancestor-=1){
        const tiles=tilesFor(viewport,ancestor);
        if(tiles.every(tile=>cache.get(tile.key)?.image)){ready=tiles;break;}
      }
    }
    if(!ready) return lower.some(tile=>cache.get(tile.key)?.retryAt)?'error':'loading';
    for (const {key,x,y,span:size} of ready) {
      const [left,top]=project(x*size-180,90-y*size);
      const [right,bottom]=project((x+1)*size-180,90-(y+1)*size);
      context.drawImage(cache.get(key).image,left,top,right-left+.4,bottom-top+.4);
    }
    return 'ready';
  }
  return {draw};
}

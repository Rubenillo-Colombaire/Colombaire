// Cálculo geocéntrico y libración óptica reutilizados de ColomboLuna V8.7.
// V5: truncated Meeus-style geocentric lunar/solar coordinates; no external dependencies.
// Coordinates are ecliptic J2000-ish approximations, suitable for demonstrator only.
const R=Math.PI/180;
const synodicDays = 29.530588853;
function wrap360(x){return ((x%360)+360)%360}
function astral(d){
 const jd=d.getTime()/86400000+2440587.5,T=(jd-2451545)/36525;
 const D=wrap360(297.8501921+445267.1114034*T),M=wrap360(357.5291092+35999.0502909*T),Mp=wrap360(134.9633964+477198.8675055*T),F=wrap360(93.2720950+483202.0175233*T);
 const L=wrap360(218.3164477+481267.88123421*T);
 const sn=x=>Math.sin(x*R), cs=x=>Math.cos(x*R);
 const moonLon=wrap360(L+6.289*sn(Mp)+1.274*sn(2*D-Mp)+.658*sn(2*D)+.214*sn(2*Mp)-.186*sn(M)-.114*sn(2*F));
 const moonLat=5.128*sn(F)+.280*sn(Mp+F)+.277*sn(Mp-F)+.173*sn(2*D-F)+.055*sn(2*D+F-Mp)+.046*sn(2*D-F-Mp)+.033*sn(2*D+F);
 const moonKm=385000.56-20905.355*cs(Mp)-3699.111*cs(2*D-Mp)-2955.968*cs(2*D)-569.925*cs(2*Mp);
 const sunLon=wrap360(280.46646+36000.76983*T+(1.914602-.004817*T)*sn(M)+.019993*sn(2*M)+.000289*sn(3*M)+180*0);
 const sunKm=(1.00014-.01671*cs(M)-.00014*cs(2*M))*149597870.7;
 const v=(lon,lat)=>[Math.cos(lat*R)*Math.cos(lon*R),Math.cos(lat*R)*Math.sin(lon*R),Math.sin(lat*R)];
 const m=v(moonLon,moonLat),sun=v(sunLon,0),sub=(a,b)=>a.map((x,i)=>x-b[i]),normv=a=>{let n=Math.hypot(...a);return a.map(x=>x/n)};
 const fromMoonSun=normv(sub(sun.map(x=>x*sunKm),m.map(x=>x*moonKm)));
 const toEarth=m.map(x=>-x),dot=(a,b)=>a.reduce((t,x,i)=>t+x*b[i],0);
 const illumination=(1+dot(fromMoonSun,toEarth))/2;
 // Signed direction of the Sun relative to apparent lunar north, in tangent plane.
 const north=normv(sub([0,0,1],m.map(x=>x*m[2])));
 const east=normv([-m[1],m[0],0]);
 const sx=dot(fromMoonSun,east),sy=dot(fromMoonSun,north),sz=dot(fromMoonSun,toEarth);
 const phaseAngle=Math.atan2(sx,sz);
 const age=wrap360(moonLon-sunLon)/360*synodicDays;
 return {illumination,moonKm,moonLon,moonLat,sunLon,phaseAngle,age,sx,sy,sz};
}

// Low-precision optical libration: mean lunar orbit, Earth-facing longitude/latitude.
// This is a demonstrator, NOT a validated topocentric ephemeris.
function lunarOpticalApprox(d){
 const jd=d.getTime()/86400000+2440587.5,T=(jd-2451545)/36525,rad=Math.PI/180;
 const wrap=x=>((x%360)+360)%360;
 const L=wrap(218.3164477+481267.88123421*T);
 const M=wrap(134.9633964+477198.8675055*T);
 const F=wrap(93.272095+483202.0175233*T);
 const D=wrap(297.8501921+445267.1114034*T);
 const node=wrap(125.04452-1934.136261*T);
 const lon=L+6.289*Math.sin(M*rad)+1.274*Math.sin((2*D-M)*rad)+.658*Math.sin(2*D*rad);
 const lat=5.128*Math.sin(F*rad)+.280*Math.sin((M+F)*rad)+.277*Math.sin((M-F)*rad);
 const I=1.54242*rad, beta=lat*rad, W=(lon-node)*rad;
 const A=Math.atan2(Math.sin(W)*Math.cos(beta)*Math.cos(I)-Math.sin(beta)*Math.sin(I),Math.cos(W)*Math.cos(beta));
 const l=wrap(A/rad-F); const signed=l>180?l-360:l;
 const b=Math.asin(-Math.sin(W)*Math.cos(beta)*Math.sin(I)-Math.sin(beta)*Math.cos(I))/rad;
 return {longitude:signed,latitude:b};
}

const zone = "Europe/Madrid";
const dateFormatter = new Intl.DateTimeFormat("fr-CA", {
  timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit",
});
const offsetFormatter = new Intl.DateTimeFormat("en", {
  timeZone: zone, timeZoneName: "shortOffset",
});
const phaseNames = [
  "Luna nueva", "Luna creciente", "Cuarto creciente", "Gibosa creciente",
  "Luna llena", "Gibosa menguante", "Cuarto menguante", "Luna menguante",
];

export function localDay(date) {
  const parts = Object.fromEntries(dateFormatter.formatToParts(date).map(part => [part.type, part.value]));
  return parts.year + "-" + parts.month + "-" + parts.day;
}

export function localInstant(day, localTime, timeZone = "Europe/Madrid") {
  const utcGuess = new Date(day + "T" + localTime + ":00Z");
  const formatter = timeZone === "Europe/Madrid" ? offsetFormatter
    : new Intl.DateTimeFormat("en", {timeZone, timeZoneName:"longOffset"});
  const zoneOffset = formatter.formatToParts(utcGuess).find(part => part.type === "timeZoneName").value;
  const match = zoneOffset.match(/([+-])(\d{1,2})(?::(\d{2}))?/);
  const minutes = match ? (Number(match[2]) * 60 + Number(match[3] || 0)) * (match[1] === "-" ? -1 : 1) : 0;
  return new Date(utcGuess.getTime() - minutes * 60000);
}

export function lunarPhase(date) {
  const data = astral(date);
  const index = Math.floor((data.age / synodicDays + 1 / 16) * 8) % 8;
  return { ...data, lib: lunarOpticalApprox(date), name: phaseNames[index] };
}

export function lunarNight(day, timeZone) {
  const phase = lunarPhase(localInstant(day, "22:00", timeZone));
  const next = new Date(day + "T00:00:00Z");
  next.setUTCDate(next.getUTCDate() + 1);
  const start = astral(localInstant(day, "00:00", timeZone));
  const end = astral(localInstant(next.toISOString().slice(0,10), "00:00", timeZone));
  const startQuarter = Math.floor(start.age / synodicDays * 4);
  const endQuarter = Math.floor(end.age / synodicDays * 4);
  // Give a principal phase its local calendar date. On the intervening days, use the current lunar sector.
  const index = startQuarter === endQuarter ? 2 * endQuarter + 1 : 2 * endQuarter;
  return { ...phase, name:phaseNames[index] };
}

export function drawMoon(canvas, phase, texture) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const size = canvas.width;
  const pixels = ctx.createImageData(size, size);
  const radius = size / 2 - 2;
  const yaw = -phase.lib.longitude * R;
  const tilt = phase.lib.latitude * R;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const ct = Math.cos(tilt), st = Math.sin(tilt);
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const x = (col + .5 - size / 2) / radius;
      const y = (size / 2 - row - .5) / radius;
      const squared = x * x + y * y;
      if (squared >= 1) continue;
      const z = Math.sqrt(1 - squared);
      const light = x * phase.sx + y * phase.sy + z * phase.sz;
      if (light <= 0) continue;
      const yBody = ct * y - st * z;
      const zTilt = st * y + ct * z;
      const longitude = Math.atan2(cy * x + sy * zTilt, -sy * x + cy * zTilt);
      const latitude = Math.asin(Math.max(-1, Math.min(1, yBody)));
      let albedo = 180;
      if (texture) {
        const u = Math.min(texture.width - 1, Math.floor((.5 + longitude / (2 * Math.PI)) * texture.width));
        const v = Math.min(texture.height - 1, Math.floor((.5 - latitude / Math.PI) * texture.height));
        albedo = texture.data[(v * texture.width + u) * 4];
      }
      const value = Math.min(255, (52 + albedo * 1.2) * (.46 + .54 * Math.sqrt(light)));
      const index = (row * size + col) * 4;
      pixels.data[index] = value;
      pixels.data[index + 1] = value * .97;
      pixels.data[index + 2] = value * .9;
      pixels.data[index + 3] = 255 * Math.min(1, (1 - squared) * radius, light * radius * 1.5);
    }
  }
  ctx.putImageData(pixels, 0, 0);
}

export async function loadTexture() {
  const image = new Image();
  image.src = "moon-lro.webp";
  await image.decode();
  const surface = document.createElement("canvas");
  surface.width = image.naturalWidth;
  surface.height = image.naturalHeight;
  const context = surface.getContext("2d");
  context.drawImage(image, 0, 0);
  return context.getImageData(0, 0, surface.width, surface.height);
}

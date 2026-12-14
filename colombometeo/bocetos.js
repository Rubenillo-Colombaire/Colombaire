import { bindPhotoWarnings } from "./avisos-aemet.js?v=1";
import { drawMoon, loadTexture, localInstant, lunarNight, lunarPhase } from "./moon.js?v=7";
import { paintLightning, paintRain } from "./effects.js?v=8";
import { renderTechnicalTable, renderTechnicalBlocks, renderScaleLegend } from "./tecnico.js?v=12";
import { appendParts, cssRGB, valueColor } from "./escalas.js?v=13";
import { searchMunicipalities, resolveMunicipality } from "./ubicacion.js";
import { paintMeteors, paintStarField, projectStars } from "./sky.js?v=3";

import { bindAutomaticLocation, deviceLocation, forecastSelection, selectForecastPlace } from "../ubicacion-compartida.js?v=1";

const defaultPlace = { label: "Valencia", lat: 39.470, lon: -.376 };
const view = new URLSearchParams(location.search).get("vista");
const published = document.body.dataset.deployment === "public";
const embedded = view === "paneles" && window.parent !== window;
const locationKey = "cb-meteo-location-v35";
const models = [
  ["ECMWF IFS", "ecmwf_ifs025"],
  ["GFS", "ncep_gfs_global"],
  ["ICON", "icon_global"],
  ["ARPEGE", "meteofrance_arpege_world"],
];
const cardinal = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"];
const forecastCardColor = [210, 234, 249]; // The darker of the two card backgrounds in bocetos.css.
const metricSymbols = {
  temperature: ["Temperatura", "M10 4v11a4 4 0 1 0 4 0V4a2 2 0 0 0-4 0Z M12 12v7"],
  wind: ["Viento y dirección", "M3 12h16m-5-5 5 5-5 5"],
  gust: ["Rachas", "M3 6h12m-3-3 3 3-3 3 M5 12h16m-3-3 3 3-3 3 M3 18h12m-3-3 3 3-3 3"],
  pop: ["Probabilidad de lluvia", "M12 3v1m0 8v7a2 2 0 0 0 4 0 M3 12a9 8 0 0 1 18 0c-3-2-6-2-9 0-3-2-6-2-9 0Z"],
  precip: ["Lluvia acumulada", "M12 3C9 8 5 12 5 16a7 7 0 0 0 14 0c0-4-4-8-7-13Z M8 16a4 4 0 0 0 3 4"],
  humidity: ["Humedad", "M9 3C6 7 3 11 3 14a6 6 0 0 0 12 0c0-3-3-7-6-11Z M17 11c2 2 4 5 4 7a4 4 0 0 1-6 3"],
  pressure: ["Presión", "M4 19a9 9 0 1 1 16 0H4Zm8-4 4-4m-4-4v2m-5 1 1 1m8 5h2M6 16h2"],
  sunrise: ["Amanecer", "M3 17h18M5 21h14m-11-4a4 4 0 0 1 8 0M12 3v7M9 6l3-3 3 3"],
  sunset: ["Puesta del sol", "M3 17h18M5 21h14m-11-4a4 4 0 0 1 8 0M12 3v7M9 7l3 3 3-3"],
};
// Siluetas y escala de tinta del panel fotográfico original para móviles.
const mobilePhotoIcons = {
  temperature: "M10 14V5a2 2 0 0 1 4 0v9a5 5 0 1 1-4 0Z M12 10v8",
  wind: "M2 8h13c4 0 4-5 1-5-2 0-3 1-3 2 M2 12h18c3 0 3 5 0 5-1.5 0-2.5-1-2.5-2 M2 16h9c4 0 4 5 1 5-1.5 0-2.5-1-2.5-2",
  gust: "M2 7h10l-3-3m3 3-3 3 M5 13h17l-4-3m4 3-4 3 M2 19h11l-3-3m3 3-3 3",
  precip: "M6 15a4 4 0 0 1-1-8 6 6 0 0 1 11-2 5 5 0 0 1 2 10H6 M8 18l-1 3m5-3-1 3m5-3-1 3",
  humidity: "M9 2C6 7 3 10 3 13a6 6 0 0 0 12 0c0-3-3-6-6-11Z M18 10c-2 3-4 5-4 8a4 4 0 0 0 8 0c0-3-2-5-4-8Z",
  pressure: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0Z M12 5v2 M5 12h2m10 0h2 M7 7l1 1m8 0 1-1 M12 12l4-4 M13 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0Z",
  sunrise: "M2 18h20 M4 21h16 M7 15a5 5 0 0 1 10 0 M12 2v7m-3-4 3-3 3 3 M4 9l2 2m14-2-2 2",
  sunset: "M2 18h20 M4 21h16 M7 15a5 5 0 0 1 10 0 M12 2v7m-3-3 3 3 3-3 M4 9l2 2m14-2-2 2",
};
const mobilePhotoInk = {
  temperature: [[10,"#6a9bc5"],[18,"#78b89f"],[25,"#d4b853"],[30,"#ff9b53"],[36,"#f38571"],[Infinity,"#ee8dac"]],
  wind: [[11,"#83b792"],[21,"#d0b957"],[36,"#ec9b4c"],[51,"#ed8275"],[Infinity,"#e98ed0"]],
  pop: [[20,"#5ba8e0"],[50,"#73c5ee"],[80,"#98d9f3"],[Infinity,"#b8e4f7"]],
  humidity: [[30,"#ffc078"],[60,"#9de5b1"],[80,"#8acbef"],[Infinity,"#b7a8ff"]],
  pressure: [[1000,"#b7a8ff"],[1010,"#7bd5ff"],[1021,"#9de5b1"],[1031,"#ffe27a"],[Infinity,"#ffb86b"]],
};
const iconRoot = "iconos/pictogramas/";
const byId = (id) => document.getElementById(id);
const panelArt = document.querySelector(".bench-photo .weather-art");
const photoCanvas = document.querySelector(".bench-effects");
const moonCanvas = panelArt.querySelector(".bench-moon");
const starCanvas = panelArt.querySelector(".bench-stars");
const starCtx = starCanvas.getContext("2d");
const chart = byId("bench-chart");
const chartCtx = chart.getContext("2d");
const chartIcons = new Map();
const photoCtx = photoCanvas.getContext("2d");
const atlas = new Image();
atlas.src = "sollana.webp";
const systemMotion = matchMedia("(prefers-reduced-motion: reduce)");
const locateButton = byId("locate");
const locationStatus = byId("location-status");
const updateWarnings = bindPhotoWarnings(byId("photo-warning"));
const townSearch = byId("town-search");
const townForm = byId("town-search-form");
const townInput = byId("town-query");
const townStatus = byId("town-status");
const townResults = byId("town-results");
const modelButton = byId("compare-models");
const thresholdInput = byId("gust-reference");
const previousDay = byId("previous-day");
const nextDay = byId("next-day");
const lunarDays = byId("lunar-days");
const analysisButtons = [...document.querySelectorAll("button[data-analysis]")];
const exampleSelect = byId("night-example");
const graphButtons = [...document.querySelectorAll("button[data-graph]")];
const fmtNumber = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 });
const shortDate = new Intl.DateTimeFormat("es-ES",{weekday:"short",day:"numeric",timeZone:"UTC"});
const fullDate = new Intl.DateTimeFormat("es-ES",{weekday:"long",day:"numeric",month:"long",timeZone:"UTC"});
let place = defaultPlace;
let dataset;
let dayIndex = 0;
let hourIndex = 21;
let graph = "temperature";
let analysis = "table";
let moonTexture;
let moonTextureRequest;
let lunarWeek;
let lunarDataset;
let gustReference = 28;
let live = false;
let forecastRequest;
let searchRequest;
let locationAttempt = 0;
let modelRequest;
let modelResults = null;
let photoFrame = 0;
let photoActive = true;
let photoSky = "";
let nightKey;

const number = (value, unit = "") => Number.isFinite(value) ? fmtNumber.format(value) + unit : "—";
const rounded = (value, unit = "") => Number.isFinite(value) ? number(Math.round(value), unit) : "—";
const reading = (value, unit, scale, formatter = number) => ({text:formatter(value,unit),scale,value});
const dateLabel = (stamp, formatter) => formatter.format(new Date(stamp + "T12:00:00Z"));
const timeLabel = (stamp) => stamp?.slice(11, 16) || "—";
const degreeIndex = (deg) => Math.round(((deg % 360 + 360) % 360) / 45) % 8;

function savedLocation() {
  try {
    const stored = JSON.parse(localStorage.getItem(locationKey));
    if (typeof stored?.place === "string" && stored.place.trim() &&
        Number.isFinite(stored.lat) && Math.abs(stored.lat) <= 90 &&
        Number.isFinite(stored.lon) && Math.abs(stored.lon) <= 180) {
      return {label:stored.place,lat:stored.lat,lon:stored.lon};
    }
  } catch { /* The forecast also works without browser storage. */ }
  return defaultPlace;
}

function rememberLocation({label,lat,lon}) {
  try {
    localStorage.setItem(locationKey, JSON.stringify({place:label,lat,lon}));
  } catch { /* The current forecast is still visible. */ }
}

function direction(deg) {
  if (!Number.isFinite(deg)) return "Dirección sin datos";
  const from = degreeIndex(deg);
  return "De " + cardinal[from] + " hacia " + cardinal[(from + 4) % 8];
}

function codeIcon(weatherCode, isDay, precipitation) {
  if (weatherCode === 0) return isDay ? ["soleado","Soleado","sunny"] : ["luna","Despejado","night"];
  if (weatherCode === 1 || weatherCode === 2) return isDay ? ["sol-nubes","Sol con nubes","partly"] : ["luna-nubes","Intervalos nubosos","night"];
  if (weatherCode === 3 && !isDay) return ["nublado","Noche nublada","night-overcast"];
  if ([95,96,99].includes(weatherCode)) return precipitation > 0
    ? ["lluvia-rayos","Tormenta con precipitación","storm"] : ["rayos","Tormenta","storm"];
  if ([51,53,55,56,57,61,63,65,66,67,80,81,82].includes(weatherCode)) return ["lluvia","Lluvia","rain"];
  if ([45,48].includes(weatherCode)) return ["nublado","Niebla","overcast"];
  if ([71,73,75,77,85,86].includes(weatherCode)) return ["nublado","Nieve","overcast"];
  return ["nublado", Number.isFinite(weatherCode) ? "Nublado" : "Estado del cielo sin datos", isDay ? "overcast" : "night"];
}

const hourlyKeys = {
  temperature:"temperature_2m", feels:"apparent_temperature", humidity:"relative_humidity_2m",
  code:"weather_code", daylight:"is_day", wind:"wind_speed_10m", bearing:"wind_direction_10m",
  gust:"wind_gusts_10m", pop:"precipitation_probability", precip:"precipitation",
  pressure:"pressure_msl", clouds:"cloud_cover", visibility:"visibility",
};
const dailyKeys = {
  sunrise:"sunrise", sunset:"sunset", min:"temperature_2m_min", max:"temperature_2m_max",
  code:"weather_code", gust:"wind_gusts_10m_max", pop:"precipitation_probability_max",
  precip:"precipitation_sum", wind:"wind_speed_10m_max", direction:"wind_direction_10m_dominant",
};
const modelKeys = { wind:hourlyKeys.wind, gust:hourlyKeys.gust, precip:hourlyKeys.precip, pressure:hourlyKeys.pressure };

function parseSeries(section, keys) {
  return (section?.time || []).map((stamp, i) => {
    const row = { stamp };
    for (const [key, field] of Object.entries(keys)) row[key] = section[field]?.[i] ?? null;
    return row;
  });
}

async function getForecast({lat, lon}, selectedModel, signal) {
  const endpoint = new URL("https://api.open-meteo.com/v1/forecast");
  const params = { latitude:lat, longitude:lon, timezone:"auto", forecast_days:7 };
  if (selectedModel) {
    params.models = selectedModel;
    params.hourly = Object.values(modelKeys).join(",");
  } else {
    params.current = "temperature_2m";
    params.hourly = Object.values(hourlyKeys).join(",");
    params.daily = Object.values(dailyKeys).join(",");
  }
  endpoint.search = new URLSearchParams(params);
  const response = await fetch(endpoint, { signal });
  if (!response.ok) throw Error("Open-Meteo " + response.status);
  return response.json();
}

function sampleData() {
  const dayCodes = [2,3,61,0,95,2,1];
  const daily = [], hourly = [];
  for (let day = 0; day < 7; day++) {
    const stamp = new Date(Date.UTC(2026,10,29 + day)).toISOString().slice(0,10);
    const code = dayCodes[day];
    const min = 10 + day % 3;
    const max = 21 - day % 4;
    const wind = 15 + day % 4 * 3;
    const gust = 30 + day * 2;
    const rain = [8,15,84,0,95,11,8][day];
    const direction = (290 + day * 30) % 360;
    daily.push({ stamp, sunrise: stamp+"T08:02", sunset: stamp+"T17:39", min, max, code,
      gust, wind, pop: rain, precip: day === 2 ? 8.4 : day === 4 ? 13.7 : 0, direction });
    for (let h = 0; h < 24; h++) {
      const light = h >= 9 && h < 18;
      const p = rain > 60 && h >= 10 && h <= 16 ? (day === 2 ? 1.2 : Math.round((1.5 + (12 - Math.abs(13-h)) * .08) * 10) / 10) : 0;
      const bump = Math.max(0, Math.cos((h - 15) * Math.PI / 15));
      hourly.push({ stamp: stamp+"T"+String(h).padStart(2,"0")+":00", temperature: Math.round(min + (max-min)*bump),
        feels: Math.round(min + (max-min)*bump) - 2, humidity: 79 - Math.round(bump*22),
        code: p > 0 ? code : rain > 60 ? 3 : code, daylight: light ? 1 : 0, wind: Math.round(wind*(.28+.72*bump)),
        bearing: (direction + (h - 9)*3 + 360) % 360, gust: Math.round(13 + (gust-13)*bump),
        pop: Math.round(rain*(rain > 60 ? 1 : .55 + bump*.45)), precip: p,
        pressure: Math.round((1026 - day*1.05 - h*.23 + Math.cos(h*.48)*.5)*10)/10,
        clouds: rain > 60 ? 87 : code===0 ? 5 : 29 + Math.round(bump*22), visibility: p > 0 ? 7500 : 18000 });
    }
  }
  const d = daily[0];
  Object.assign(d,{ sunrise:d.stamp+"T08:01",sunset:d.stamp+"T17:39",min:7,max:17,
    wind:7,gust:15,pop:0,precip:0,direction:315 });
  for (const [h,row] of hourly.slice(0,24).entries()) {
    const warmth=Math.max(0,Math.cos((h-14)*Math.PI/15));
    row.temperature=Math.round(d.min+(d.max-d.min)*warmth);
    row.feels=row.temperature-1;
    row.wind=Math.min(row.wind,d.wind);
    row.gust=Math.min(row.gust,d.gust);
    row.pop=0;
  }
  Object.assign(hourly[20],{ code:0,clouds:0,daylight:0 });
  Object.assign(hourly[21],{ code:2,temperature:13,feels:12,
    wind:3,gust:9,bearing:270,pop:0,precip:0,humidity:90,pressure:1025,clouds:51,daylight:0 });
  Object.assign(hourly[22],{ code:3,clouds:99,daylight:0 });
  return { daily, hourly, current: d.stamp+"T21:15" };
}

const hoursOfDay = () => dataset.hourly.filter(row => row.stamp.slice(0,10) === dataset.daily[dayIndex].stamp);
const selectedHour = () => hoursOfDay()[hourIndex] || hoursOfDay()[0];

function setMetric(list, label, value, detail = "", highlighted = false, theme = "", icon = "") {
  const item = document.createElement("div");
  const key = document.createElement("dt");
  const reading = document.createElement("dd");
  if (icon) key.append(metricSymbol(icon,true,mobilePhotoIcons[icon]));
  if (icon === "precip") {
    const short = document.createElement("span");
    short.className = "photo-rain-short";
    short.textContent = "Lluvia";
    const full = document.createElement("span");
    full.className = "photo-rain-full";
    full.textContent = label;
    key.setAttribute("aria-label", "Probabilidad de lluvia");
    key.append(short, full);
  } else {
    key.append(label);
  }
  appendParts(reading,value);
  if (icon) {
    for (const part of reading.querySelectorAll(".scaled-value")) {
      const match = mobilePhotoInk[part.dataset.scale]?.find(([limit]) => Number(part.dataset.value) < limit);
      if (match) {
        part.style.setProperty("--photo-ink",match[1]);
        if (icon === "wind") reading.style.setProperty("--photo-ink",match[1]);
      }
    }
  }
  if (theme) item.classList.add(theme);
  if (highlighted) reading.classList.add("reference-hit");
  if (detail) {
    const sub = document.createElement("small");
    sub.textContent = detail;
    reading.append(sub);
  }
  item.append(key, reading);
  list.append(item);
}

function useExample(hour = 21) {
  forecastRequest?.abort();
  forecastRequest=null;
  modelRequest?.abort();
  modelRequest=null;
  modelButton.disabled=false;
  live = false;
  place = defaultPlace;
  dataset = sampleData();
  dayIndex = 0;
  hourIndex = hour;
  modelResults = null;
  locationStatus.textContent = "";
  render(true);
}

function render(recenterHours = false) {
  const day = dataset.daily[dayIndex];
  const hours = hoursOfDay();
  const row = selectedHour();
  const [icon, condition, sky] = codeIcon(row.code, row.daylight === 1, row.precip);
  byId("bench-name").textContent = place.label;
  byId("bench-demo-note").hidden = live;
  const currentTemperature=byId("bench-temp");
  currentTemperature.replaceChildren();
  appendParts(currentTemperature,reading(row.temperature,"°","temperature",rounded));
  byId("bench-condition").textContent = condition;
  byId("bench-sky-icon").src = iconRoot + icon + ".webp";
  const sameHour = row.stamp.slice(0,13) === dataset.current?.slice(0,13);
  const photoTime = timeLabel(sameHour ? dataset.current : row.stamp);
  byId("bench-moment").textContent = (dayIndex === 0 ? "Hoy" : dateLabel(day.stamp,fullDate)) + " · " + photoTime;
  exampleSelect.value = !live && dayIndex === 0 && [20,21,22].includes(hourIndex) ? String(hourIndex) : "";
  byId("brief-hour").textContent = timeLabel(row.stamp);
  if (photoSky !== sky || panelArt.dataset.icon !== icon) {
    photoSky = sky;
    panelArt.dataset.sky = sky;
    panelArt.dataset.icon = icon;
    panelArt.dataset.clouds = String(icon === "luna-nubes");
  }
  const nextNightKey = sky.startsWith("night") ? [sky,row.stamp,dataset.timeZone,place.lat,place.lon].join("|") : icon;
  if (nightKey !== nextNightKey) {
    nightKey = nextNightKey;
    refreshPhoto();
  }

  drawPhotoMoon();
  fillLunarWeek();
  if (!moonTextureRequest) {
    moonTextureRequest = loadTexture().then(texture=>{
      moonTexture = texture;
      drawPhotoMoon();
      for (const {canvas,phase} of lunarWeek) drawMoon(canvas,phase,texture);
      sendLunarPreview();
    }).catch(()=>{ /* The phase is still visible with the neutral surface. */ });
  }
  const photoStats = byId("photo-metrics");
  photoStats.replaceChildren();
  const photoValues = [
    ["temperature","Máx. / mín.",[reading(day.max,"°","temperature",rounded)," / ",reading(day.min,"°","temperature",rounded)]],
    ["wind","Viento",[(Number.isFinite(row.bearing) ? cardinal[degreeIndex(row.bearing)]+" " : ""),reading(row.wind," km/h","wind")]],
    ["precip","Prob. lluvia",reading(row.pop," %","pop",rounded),"rain"],
    ["gust","Rachas",reading(row.gust," km/h","wind")],
    ["humidity","Humedad",reading(row.humidity," %","humidity"),"humidity"],
    ["pressure","Presión",reading(row.pressure," hPa","pressure"),"pressure"],
    ["sunrise","Amanecer",timeLabel(day.sunrise),"sun"],
    ["sunset","Puesta del sol",timeLabel(day.sunset),"sun"],
  ];
  for (const [icon,label,value,theme] of photoValues) setMetric(photoStats,label,value,"",false,theme,icon);

  const current = byId("bench-metrics");
  current.replaceChildren();
  setMetric(current,"Viento",reading(row.wind," km/h","wind"),direction(row.bearing));
  setMetric(current,"Rachas",reading(row.gust," km/h","wind"),row.gust >= gustReference ? "Alcanza la referencia elegida" : "",row.gust >= gustReference);
  setMetric(current,"Prob. precipitación",reading(row.pop," %","pop",rounded),"En la hora seleccionada");
  setMetric(current,"Precipitación",reading(row.precip," mm","precip"),"Acumulado de 1 h");
  const futureStamp = new Date(new Date(row.stamp+"Z").getTime()+3*3600000).toISOString().slice(0,16);
  const future = dataset.hourly.find(item => item.stamp === futureStamp);
  const delta = Number.isFinite(row.pressure) && Number.isFinite(future?.pressure) ? number(future.pressure-row.pressure," hPa") : null;
  const prefix = Number.isFinite(row.pressure) && future?.pressure > row.pressure ? "+" : "";
  setMetric(current,"Presión a nivel del mar",reading(row.pressure," hPa","pressure"),delta ? prefix + delta + " en 3 h" : "Cambio a 3 h sin dato");

  const extra = byId("bench-extra");
  extra.replaceChildren();
  setMetric(extra,"Nubosidad",reading(row.clouds," %","clouds"));
  setMetric(extra,"Humedad",reading(row.humidity," %","humidity"));
  setMetric(extra,"Visibilidad",reading(Number.isFinite(row.visibility)?row.visibility/1000:null," km","visibility"));
  setMetric(extra,"Sensación térmica",reading(row.feels," °C","temperature"));
  setMetric(extra,"Amanecer",timeLabel(day.sunrise));
  setMetric(extra,"Puesta del sol",timeLabel(day.sunset));
  setMetric(extra,"Fase lunar del día",lunarWeek[dayIndex].phase.name);
  setMetric(extra,"Precipitación del día",reading(day.precip," mm","precip"));

  const count = hours.filter(item => Number.isFinite(item.gust) && item.gust >= gustReference).length;
  const guidance = count ? count + (count === 1 ? " hora alcanza " : " horas alcanzan ") + gustReference + " km/h" : hours.some(item => Number.isFinite(item.gust)) ? "Ninguna hora alcanza " + gustReference + " km/h" : "Rachas sin datos";
  byId("bench-hour-summary").textContent = dateLabel(day.stamp,fullDate) + " · " + guidance;
  fillWeek();
  fillHours(recenterHours);
  renderModels();
  renderAnalysis();
}

function drawPhotoMoon() {
  if (photoSky !== "night") return;
  const row = selectedHour();
  const moment = localInstant(row.stamp.slice(0,10),timeLabel(row.stamp),dataset.timeZone);
  drawMoon(moonCanvas,lunarPhase(moment),moonTexture);
}

function fillLunarWeek() {
  if (lunarDataset !== dataset) {
    lunarDataset = dataset;
    lunarWeek = dataset.daily.map((day,i)=>{
      const phase = lunarNight(day.stamp,dataset.timeZone);
      const button = document.createElement("button");
      const date = document.createElement("time");
      const canvas = document.createElement("canvas");
      const title = document.createElement("strong");
      const illumination = document.createElement("small");
      button.type = "button";
      button.className = "lunar-day";
      date.dateTime = day.stamp;
      date.textContent = dateLabel(day.stamp,shortDate);
      canvas.width = canvas.height = 104;
      canvas.setAttribute("aria-hidden","true");
      title.textContent = phase.name;
      illumination.textContent = number(phase.illumination * 100," % iluminada");
      button.append(date,canvas,title,illumination);
      button.addEventListener("click",()=>pickDay(i));
      drawMoon(canvas,phase,moonTexture);
      return {button,canvas,phase};
    });
    lunarDays.replaceChildren(...lunarWeek.map(({button})=>button));
    if (moonTexture) sendLunarPreview();
  }
  lunarWeek.forEach(({button},i)=>button.setAttribute("aria-pressed",String(i===dayIndex)));
}

function sendLunarPreview() {
  if (!embedded) return;
  const image = lunarWeek[0].canvas.toDataURL("image/png");
  window.parent.postMessage({type:"cb-luna-preview",image},location.origin);
}

function metricSymbol(metric, decorative = false, mobileOutline = "") {
  const [label, outline] = metricSymbols[metric];
  const namespace = "http://www.w3.org/2000/svg";
  const symbol = document.createElementNS(namespace, "svg");
  const title = document.createElementNS(namespace, "title");
  const path = document.createElementNS(namespace, "path");
  symbol.setAttribute("viewBox", "0 0 24 24");
  path.setAttribute("d", outline);
  if (decorative) {
    symbol.setAttribute("aria-hidden", "true");
  } else {
    symbol.setAttribute("role", "img");
    symbol.setAttribute("aria-label", label);
    title.textContent = label;
    symbol.append(title);
  }
  symbol.append(path);
  if (mobileOutline) {
    const mobilePath = document.createElementNS(namespace, "path");
    path.setAttribute("class", "photo-desktop-glyph");
    mobilePath.setAttribute("class", "photo-mobile-glyph");
    mobilePath.setAttribute("d", mobileOutline);
    symbol.append(mobilePath);
  }
  return symbol;
}

function tile(caption, icon, selected, lines, pick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "bench-tile";
  button.setAttribute("aria-pressed",String(selected));
  const title = document.createElement("span");
  const picture = document.createElement("img");
  title.textContent = caption;
  picture.src = iconRoot + icon[0] + ".webp";
  picture.alt = icon[1];
  picture.width = 45;
  picture.height = 45;
  button.append(title,picture);
  for (const [metric, values, highlight = false] of lines) {
    const row = document.createElement("small");
    const reading = document.createElement("span");
    row.className = "forecast-metric";
    row.classList.toggle("reference-hit",highlight);
    reading.className = "forecast-values";
    appendParts(reading,values,forecastCardColor);
    row.append(metricSymbol(metric),reading);
    button.append(row);
  }
  button.addEventListener("click",pick);
  return button;
}

function retainFocus(list,index) {
  list.children[index]?.focus({preventScroll:true});
}

function pickDay(index, focus = false) {
  if (!dataset.daily[index]) return;
  dayIndex = index;
  hourIndex = Math.min(hourIndex,Math.max(0,hoursOfDay().length-1));
  render(true);
  const list = byId("bench-days");
  const selected = list.children[index];
  const item = selected.getBoundingClientRect();
  const row = list.getBoundingClientRect();
  list.scrollLeft += Math.min(0,item.left-row.left-3)+Math.max(0,item.right-row.right+3);
  if (focus) retainFocus(list,index);
}

// Para el cielo semanal cuentan las horas de luz. Conservamos los
// fenómenos significativos del resumen de 24 h (lluvia, niebla, nieve o tormenta).
function weeklySkyCode(day, hourly) {
  if (day.code > 3) return day.code;
  let clear = 0, mixed = 0, overcast = 0;
  for (const row of hourly) {
    if (!row.stamp.startsWith(day.stamp + "T")) continue;
    const daylight = row.daylight ?? (row.stamp >= day.sunrise && row.stamp < day.sunset);
    if (!daylight) continue;
    if (row.code === 0) clear++;
    else if (row.code === 1 || row.code === 2) mixed++;
    else if (row.code === 3) overcast++;
  }
  if (clear + mixed + overcast === 0) return day.code;
  if (overcast > clear + mixed) return 3;
  if (clear > mixed + overcast) return 0;
  return 2;
}

function fillWeek() {
  const list = byId("bench-days");
  const before = list.scrollLeft;
  list.replaceChildren();
  previousDay.disabled = dayIndex === 0;
  nextDay.disabled = dayIndex === dataset.daily.length-1;
  dataset.daily.forEach((day,i) => {
    const lines = [
      ["temperature",["↑",reading(day.max,"°","temperature",rounded),"↓",reading(day.min,"°","temperature",rounded)]],
      ["wind",[reading(day.wind," km/h","wind",rounded),Number.isFinite(day.direction) ? cardinal[degreeIndex(day.direction)] : ""]],
      ["gust",reading(day.gust," km/h","wind",rounded),day.gust>=gustReference],
      ["pop",reading(day.pop," %","pop",rounded)],
      ["precip",reading(day.precip," mm","precip")],
    ];
    list.append(tile(dateLabel(day.stamp,shortDate),codeIcon(weeklySkyCode(day,dataset.hourly),true,day.precip),i===dayIndex,lines,() => pickDay(i,true)));
  });
  list.scrollLeft = before;
}

function fillHours(recenter) {
  const list = byId("bench-hours");
  const before = list.scrollLeft;
  list.replaceChildren();
  hoursOfDay().forEach((row,i) => {
    const from = Number.isFinite(row.bearing) ? cardinal[degreeIndex(row.bearing)] : "";
    const lines = [
      ["temperature",reading(row.temperature,"°C","temperature",rounded)],
      ["wind",[reading(row.wind," km/h","wind"),from]],
      ["gust",reading(row.gust," km/h","wind"),row.gust>=gustReference],
      ["pop",reading(row.pop," %","pop",rounded)],
      ["precip",reading(row.precip," mm","precip")],
    ];
    list.append(tile(timeLabel(row.stamp),codeIcon(row.code,row.daylight===1,row.precip),i===hourIndex,lines,() => {
      hourIndex = i;
      render();
      retainFocus(list,i);
    }));
  });
  const selectedTile = list.children[hourIndex];
  list.scrollLeft = recenter && selectedTile ? selectedTile.offsetLeft - list.offsetLeft - (list.clientWidth - selectedTile.offsetWidth)/2 : before;
}

const plotSeries = {
  temperature: { series:[["temperature","#b5501f","Temperatura"],["feels","#50448d","Sensación térmica"]], unit:"°C", label:"Temperatura y sensación térmica" },
  wind: { series:[["wind","#19668d","Viento"],["gust","#a44a15","Rachas"]], unit:"km/h", label:"Viento y rachas" },
  precip: { series:[["precip","#215ca6","Precipitación"]], unit:"mm", label:"Precipitación por hora" },
  pop: { series:[["pop","#267789","Probabilidad"]], unit:"%", label:"Probabilidad por hora" },
  pressure: { series:[["pressure","#77511b","Presión"]], unit:"hPa", label:"Presión a nivel del mar" },
  humidity: { series:[["humidity","#176887","Humedad"],["clouds","#754795","Nubosidad"]], unit:"%", label:"Humedad y nubosidad" },
};

function pickTechnicalHour(index, view) {
  hourIndex = index;
  render(true);
  const target = view === "table" ? ".technical-table thead" : "#technical-blocks";
  document.querySelector(target+" button[data-hour='"+index+"']")?.focus({preventScroll:true});
}

function renderAnalysis() {
  const day = dataset.daily[dayIndex];
  byId("technical-date").textContent = dateLabel(day.stamp,fullDate);
  byId("technical-solar").textContent = "Amanecer "+timeLabel(day.sunrise)+" · Puesta del sol "+timeLabel(day.sunset)+" · Hora elegida "+timeLabel(selectedHour().stamp);
  for (const button of analysisButtons) {
    const active = analysis === button.dataset.analysis;
    button.setAttribute("aria-pressed",String(active));
    byId(button.getAttribute("aria-controls")).hidden = !active;
  }
  const options = { number,direction,codeIcon,iconRoot,timeLabel,pick:pickTechnicalHour,threshold:gustReference };
  if (analysis === "table") renderTechnicalTable(byId("technical-rows"),hoursOfDay(),hourIndex,options);
  else if (analysis === "blocks") renderTechnicalBlocks(byId("technical-blocks"),hoursOfDay(),hourIndex,options);
  else drawChart();
}
function drawChart() {
  if (!chartCtx || !dataset || analysis !== "graphs") return;
  const width = chart.clientWidth, height = chart.clientHeight;
  if (!width || !height) return;
  const ratio = Math.min(devicePixelRatio || 1,1.6);
  chart.width = Math.round(width*ratio);
  chart.height = Math.round(height*ratio);
  const c = chartCtx;
  c.setTransform(ratio,0,0,ratio,0,0);
  const { series,unit,label } = plotSeries[graph];
  const hours = hoursOfDay();
  const points = series.flatMap(([key]) => hours.map(h=>h[key])).filter(Number.isFinite);
  chart.setAttribute("aria-label",label+" · "+unit+". Valores disponibles en condiciones por hora.");
  const legend = byId("graph-note");
  legend.replaceChildren();
  for (const [,color,name] of series) {
    const key = document.createElement("span");
    key.className = "graph-key";
    key.style.setProperty("--key-color",color);
    key.textContent = name;
    legend.append(key);
  }
  legend.append(points.length ? unit+" · hora marcada "+timeLabel(selectedHour().stamp) : "Sin datos para este día.");
  if (!points.length) return;

  const centered = graph === "pressure" || graph === "temperature";
  const min = centered ? Math.floor(Math.min(...points)-1) : 0;
  const max = centered ? Math.ceil(Math.max(...points)+1) : unit === "%" ? 100 : Math.max(graph==="wind" ? 10 : 1,Math.ceil(Math.max(...points)));
  const left=43, right=width-21, top=53, bottom=height-29;
  const x = i => left + (right-left)*i/Math.max(1,hours.length-1);
  const y = value => bottom-(bottom-top)*(value-min)/(max-min);
  c.font = "12px Segoe UI";
  c.lineWidth=1;
  c.textAlign="right";
  for(let j=0;j<4;j++){
    const value=min+(max-min)*j/3;
    const yy=y(value);
    c.strokeStyle="#9bbbd584"; c.beginPath(); c.moveTo(left,yy); c.lineTo(right,yy); c.stroke();
    c.fillStyle="#335574"; c.fillText(number(Math.round(value*10)/10),left-6,yy+4);
  }
  c.textAlign="center";
  const stride=width>=950 ? 3 : width>=540 ? 4 : 6;
  const ticks=hours.flatMap((row,i)=>i%stride===0 || i===hours.length-1 ? [[row,i]] : []);
  for (const [row,i] of ticks) {
    const [key]=codeIcon(row.code,row.daylight===1,row.precip);
    if (!chartIcons.has(key)) {
      const img=new Image();
      img.addEventListener("load",drawChart,{once:true});
      img.src=iconRoot+key+".webp";
      chartIcons.set(key,img);
    }
    const img=chartIcons.get(key);
    if (row.daylight===0) {
      c.fillStyle="#163958";
      c.fillRect(x(i)-13,8,26,26);
    }
    if (img.naturalWidth) c.drawImage(img,x(i)-13,8,26,26);
    c.fillStyle="#335574";
    c.fillText(timeLabel(row.stamp),x(i),height-8);
  }
  c.strokeStyle="#135b88a0"; c.beginPath(); c.moveTo(x(hourIndex),top); c.lineTo(x(hourIndex),bottom); c.stroke();
  for(const [key,color] of series){
    const scale = key==="feels" ? "temperature" : key==="gust" ? "wind" : key;
    c.strokeStyle=color; c.lineWidth=2; c.beginPath();
    let linked=false;
    hours.forEach((row,i)=>{
      const v=row[key];
      if (!Number.isFinite(v)) { linked=false; return; }
      if(linked) c.lineTo(x(i),y(v)); else c.moveTo(x(i),y(v));
      linked=true;
    });
    c.stroke();
    if(Number.isFinite(hours[hourIndex]?.[key])){
      const swatch=valueColor(scale,hours[hourIndex][key]);
      c.beginPath(); c.arc(x(hourIndex),y(hours[hourIndex][key]),4.5,0,2*Math.PI);
      c.fillStyle=swatch?cssRGB(swatch):color;
      c.fill(); c.strokeStyle=color; c.stroke();
    }
  }
}

function renderModels() {
  const body = byId("models-rows");
  const hour = selectedHour();
  byId("models-moment").textContent = place.label+" · "+dateLabel(dataset.daily[dayIndex].stamp,shortDate)+" · "+timeLabel(hour.stamp)
    + (modelResults ? " · Datos de Open-Meteo" : " · Consulta los cuatro modelos a la misma hora");
  body.replaceChildren();
  if(!modelResults){
    const row=body.insertRow(), cell=row.insertCell();
    cell.colSpan=5;
    cell.textContent=modelRequest ? "Consultando modelos…" : "ECMWF · GFS · ICON · ARPEGE";
    return;
  }
  for(const [name,id] of models){
    const row=body.insertRow();
    const value=modelResults.get(id)?.find(entry=>entry.stamp===hour.stamp);
    for(const content of [name,reading(value?.wind," km/h","wind"),reading(value?.gust," km/h","wind"),reading(value?.precip," mm","precip"),reading(value?.pressure," hPa","pressure")]){
      appendParts(row.insertCell(),content);
    }
  }
}

async function loadLive(target = place, nameFromGPS = false) {
  forecastRequest?.abort();
  const controller = new AbortController();
  forecastRequest = controller;
  locationStatus.textContent = nameFromGPS ? "Consultando la previsión en tu ubicación…" : "Consultando la previsión de "+target.label+"…";
  const timer=setTimeout(()=>controller.abort(),9000);
  const nameController = new AbortController();
  const nameTimer = nameFromGPS ? setTimeout(() => nameController.abort(), 3800) : null;
  controller.signal.addEventListener("abort", () => nameController.abort(), {once:true});
  try{
    const [data, municipality] = await Promise.all([
      getForecast(target,null,controller.signal),
      nameFromGPS ? resolveMunicipality(target,nameController.signal).catch(() => "") : "",
    ]);
    if(forecastRequest!==controller) return;
    const daily=parseSeries(data.daily,dailyKeys), hourly=parseSeries(data.hourly,hourlyKeys);
    if(!daily.length || daily.some(day=>!hourly.some(row=>row.stamp.startsWith(day.stamp)))) throw Error("Previsión incompleta");
    modelRequest?.abort();
    modelRequest=null;
    modelResults=null;
    modelButton.disabled=false;
    place=municipality ? {...target,label:municipality} : target;
    if (target !== defaultPlace && !nameFromGPS) rememberLocation(place);
    dataset={daily,hourly,current:data.current?.time,timeZone:data.timezone};
    live=true;
    dayIndex=0;
    const hour = Math.max(0,hoursOfDay().findIndex(row=>row.stamp.slice(0,13)===dataset.current?.slice(0,13)));
    hourIndex=hour;
    locationStatus.textContent = nameFromGPS && !municipality ? "Previsión actualizada para tus coordenadas. El nombre del municipio no está disponible." : "";
    render(true);
    if (published) updateWarnings(place);
  }catch{
    if(forecastRequest===controller){
      locationStatus.textContent = nameFromGPS ? "No se pudo actualizar la previsión de tu ubicación. Prueba de nuevo o busca un municipio."
        : "No se pudo actualizar la previsión de "+target.label+". Prueba de nuevo en Buscar municipio.";
    }
  }finally{
    clearTimeout(timer);
    clearTimeout(nameTimer);
    nameController.abort();
    if(forecastRequest===controller) forecastRequest=null;
  }
}

byId("open-town-search").addEventListener("click",()=>{
  locationAttempt++;
  locateButton.disabled=false;
  locationStatus.textContent="";
  if (!live && !forecastRequest) loadLive(forecastSelection() || savedLocation());
  townSearch.showModal();
  townInput.select();
});
townSearch.addEventListener("close",()=>{
  searchRequest?.abort();
  searchRequest=null;
  townStatus.textContent="";
  townResults.replaceChildren();
});
townForm.addEventListener("submit",async event=>{
  event.preventDefault();
  searchRequest?.abort();
  searchRequest=null;
  const name=townInput.value.trim();
  townResults.replaceChildren();
  if(name.length<2){townStatus.textContent="Escribe al menos dos letras.";return;}
  const controller=new AbortController();
  searchRequest=controller;
  const timer=setTimeout(()=>controller.abort(),8000);
  townStatus.textContent="Buscando municipios…";
  try{
    const results=await searchMunicipalities(name,controller.signal);
    if(searchRequest!==controller) return;
    townStatus.textContent=results.length ? "Elige el municipio." : "No se encontraron municipios con ese nombre.";
    for(const result of results){
      const item=document.createElement("li");
      const button=document.createElement("button");
      button.type="button";
      const label=document.createElement("strong");
      label.textContent=result.label;
      button.append(label);
      if(result.region){
        const region=document.createElement("small");
        region.textContent=result.region;
        button.append(region);
      }
      button.addEventListener("click",()=>{
        if (published) selectForecastPlace(result);
        townSearch.close();
        loadLive(result);
      });
      item.append(button);
      townResults.append(item);
    }
  }catch{
    if(searchRequest===controller) townStatus.textContent="El buscador no ha respondido. Vuelve a intentarlo.";
  }finally{
    clearTimeout(timer);
    if(searchRequest===controller) searchRequest=null;
  }
});

async function locateForecast(interactive = false) {
  const attempt = ++locationAttempt;
  if (interactive) {
    locateButton.disabled = true;
    locationStatus.textContent = "Buscando tu ubicación…";
  }
  try {
    const point = await deviceLocation({interactive});
    if (attempt !== locationAttempt) return;
    if (point) {
      if (interactive && published) selectForecastPlace(null);
      await loadLive({label:"Mi ubicación", ...point}, true);
      if (attempt === locationAttempt && !live) {
        const feedback = locationStatus.textContent;
        await loadLive(savedLocation());
        if (attempt === locationAttempt && live) locationStatus.textContent = feedback;
      }
    } else if (!interactive) {
      await loadLive(forecastSelection() || savedLocation());
    }
  } catch (error) {
    if (attempt !== locationAttempt) return;
    if (!interactive) {
      await loadLive(forecastSelection() || savedLocation());
    } else {
      locationStatus.textContent = error.code === 1
        ? "Permiso de ubicación denegado. Puedes buscar un municipio."
        : "No se pudo obtener tu ubicación. Puedes volver a intentarlo o buscar un municipio.";
    }
  } finally {
    if (attempt === locationAttempt) locateButton.disabled = false;
  }
}
locateButton.addEventListener("click", () => locateForecast(true));
bindAutomaticLocation(byId("auto-location"));

async function compare() {
  const controller=new AbortController();
  modelRequest=controller;
  const town=place;
  modelButton.disabled=true;
  const timer=setTimeout(()=>controller.abort(),11000);
  modelResults=null;
  renderModels();
  const results=await Promise.allSettled(models.map(async ([,id])=>[id,parseSeries((await getForecast(town,id,controller.signal)).hourly,modelKeys)]));
  clearTimeout(timer);
  if(modelRequest!==controller) return;
  modelRequest=null;
  modelButton.disabled=false;
  if(town!==place) return;
  modelResults=new Map(results.filter(item=>item.status==="fulfilled").map(item=>item.value));
  if(!modelResults.size){
    modelResults=null;
    renderModels();
    byId("models-rows").rows[0].cells[0].textContent="No hay datos de los modelos para esta consulta.";
  }else renderModels();
}

function refreshPhoto(){
  cancelAnimationFrame(photoFrame);
  const width=panelArt.clientWidth, height=panelArt.clientHeight;
  const ratio=Math.min(devicePixelRatio||1,1.6);
  photoCanvas.width=Math.round(width*ratio);
  photoCanvas.height=Math.round(height*ratio);
  const storm=photoSky==="storm", rainy=photoSky==="rain"||panelArt.dataset.icon==="lluvia-rayos";
  const night=photoSky.startsWith("night") && starCtx && width && height;
  if(!night && !(photoCtx && (storm||rainy))) return;
  const ctx=night ? starCtx : photoCtx;
  let stars;
  if(night){
    starCanvas.width=photoCanvas.width;
    starCanvas.height=photoCanvas.height;
    const row=selectedHour();
    const instant=localInstant(row.stamp.slice(0,10),timeLabel(row.stamp),dataset.timeZone);
    stars=projectStars(instant,width,height,place);
  }
  ctx.setTransform(ratio,0,0,ratio,0,0);
  if(systemMotion.matches){
    if(night) paintStarField(ctx,stars,null);
    return;
  }
  if(!photoActive||document.hidden) return;
  let began;
  function tick(now){
    began??=now;
    const seconds=(now-began)/1000;
    ctx.clearRect(0,0,width,height);
    if(night){
      paintStarField(ctx,stars,seconds);
      if(photoSky==="night") paintMeteors(ctx,width,height,seconds);
    }else{
      if(rainy) paintRain(ctx,width,height,seconds,storm?260:215,storm,atlas);
      if(storm) paintLightning(ctx,width,height,seconds);
    }
    photoFrame=requestAnimationFrame(tick);
  }
  photoFrame=requestAnimationFrame(tick);
}

for (const button of analysisButtons) {
  button.addEventListener("click",()=>{
    analysis=button.dataset.analysis;
    renderAnalysis();
  });
}
exampleSelect.addEventListener("change",()=>{
  locationAttempt++;
  locateButton.disabled=false;
  if(exampleSelect.value) useExample(Number(exampleSelect.value));
  else loadLive(defaultPlace);
});
for(const button of graphButtons){
  button.addEventListener("click",()=>{
    graph=button.dataset.graph;
    for(const choice of graphButtons) choice.setAttribute("aria-pressed",String(choice===button));
    drawChart();
  });
}
modelButton.addEventListener("click",()=>{
  if(!live) {
    loadLive().then(()=>{if(live&&!modelRequest)compare();});
  } else compare();
});
previousDay.addEventListener("click",()=>pickDay(dayIndex-1));
nextDay.addEventListener("click",()=>pickDay(dayIndex+1));
thresholdInput.addEventListener("change",()=>{
  if(thresholdInput.checkValidity()&&Number.isFinite(thresholdInput.valueAsNumber)) gustReference=thresholdInput.valueAsNumber;
  else thresholdInput.value=gustReference;
  render();
});
new ResizeObserver(drawChart).observe(chart);
new ResizeObserver(refreshPhoto).observe(panelArt);
new IntersectionObserver(([entry])=>{photoActive=entry.isIntersecting;refreshPhoto();}).observe(panelArt);
systemMotion.addEventListener("change",refreshPhoto);
document.addEventListener("visibilitychange",refreshPhoto);
document.querySelector(".temperature-symbol").append(metricSymbol("temperature",true));
renderScaleLegend(byId("scale-legend"),number);
const compact = view === "colombaire" || embedded;
if (compact) {
  document.title = "Colombaire · El tiempo en tu palomar";
  document.body.dataset.view = "colombaire";
  const colombaireHeader = document.querySelector(".colombaire-header");
  if (colombaireHeader) colombaireHeader.hidden = embedded;
  document.querySelector(".meteo-header").hidden = true;
  document.querySelectorAll(".meteo-only").forEach(element => { element.hidden = true; });
  document.querySelector(".photo-map-compact").href = "../colombomaps/?origen=portada-meteo";
  byId("go-analysis").href = published ? "index.html#analisis" : "bocetos.html#analisis";
}
if (embedded) {
  document.body.dataset.embedded = "true";
  for (const link of document.querySelectorAll("a[href]")) link.target = "_top";
  const infoSlot = window.frameElement?.ownerDocument.getElementById("cb-meteo-info");
  if (infoSlot) {
    const info = byId("meteo-info");
    const footer = info.closest(".bench-footer");
    infoSlot.replaceChildren(info);
    footer.remove();
  }
  const workbench = document.querySelector(".workbench");
  const fit = () => {
    const height = Math.ceil(workbench.getBoundingClientRect().height);
    window.parent.postMessage({type:"cb-v27-height",height},location.origin);
  };
  new ResizeObserver(fit).observe(workbench);
  window.addEventListener("message",event=>{
    if (event.origin === location.origin && event.source === window.parent && event.data?.type === "cb-v27-measure") {
      fit();
      if (moonTexture) sendLunarPreview();
    }
  });
}
byId("go-analysis").addEventListener("click",()=>{
  if (!compact) byId("analisis").focus({preventScroll:true});
});
useExample();
if (published) locateForecast();
else loadLive(savedLocation());

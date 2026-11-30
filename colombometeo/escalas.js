// Temperature and wind stops follow the heat map in the existing ColomboMeteo.
export const scales = {
  temperature: { name:"Temperatura y sensación", unit:"°C", stops:[
    [0,[115,185,232]],[10,[128,215,196]],[15,[143,211,124]],[20,[243,219,101]],[25,[245,163,76]],[30,[228,106,85]],
  ]},
  wind: { name:"Viento y rachas", unit:"km/h", stops:[
    [0,[179,223,202]],[10,[139,209,142]],[20,[233,214,108]],[30,[245,163,93]],[40,[228,119,89]],[60,[164,84,168]],
  ]},
  precip: { name:"Precipitación", unit:"mm", stops:[
    [0,[235,244,250]],[.2,[188,223,244]],[1,[144,200,237]],[3,[92,168,220]],[8,[59,126,184]],[20,[83,79,155]],[50,[112,57,133]],
  ]},
  pop: { name:"Probabilidad de precipitación", unit:"%", stops:[
    [0,[235,244,250]],[20,[199,230,243]],[40,[148,207,235]],[60,[92,178,218]],[80,[52,137,183]],[100,[19,85,133]],
  ]},
  pressure: { name:"Presión a nivel del mar", unit:"hPa", stops:[
    [970,[176,151,222]],[990,[167,185,235]],[1010,[170,214,226]],[1020,[190,222,162]],[1030,[233,218,143]],[1050,[242,170,116]],
  ]},
  humidity: { name:"Humedad", unit:"%", stops:[
    [0,[247,222,164]],[25,[235,238,197]],[50,[199,228,218]],[75,[181,201,232]],[100,[165,146,210]],
  ]},
  clouds: { name:"Nubosidad", unit:"%", stops:[
    [0,[239,248,253]],[25,[217,236,246]],[50,[182,207,226]],[75,[132,164,190]],[100,[75,103,132]],
  ]},
  visibility: { name:"Visibilidad", unit:"km", stops:[
    [0,[234,155,132]],[1,[246,197,143]],[5,[236,225,164]],[10,[190,226,185]],[20,[154,217,196]],
  ]},
};

export function valueColor(scale, value) {
  const stops = scales[scale]?.stops;
  if (!stops || !Number.isFinite(value)) return null;
  if (value <= stops[0][0]) return stops[0][1];
  for (let i=1;i<stops.length;i++) {
    const [right, end] = stops[i];
    if (value <= right) {
      const [left, start] = stops[i-1];
      const part = (value-left)/(right-left);
      return start.map((channel,j)=>Math.round(channel+(end[j]-channel)*part));
    }
  }
  return stops.at(-1)[1];
}

export const cssRGB = (color) => "rgb("+color.join(", ")+")";

function luminance(color) {
  const linear = color.map(channel=>{
    const x = channel/255;
    return x<=.04045 ? x/12.92 : ((x+.055)/1.055)**2.4;
  });
  return linear[0]*.2126+linear[1]*.7152+linear[2]*.0722;
}

function readableInk(color, surface) {
  const limit = (luminance(surface) + .05) / 4.5 - .05;
  if (luminance(color) <= limit) return color;
  let low = 0;
  let high = 1;
  for (let step = 0; step < 9; step++) {
    const factor = (low + high) / 2;
    const shade = color.map(channel => Math.floor(channel * factor));
    if (luminance(shade) > limit) high = factor;
    else low = factor;
  }
  return color.map(channel => Math.floor(channel * low));
}

export function applyScale(element, scale, value) {
  const color = valueColor(scale,value);
  if (!color) return element;
  const dark = [12,30,49], white = [255,255,255];
  const surface = luminance(color);
  const contrastDark = (surface+.05)/(luminance(dark)+.05);
  const contrastWhite = 1.05/(surface+.05);
  element.classList.add("scaled-value");
  element.dataset.scale = scale;
  element.dataset.value = value;
  element.style.setProperty("--value-bg",cssRGB(color));
  const foreground = contrastDark>=4.5 ? dark : contrastWhite>=4.5 ? white : [0,0,0];
  element.style.setProperty("--value-fg",cssRGB(foreground));
  return element;
}

export function chip(text, scale, value, textSurface) {
  const element = document.createElement("span");
  element.textContent=text;
  element.classList.add("value-chip");
  if (!textSurface) return applyScale(element,scale,value);
  const color = valueColor(scale, value);
  if (color) {
    element.classList.add("scale-ink");
    element.style.setProperty("--value-ink", cssRGB(readableInk(color, textSurface)));
  }
  return element;
}

export function appendParts(element, parts, textSurface) {
  for (const part of Array.isArray(parts)?parts:[parts]) {
    if (typeof part==="string") element.append(part);
    else element.append(chip(part.text,part.scale,part.value,textSurface));
  }
}

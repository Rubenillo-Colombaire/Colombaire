const automaticKey = "colombaire:auto-ubicacion";
const deviceKey = "colombaire:ubicacion-reciente";
const selectedKey = "colombaire:municipio-elegido";
const maximumAge = 60_000;

let automatic = true;
let selected = null;
let recent = null;
let pending;

function readSession(key, fallback) {
  try {
    return JSON.parse(sessionStorage.getItem(key));
  } catch {
    return fallback;
  }
}

function writeSession(key, value) {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(value));
  } catch { /* The current page can still use its in-memory location. */ }
}

function validPoint(point) {
  return Number.isFinite(point?.lat) && Math.abs(point.lat) <= 90 &&
    Number.isFinite(point.lon) && Math.abs(point.lon) <= 180;
}

export function forecastSelection() {
  const point = readSession(selectedKey, selected);
  return validPoint(point) && typeof point.label === "string" && point.label.trim() ? point : null;
}

export function selectForecastPlace(point) {
  selected = validPoint(point) ? {label:point.label, lat:point.lat, lon:point.lon} : null;
  writeSession(selectedKey, selected);
}

function usesAutomaticLocation() {
  try {
    return localStorage.getItem(automaticKey) !== "off";
  } catch {
    return automatic;
  }
}

export function bindAutomaticLocation(checkbox) {
  if (!checkbox) return;
  const sync = () => { checkbox.checked = usesAutomaticLocation(); };
  sync();
  checkbox.addEventListener("change", () => {
    automatic = checkbox.checked;
    try {
      localStorage.setItem(automaticKey, automatic ? "on" : "off");
    } catch { /* The setting still applies until this page is closed. */ }
  });
  window.addEventListener("storage", event => {
    if (event.key === automaticKey) sync();
  });
}

async function geolocationPermission() {
  try {
    return (await navigator.permissions?.query({name:"geolocation"}))?.state;
  } catch {
    return undefined;
  }
}

export async function deviceLocation({interactive = false} = {}) {
  if (!interactive) {
    if (!usesAutomaticLocation() || forecastSelection() || !navigator.geolocation) return null;
    const permission = await geolocationPermission();
    if (permission === "denied") {
      recent = null;
      writeSession(deviceKey, null);
    }
    const cached = readSession(deviceKey, recent);
    const age = Date.now() - cached?.at;
    if ((permission === "granted" || permission === undefined) &&
        validPoint(cached) && age >= 0 && age < maximumAge) {
      return {lat:cached.lat, lon:cached.lon};
    }
    if (permission !== "granted" || !usesAutomaticLocation() || forecastSelection()) return null;
  }
  if (!navigator.geolocation) throw new Error("Geolocalización no disponible");

  pending ??= new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(({coords}) => {
      const point = {lat:Number(coords.latitude.toFixed(3)), lon:Number(coords.longitude.toFixed(3))};
      recent = {...point, at:Date.now()};
      writeSession(deviceKey, recent);
      resolve(point);
    }, reject, {enableHighAccuracy:false, timeout:10_000, maximumAge});
  }).finally(() => { pending = undefined; });
  const point = await pending;
  return interactive || (usesAutomaticLocation() && !forecastSelection()) ? point : null;
}

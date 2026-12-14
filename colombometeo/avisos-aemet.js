const source = "https://www.aemet.es/es/eltiempo/prediccion/avisos";
const feed = "https://raw.githubusercontent.com/Rubenillo-Colombaire/Colombaire/colombometeo-avisos/avisos.json";
const rank = {amarillo:1, naranja:2, rojo:3};
const phenomena = {
  PR:"lluvias", NE:"nevadas", VI:"viento", TO:"tormentas", AT:"temperaturas máximas",
  BT:"temperaturas mínimas", CO:"fenómenos costeros", VS:"polvo en suspensión",
  AL:"aludes", GA:"galernas", RI:"rissagues", NI:"niebla", DH:"deshielos",
};
const maximumAge = 45 * 60_000;
const refreshEvery = 5 * 60_000;
const intervalDate = new Map();

function inRing(lon, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x, y] = ring[i], [lastX, lastY] = ring[j];
    if ((y > lat) !== (lastY > lat) && lon < (lastX - x) * (lat - y) / (lastY - y) + x) {
      inside = !inside;
    }
  }
  return inside;
}

export function warningsAt(snapshot, point, now = Date.now()) {
  const zones = new Set();
  for (const [id, area] of Object.entries(snapshot.areas)) {
    const {type,coordinates} = area.geometry;
    const polygons = type === "Polygon" ? [coordinates] : coordinates;
    if (polygons.some(([exterior, ...holes]) =>
      inRing(point.lon, point.lat, exterior) &&
      !holes.some(ring => inRing(point.lon, point.lat, ring)))) zones.add(id);
  }
  return snapshot.warnings.filter(warning => zones.has(warning.zone) && Date.parse(warning.end) > now)
    .map(warning => ({...warning, area:snapshot.areas[warning.zone], active:Date.parse(warning.start) <= now}))
    .sort((a,b) => rank[b.level] - rank[a.level] || Number(b.active) - Number(a.active) ||
      Date.parse(a.start) - Date.parse(b.start));
}

function title(warning) {
  return "Aviso " + warning.level + " por " + (phenomena[warning.phenomenon] || "fenómeno meteorológico");
}

function interval(warning) {
  const zone = warning.area.timeZone;
  if (!intervalDate.has(zone)) {
    intervalDate.set(zone, new Intl.DateTimeFormat("es-ES", {
      timeZone:zone, day:"numeric", month:"short", hour:"2-digit", minute:"2-digit", hourCycle:"h23",
    }));
  }
  const format = intervalDate.get(zone);
  return format.format(new Date(warning.start)) + " → " + format.format(new Date(warning.end));
}

export function bindPhotoWarnings(panel) {
  const heading = panel.querySelector(".warning-title");
  const summary = panel.querySelector(".warning-period");
  const content = panel.querySelector(".warning-content");
  let place, snapshot, pending, requestedAt = 0, renderKey;

  function render() {
    if (!place) return;
    const now = Date.now();
    const checkedAt = Date.parse(snapshot?.checkedAt);
    const fresh = Number.isFinite(checkedAt) && now >= checkedAt - 60_000 && now - checkedAt < maximumAge;
    const warnings = fresh ? warningsAt(snapshot, place, now) : [];
    const main = warnings[0];
    const key = JSON.stringify([fresh, warnings.map(({area, ...warning}) => warning), checkedAt, Boolean(pending)]);
    if (key === renderKey) return;
    renderKey = key;
    panel.hidden = fresh ? !main : !snapshot && Boolean(pending);
    if (panel.hidden) {
      panel.open = false;
      return;
    }
    panel.dataset.level = main?.level || "unavailable";
    heading.textContent = main ? title(main) : "Avisos sin actualizar";
    summary.textContent = main
      ? `${main.active ? "En vigor" : "Previsto"} · ${interval(main)}`
      : "Consulta el estado actual en AEMET";
    const additional = warnings.length - 1;
    if (additional > 0) summary.textContent += ` · +${additional} ${additional === 1 ? "aviso" : "avisos"}`;
    content.replaceChildren();
    for (const warning of warnings) {
      const item = document.createElement("div");
      const name = document.createElement("strong");
      const area = document.createElement("p");
      const description = document.createElement("p");
      name.textContent = title(warning);
      area.textContent = warning.area.label + " · " + interval(warning);
      description.textContent = warning.description;
      item.append(name,area,description);
      if (warning.probability) {
        const chance = document.createElement("p");
        chance.textContent = "Probabilidad del aviso: " + warning.probability;
        item.append(chance);
      }
      content.append(item);
    }
    if (fresh) {
      const checked = document.createElement("p");
      checked.textContent = "Última consulta a AEMET: " + intervalDate.get(main.area.timeZone).format(checkedAt);
      content.append(checked);
    }
    const link = document.createElement("a");
    link.href = source;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = "Consultar avisos en AEMET";
    content.append(link);
  }

  function refresh() {
    if (!place) return;
    if (!pending && Date.now() - requestedAt >= refreshEvery) {
      requestedAt = Date.now();
      const controller = new AbortController();
      const deadline = setTimeout(() => controller.abort(), 6500);
      pending = fetch(feed, {cache:"no-cache", signal:controller.signal})
        .then(response => {
          if (!response.ok) throw new Error("Avisos no disponibles");
          return response.json();
        })
        .then(data => {
          if (!Number.isFinite(Date.parse(data.checkedAt)) || !data.areas || !Array.isArray(data.warnings)) {
            throw new Error("Consulta de avisos incompleta");
          }
          snapshot = data;
        })
        .catch(() => { /* Mantener la consulta anterior únicamente dentro de su vigencia. */ })
        .finally(() => {
          clearTimeout(deadline);
          pending = null;
          render();
        });
    }
    render();
  }

  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
  setInterval(() => { if (!document.hidden) refresh(); }, 60_000);
  return (point) => {
    if (!place || point.lat !== place.lat || point.lon !== place.lon) panel.open = false;
    place = point;
    refresh();
  };
}

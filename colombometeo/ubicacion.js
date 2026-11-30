export async function searchMunicipalities(name, signal) {
  const endpoint = new URL("https://geocoding-api.open-meteo.com/v1/search");
  endpoint.search = new URLSearchParams({name, countryCode:"ES", language:"es", count:"12"});
  const response = await fetch(endpoint, {signal});
  if (!response.ok) throw new Error("Buscador no disponible");
  const {results = []} = await response.json();
  const seen = new Set();
  return results.flatMap(result => {
    if (!result.name || !Number.isFinite(result.latitude) || !Number.isFinite(result.longitude)) return [];
    // GeoNames also returns stations and geographic features for the same name.
    if (result.feature_code && !/^(PPL|ADM)/.test(result.feature_code)) return [];
    const region = [...new Set([result.admin2, result.admin1].filter(Boolean))].join(" · ");
    const key = [result.name, region, result.latitude.toFixed(2), result.longitude.toFixed(2)].join("|");
    if (seen.has(key)) return [];
    seen.add(key);
    return [{label:result.name, lat:result.latitude, lon:result.longitude, region}];
  }).slice(0,8);
}

export async function resolveMunicipality({lat,lon}, signal) {
  const endpoint = new URL("https://api.bigdatacloud.net/data/reverse-geocode-client");
  endpoint.search = new URLSearchParams({latitude:lat, longitude:lon, localityLanguage:"es"});
  const response = await fetch(endpoint, {signal});
  if (!response.ok) throw new Error("Municipio no disponible");
  const data = await response.json();
  const municipality = data.localityInfo?.administrative?.find(area => Number(area.adminLevel) === 8);
  return municipality?.name || data.city || data.locality || "";
}

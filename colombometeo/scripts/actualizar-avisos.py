"""Publica los avisos georreferenciados que AEMET ofrece en su visor."""
import io
import json
import re
import sys
import tarfile
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

ORIGIN = "https://www.aemet.es"
PAGE = ORIGIN + "/es/eltiempo/prediccion/avisos"
ARCHIVE = re.compile(r"/es/geojson/download/avisos/geojson_(\d+)\.tar\.gz")
DAILY = re.compile(r"r_D\+([0-3])_(\d{14})_(can|penbal)_(\d{8})[A-Z]+_(\d+)\.geojson")
ZONES = {"can": "Atlantic/Canary", "penbal": "Europe/Madrid"}
LEVELS = {"amarillo", "naranja", "rojo"}


class ArchiveLink(HTMLParser):
    path = None

    def handle_starttag(self, tag, attrs):
        link = dict(attrs).get("href")
        if tag == "a" and link and ARCHIVE.fullmatch(link):
            if self.path and self.path != link:
                raise ValueError("El visor anuncia más de una descarga de avisos.")
            self.path = link


def download(url, limit):
    request = Request(url, headers={"Cache-Control": "no-cache"})
    with urlopen(request, timeout=30) as response:
        content = response.read(limit + 1)
    if len(content) > limit:
        raise ValueError("La descarga de AEMET excede el tamaño esperado.")
    return content


def convert_archive(content, archive_id, now):
    days = set()
    areas = {}
    warnings = {}
    today = {region: now.astimezone(ZoneInfo(zone)).date() for region, zone in ZONES.items()}
    with tarfile.open(fileobj=io.BytesIO(content), mode="r:gz") as archive:
        for member in archive:
            match = DAILY.fullmatch(member.name)
            if not match or not member.isfile():
                continue
            offset, _, region, date, file_id = match.groups()
            expected = today[region] + timedelta(days=int(offset))
            if file_id != archive_id or date != expected.strftime("%Y%m%d"):
                raise ValueError(f"Fecha o edición incoherente en {member.name}.")
            if member.size > 8_000_000:
                raise ValueError("Capa de avisos demasiado grande.")
            days.add((region, int(offset)))
            with archive.extractfile(member) as stream:
                layer = json.load(stream)
            if layer["type"] != "FeatureCollection" or not layer["crs"]["properties"]["name"].endswith("4326"):
                raise ValueError("Formato o proyección de avisos desconocidos.")
            for feature in layer["features"]:
                props = feature["properties"]
                feature_warnings = [
                    notice for key, notices in props.items() if key.startswith("Avis_")
                    for notice in notices if notice["severity"].casefold() in LEVELS
                ]
                if not feature_warnings:
                    if props.get("N_avisos", 0):
                        raise ValueError("Zona con avisos sin detalle reconocido.")
                    continue
                zone_id, geometry = str(props["COD_Z"]), feature["geometry"]
                if geometry["type"] not in ("Polygon", "MultiPolygon") or not geometry["coordinates"]:
                    raise ValueError("Zona de aviso sin geometría reconocida.")
                area = {
                    "label": props["Nombre_zona"],
                    "timeZone": ZONES[region],
                    "geometry": geometry,
                }
                if zone_id in areas and areas[zone_id] != area:
                    raise ValueError("La descarga trae dos geometrías distintas para la misma zona.")
                areas[zone_id] = area
                for notice in feature_warnings:
                    if str(notice["cd_zona"]) != zone_id:
                        raise ValueError("Aviso y zona geográfica no coinciden.")
                    start = datetime.fromisoformat(notice["onset_local"])
                    end = datetime.fromisoformat(notice["expires_local"])
                    if not start.tzinfo or not end.tzinfo or start >= end:
                        raise ValueError("Intervalo de aviso incorrecto.")
                    if end <= now:
                        continue
                    warnings[notice["code"]] = {
                        "zone": zone_id,
                        "level": notice["severity"].casefold(),
                        "phenomenon": notice["fenomeno"],
                        "description": notice["descripcion"],
                        "probability": notice.get("prob", ""),
                        "start": start.isoformat(),
                        "end": end.isoformat(),
                    }
    if not {(region, day) for region in ZONES for day in range(3)}.issubset(days):
        raise ValueError("Faltan capas diarias de AEMET. Se conserva la última consulta válida.")
    active_zones = {warning["zone"] for warning in warnings.values()}
    return {
        "checkedAt": now.isoformat(timespec="seconds"),
        "areas": {zone_id: areas[zone_id] for zone_id in active_zones},
        "warnings": list(warnings.values()),
    }


def main(output):
    parser = ArchiveLink()
    parser.feed(download(PAGE, 2_000_000).decode("iso-8859-15"))
    if not parser.path:
        raise ValueError("El visor de AEMET no ofrece su descarga de avisos.")
    archive_id = ARCHIVE.fullmatch(parser.path)[1]
    archive = download(ORIGIN + parser.path, 12_000_000)
    snapshot = convert_archive(archive, archive_id, datetime.now(timezone.utc))
    output.write_text(json.dumps(snapshot, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Consulta AEMET: {snapshot['checkedAt']}. Avisos vigentes o previstos: {len(snapshot['warnings'])}.")


if __name__ == "__main__":
    main(Path(sys.argv[1]))

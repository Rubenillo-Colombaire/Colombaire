"""Empaqueta una pasada IFS/ENS de ECMWF para el visor de ColomboMaps."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
import gzip
import json
from pathlib import Path
from time import sleep
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import numpy as np
from eccodes import codes_get, codes_get_values, codes_new_from_message, codes_release

SOURCES = (
    "https://data.ecmwf.int/forecasts",
    "https://ecmwf-forecasts.s3.eu-central-1.amazonaws.com",
)
GRIDS = [
    dict(lon=-180, lat=-90, step=1, columns=360, rows=181, fields=list(range(6)), label="1°"),
    dict(lon=-12, lat=34, step=.25, columns=77, rows=49, fields=list(range(6)), label="0,25°"),
    dict(lon=-20, lat=26, step=.25, columns=31, rows=21, fields=list(range(6)), label="0,25°"),
    dict(lon=-12, lat=34, step=.1, columns=191, rows=121, fields=[3, 4], label="0,10°"),
    dict(lon=-20, lat=26, step=.1, columns=76, rows=51, fields=[3, 4], label="0,10°"),
]
DETERMINISTIC = ("10u", "10v", "10fg", "10fg3", "10fg6", "tp", "tcc", "2t", "lcc", "mcc", "hcc")


def read_remote(path, span=None):
    for attempt in range(6):
        headers = {"Range": f"bytes={span[0]}-{span[1]}"} if span else {}
        try:
            with urlopen(Request(SOURCES[attempt % len(SOURCES)] + path, headers=headers), timeout=22) as response:
                if span:
                    expected = f"bytes {span[0]}-{span[1]}/"
                    if response.status != 206 or not response.headers.get("Content-Range", "").startswith(expected):
                        raise OSError("Rango GRIB incorrecto")
                data = response.read()
            if span and len(data) != span[1] - span[0] + 1:
                raise OSError("Rango GRIB incompleto")
            return data
        except OSError as error:
            if isinstance(error, HTTPError) and error.code == 404 and attempt >= 1:
                raise
            if attempt == 5:
                raise
            sleep(min(attempt + 1, 3))


def grib_path(cycle, step, resolution, product):
    stream, kind = ("oper", "fc") if product == "ifs" else ("enfo", "ef")
    date, hour = cycle.strftime("%Y%m%d"), cycle.strftime("%H")
    suffix = "-sfc" if resolution == "0p1" else ""
    return f"/{date}/{hour}z/ifs/{resolution}/{stream}/{date}{hour}0000-{step}h-{stream}-{kind}{suffix}"


def index(path):
    return [json.loads(line) for line in read_remote(path + ".index").splitlines() if line]


def unpack(path, entry):
    offset, size = entry["_offset"], entry["_length"]
    message = read_remote(path + ".grib2", (offset, offset + size - 1))
    handle = codes_new_from_message(message)
    try:
        nx, ny = codes_get(handle, "Ni"), codes_get(handle, "Nj")
        if (nx, ny) not in ((1440, 721), (3600, 1801)) or codes_get(handle, "jPointsAreConsecutive"):
            raise ValueError(f"Rejilla inesperada: {nx} × {ny}")
        values = codes_get_values(handle).astype(np.float32).reshape(ny, nx)
        if not codes_get(handle, "jScansPositively"):
            values = values[::-1]
        start = codes_get(handle, "longitudeOfFirstGridPointInDegrees")
        direction = -1 if codes_get(handle, "iScansNegatively") else 1
        if direction == -1:
            values = values[:, ::-1]
            start += direction * (nx - 1) * 360 / nx
        first_column = round((-180 - start) * nx / 360) % nx
        values = np.roll(values, -first_column, axis=1)
        return values, int(codes_get(handle, "startStep")), int(codes_get(handle, "endStep"))
    finally:
        codes_release(handle)


def files_for(cycle, step, resolution, product, parameters):
    path = grib_path(cycle, step, resolution, product)
    entries = [e for e in index(path) if e["param"] in parameters and e["levtype"] == "sfc"]
    return path, entries


def subset(values, grid):
    native = 360 / values.shape[1]
    column = round((grid["lon"] + 180) / native)
    row = round((grid["lat"] + 90) / native)
    stride = round(grid["step"] / native)
    if stride <= 0:
        raise ValueError("La malla no debe anunciar una resolución más fina que el modelo.")
    return values[row:row + stride * grid["rows"]:stride, column:column + stride * grid["columns"]:stride]


def encoded(values, dtype, scale):
    limit = np.iinfo(dtype)
    return np.rint(values * scale).clip(limit.min, limit.max).astype(dtype).tobytes()


def save(output, name, blocks):
    with gzip.open(output / (name + ".gz"), "wb", compresslevel=4) as stream:
        for block in blocks:
            stream.write(block)


def build_ifs(cycle, step, frame, output, grids, downloads):
    path, entries = files_for(cycle, step, "0p25", "ifs", DETERMINISTIC)
    jobs = {e["param"]: downloads.submit(unpack, path, e) for e in entries}
    fields = {name: job.result() for name, job in jobs.items()}
    high = {}
    if grids[3]["step"] == .1:
        detail_path, detail_entries = files_for(cycle, step, "0p1", "ifs", ("tp", "tcc"))
        jobs = {e["param"]: downloads.submit(unpack, detail_path, e) for e in detail_entries}
        detail_fields = {name: job.result() for name, job in jobs.items()}
        if detail_fields["tp"][1] != 0:
            raise ValueError("Precipitación IFS de 0,10° sin acumulado desde inicio de pasada")
        high = {name: field[0] for name, field in detail_fields.items()}
    gust = next((fields[key] for key in ("10fg", "10fg3", "10fg6") if key in fields), None)
    duration = gust[2] - gust[1] if gust else 0
    missing = np.full(fields["2t"][0].shape, -3276.8, dtype=np.float32)
    u, v = (fields[param][0] * 3.6 for param in ("10u", "10v"))
    rain_message, rain_start, _ = fields["tp"]
    if rain_start != 0:
        raise ValueError("Precipitación IFS sin acumulado desde inicio de pasada")
    rain = rain_message * 1000
    cloud = fields["tcc"][0].clip(0, 1) * 100
    temperature = fields["2t"][0] - 273.15
    values = [u, v, gust[0] * 3.6 if duration else missing, rain, cloud, temperature]
    scales = [10, 10, 10, 40, 10, 10]
    save(output, f"ifs-{frame}-0", (encoded(subset(value, grid), "<i2", scale)
        for grid in grids[:3] for value, scale in zip(values, scales)))
    detail_rain = high["tp"] * 1000 if high else rain
    detail_cloud = high["tcc"].clip(0, 1) * 100 if high else cloud
    save(output, f"ifs-{frame}-1", (
        encoded(subset(value, grid), "<i2", scale)
        for grid in grids[3:] for value, scale in ((detail_rain, 40), (detail_cloud, 10))
    ))
    low, mid, upper = (fields[key][0][::2, ::2] for key in ("lcc", "mcc", "hcc"))
    total = low + mid + upper
    height = np.divide(mid * .5 + upper, total, out=np.full_like(total, .5), where=total > 0)
    save(output, f"aspecto-{frame}", (
        encoded(cloud, "u1", 2), encoded(height, "u1", 200), encoded(temperature[::2, ::2], "<i2", 10)
    ))
    save(output, f"lluvia-{frame}", (encoded(rain, "<u2", 20),))
    print(f"IFS +{step} h", flush=True)
    return duration


def build_ens(cycle, step, downloads):
    path, entries = files_for(cycle, step, "0p25", "ens", ("tp",))
    members = {e["number"]: e for e in entries if e["type"] == "pf"}
    if len(members) != 50:
        raise ValueError(f"ENS +{step} h: se esperaban 50 miembros, hay {len(members)}")
    jobs = {member: downloads.submit(unpack, path, entry) for member, entry in members.items()}
    output = {}
    for member, job in jobs.items():
        rain, start, end = job.result()
        if start != 0 or end != step:
            raise ValueError("Periodo de precipitación ENS inesperado")
        output[member] = rain
    return output


def save_probability(output, frame, grids, before, after):
    hits = np.zeros((721, 1440), dtype=np.uint8)
    for member, current in after.items():
        previous = before[member] if before else 0
        hits += current - previous >= .001  # ECMWF expresa la precipitación en metros.
    probability = hits * 2
    save(output, f"ens-{frame}", (subset(probability, grid).tobytes() for grid in grids[:3]))
    save(output, f"probabilidad-{frame}", (probability.tobytes(),))


def choose_cycle(horizon, last_ensemble):
    now = datetime.now(timezone.utc)
    candidate = now.replace(hour=(now.hour // 12) * 12, minute=0, second=0, microsecond=0)
    for lag in range(6):
        cycle = candidate - timedelta(hours=12 * lag)
        try:
            index(grib_path(cycle, horizon, "0p25", "ifs"))
            index(grib_path(cycle, last_ensemble, "0p25", "ens"))
            return cycle
        except HTTPError as error:
            if error.code != 404:
                raise
    raise RuntimeError("No hay una pasada completa de IFS y ENS")


def main():
    args = argparse.ArgumentParser()
    args.add_argument("output", type=Path)
    args.add_argument("--horizon", type=int, choices=(24, 186), default=186)
    args.add_argument("--cycle", help="Inicio UTC en formato AAAAMMDDHH")
    options = args.parse_args()
    hours = list(range(0, min(144, options.horizon) + 1, 3)) + list(range(150, options.horizon + 1, 6))
    periods = list(range(0, options.horizon, 12))
    cycle = (datetime.strptime(options.cycle, "%Y%m%d%H").replace(tzinfo=timezone.utc)
             if options.cycle else choose_cycle(hours[-1], periods[-1] + 24))
    key = cycle.strftime("%Y%m%d%H")
    print(f"Pasada seleccionada: {key} UTC", flush=True)
    options.output.mkdir(parents=True, exist_ok=True)
    output = options.output / key
    output.mkdir()
    grids = [grid.copy() for grid in GRIDS]
    try:
        index(grib_path(cycle, hours[-1], "0p1", "ifs"))
    except HTTPError as error:
        if error.code != 404:
            raise
        grids[3:] = [{**grid, "fields": [3, 4]} for grid in grids[1:3]]
    stamp = lambda step: (cycle + timedelta(hours=step)).strftime("%Y-%m-%dT%H:%MZ")
    with ThreadPoolExecutor(18) as downloads, ThreadPoolExecutor(4) as frames:
        jobs = [frames.submit(build_ifs, cycle, step, i, output, grids, downloads)
                for i, step in enumerate(hours)]
        durations = [job.result() for job in jobs]
        recent = {}
        for frame, step in enumerate(periods):
            if step and step not in recent:
                recent[step] = build_ens(cycle, step, downloads)
            end = step + 24
            recent[end] = build_ens(cycle, end, downloads)
            save_probability(output, frame, grids, recent.pop(step, None), recent[end])
            print(f"ENS +{step} → +{end} h", flush=True)
    manifest = dict(cycle=stamp(0), ensemble=stamp(0), grids=grids, assetPath=key,
                    hours=[stamp(step) for step in hours], leadHours=hours, gustHours=durations,
                    probabilities=[dict(start=stamp(step), end=stamp(step + 24)) for step in periods])
    (options.output / "manifest.json").write_text(json.dumps(manifest), encoding="utf8")


if __name__ == "__main__":
    main()

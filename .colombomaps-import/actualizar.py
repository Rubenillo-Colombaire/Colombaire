"""Empaqueta una pasada ECMWF Open Data para las capas de ColomboMaps."""

import gzip
import json
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path

import eccodes as ec
import numpy as np
import requests

ROOT = 'https://data.ecmwf.int/forecasts'
HOURS = list(range(0, 145, 3)) + list(range(150, 187, 6))
PERIODS = [(i, i + 24) for i in range(0, 181, 12)]
SURFACE = ('10u', '10v', '10fg', 'tp', 'tcc', '2t', 'lcc', 'mcc', 'hcc')


def read_index(url):
    response = requests.get(url + '.index', timeout=35)
    response.raise_for_status()
    return [json.loads(line) for line in response.text.splitlines() if line.strip()]


def read_field(url, entry, step_size, expected_units):
    start = entry['_offset']
    end = start + entry['_length'] - 1
    with requests.get(url + '.grib2', headers={'Range': f'bytes={start}-{end}'},
                      timeout=(15, 55), stream=True) as response:
        response.raise_for_status()
        if response.status_code != 206 or not response.headers.get('Content-Range', '').startswith(
            f'bytes {start}-{end}/'
        ):
            raise ValueError(f'Rango incompleto para {entry["param"]}')
        content = response.content
    if len(content) != entry['_length']:
        raise ValueError(f'Longitud incompleta para {entry["param"]}')
    msg = ec.codes_new_from_message(content)
    try:
        cols = round(360 / step_size)
        rows = round(180 / step_size) + 1
        if (ec.codes_get(msg, 'Ni'), ec.codes_get(msg, 'Nj')) != (cols, rows):
            raise ValueError(f'Resolución inesperada en {entry["param"]}')
        if ec.codes_get(msg, 'units') != expected_units:
            raise ValueError(f'Unidades inesperadas en {entry["param"]}')
        if ec.codes_get(msg, 'jPointsAreConsecutive') or ec.codes_get(msg, 'alternativeRowScanning'):
            raise ValueError('Orden de almacenamiento inesperado')
        fields = ec.codes_get_values(msg).astype('f4').reshape(rows, cols)
        west = ec.codes_get(msg, 'longitudeOfFirstGridPointInDegrees')
        if ec.codes_get(msg, 'iScansNegatively'):
            raise ValueError('Dirección de longitud inesperada')
        if not ec.codes_get(msg, 'jScansPositively'):
            fields = fields[::-1, :]
        return np.roll(fields, round((west + 180) / step_size) % cols, axis=1), (
            ec.codes_get(msg, 'endStep') - ec.codes_get(msg, 'startStep')
        )
    finally:
        ec.codes_release(msg)


def retry(action):
    for attempt in range(3):
        try:
            return action()
        except requests.RequestException:
            if attempt == 2:
                raise
            time.sleep(2 * (attempt + 1))


def base_url(run, tier, stream, filename):
    stamp = run.strftime('%Y%m%d')
    return f'{ROOT}/{stamp}/{run:%H}z/ifs/{tier}/{stream}/{run:%Y%m%d%H%M%S}-{filename}'


def crop(array, grid):
    step = grid['step']
    x = round((grid['lon'] + 180) / step)
    y = round((grid['lat'] + 90) / step)
    result = array[y:y + grid['rows'], x:x + grid['columns']]
    if result.shape != (grid['rows'], grid['columns']):
        raise ValueError('Malla regional incompleta')
    return result


def pack(values, dtype, factor=1):
    output = np.dtype(dtype)
    bounds = np.iinfo(output)
    return np.rint(values * factor).clip(bounds.min, bounds.max).astype(output).tobytes()


def write_blocks(directory, name, blocks):
    directory.joinpath(name + '.gz').write_bytes(
        gzip.compress(b''.join(blocks), compresslevel=4, mtime=0)
    )


def make_surface(run, step, idx, grids, directory):
    coarse_url = base_url(run, '0p25', 'oper', f'{step}h-oper-fc')
    fine_url = base_url(run, '0p1', 'oper', f'{step}h-oper-fc-sfc')
    coarse = {item['param']: item for item in retry(lambda: read_index(coarse_url)) if item['levtype'] == 'sfc'}
    fine = {item['param']: item for item in retry(lambda: read_index(fine_url))}
    if '10fg' not in coarse and '10fg3' in coarse:
        coarse['10fg'] = coarse['10fg3']
    data = {}
    gust_hours = 0
    units = {'10u': 'm s**-1', '10v': 'm s**-1', '10fg': 'm s**-1', 'tp': 'm', '2t': 'K'}
    for key in SURFACE:
        if key not in coarse and (key == '10fg' or (key == 'tp' and step == 0)):
            data[key] = np.full((721, 1440), 0 if key == 'tp' else -3276.8, dtype='f4')
            continue
        data[key], duration = retry(lambda: read_field(coarse_url, coarse[key], .25, units.get(key, '(0 - 1)')))
        if key == '10fg':
            gust_hours = duration
            data[key] *= 3.6
    fields = [data['10u'] * 3.6, data['10v'] * 3.6, data['10fg'],
              data['tp'] * 1000, data['tcc'] * 100, data['2t'] - 273.15]
    factors = [10, 10, 10, 40, 10, 10]
    block = [pack(field[::4, ::4], '<i2', mult) for field, mult in zip(fields, factors)]
    for grid in grids[1:3]:
        block += [pack(crop(field, grid), '<i2', mult) for field, mult in zip(fields, factors)]
    write_blocks(directory, f'ifs-{idx}-0', block)

    high_cloud, _ = retry(lambda: read_field(fine_url, fine['tcc'], .1, '(0 - 1)'))
    if step == 0 and 'tp' not in fine:
        high_rain = np.zeros(high_cloud.shape, dtype='f4')
    else:
        high_rain, _ = retry(lambda: read_field(fine_url, fine['tp'], .1, 'm'))
    block = []
    for grid in grids[3:]:
        block += [pack(crop(high_rain, grid), '<i2', 40000), pack(crop(high_cloud, grid), '<i2', 1000)]
    write_blocks(directory, f'ifs-{idx}-1', block)

    weights = [data[key][::2, ::2] for key in ('lcc', 'mcc', 'hcc')]
    heights = np.divide(weights[1] + 2 * weights[2], np.maximum(sum(weights), .001))
    write_blocks(directory, f'aspecto-{idx}', [
        pack(data['tcc'], 'u1', 200), pack(heights, 'u1', 100), pack(fields[5][::2, ::2], '<i2', 10)
    ])
    write_blocks(directory, f'lluvia-{idx}', [pack(data['tp'], '<u2', 20000)])
    print(f'IFS +{step:03d} h, racha {gust_hours} h', flush=True)
    return gust_hours


def make_probability(url, entries, period, idx, grids, directory):
    lo, hi = period
    prob, duration = retry(lambda: read_field(url, entries[f'{lo}-{hi}'], .25, '%'))
    if duration != 24:
        raise ValueError('El intervalo de probabilidad debe durar 24 horas.')
    write_blocks(directory, f'probabilidad-{idx}', [pack(prob, 'u1')])
    write_blocks(directory, f'ens-{idx}', [pack(prob[::4, ::4], 'u1')] +
                 [pack(crop(prob, grid), 'u1') for grid in grids[1:3]])


def instant(run, lead):
    return (run + timedelta(hours=lead)).strftime('%Y-%m-%dT%H:%MZ')


def main():
    directory = Path(sys.argv[1])
    run = datetime.strptime(sys.argv[2], '%Y%m%d%H').replace(tzinfo=timezone.utc)
    html_path = directory / 'index.html'
    html = html_path.read_text(encoding='utf-8')
    match = re.search(r'(<script[^>]*id="forecast-data"[^>]*>)(.*?)(</script>)', html, re.S)
    forecast = json.loads(match[2])
    grids = forecast['grids']
    url = base_url(run, '0p25', 'enfo', '240h-enfo-ep')
    entries = {item['step']: item for item in retry(lambda: read_index(url)) if item['param'] == 'tpg1'}
    print('Pasada fijada:', run.isoformat(), flush=True)
    with ThreadPoolExecutor(max_workers=8) as pool:
        prob_jobs = [pool.submit(make_probability, url, entries, period, idx, grids, directory / 'datos')
                     for idx, period in enumerate(PERIODS) if f'{period[0]}-{period[1]}' in entries]
        if len(prob_jobs) != len(PERIODS):
            raise ValueError('Faltan intervalos de probabilidad ENS')
        frames = [pool.submit(make_surface, run, step, idx, grids, directory / 'datos')
                  for idx, step in enumerate(HOURS)]
        for item in prob_jobs:
            item.result()
        forecast['gustHours'] = [item.result() for item in frames]
    forecast.update(cycle=instant(run, 0), ensemble=instant(run, 0), opening=instant(run, 0),
                    hours=[instant(run, step) for step in HOURS], leadHours=HOURS,
                    probabilities=[{'start': instant(run, lo), 'end': instant(run, hi)}
                                   for lo, hi in PERIODS])
    html = html[:match.start(2)] + json.dumps(forecast, separators=(',', ':')) + html[match.end(2):]
    html_path.write_text(html.replace('./mapa.js?v=09.5', './mapa.js?v=09.6'), encoding='utf-8')


if __name__ == '__main__':
    main()

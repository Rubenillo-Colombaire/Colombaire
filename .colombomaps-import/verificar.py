import gzip
import json
import re
import sys
from datetime import datetime
from pathlib import Path

directory = Path(sys.argv[1])
s = directory.joinpath('index.html').read_text()
data = json.loads(re.search(r'<script[^>]*id="forecast-data"[^>]*>(.*?)</script>', s, re.S)[1])
times = [datetime.fromisoformat(t) for t in data['hours']]
assert len(times) == len(data['leadHours']) == len(data['gustHours']) == 56
assert times == sorted(set(times))
assert data['cycle'].startswith('2026-12-03T')
assert len(data['probabilities']) == 16
assert all(data['gustHours'][1:])
assert 'mapa.js?v=09.7' in s
assert 'nextForecastHour' in directory.joinpath('mapa.js').read_text()
sizes = [g['rows'] * g['columns'] for g in data['grids']]
expected = {
    'ifs-{}-0': 12 * sum(sizes[:3]),
    'ifs-{}-1': 4 * sum(sizes[3:]),
    'aspecto-{}': 1440 * 721 + 3 * 720 * 361,
    'lluvia-{}': 2 * 1440 * 721,
    'ens-{}': sum(sizes[:3]),
    'probabilidad-{}': 1440 * 721,
}
for name, size in expected.items():
    count = len(times) if name.split('-')[0] in ('ifs', 'aspecto', 'lluvia') else len(data['probabilities'])
    for i in range(count):
        path = directory / 'datos' / (name.format(i) + '.gz')
        assert len(gzip.decompress(path.read_bytes())) == size, path
print(f'{data["cycle"]}: validado {times[0]} → {times[-1]}, {len(times)} horas de mapa y {len(data["probabilities"])} intervalos ENS.')

"""Laju gerak vertikal tanah dari stasiun GNSS BIG di pesisir utara Jawa.

Sumber: Susilo dkk. (2023) GNSS land subsidence observations along the northern
coastline of Java, Indonesia. Scientific Data 10, 421. Data: doi:10.5281/zenodo.7775016 (CC BY 4.0)

Laju dihitung dengan garis lurus (kuadrat terkecil berbobot) pada komponen vertikal
2010-2021, ditambah gelombang tahunan dan setengah tahunan supaya musim tidak membiaskan hasil.
"""
import json, sys, time, urllib.error, urllib.request, pathlib
import numpy as np

CACHE = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else 'gnss-cache')
CACHE.mkdir(exist_ok=True)
URL = 'https://zenodo.org/api/records/7775016/files/{}/content'

def fetch(name):
    path = CACHE / name
    for attempt in range(12):
        if path.exists():
            break
        part = path.with_suffix('.part')
        try:
            urllib.request.urlretrieve(URL.format(name), part)
            part.rename(path)  # hanya berkas yang lengkap yang disimpan
            time.sleep(2)  # sopan ke server Zenodo
        except (urllib.error.HTTPError, urllib.error.ContentTooShortError, urllib.error.URLError) as e:
            if getattr(e, 'code', 429) != 429:
                raise
            part.unlink(missing_ok=True)
            wait = min(30 * (attempt + 1), 180)
            print(f'  {name}: server sibuk, coba lagi dalam {wait} dtk', flush=True)
            time.sleep(wait)
    return path.read_text()

stations = {}
for line in fetch('stations_information.txt').splitlines():
    if line.startswith('#') or not line.strip():
        continue
    code, lon, lat, *_ = line.split()
    stations[code] = {'lon': float(lon), 'lat': float(lat)}

# hanya stasiun yang dipakai kota di kota.json, supaya tidak membebani server
from kota import CITIES
used = sorted({c['gnss'] for c in CITIES})

out = {}
for code in used:
    info = stations[code]
    rows = np.array([[float(v) for v in l.split()[1:8]] for l in fetch(f'{code}_clean_Noff1site.rneu').splitlines()
                     if l.strip() and not l.startswith('#')])
    t, up, err = rows[:, 0], rows[:, 3], rows[:, 6]
    w = 2 * np.pi * (t - t[0])
    A = np.column_stack([np.ones_like(t), t - t.mean(), np.sin(w), np.cos(w), np.sin(2 * w), np.cos(2 * w)])
    W = 1 / np.maximum(err, 1e-3)
    coef, *_ = np.linalg.lstsq(A * W[:, None], up * W, rcond=None)
    resid = up - A @ coef
    # galat laju yang jujur: anggap data harian saling berkorelasi, pakai jumlah tahun sebagai sampel efektif
    years = t[-1] - t[0]
    sigma = np.std(resid) / np.sqrt(max(years, 1)) / np.sqrt(np.sum((t - t.mean()) ** 2) / len(t))
    out[code] = {**info, 'rate_cm_per_year': round(coef[1] * 100, 2), 'sigma_cm_per_year': round(sigma * 100, 2),
                 'from': round(t[0], 2), 'to': round(t[-1], 2), 'days': len(t)}
    print(f"{code} {coef[1]*100:6.2f} ± {sigma*100:.2f} cm/thn  {t[0]:.1f}-{t[-1]:.1f}  n={len(t)}", flush=True)

pathlib.Path('../data/gnss.json').write_text(json.dumps({'source': 'BIG GNSS via Zenodo 7775016', 'stations': out}))

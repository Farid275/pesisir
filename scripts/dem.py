"""Potong DeltaDTM untuk area tiap kota dan simpan sebagai PNG kecil yang dibaca website.

Sumber: Pronk dkk. (2024) DeltaDTM: A global coastal digital terrain model. Scientific Data 11, 273.
Data: doi:10.4121/21997565 (CC BY 4.0). Resolusi 1 detik busur (~30 m), tinggi terhadap geoid EGM2008.

Arsip Asia berukuran 17 GB, jadi yang diunduh hanya ubin yang dibutuhkan, lewat permintaan
sebagian (HTTP range) ke dalam berkas zip.

Isi PNG keluaran (RGB, tanpa kompresi warna):
  R, G  = tinggi dalam sentimeter + 1000, dipecah jadi byte atas dan bawah (0 = tidak ada data)
  B     = 1 untuk laut dan air yang tersambung ke laut, 0 untuk lainnya
  Danau dan kolam di darat tidak punya nilai tinggi (R = G = 0) dan tidak dihitung.
"""
import io, json, math, pathlib, sys, time

import numpy as np
import tifffile
from PIL import Image
from remotezip import RemoteZip

ASIA = 'https://data.4tu.nl/file/1da2e70f-6c4d-4b03-86bd-b53e789cc629/672eba4c-1334-44c6-8119-8879ded25912'
CACHE = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else 'dem-cache')
CACHE.mkdir(exist_ok=True)
OUT = pathlib.Path('../public/dem')
OUT.mkdir(parents=True, exist_ok=True)
OFFSET_CM = 1000  # tinggi -10 m sampai +645 m muat di 16 bit


def retry(fn, label):
    for attempt in range(16):
        try:
            return fn()
        except Exception as e:  # 429 dari server dibalas dengan menunggu
            wait = min(30 * (attempt + 1), 240)
            print(f'  {label}: {e.__class__.__name__} {str(e)[:80]}; coba lagi dalam {wait} dtk', flush=True)
            time.sleep(wait)
    raise RuntimeError(f'gagal: {label}')


def open_zip():
    # timeout: koneksi yang menggantung diputus setelah 60 detik tanpa data, lalu dicoba lagi
    return retry(lambda: RemoteZip(ASIA, support_suffix_range=False, timeout=60), 'buka zip')


def tile_name(lat, lon):
    """Nama ubin 1°x1° berdasarkan pojok kiri bawah, mis. S07E106."""
    ns = 'N' if lat >= 0 else 'S'
    ew = 'E' if lon >= 0 else 'W'
    return f'{ns}{abs(lat):02d}{ew}{abs(lon):03d}'


class Lazy:
    zip = None

    def get(self):
        if self.zip is None:
            self.zip = open_zip()
        return self.zip


def read_tile(lazy, key):
    cached = CACHE / f'{key}.tif'
    if not cached.exists():
        z = lazy.get()
        match = [n for n in z.namelist() if key in n and n.endswith('.tif')]
        if not match:
            return None
        print(f'  unduh {match[0]}', flush=True)
        def read():
            try:
                return lazy.get().read(match[0])
            except Exception:
                lazy.zip = None  # buka ulang arsip pada percobaan berikutnya
                raise
        data = retry(read, key)
        cached.write_bytes(data)
        time.sleep(8)
    with tifffile.TiffFile(cached) as tif:
        page = tif.pages[0]
        arr = page.asarray().astype(np.float32)
        nodata = page.tags.get('GDAL_NODATA')
        nodata = float(nodata.value) if nodata else None
        scale = page.tags['ModelPixelScaleTag'].value
        tie = page.tags['ModelTiepointTag'].value
    if nodata is not None:
        arr[arr == nodata] = np.nan
    return arr, (tie[3], tie[4], scale[0], scale[1])  # (lon kiri, lat atas, ukuran x, ukuran y)


def crop_city(z, city):
    west, south, east, north = city['box']
    res = 1 / 3600
    width = round((east - west) / res)
    height = round((north - south) / res)
    out = np.full((height, width), np.nan, np.float32)
    for lat in range(math.floor(south), math.ceil(north)):
        for lon in range(math.floor(west), math.ceil(east)):
            tile = read_tile(z, tile_name(lat, lon))
            if tile is None:
                print(f'  ubin {tile_name(lat, lon)} tidak ada (laut lepas)')
                continue
            arr, (x0, y0, dx, dy) = tile
            for r in range(height):
                lat_c = north - (r + 0.5) * res
                tr = int((y0 - lat_c) / dy)
                if not 0 <= tr < arr.shape[0]:
                    continue
                cols = west + (np.arange(width) + 0.5) * res
                tc = ((cols - x0) / dx).astype(int)
                ok = (tc >= 0) & (tc < arr.shape[1])
                out[r, ok] = arr[tr, tc[ok]]
    return out


def sea_only(empty):
    """Hanya air yang tersambung ke laut (laut, muara, sungai besar) yang menjadi sumber genangan.
    Danau, waduk, dan kolam di darat tidak terhubung ke laut, jadi tidak boleh menyebarkan air laut."""
    from scipy import ndimage
    labels, n = ndimage.label(empty)
    sizes = np.bincount(labels.ravel())
    edge = np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))
    keep = [k for k in edge if k and sizes[k] >= 2000]
    return np.isin(labels, keep)


def main():
    from kota import CITIES  # daftar kota yang sama dengan skrip lain

    z = Lazy()  # arsip hanya dibuka kalau ada ubin yang belum tersimpan
    meta = {}
    for city in CITIES:
        print(city['name'], flush=True)
        elev = crop_city(z, city)
        water = sea_only(np.isnan(elev))  # DeltaDTM mengosongkan laut dan air terbuka
        cm = np.where(np.isnan(elev), 0, np.clip(np.round(np.nan_to_num(elev) * 100) + OFFSET_CM, 1, 65535)).astype(np.uint16)
        rgb = np.dstack([(cm >> 8).astype(np.uint8), (cm & 255).astype(np.uint8), water.astype(np.uint8)])
        Image.fromarray(rgb, 'RGB').save(OUT / f"{city['id']}.png", optimize=True)
        land = elev[~np.isnan(elev)]
        meta[city['id']] = {
            'width': int(elev.shape[1]), 'height': int(elev.shape[0]), 'box': city['box'],
            'land_share': round(float((~np.isnan(elev)).mean()), 3),
            'below_1m_share': round(float((land < 1).mean()), 3) if land.size else 0,
        }
        print(f"  {elev.shape[1]}x{elev.shape[0]} px, daratan {meta[city['id']]['land_share']:.0%}, "
              f"di bawah 1 m: {meta[city['id']]['below_1m_share']:.0%}", flush=True)
    (OUT / 'meta.json').write_text(json.dumps(meta))


if __name__ == '__main__':
    main()

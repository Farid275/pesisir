# Pesisir

Peta kota-kota pesisir Indonesia yang bisa terendam sampai tahun 2150, karena **laut naik** dan **tanah turun**.

**Lihat langsung:** https://farid275.github.io/pesisir/

Ketik atau pilih kota, geser tahunnya, lalu lihat genangan menyebar di peta. Hitungannya memakai data ilmiah terbuka:
proyeksi kenaikan muka laut IPCC AR6 dari NASA, laju penurunan tanah dari stasiun GNSS, dan peta ketinggian
pesisir 30 m.

![Tampilan Pesisir](docs/screenshot.png)

Ada 26 kota pesisir, dari Banda Aceh sampai Jayapura, dikelompokkan per pulau dan bisa dicari dengan mengetik
namanya. Penurunan tanah terukur (GNSS) baru tersedia untuk 6 kota pantura Jawa: Jakarta, Cirebon, Tegal,
Pekalongan, Semarang, dan Surabaya. Kota lain memakai perkiraan gerak tanah jangka panjang IPCC AR6, yang hampir
nol, dan lajunya bisa diatur sendiri dengan penggeser.

## Kenapa dua-duanya

Di utara Jawa, tanah turun jauh lebih cepat daripada laut naik. Proyeksi NASA untuk 2100 sekitar 60 cm,
sedangkan sebagian Jakarta, Semarang, dan Pekalongan turun beberapa sentimeter **setiap tahun**. Peta yang hanya
memakai kenaikan laut akan terlihat jauh lebih aman daripada kenyataannya.

## Cara menghitung

```
tinggi air terhadap daratan = kenaikan muka laut (AR6, tanpa komponen gerak tanah)
                            + laju turun tanah (GNSS) × (tahun − 2013) × bagian yang berlaku di ketinggian itu
```

Daratan tergenang kalau lebih rendah dari tinggi air itu **dan terhubung ke laut**. Air disebar dari laut
dengan algoritma *priority-flood*. Tiap sel mendapat "tinggi luap", yaitu tinggi air terendah yang bisa
mencapainya, jadi cekungan di balik tanggul tidak ikut terisi sampai air melewati tanggulnya. Hitungan berat ini
berjalan sekali per kota di Web Worker. Setelah itu luas genangan untuk tinggi air berapa pun dibaca seketika
dari tabel kumulatif, sehingga air bisa naik halus setiap frame.

Tahun 2013 adalah pertengahan masa pengambilan citra TanDEM-X yang menjadi dasar peta ketinggian.

Penurunan tanah di pantura terjadi di endapan pantai yang lunak, jadi laju GNSS dipakai penuh untuk daratan
sampai 3 m dan mengecil lurus sampai nol di 10 m. Ketinggian setelah turun tetap naik seiring ketinggian awal,
jadi urutan sel tidak berubah. Karena itu peta luapan cukup dihitung sekali, lalu setiap frame hanya mencari satu
batas ketinggian (`floodCut`).

## Sumber data

| Data | Sumber | Lisensi |
| --- | --- | --- |
| Kenaikan muka laut | IPCC AR6 lewat [NASA Sea Level Projection Tool](https://sealevel.nasa.gov/ipcc-ar6-sea-level-projection-tool), Garner dkk. 2021, [doi:10.5281/zenodo.5914709](https://doi.org/10.5281/zenodo.5914709) | CC BY 4.0 |
| Penurunan tanah | 20 stasiun GNSS BIG 2010–2021, Susilo dkk. 2023, *Scientific Data* 10:421, [doi:10.5281/zenodo.7775016](https://doi.org/10.5281/zenodo.7775016) | CC BY 4.0 |
| Ketinggian daratan | DeltaDTM v1.1, Pronk dkk. 2024, *Scientific Data* 11:273, [doi:10.4121/21997565](https://doi.org/10.4121/21997565) | CC BY 4.0 |
| Peta dasar | [OpenFreeMap](https://openfreemap.org), © kontributor OpenStreetMap | ODbL |

## Batasan

- DeltaDTM rata-rata meleset sekitar 45 cm. Peta ini menunjukkan pola, bukan nasib satu rumah.
- Satu stasiun GNSS per kota. Lajunya dianggap tetap sampai 2150 dan hanya dibedakan menurut ketinggian, bukan
  hasil ukur per titik.
- Grid AR6 berukuran 1° (sekitar 110 km), jadi kota yang berdekatan mendapat angka laut yang hampir sama.
- Belum memasukkan pasang, gelombang badai, hujan, dan tanggul yang dibangun nanti.

## Menjalankan

```bash
npm install
npm run dev
```

```bash
npm test
```

### Menyiapkan ulang data

Data jadi sudah ada di repo (`data/`, `public/dem/`). Skrip berikut hanya perlu dijalankan kalau ingin
memperbarui atau menambah kota di `scripts/kota.json`.

```bash
node scripts/ambil-ar6.mjs            # proyeksi AR6 per kota  → data/ar6.json
python scripts/gnss.py <folder-cache> # laju GNSS per stasiun  → data/gnss.json
python scripts/dem.py <folder-cache>  # potongan DeltaDTM      → public/dem/*.png
```

Skrip Python butuh `numpy`, `scipy`, `pillow`, `tifffile`, `imagecodecs`, dan `remotezip`. `dem.py` hanya
mengunduh ubin yang dibutuhkan dari arsip Asia (17 GB) lewat permintaan sebagian.

## Teknologi

React 19, Vite, MapLibre GL JS, Web Worker, dan Canvas. Tanpa backend, tanpa kunci API.

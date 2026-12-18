// Ambil proyeksi kenaikan muka laut IPCC AR6 (NASA Sea Level Projection Tool) untuk titik laut
// terdekat dari tiap kota. Dijalankan sekali; hasilnya disimpan di data/ar6.json.
// Sumber: Garner dkk. (2021) IPCC AR6 Sea Level Projections, doi:10.5281/zenodo.5914709 (CC BY 4.0)
import { writeFileSync, mkdirSync } from 'node:fs'
import { CITIES } from './kota.mjs'

const BASE = 'https://d3qt3aobtsas2h.cloudfront.net/edge/ws/search/projection'
const SCENARIOS = ['ssp119', 'ssp126', 'ssp245', 'ssp370', 'ssp585']

async function get(lat, lon, scenario, process = 'total') {
  const url = `${BASE}?lat=${lat}&lon=${lon}&process=${process}&scenario=${scenario}&confidence=medium`
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(url)
    if (res.ok) {
      const rows = JSON.parse(await res.text())
      return rows[0] ?? null
    }
    await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)))
  }
  throw new Error(`gagal: ${url}`)
}

// titik grid 1° terdekat yang berada di laut (titik daratan tidak punya data)
async function nearestOcean(lat, lon) {
  const cands = []
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) cands.push([Math.round(lat) + a, Math.round(lon) + b])
  const km = ([a, b]) => Math.hypot(a - lat, (b - lon) * Math.cos((lat * Math.PI) / 180)) * 111
  cands.sort((p, q) => km(p) - km(q))
  for (const c of cands) if (await get(c[0], c[1], 'ssp245')) return { lat: c[0], lon: c[1], km: Math.round(km(c)) }
  throw new Error('tidak ada titik laut di dekat ' + lat + ',' + lon)
}

const out = { source: 'IPCC AR6 Sea Level Projections via NASA Sea Level Projection Tool', baseline: '1995-2014', unit: 'm', note: 'tanpa komponen gerak tanah (vertical land motion)', cities: {} }
for (const city of CITIES) {
  const point = await nearestOcean(city.lat, city.lon)
  const scenarios = {}
  let vlmRate = 0
  for (const s of SCENARIOS) {
    const row = await get(point.lat, point.lon, s)
    // AR6 sudah memuat gerak tanah jangka panjang yang kecil. Bagian itu dikeluarkan karena
    // website memakai laju terukur dari GNSS, supaya tidak terhitung dua kali.
    const vlm = await get(point.lat, point.lon, s, 'verticallandmotion')
    const minus = (h) => h.map((v, i) => Math.round((v - vlm.height_50[i]) * 1000) / 1000)
    scenarios[s] = { p17: minus(row.height_17), p50: minus(row.height_50), p83: minus(row.height_83) }
    // laju gerak tanah versi AR6 (cm/tahun, negatif = turun), dipakai kalau kota tidak punya stasiun GNSS
    if (s === 'ssp245') vlmRate = Math.round(((vlm.height_50[8] - vlm.height_50[0]) / 80) * 10000) / 100
    if (!out.years) out.years = row.year.map(Number)
  }
  out.cities[city.id] = { grid: point, vlm_cm_per_year: vlmRate, scenarios }
  console.log(city.name, point, 'ssp245 2100 =', scenarios.ssp245.p50[out.years.indexOf(2100)], 'm')
}
mkdirSync('../data', { recursive: true })
writeFileSync('../data/ar6.json', JSON.stringify(out))

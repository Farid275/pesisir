// Hitungan tinggi air relatif terhadap daratan: kenaikan muka laut (IPCC AR6) + penurunan tanah (GNSS).
import ar6 from '../../data/ar6.json' with { type: 'json' }
import gnss from '../../data/gnss.json' with { type: 'json' }
import allCities from '../../scripts/kota.json' with { type: 'json' }
import dem from '../../public/dem/meta.json' with { type: 'json' }

// Hanya kota yang data ketinggiannya sudah diproses (public/dem/meta.json) yang bisa dipilih.
export const ALL_CITIES = allCities
export const CITIES = allCities.filter((c) => dem[c.id])
const cities = CITIES
export const YEARS = ar6.years // 2020, 2030, ... 2150
export const FIRST_YEAR = new Date().getFullYear()
export const LAST_YEAR = YEARS.at(-1)

// Peta ketinggian DeltaDTM berasal dari citra TanDEM-X 2011-2015. Penurunan tanah dihitung sejak
// pertengahan masa itu, karena daratan sudah turun lagi sejak diukur.
export const DEM_EPOCH = 2013

// Nilai AR6 relatif terhadap rata-rata 1995-2014, yaitu sekitar tahun 2005.
const BASELINE_YEAR = 2005

export const SCENARIOS = [
  { id: 'ssp126', label: 'Rendah', detail: 'Emisi dunia ditekan cepat, sesuai target Perjanjian Paris (SSP1-2.6).' },
  { id: 'ssp245', label: 'Sedang', detail: 'Emisi turun perlahan, seperti arah kebijakan saat ini (SSP2-4.5).' },
  { id: 'ssp585', label: 'Tinggi', detail: 'Emisi terus naik tanpa pengendalian (SSP5-8.5).' },
]

export const OUTLOOKS = [
  { id: 'p17', label: 'Ringan', detail: 'Batas bawah rentang yang mungkin (persentil 17).' },
  { id: 'p50', label: 'Tengah', detail: 'Nilai paling mungkin (median).' },
  { id: 'p83', label: 'Berat', detail: 'Batas atas rentang yang mungkin (persentil 83).' },
]

export const cityById = (id) => CITIES.find((c) => c.id === id) ?? CITIES[0]

/** Kenaikan muka laut (meter) di laut dekat kota, untuk tahun berapa pun (diinterpolasi lurus). */
export function seaRise(cityId, scenario, outlook, year) {
  const series = ar6.cities[cityId].scenarios[scenario][outlook]
  if (year <= YEARS[0]) {
    const t = (year - BASELINE_YEAR) / (YEARS[0] - BASELINE_YEAR)
    return series[0] * Math.max(0, t)
  }
  if (year >= LAST_YEAR) return series.at(-1)
  const i = YEARS.findIndex((y) => y > year) - 1
  const t = (year - YEARS[i]) / (YEARS[i + 1] - YEARS[i])
  return series[i] + (series[i + 1] - series[i]) * t
}

/**
 * Laju turun tanah bawaan untuk kota ini (cm per tahun, positif = turun).
 * Dari stasiun GNSS kalau ada (pantura Jawa), kalau tidak dari perkiraan gerak tanah jangka panjang AR6.
 */
export function station(cityId) {
  const code = cityById(cityId).gnss
  if (code && gnss.stations[code]) {
    const s = gnss.stations[code]
    return { code, source: 'gnss', ...s, sinking: Math.max(0, -s.rate_cm_per_year) }
  }
  const rate = ar6.cities[cityId].vlm_cm_per_year ?? 0
  return { code: null, source: 'ar6', rate_cm_per_year: rate, sinking: Math.max(0, -rate) }
}

export const ISLANDS = [...new Set(cities.map((c) => c.island))]

/** Berapa meter tanah sudah turun sejak peta ketinggian diukur, kalau lajunya tetap. */
export function sinking(rateCmPerYear, year) {
  return (Math.max(0, rateCmPerYear) * Math.max(0, year - DEM_EPOCH)) / 100
}

/** Tinggi air relatif terhadap daratan pantai yang paling rendah (meter). */
export function waterLevel({ city, scenario, outlook, rate }, year) {
  return seaRise(city, scenario, outlook, year) + sinking(rate, year)
}

// Penurunan tanah di pantura terjadi di endapan pantai muda yang lunak, yaitu dataran rendah dekat laut.
// Laju GNSS dipakai penuh untuk daratan sampai SINK_FULL, lalu mengecil lurus sampai nol di SINK_ZERO.
// Tanpa ini, laju satu stasiun di dataran pantai ikut menurunkan perbukitan di belakangnya.
export const SINK_FULL = 3
export const SINK_ZERO = 10

/** Bagian laju turun yang berlaku untuk daratan setinggi `e` meter (1 = penuh, 0 = tidak turun). */
export function sinkShare(e) {
  if (e <= SINK_FULL) return 1
  if (e >= SINK_ZERO) return 0
  return (SINK_ZERO - e) / (SINK_ZERO - SINK_FULL)
}

/**
 * Ketinggian awal (pada peta) tertinggi yang sudah berada di bawah air, kalau laut naik `sea` meter dan
 * dataran rendah turun `sink` meter. Tinggi setelah turun, e - sink * sinkShare(e), selalu naik seiring e,
 * jadi urutan ketinggian tidak berubah dan peta luapan dari laut cukup dihitung sekali.
 */
export function floodCut(sea, sink) {
  if (sea + sink <= SINK_FULL) return sea + sink
  const span = SINK_ZERO - SINK_FULL
  const e = (sea * span + sink * SINK_ZERO) / (span + sink)
  return e >= SINK_ZERO ? sea : e
}

/** Grid AR6 yang dipakai, untuk dijelaskan ke pengguna. */
export const gridPoint = (cityId) => ar6.cities[cityId].grid

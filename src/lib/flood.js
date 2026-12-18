// Peta genangan dari data ketinggian. Semua tinggi dalam sentimeter (bilangan bulat).
//
// Cara kerjanya: dari laut, air menyebar ke sel tetangga. "Tinggi luap" sebuah sel adalah tinggi air
// terendah yang bisa mencapainya lewat jalur mana pun dari laut (algoritma priority-flood).
// Sel tergenang pada tinggi air L kalau tinggi luapnya <= L. Cekungan yang terhalang tanggul atau
// daratan lebih tinggi tidak ikut terisi sampai air melampaui penghalangnya.

export const NO_DATA = 0x7fffffff
const OFFSET_CM = 1000

/** Baca PNG ketinggian (format dari scripts/dem.py) menjadi tinggi per sel dan penanda laut. */
export function decodeDem(rgba, width, height) {
  const n = width * height
  const elev = new Int32Array(n)
  const water = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    const p = i * 4
    const raw = (rgba[p] << 8) | rgba[p + 1]
    water[i] = rgba[p + 2] ? 1 : 0
    elev[i] = raw === 0 ? NO_DATA : raw - OFFSET_CM
  }
  return { width, height, elev, water }
}

/**
 * Tinggi luap tiap sel, dengan antrean ember (tinggi berupa sentimeter bulat, jadi O(n)).
 * Sel air menjadi titik awal. Sel daratan yang tidak terhubung ke air tetap NO_DATA.
 */
export function spillLevels({ width, height, elev, water }) {
  const n = width * height
  const spill = new Int32Array(n).fill(NO_DATA)
  let lo = Infinity
  let hi = -Infinity
  for (let i = 0; i < n; i++) {
    if (elev[i] === NO_DATA) continue
    if (elev[i] < lo) lo = elev[i]
    if (elev[i] > hi) hi = elev[i]
  }
  if (lo === Infinity) return spill
  const base = Math.min(lo, 0)
  const buckets = new Int32Array(hi - base + 2).fill(-1)
  const next = new Int32Array(n).fill(-1)
  const push = (i, level) => {
    const b = level - base
    next[i] = buckets[b]
    buckets[b] = i
  }

  // laut dianggap setinggi permukaan acuan (0); sel daratan di sebelahnya masuk antrean
  const done = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    if (!water[i]) continue
    done[i] = 1
    spill[i] = base
  }
  for (let i = 0; i < n; i++) {
    if (!water[i]) continue
    const x = i % width
    if (x > 0) seed(i - 1)
    if (x < width - 1) seed(i + 1)
    if (i >= width) seed(i - width)
    if (i < n - width) seed(i + width)
  }
  function seed(j) {
    if (done[j] || elev[j] === NO_DATA) return
    done[j] = 1
    spill[j] = Math.max(elev[j], base)
    push(j, spill[j])
  }

  for (let b = 0; b < buckets.length; b++) {
    while (buckets[b] !== -1) {
      const i = buckets[b]
      buckets[b] = next[i]
      const level = b + base
      const x = i % width
      if (x > 0) visit(i - 1, level)
      if (x < width - 1) visit(i + 1, level)
      if (i >= width) visit(i - width, level)
      if (i < n - width) visit(i + width, level)
    }
  }
  function visit(j, level) {
    if (done[j] || elev[j] === NO_DATA) return
    done[j] = 1
    spill[j] = Math.max(elev[j], level)
    push(j, spill[j])
  }
  for (let i = 0; i < n; i++) if (water[i]) spill[i] = NO_DATA // laut bukan daratan tergenang
  return spill
}

/**
 * Jumlah sel daratan per tinggi luap, dijumlahkan bertingkat, sehingga luas genangan untuk tinggi air
 * berapa pun bisa dibaca seketika: count(L) = jumlah sel dengan tinggi luap <= L.
 */
export function cumulativeCounts(spill, minCm = -1000, maxCm = 2000) {
  const counts = new Uint32Array(maxCm - minCm + 1)
  for (let i = 0; i < spill.length; i++) {
    const s = spill[i]
    if (s === NO_DATA || s > maxCm) continue
    counts[Math.max(s, minCm) - minCm]++
  }
  for (let i = 1; i < counts.length; i++) counts[i] += counts[i - 1]
  return countsReader(counts, minCm)
}

/** Pembaca untuk hasil cumulativeCounts (juga dipakai setelah dikirim dari Web Worker). */
export function countsReader(counts, minCm) {
  const maxCm = minCm + counts.length - 1
  return {
    raw: counts,
    minCm,
    at(levelCm) {
      const l = Math.floor(levelCm)
      if (l < minCm) return 0
      return counts[Math.min(l, maxCm) - minCm]
    },
  }
}

/** Luas satu sel (km²) untuk grid 1 detik busur di lintang tertentu. */
export function cellAreaKm2(latDeg) {
  const deg = 1 / 3600
  const m = 111_320 * deg
  return (m * m * Math.cos((latDeg * Math.PI) / 180)) / 1e6
}

// warna genangan: biru muda di tepi, biru tua di bagian dalam (dalam = jauh di bawah air)
const DEEP_CM = 250
const SHALLOW = [96, 165, 250]
const DEEP = [23, 37, 120]
// Int32Array (bukan Uint32Array): nilai di atas 2^31 membuat mesin JavaScript memakai angka pecahan yang lambat
const PALETTE = new Int32Array(DEEP_CM + 1)
for (let d = 0; d <= DEEP_CM; d++) {
  const t = Math.sqrt(d / DEEP_CM)
  const c = SHALLOW.map((s, k) => Math.round(s + (DEEP[k] - s) * t))
  PALETTE[d] = (235 << 24) | (c[2] << 16) | (c[1] << 8) | c[0] // RGBA little-endian
}
const ALREADY = (170 << 24) | (60 << 16) | (130 << 8) | 245 // jingga: sudah di bawah air hari ini
const ALREADY_STRIPE = (220 << 24) | (40 << 16) | (110 << 8) | 235

const FADE = 28 // piksel: genangan memudar di tepi potongan, supaya batas kotaknya tidak terlihat

/**
 * Gambar genangan ke buffer RGBA (Int32Array di atas data ImageData). Semua dalam sentimeter.
 * `nowCut` = ketinggian awal tertinggi yang sudah di bawah air hari ini: diberi arsir jingga.
 * `cut`    = ketinggian awal tertinggi yang tergenang pada tahun yang dipilih: diberi biru sesuai kedalaman.
 * `seaCm`, `sinkCm` = kenaikan laut dan penurunan dataran rendah, untuk menghitung kedalaman air.
 * `fullCm`, `zeroCm` = batas ketinggian tempat laju turun penuh dan nol (lihat sinkShare di sea.js).
 */
export function paint(out, { width, height, elev }, spill, { nowCut, cut, seaCm, sinkCm, fullCm = 300, zeroCm = 1000 }) {
  const span = zeroCm - fullCm
  let i = 0
  for (let y = 0; y < height; y++) {
    const edgeY = Math.min(y, height - 1 - y)
    for (let x = 0; x < width; x++, i++) {
      const s = spill[i]
      if (s > cut) {
        // NO_DATA juga lebih besar dari batas mana pun, jadi cukup satu perbandingan
        out[i] = 0
        continue
      }
      let color
      if (s <= nowCut) {
        color = (x + y) % 6 < 2 ? ALREADY_STRIPE : ALREADY
      } else {
        const e = elev[i]
        const share = e <= fullCm ? 1 : e >= zeroCm ? 0 : (zeroCm - e) / span
        const depth = (seaCm - (e - sinkCm * share)) | 0
        color = PALETTE[depth < 0 ? 0 : depth > DEEP_CM ? DEEP_CM : depth]
      }
      const edge = Math.min(edgeY, x, width - 1 - x)
      if (edge < FADE) color = ((((color >>> 24) * edge) / FADE) << 24) | (color & 0xffffff) // tetap bilangan bulat 32 bit
      out[i] = color
    }
  }
}

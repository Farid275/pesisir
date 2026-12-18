import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cumulativeCounts, decodeDem, NO_DATA, paint, spillLevels } from '../src/lib/flood.js'

// peta kecil dari teks: '~' laut, angka = tinggi dalam meter (dikali 100 jadi cm)
function grid(rows) {
  const cells = rows.map((r) => r.trim().split(/\s+/))
  const height = cells.length
  const width = cells[0].length
  const elev = new Int32Array(width * height)
  const water = new Uint8Array(width * height)
  cells.flat().forEach((v, i) => {
    if (v === '~') water[i] = 1
    else elev[i] = Math.round(Number(v) * 100)
  })
  return { width, height, elev, water }
}

test('daratan rendah yang terbuka ke laut tergenang pada tinggi tanahnya sendiri', () => {
  const g = grid(['~ 0.5 1.0 2.0'])
  assert.deepEqual([...spillLevels(g)], [NO_DATA, 50, 100, 200])
})

test('cekungan di balik tanggul baru tergenang setelah air melampaui tanggulnya', () => {
  const g = grid(['~ 3.0 -1.0 -1.0 4.0'])
  const s = spillLevels(g)
  assert.equal(s[1], 300) // tanggul
  assert.equal(s[2], 300) // cekungan di belakangnya ikut tinggi tanggul
  assert.equal(s[3], 300)
  assert.equal(s[4], 400)
})

test('daratan di bawah laut yang langsung terbuka ke laut sudah tergenang', () => {
  const g = grid(['~ -0.5 0.2'])
  assert.deepEqual([...spillLevels(g)].slice(1), [-50, 20])
})

test('air menyebar lewat jalur terendah, tidak lewat diagonal', () => {
  const g = grid([
    '~   5.0 5.0',
    '5.0 0.5 5.0',
    '5.0 5.0 5.0',
  ])
  // sel tengah hanya bersentuhan dengan laut secara diagonal: tertutup oleh tanah 5 m
  assert.equal(spillLevels(g)[4], 500)
})

test('daratan tanpa laut sama sekali tidak pernah tergenang', () => {
  const g = grid(['0.1 0.2', '0.3 0.4'])
  assert.ok([...spillLevels(g)].every((v) => v === NO_DATA))
})

test('jumlah sel tergenang bertambah sesuai tinggi air', () => {
  const g = grid(['~ 0.2 0.5 0.5 1.5 30'])
  const c = cumulativeCounts(spillLevels(g))
  assert.equal(c.at(10), 0)
  assert.equal(c.at(20), 1)
  assert.equal(c.at(60), 3)
  assert.equal(c.at(5000), 4) // 30 m di luar jangkauan hitungan (batas 20 m) tidak dihitung
})

test('PNG ketinggian terbaca: dua byte tinggi, satu byte penanda laut', () => {
  const cm = 125 + 1000
  const rgba = new Uint8Array([cm >> 8, cm & 255, 0, 255, 0, 0, 1, 255])
  const d = decodeDem(rgba, 2, 1)
  assert.equal(d.elev[0], 125)
  assert.equal(d.water[1], 1)
})

test('pewarnaan: jingga untuk yang sudah di bawah air, biru untuk yang baru tergenang', () => {
  const g = grid(['~ -0.5 0.4 2.0'])
  const s = spillLevels(g)
  const out = new Int32Array(4)
  paint(out, g, s, { nowCut: 0, cut: 100, seaCm: 100, sinkCm: 0 })
  assert.equal(out[0], 0) // laut tidak diwarnai
  const [r, , b] = [out[1] & 255, (out[1] >>> 8) & 255, (out[1] >>> 16) & 255]
  assert.ok(r > 200 && b < 80) // jingga (dengan atau tanpa arsir)
  assert.ok(((out[2] >>> 16) & 255) > 150) // biru
  assert.equal(out[3], 0) // 2 m belum tergenang
})

import { test } from 'node:test'
import assert from 'node:assert/strict'
import ar6 from '../data/ar6.json' with { type: 'json' }

import { DEM_EPOCH, floodCut, seaRise, sinkShare, sinking, waterLevel, YEARS } from '../src/lib/sea.js'

test('nilai tahun dekade sama persis dengan data AR6', () => {
  const series = ar6.cities.jakarta.scenarios.ssp245.p50
  assert.equal(seaRise('jakarta', 'ssp245', 'p50', 2100), series[YEARS.indexOf(2100)])
})

test('tahun di antara dekade diinterpolasi lurus', () => {
  const s = ar6.cities.semarang.scenarios.ssp585.p50
  const mid = (s[YEARS.indexOf(2050)] + s[YEARS.indexOf(2060)]) / 2
  assert.ok(Math.abs(seaRise('semarang', 'ssp585', 'p50', 2055) - mid) < 1e-9)
})

test('skenario tinggi dan batas atas selalu lebih tinggi', () => {
  for (const year of [2050, 2100, 2150]) {
    assert.ok(seaRise('surabaya', 'ssp585', 'p50', year) > seaRise('surabaya', 'ssp126', 'p50', year))
    assert.ok(seaRise('surabaya', 'ssp245', 'p83', year) > seaRise('surabaya', 'ssp245', 'p17', year))
  }
})

test('penurunan tanah dihitung sejak peta ketinggian diukur', () => {
  assert.equal(sinking(10, DEM_EPOCH), 0)
  assert.equal(sinking(10, DEM_EPOCH + 50), 5) // 10 cm x 50 tahun = 5 m
  assert.equal(sinking(-3, 2100), 0) // tanah naik tidak dihitung sebagai penurunan
})

test('tinggi air = kenaikan laut + penurunan tanah', () => {
  const s = { city: 'jakarta', scenario: 'ssp245', outlook: 'p50', rate: 2 }
  const expected = seaRise('jakarta', 'ssp245', 'p50', 2050) + (2 * (2050 - DEM_EPOCH)) / 100
  assert.ok(Math.abs(waterLevel(s, 2050) - expected) < 1e-9)
})

test('tanah turun penuh di dataran rendah, mengecil sampai nol di 10 m', () => {
  assert.equal(sinkShare(1), 1)
  assert.equal(sinkShare(3), 1)
  assert.ok(Math.abs(sinkShare(6.5) - 0.5) < 1e-9)
  assert.equal(sinkShare(10), 0)
  assert.equal(sinkShare(40), 0)
})

test('batas genangan: tinggi awal yang setelah turun sama dengan muka laut', () => {
  assert.equal(floodCut(0.5, 1), 1.5) // masih di dataran rendah: laut + turun
  for (const [sea, sink] of [[0.6, 4], [0.6, 10], [1.2, 18]]) {
    const e = floodCut(sea, sink)
    assert.ok(e > 3 && e < 10)
    assert.ok(Math.abs(e - sink * sinkShare(e) - sea) < 1e-9) // tepat di muka laut
  }
  assert.equal(floodCut(0, 0), 0)
})

test('batas genangan selalu naik kalau laut naik atau tanah turun', () => {
  let last = -1
  for (let sink = 0; sink <= 20; sink += 0.25) {
    const e = floodCut(0.6, sink)
    assert.ok(e >= last)
    last = e
  }
})

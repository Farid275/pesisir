// Hitungan berat untuk satu kota dijalankan di sini, supaya animasi peta tetap mulus.
import { cumulativeCounts, decodeDem, spillLevels } from './flood.js'

self.onmessage = async ({ data: { id, url } }) => {
  try {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`Gagal memuat ${url} (${res.status})`)
    const bitmap = await createImageBitmap(await res.blob(), {
      premultiplyAlpha: 'none',
      colorSpaceConversion: 'none',
    })
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(bitmap, 0, 0)
    const { data: rgba } = ctx.getImageData(0, 0, bitmap.width, bitmap.height)
    const dem = decodeDem(rgba, bitmap.width, bitmap.height)
    const spill = spillLevels(dem)
    const counts = cumulativeCounts(spill)
    const raw = counts.raw
    self.postMessage(
      { id, width: dem.width, height: dem.height, elev: dem.elev, spill, counts: raw, minCm: counts.minCm },
      [dem.elev.buffer, spill.buffer, raw.buffer],
    )
  } catch (error) {
    self.postMessage({ id, error: error.message })
  }
}

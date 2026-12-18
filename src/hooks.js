import { useEffect, useRef, useState } from 'react'
import { countsReader } from './lib/flood.js'

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

// ---------- data ketinggian per kota (dihitung di Web Worker, disimpan setelah dimuat) ----------

const cache = new Map()
let worker = null
const waiting = new Map()

function load(id) {
  if (cache.has(id)) {
    const hit = cache.get(id)
    cache.delete(id) // pindahkan ke paling baru
    cache.set(id, hit)
    return hit
  }
  worker ??= new Worker(new URL('./lib/flood.worker.js', import.meta.url), { type: 'module' })
  worker.onmessage = ({ data }) => {
    const done = waiting.get(data.id)
    waiting.delete(data.id)
    if (data.error) return done?.reject(new Error(data.error))
    done?.resolve({ ...data, counts: countsReader(data.counts, data.minCm) })
  }
  const promise = new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject })
    // alamat lengkap: Worker membaca alamat relatif dari foldernya sendiri (assets/), bukan dari halaman
    const url = new URL(`${import.meta.env.BASE_URL}dem/${id}.png`, document.baseURI).href
    worker.postMessage({ id, url })
  })
  cache.set(id, promise)
  promise.catch(() => cache.delete(id)) // boleh dicoba lagi
  // simpan paling banyak 8 kota (satu kota besar bisa belasan MB di memori); yang paling lama dibuang
  while (cache.size > 8) cache.delete(cache.keys().next().value)
  return promise
}

/** Data genangan kota yang dipilih: { status: 'loading' | 'ready' | 'error', data }. */
export function useCityData(id) {
  const [state, setState] = useState({ id, status: 'loading' })
  useEffect(() => {
    let live = true
    setState((s) => (s.id === id && s.status === 'ready' ? s : { id, status: 'loading', data: s.data }))
    load(id).then(
      (data) => live && setState({ id, status: 'ready', data }),
      (error) => live && setState({ id, status: 'error', error }),
    )
    return () => {
      live = false
    }
  }, [id])
  return state
}

/** Muat kota lain diam-diam setelah halaman tenang, supaya perpindahan berikutnya instan. */
export function preload(ids) {
  const run = () => ids.reduce((p, id) => p.then(() => load(id).catch(() => {})), Promise.resolve())
  if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 4000 })
  else setTimeout(run, 1500)
}

// ---------- angka yang bergerak halus menuju target ----------

/**
 * Nilai yang mengejar `target` dengan lembut (seperti pegas teredam). Dipakai untuk tinggi air,
 * supaya air terlihat naik dan surut perlahan setiap kali pengaturan berubah.
 */
export function useSmooth(target, speed = 7) {
  const [value, setValue] = useState(target)
  const current = useRef(target)
  const goal = useRef(target)
  const frame = useRef(0)
  goal.current = target

  useEffect(() => {
    if (reducedMotion()) {
      current.current = target
      setValue(target)
      return
    }
    if (frame.current) return
    let last = performance.now()
    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const diff = goal.current - current.current
      if (Math.abs(diff) < 0.0005) {
        current.current = goal.current
        setValue(goal.current)
        frame.current = 0
        return
      }
      current.current += diff * (1 - Math.exp(-speed * dt))
      setValue(current.current)
      frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
  }, [target, speed])

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current)
      frame.current = 0 // supaya animasi bisa mulai lagi kalau komponen dipasang ulang
    },
    [],
  )
  return value
}

// ---------- pengaturan tersimpan di alamat, supaya bisa dibagikan ----------

export function readHash(defaults) {
  const params = new URLSearchParams(window.location.hash.slice(1))
  const out = { ...defaults }
  for (const key of Object.keys(defaults)) {
    const raw = params.get(key)
    if (raw === null) continue
    out[key] = typeof defaults[key] === 'number' ? Number(raw) : raw
    if (Number.isNaN(out[key])) out[key] = defaults[key]
  }
  return out
}

export function useHashSync(state) {
  useEffect(() => {
    const timer = setTimeout(() => {
      const params = new URLSearchParams()
      for (const [k, v] of Object.entries(state)) params.set(k, typeof v === 'number' ? +v.toFixed(2) : v)
      history.replaceState(null, '', `#${params}`)
    }, 250)
    return () => clearTimeout(timer)
  }, [state])
}

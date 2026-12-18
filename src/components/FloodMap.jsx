import { useEffect, useRef } from 'react'
import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { paint } from '../lib/flood.js'
import { reducedMotion } from '../hooks.js'

const STYLE = 'https://tiles.openfreemap.org/styles/positron'
const JAVA = { center: [109.6, -6.9], zoom: 6.2 }

const corners = ([w, s, e, n]) => [
  [w, n],
  [e, n],
  [e, s],
  [w, s],
]

/** Ruang yang tertutup panel, supaya kota selalu tampil di bagian peta yang terlihat. */
function padding() {
  if (window.innerWidth >= 900) return { top: 40, bottom: 40, left: 460, right: 60 }
  return { top: 20, bottom: Math.round(window.innerHeight * 0.56) + 12, left: 16, right: 16 }
}

/**
 * Peta dasar + lapisan genangan. Genangan digambar ke <canvas> setiap tinggi air berubah, lalu
 * MapLibre menempelkannya ke peta sebagai gambar pada koordinat kota.
 */
export default function FloodMap({ city, cities, data, view, onReady, onChoose }) {
  const box = useRef(null)
  const map = useRef(null)
  const ready = useRef(false)
  const canvas = useRef(null)
  const pixels = useRef(null)
  const shown = useRef(null) // id kota yang lapisannya sedang terpasang
  const idle = useRef(0)
  const latest = useRef(view)
  latest.current = view
  const choose = useRef(onChoose)
  choose.current = onChoose
  const activeId = useRef(city.id)
  activeId.current = city.id

  /** Gambar genangan untuk tinggi air terbaru, lalu kirim ke GPU sebentar saja. */
  const draw = useRef(null)
  draw.current = () => {
    const m = map.current
    const px = pixels.current
    if (!m || !px || !data || shown.current !== data.id) return
    paint(px.view, data, data.spill, latest.current)
    px.ctx.putImageData(px.image, 0, 0)
    const source = m.getSource('flood')
    if (!source) return
    source.play()
    clearTimeout(idle.current)
    // pause() mengunggah gambar terakhir ke GPU; peta lalu digambar ulang sekali dengan gambar itu
    idle.current = setTimeout(() => {
      source.pause()
      m.triggerRepaint()
    }, 150)
  }

  // peta dibuat sekali
  useEffect(() => {
    const m = new maplibregl.Map({
      container: box.current,
      style: STYLE,
      ...JAVA,
      attributionControl: { compact: true },
      fadeDuration: 150,
      dragRotate: false,
      pitchWithRotate: false,
    })
    m.touchZoomRotate.disableRotation()
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right')
    m.on('load', () => {
      addCityDots(m, cities, activeId.current, (id) => choose.current?.(id))
      ready.current = true
      onReady?.()
    })
    map.current = m
    if (import.meta.env.DEV || location.search.includes('debug')) window.__map = m
    return () => {
      m.remove()
      ready.current = false
      shown.current = null
      pixels.current = null
    }
  }, [onReady, cities])

  // terbang ke kota yang dipilih
  useEffect(() => {
    const m = map.current
    if (!m) return
    const go = () =>
      m.fitBounds(
        [
          [city.box[0], city.box[1]],
          [city.box[2], city.box[3]],
        ],
        { padding: padding(), duration: reducedMotion() ? 0 : 2400, curve: 1.6, essential: true },
      )
    if (ready.current) {
      go()
      highlight(m, city.id)
    } else m.once('load', go)
  }, [city])

  // pasang lapisan genangan saat data kota siap
  useEffect(() => {
    const m = map.current
    if (!m || !data || shown.current === data.id) return
    const attach = () => {
      if (m.getLayer('flood')) m.removeLayer('flood')
      if (m.getSource('flood')) m.removeSource('flood')
      const c = document.createElement('canvas')
      c.width = data.width
      c.height = data.height
      canvas.current = c
      const ctx = c.getContext('2d')
      const image = ctx.createImageData(data.width, data.height)
      pixels.current = { ctx, image, view: new Int32Array(image.data.buffer) }
      m.addSource('flood', { type: 'canvas', canvas: c, coordinates: corners(city.box), animate: false })
      // lapisan genangan di bawah nama jalan dan tempat, supaya label tetap terbaca
      const firstLabel = m.getStyle().layers.find((l) => l.type === 'symbol')?.id
      m.addLayer(
        {
          id: 'flood',
          type: 'raster',
          source: 'flood',
          paint: {
            'raster-opacity': 0,
            'raster-opacity-transition': { duration: reducedMotion() ? 0 : 900 },
            'raster-resampling': 'linear',
            'raster-fade-duration': 0,
          },
        },
        firstLabel,
      )
      shown.current = data.id
      draw.current()
      requestAnimationFrame(() => m.setPaintProperty('flood', 'raster-opacity', 0.9))
    }
    if (ready.current) attach()
    else m.once('load', attach)
  }, [data, city])

  // gambar ulang genangan setiap tinggi air berubah
  useEffect(() => draw.current(), [data, view.nowCut, view.cut, view.seaCm, view.sinkCm])

  return <div ref={box} className="map" role="region" aria-label={`Peta genangan ${city.name}`} />
}

/** Titik semua kota di peta. Klik untuk memilih; nama muncul saat kursor di atasnya. */
function addCityDots(m, cities, active, onPick) {
  m.addSource('cities', {
    type: 'geojson',
    data: {
      type: 'FeatureCollection',
      features: cities.map((c) => ({
        type: 'Feature',
        properties: { id: c.id, name: c.name },
        geometry: { type: 'Point', coordinates: [c.lon, c.lat] },
      })),
    },
  })
  m.addLayer({
    id: 'city-halo',
    type: 'circle',
    source: 'cities',
    paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 9, 10, 14],
      'circle-color': '#2f7ae5',
      'circle-opacity': ['interpolate', ['linear'], ['zoom'], 8, 0.18, 11, 0.06],
      'circle-radius-transition': { duration: 400 },
    },
  })
  m.addLayer({
    id: 'city-dots',
    type: 'circle',
    source: 'cities',
    paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 4, 10, 6],
      'circle-color': '#0f1d2c',
      'circle-stroke-color': '#fff',
      'circle-stroke-width': 2,
      'circle-color-transition': { duration: 300 },
      // saat sudah dekat, titik dibuat samar supaya tidak menutupi genangan
      'circle-opacity': ['interpolate', ['linear'], ['zoom'], 8, 1, 11, 0.45],
      'circle-stroke-opacity': ['interpolate', ['linear'], ['zoom'], 8, 1, 11, 0.45],
    },
  })
  highlight(m, active)

  const tip = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 12, className: 'city-tip' })
  m.on('mouseenter', 'city-dots', (e) => {
    m.getCanvas().style.cursor = 'pointer'
    const f = e.features[0]
    tip.setLngLat(f.geometry.coordinates).setText(f.properties.name).addTo(m)
  })
  m.on('mouseleave', 'city-dots', () => {
    m.getCanvas().style.cursor = ''
    tip.remove()
  })
  m.on('click', 'city-dots', (e) => {
    tip.remove()
    onPick(e.features[0].properties.id)
  })
}

function highlight(m, id) {
  if (!m.getLayer('city-dots')) return
  m.setPaintProperty('city-dots', 'circle-color', ['case', ['==', ['get', 'id'], id], '#2f7ae5', '#0f1d2c'])
  m.setFilter('city-halo', ['==', ['get', 'id'], id])
}

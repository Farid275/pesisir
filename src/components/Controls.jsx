import { useEffect, useRef, useState } from 'react'
import { FIRST_YEAR, LAST_YEAR } from '../lib/sea.js'
import { formatCmPerYear } from '../lib/format.js'
import { reducedMotion } from '../hooks.js'

/** Pilihan berjejer dengan penanda yang meluncur ke pilihan aktif. */
export function Segmented({ label, options, value, onChange, hint }) {
  const index = Math.max(
    0,
    options.findIndex((o) => o.id === value),
  )
  return (
    <fieldset className="field">
      <legend>{label}</legend>
      <div className="segmented" style={{ '--n': options.length, '--i': index }}>
        <span className="segmented-mark" aria-hidden="true" />
        {options.map((o) => (
          <label key={o.id} title={o.detail}>
            <input type="radio" checked={o.id === value} onChange={() => onChange(o.id)} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
      {hint && <p className="hint">{hint}</p>}
    </fieldset>
  )
}

/** Penggeser tahun dan tombol putar yang menjalankan waktu dari sekarang sampai 2150. */
export function YearControl({ year, playing, onYear, onPlay }) {
  const raf = useRef(0)
  const latest = useRef(year)
  latest.current = year

  useEffect(() => {
    if (!playing) return
    if (reducedMotion()) {
      onYear(LAST_YEAR)
      onPlay(false)
      return
    }
    let last = performance.now()
    let y = latest.current >= LAST_YEAR - 0.5 ? FIRST_YEAR : latest.current
    const tick = (now) => {
      y = Math.min(LAST_YEAR, y + ((now - last) / 1000) * 18) // 18 tahun per detik
      last = now
      onYear(y)
      if (y >= LAST_YEAR) return onPlay(false)
      raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf.current)
  }, [playing, onYear, onPlay])

  const progress = (year - FIRST_YEAR) / (LAST_YEAR - FIRST_YEAR)
  return (
    <div className="year">
      <div className="year-head">
        <span className="year-label" id="year-label">
          Tahun
        </span>
        <output className="year-value" htmlFor="year">
          {Math.round(year)}
        </output>
      </div>
      <div className="year-row">
        <button
          type="button"
          className={`play ${playing ? 'is-playing' : ''}`}
          onClick={() => onPlay(!playing)}
          aria-label={playing ? 'Hentikan' : `Putar dari ${FIRST_YEAR} sampai ${LAST_YEAR}`}
        >
          <svg viewBox="0 0 20 20" aria-hidden="true">
            {playing ? <path d="M6 4h3v12H6zM11 4h3v12h-3z" /> : <path d="M6 3.5v13L16.5 10z" />}
          </svg>
        </button>
        <div className="slider" style={{ '--p': progress }}>
          <input
            id="year"
            type="range"
            min={FIRST_YEAR}
            max={LAST_YEAR}
            step="1"
            value={Math.round(year)}
            aria-labelledby="year-label"
            onChange={(e) => {
              onPlay(false)
              onYear(Number(e.target.value))
            }}
          />
          <div className="ticks" aria-hidden="true">
            {[FIRST_YEAR, 2050, 2100, LAST_YEAR].map((y) => (
              <span key={y} style={{ left: `${((y - FIRST_YEAR) / (LAST_YEAR - FIRST_YEAR)) * 100}%` }}>
                {y}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

/** Laju penurunan tanah: bawaan dari GNSS, bisa digeser untuk melihat "bagaimana kalau". */
export function SinkControl({ city, rate, measured, station, onRate }) {
  const MAX = 15
  const changed = Math.abs(rate - measured) > 0.05
  return (
    <div className="field">
      <div className="field-head">
        <label htmlFor="sink">Penurunan tanah</label>
        <output htmlFor="sink">{formatCmPerYear(rate)}</output>
      </div>
      <div className="slider small" style={{ '--p': rate / MAX, '--m': measured / MAX }}>
        <input
          id="sink"
          type="range"
          min="0"
          max={MAX}
          step="0.1"
          value={rate}
          onChange={(e) => onRate(Number(e.target.value))}
        />
        <span className="measured" aria-hidden="true" title="Hasil ukur GNSS" />
      </div>
      <p className="hint">
        {station.source === 'gnss' ? (
          <>
            Stasiun GNSS {station.code} mengukur {formatCmPerYear(measured)} ({Math.floor(station.from)}–
            {Math.floor(station.to)}). Di titik lain kota yang sama, penelitian mencatat hingga 10 cm per tahun.
          </>
        ) : (
          <>
            Belum ada data GNSS terbuka untuk {city}. Bawaannya memakai perkiraan gerak tanah jangka panjang IPCC AR6.
            Geser untuk melihat kemungkinan laju lain.
          </>
        )}
        {rate >= 3 && ' Laju ini dianggap tetap. Kalau pengambilan air tanah dikurangi, penurunannya bisa melambat.'}{' '}
        {changed && (
          <button type="button" className="link" onClick={() => onRate(measured)}>
            Kembali ke hasil ukur
          </button>
        )}
      </p>
    </div>
  )
}

const fold = (t) => t.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '')

/**
 * Cari kota dengan mengetik, atau pilih pulau lalu kotanya. Saat mengetik, hasil dari semua pulau ditampilkan.
 * Daftar kota berganti dengan gerakan halus.
 */
export function CityPicker({ cities, upcoming = [], islands, island, cityId, onIsland, onCity }) {
  const [query, setQuery] = useState('')
  const q = fold(query)
  const match = (c) => fold(c.name).includes(q) || fold(c.island).includes(q)
  const found = q ? cities.filter(match) : null
  const soon = q ? upcoming.filter(match).slice(0, 3) : []
  const shown = found ?? cities.filter((c) => c.island === island)

  function choose(id) {
    setQuery('')
    onCity(id)
  }

  return (
    <div className="picker">
      <div className="search">
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <circle cx="8.5" cy="8.5" r="5.5" />
          <path d="M13 13l4 4" />
        </svg>
        <input
          type="search"
          value={query}
          placeholder="Ketik nama kota"
          aria-label="Cari kota"
          autoComplete="off"
          enterKeyHint="go"
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && shown[0]) choose(shown[0].id)
            if (e.key === 'Escape') setQuery('')
          }}
        />
      </div>
      {!found && (
        <div className="islands" role="tablist" aria-label="Pulau">
          {islands.map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={name === island}
              className={name === island ? 'is-active' : undefined}
              onClick={() => onIsland(name)}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      <nav className="cities" aria-label={found ? 'Hasil pencarian' : `Kota di ${island}`} key={found ? 'cari' : island}>
        {shown.map((c, i) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={c.id === cityId}
            className={c.id === cityId ? 'is-active' : undefined}
            style={{ '--d': `${Math.min(i, 10) * 30}ms` }}
            onClick={() => choose(c.id)}
          >
            {c.name}
            {found && <small>{c.island}</small>}
          </button>
        ))}
        {found && found.length === 0 && (
          <p className="empty" role="status">
            {soon.length > 0
              ? `${soon.map((c) => c.name).join(', ')} menyusul. Datanya sedang disiapkan.`
              : `“${query.trim()}” belum tersedia.`}{' '}
            Saat ini ada {cities.length} kota yang bisa dibuka.
          </p>
        )}
      </nav>
    </div>
  )
}

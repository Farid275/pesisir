import { useCallback, useEffect, useMemo, useState } from 'react'
import FloodMap from './components/FloodMap.jsx'
import Chart from './components/Chart.jsx'
import About from './components/About.jsx'
import { CityPicker, Segmented, SinkControl, YearControl } from './components/Controls.jsx'
import { preload, useCityData, useHashSync, useSmooth, readHash } from './hooks.js'
import { cellAreaKm2 } from './lib/flood.js'
import { formatArea, formatHeight } from './lib/format.js'
import {
  ALL_CITIES,
  CITIES,
  cityById,
  FIRST_YEAR,
  floodCut,
  ISLANDS,
  LAST_YEAR,
  OUTLOOKS,
  SCENARIOS,
  seaRise,
  sinking,
  station,
} from './lib/sea.js'

const DEFAULTS = { kota: 'jakarta', tahun: 2050, skenario: 'ssp245', rentang: 'p50', turun: -1 }

function initial() {
  const h = readHash(DEFAULTS)
  const city = cityById(h.kota).id
  const measured = station(city).sinking
  return {
    city,
    year: Math.min(LAST_YEAR, Math.max(FIRST_YEAR, h.tahun)),
    scenario: SCENARIOS.some((s) => s.id === h.skenario) ? h.skenario : DEFAULTS.skenario,
    outlook: OUTLOOKS.some((o) => o.id === h.rentang) ? h.rentang : DEFAULTS.rentang,
    rate: h.turun >= 0 ? Math.min(15, h.turun) : measured,
  }
}

export default function App() {
  const [settings, setSettings] = useState(initial)
  const [playing, setPlaying] = useState(false)
  const [about, setAbout] = useState(false)
  const [island, setIsland] = useState(() => cityById(settings.city).island)
  const set = useCallback((change) => setSettings((s) => ({ ...s, ...change })), [])
  const setYear = useCallback((year) => set({ year }), [set])

  const { city: cityId, year, scenario, outlook, rate } = settings
  const city = cityById(cityId)
  const gauge = station(cityId)
  const cityData = useCityData(cityId)
  const data = cityData.status === 'ready' ? cityData.data : null

  useHashSync(
    useMemo(
      () => ({ kota: cityId, tahun: Math.round(year), skenario: scenario, rentang: outlook, turun: rate }),
      [cityId, year, scenario, outlook, rate],
    ),
  )

  // kota lain di pulau yang sedang dilihat dimuat diam-diam, supaya perpindahan berikutnya instan
  const [mapReady, setMapReady] = useState(false)
  const onMapReady = useCallback(() => setMapReady(true), [])
  useEffect(() => {
    if (mapReady) preload(CITIES.filter((c) => c.island === island).map((c) => c.id))
  }, [mapReady, island])

  // laut naik dan tanah turun: sasaran langsung dari pengaturan, lalu "dikejar" dengan halus,
  // sehingga air di peta naik dan surut perlahan setiap kali pengaturan berubah
  const speed = playing ? 30 : 7
  const now = new Date().getFullYear() + new Date().getMonth() / 12
  const sea = useSmooth(seaRise(cityId, scenario, outlook, year), speed)
  const sink = useSmooth(sinking(rate, year), speed)
  const seaNow = useSmooth(seaRise(cityId, scenario, outlook, now))
  const sinkNow = useSmooth(sinking(rate, now))
  const level = sea + sink
  const cut = floodCut(sea, sink) * 100
  const nowCut = floodCut(seaNow, sinkNow) * 100

  const area = data ? cellAreaKm2((city.box[1] + city.box[3]) / 2) : 0
  const flooded = data ? Math.max(0, data.counts.at(cut) - data.counts.at(nowCut)) * area : 0
  const below = data ? data.counts.at(nowCut) * area : 0

  const chooseCity = useCallback(
    (id) => {
      setPlaying(false)
      setIsland(cityById(id).island)
      set({ city: id, rate: station(id).sinking })
    },
    [set],
  )

  useEffect(() => {
    document.title = `Pesisir · ${city.name} ${Math.round(year)}`
  }, [city.name, year])

  return (
    <div className="app">
      <FloodMap
        city={city}
        data={data && data.id === cityId ? data : null}
        view={{ nowCut, cut, seaCm: sea * 100, sinkCm: sink * 100 }}
        cities={CITIES}
        onReady={onMapReady}
        onChoose={chooseCity}
      />

      <aside className="panel">
        <header className="brand">
          <span className="logo" aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <path d="M2 15c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2" />
              <path d="M2 20c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2" />
              <path d="M12 3v7m-3-3 3 3 3-3" />
            </svg>
          </span>
          <span className="brand-name">Pesisir</span>
          <button type="button" className="link quiet" onClick={() => setAbout(true)}>
            Tentang data
          </button>
        </header>

        <div className="intro">
          <h1>Laut naik, tanah turun.</h1>
          <p>
            Daerah pesisir Indonesia yang bisa terendam, dari proyeksi NASA dan pengukuran penurunan tanah.
          </p>
        </div>

        <CityPicker
          cities={CITIES}
          upcoming={ALL_CITIES.filter((c) => !CITIES.includes(c))}
          islands={ISLANDS}
          island={island}
          cityId={cityId}
          onIsland={setIsland}
          onCity={chooseCity}
        />

        <YearControl year={year} playing={playing} onYear={setYear} onPlay={setPlaying} />

        <section className="result" aria-live="polite" aria-busy={!data}>
          <p className="result-label">
            Air naik terhadap daratan {city.name}, tahun {Math.round(year)}
          </p>
          <p className="result-value">{formatHeight(level)}</p>
          <div className="split" aria-hidden="true">
            <span className="split-sea" style={{ flexGrow: Math.max(sea, 0.001) }} />
            <span className="split-sink" style={{ flexGrow: Math.max(sink, 0.0001) }} />
          </div>
          <dl className="parts">
            <div>
              <dt>
                <i className="dot-sea" /> Laut naik
              </dt>
              <dd>{formatHeight(sea)}</dd>
            </div>
            <div>
              <dt>
                <i className="dot-sink" /> Tanah turun
              </dt>
              <dd>{formatHeight(sink)}</dd>
            </div>
          </dl>

          <dl className="areas">
            <div>
              <dt>Daratan baru tergenang</dt>
              <dd className="area-new">{data ? formatArea(flooded) : '…'}</dd>
            </div>
            <div>
              <dt>Sudah di bawah laut hari ini</dt>
              <dd className="area-now">{data ? formatArea(below) : '…'}</dd>
            </div>
          </dl>
          {cityData.status === 'error' && (
            <p className="error" role="alert">
              Data ketinggian {city.name} gagal dimuat. Periksa koneksi lalu pilih kotanya lagi.
            </p>
          )}
        </section>

        <Chart settings={settings} year={year} />

        <Segmented
          label="Skenario emisi dunia"
          options={SCENARIOS}
          value={scenario}
          onChange={(id) => set({ scenario: id })}
          hint={SCENARIOS.find((s) => s.id === scenario).detail}
        />
        <Segmented
          label="Kenaikan laut"
          options={OUTLOOKS}
          value={outlook}
          onChange={(id) => set({ outlook: id })}
          hint={OUTLOOKS.find((o) => o.id === outlook).detail}
        />
        <SinkControl city={city.name} rate={rate} measured={gauge.sinking} station={gauge} onRate={(r) => set({ rate: r })} />

        <footer className="legend">
          <p>
            <i className="key-new" /> Tergenang sampai tahun {Math.round(year)}. Makin gelap, makin dalam.
          </p>
          <p>
            <i className="key-now" /> Sudah di bawah muka laut hari ini, saat ini dijaga tanggul dan pompa.
          </p>
          <p className="fineprint">
            Perkiraan rata-rata muka laut, belum termasuk pasang dan gelombang badai.{' '}
            <button type="button" className="link" onClick={() => setAbout(true)}>
              Cara menghitung dan batasannya
            </button>
          </p>
        </footer>
      </aside>

      {about && <About onClose={() => setAbout(false)} />}
    </div>
  )
}

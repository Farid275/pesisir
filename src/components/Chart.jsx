import { FIRST_YEAR, LAST_YEAR, seaRise, sinking } from '../lib/sea.js'
import { formatHeight } from '../lib/format.js'

const W = 360
const H = 170
const PAD = { top: 12, right: 12, bottom: 24, left: 40 }
const START = 2020

/** Grafik kecil: kenaikan laut (dengan rentangnya) dan tinggi air setelah ditambah penurunan tanah. */
export default function Chart({ settings, year }) {
  const { city, scenario, outlook, rate } = settings
  const years = []
  for (let y = START; y <= LAST_YEAR; y += 5) years.push(y)
  const sea = (q, y) => seaRise(city, scenario, q, y)
  const total = (y) => sea(outlook, y) + sinking(rate, y)

  const top = niceCeil(Math.max(total(LAST_YEAR), sea('p83', LAST_YEAR), 0.5))
  const x = (y) => PAD.left + ((y - START) / (LAST_YEAR - START)) * (W - PAD.left - PAD.right)
  const yy = (v) => PAD.top + (1 - v / top) * (H - PAD.top - PAD.bottom)
  const line = (fn) => years.map((y, i) => `${i ? 'L' : 'M'}${x(y).toFixed(1)} ${yy(fn(y)).toFixed(1)}`).join('')
  const band =
    years.map((y, i) => `${i ? 'L' : 'M'}${x(y).toFixed(1)} ${yy(sea('p83', y)).toFixed(1)}`).join('') +
    [...years]
      .reverse()
      .map((y) => `L${x(y).toFixed(1)} ${yy(sea('p17', y)).toFixed(1)}`)
      .join('') +
    'Z'

  const steps = gridSteps(top)
  const now = Math.min(LAST_YEAR, Math.max(FIRST_YEAR, year))

  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Grafik tinggi air sampai ${LAST_YEAR}`}>
        {steps.map((v) => (
          <g key={v} className="grid">
            <line x1={PAD.left} x2={W - PAD.right} y1={yy(v)} y2={yy(v)} />
            <text x={PAD.left - 8} y={yy(v) + 4} textAnchor="end">
              {v === 0 ? '0' : formatHeight(v)}
            </text>
          </g>
        ))}
        {[2050, 2100, 2150].map((y) => (
          <text key={y} className="axis" x={x(y)} y={H - 6} textAnchor="middle">
            {y}
          </text>
        ))}
        <path className="band" d={band} />
        <path className="sea" d={line((y) => sea(outlook, y))} />
        {rate > 0 && <path className="total" d={line(total)} />}
        <line className="now" x1={x(now)} x2={x(now)} y1={PAD.top} y2={H - PAD.bottom} />
        <circle className="dot" cx={x(now)} cy={yy(total(now))} r="4.5" />
      </svg>
      <figcaption className="legend-row">
        <span className="key band-key">Rentang kenaikan laut</span>
        <span className="key sea-key">Laut naik</span>
        {rate > 0 && <span className="key total-key">Ditambah tanah turun</span>}
      </figcaption>
    </figure>
  )
}

function niceCeil(v) {
  const steps = [0.5, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25]
  return steps.find((s) => s >= v) ?? Math.ceil(v / 5) * 5
}

function gridSteps(top) {
  const step = top <= 1 ? 0.25 : top <= 2 ? 0.5 : top <= 5 ? 1 : top <= 10 ? 2 : 5
  const out = []
  for (let v = 0; v <= top + 1e-9; v += step) out.push(Math.round(v * 100) / 100)
  return out
}

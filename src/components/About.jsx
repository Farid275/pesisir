import { useEffect, useRef, useState } from 'react'
import { DEM_EPOCH, SINK_FULL, SINK_ZERO } from '../lib/sea.js'
import { reducedMotion } from '../hooks.js'

/** Penjelasan cara menghitung, sumber data, dan batasannya. */
export default function About({ onClose }) {
  const dialog = useRef(null)
  const [closing, setClosing] = useState(false)

  useEffect(() => {
    const d = dialog.current
    const opener = document.activeElement
    if (!d.open) d.showModal()
    return () => {
      d.close()
      opener?.focus?.()
    }
  }, [])

  function close() {
    if (reducedMotion()) return onClose()
    setClosing(true)
    setTimeout(onClose, 220)
  }

  return (
    <dialog
      ref={dialog}
      className="about"
      data-closing={closing || undefined}
      aria-labelledby="about-title"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => e.target === dialog.current && close()}
    >
      <div className="about-body">
        <header>
          <h2 id="about-title">Cara menghitung</h2>
          <button type="button" className="close" onClick={close} aria-label="Tutup">
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M5 5l10 10M15 5L5 15" />
            </svg>
          </button>
        </header>

        <p>
          Tinggi air terhadap daratan = <b>kenaikan muka laut</b> + <b>penurunan tanah</b>. Daratan dianggap tergenang
          kalau lebih rendah dari tinggi air itu dan terhubung ke laut. Daerah di balik tanggul atau daratan yang lebih
          tinggi tidak ikut terisi sampai air melewati penghalangnya.
        </p>
        <p>
          Penurunan tanah di pantura terjadi di endapan pantai yang lunak, yaitu dataran rendah dekat laut. Karena itu laju
          GNSS dipakai penuh untuk daratan sampai {SINK_FULL} m, lalu mengecil sampai nol di ketinggian {SINK_ZERO} m.
          Ini asumsi penyederhana, bukan hasil ukur per titik.
        </p>

        <h3>Sumber data</h3>
        <ul className="sources">
          <li>
            <b>Kenaikan muka laut:</b> proyeksi IPCC AR6 dari{' '}
            <a href="https://sealevel.nasa.gov/ipcc-ar6-sea-level-projection-tool" target="_blank" rel="noreferrer">
              NASA Sea Level Projection Tool
            </a>
            , titik laut terdekat dari tiap kota (Garner dkk., 2021,{' '}
            <a href="https://doi.org/10.5281/zenodo.5914709" target="_blank" rel="noreferrer">
              doi:10.5281/zenodo.5914709
            </a>
            ). Komponen gerak tanah bawaan AR6 dikeluarkan dan diganti dengan hasil ukur GNSS.
          </li>
          <li>
            <b>Penurunan tanah:</b> 20 stasiun GNSS milik BIG di pesisir utara Jawa, 2010–2021 (Susilo dkk., 2023,{' '}
            <a href="https://doi.org/10.5281/zenodo.7775016" target="_blank" rel="noreferrer">
              doi:10.5281/zenodo.7775016
            </a>
            ). Laju dihitung dari tren komponen vertikal tiap stasiun.
          </li>
          <li>
            <b>Ketinggian daratan:</b> DeltaDTM, model ketinggian pesisir 30 m tanpa bangunan dan pepohonan (Pronk dkk.,
            2024,{' '}
            <a href="https://doi.org/10.4121/21997565" target="_blank" rel="noreferrer">
              doi:10.4121/21997565
            </a>
            ).
          </li>
          <li>
            <b>Peta dasar:</b> OpenFreeMap, data © kontributor OpenStreetMap.
          </li>
        </ul>
        <p className="fineprint">Semua data berlisensi terbuka (CC BY 4.0 atau ODbL).</p>

        <h3>Batasan yang perlu diketahui</h3>
        <ul>
          <li>
            Ketinggian DeltaDTM rata-rata meleset sekitar 45 cm. Gunakan peta ini untuk melihat pola, bukan untuk
            memastikan satu rumah.
          </li>
          <li>
            Penurunan tanah diukur di satu stasiun per kota dan dianggap sama di seluruh kota. Di beberapa titik lajunya
            jauh lebih cepat, jadi gunakan penggeser untuk melihat kemungkinan lain.
          </li>
          <li>
            Laju turunnya tanah dianggap tetap sejak peta ketinggian diukur (sekitar {DEM_EPOCH}). Kalau pengambilan air
            tanah dikurangi, penurunannya bisa melambat.
          </li>
          <li>
            Proyeksi NASA memakai kotak laut sekitar 110 km, jadi angkanya hampir sama untuk kota-kota yang berdekatan.
          </li>
          <li>Belum memperhitungkan pasang, gelombang badai, curah hujan, dan tanggul yang dibangun nanti.</li>
        </ul>
      </div>
    </dialog>
  )
}

// pemformat dibuat sekali saja: membuatnya ulang setiap frame cukup mahal
const formats = [0, 1, 2].map((d) => new Intl.NumberFormat('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d }))
const id = (digits) => formats[digits]

/** 0,56 m atau 56 cm, tergantung besarnya. */
export function formatHeight(m) {
  if (Math.abs(m) < 1) return `${id(0).format(Math.round(m * 100))} cm`
  return `${id(2).format(m)} m`
}

export const formatCmPerYear = (cm) => `${id(1).format(cm)} cm/tahun`

/** Luas: satu desimal di bawah 10 km², bulat di atasnya. */
export function formatArea(km2) {
  if (km2 < 0.05) return '0 km²'
  return `${id(km2 < 10 ? 1 : 0).format(km2)} km²`
}

export const formatPercent = (share) => `${id(0).format(Math.round(share * 100))}%`

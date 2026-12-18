// Daftar kota ada di kota.json supaya skrip Node, Python, dan website memakai sumber yang sama.
import { readFileSync } from 'node:fs'
export const CITIES = JSON.parse(readFileSync(new URL('./kota.json', import.meta.url)))

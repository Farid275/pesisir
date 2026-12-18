import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // alamat relatif: hasil build jalan di domain sendiri maupun subfolder seperti GitHub Pages
  base: './',
  worker: { format: 'es' },
})
